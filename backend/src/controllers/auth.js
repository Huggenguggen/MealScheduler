import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { pool } from '../config/db.js';
import { env } from '../config/env.js';

export const mockLoginSchema = z.object({
  email: z.string().email().max(255),
  name: z.string().min(1).max(100),
});

export async function mockLogin(req, res, next) {
  try {
    // Block mock login in production unless explicitly allowed (for initial bootstrap)
    if (env.nodeEnv === 'production' && !env.allowMockLogin) {
      return res.status(403).json({ error: { code: 'FORBIDDEN', message: 'Mock login disabled in production. Use Google OAuth.' } });
    }
    const { email, name } = req.body;
    const normalizedEmail = email.toLowerCase().trim();

    // find or create user - banned users cannot login
    let userRes = await pool.query(`SELECT u.*, r.name as role_name, r.max_groups FROM users u JOIN roles r ON u.role_id=r.id WHERE email=$1`, [normalizedEmail]);
    if (userRes.rows.length && userRes.rows[0].is_banned) {
      return res.status(403).json({ error: { code: 'BANNED', message: 'Account is banned' } });
    }
    let user;
    if (userRes.rows.length === 0) {
      // default role Free
      const roleRes = await pool.query(`SELECT id FROM roles WHERE name='Free'`);
      const freeRoleId = roleRes.rows[0].id;
      let roleId = freeRoleId;
      // admin bootstrap
      if (env.adminEmail && normalizedEmail === env.adminEmail.toLowerCase()) {
        const adminRole = await pool.query(`SELECT id FROM roles WHERE name='Admin'`);
        if (adminRole.rows.length) roleId = adminRole.rows[0].id;
      }
      const insert = await pool.query(
        `INSERT INTO users (email, name, role_id, google_sub) VALUES ($1,$2,$3,$4) RETURNING *`,
        [normalizedEmail, name, roleId, `mock_${normalizedEmail}`]
      );
      user = insert.rows[0];
      const roleDetail = await pool.query(`SELECT name as role_name FROM roles WHERE id=$1`, [roleId]);
      user.role_name = roleDetail.rows[0].role_name;
    } else {
      user = userRes.rows[0];
      // promote to admin if matches ADMIN_EMAIL and not already admin
      if (env.adminEmail && normalizedEmail === env.adminEmail.toLowerCase() && user.role_name !== 'Admin') {
        const adminRole = await pool.query(`SELECT id FROM roles WHERE name='Admin'`);
        if (adminRole.rows.length) {
          await pool.query(`UPDATE users SET role_id=$1 WHERE id=$2`, [adminRole.rows[0].id, user.id]);
          user.role_name = 'Admin';
          user.role_id = adminRole.rows[0].id;
        }
      }
    }

    const payload = { id: user.id, email: user.email, name: user.name, role: user.role_name, roleId: user.role_id };
    const token = jwt.sign(payload, env.jwtSecret, { expiresIn: env.jwtExpiresIn });

    res.json({ token, user: payload });
  } catch (e) {
    next(e);
  }
}

export function getGoogleAuthUrl() {
  if (!env.googleClientId) throw new Error('GOOGLE_CLIENT_ID not configured');
  const params = new URLSearchParams({
    client_id: env.googleClientId,
    redirect_uri: env.googleRedirectUri,
    response_type: 'code',
    scope: 'openid email profile',
    access_type: 'offline',
    prompt: 'consent',
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
}

export async function googleRedirect(req, res) {
  try {
    const url = getGoogleAuthUrl();
    res.redirect(url);
  } catch (e) {
    res.status(500).json({ error: { code: 'CONFIG_ERROR', message: e.message } });
  }
}

export async function googleCallback(req, res, next) {
  try {
    const code = req.query.code;
    if (!code) return res.status(400).json({ error: { code: 'BAD_REQUEST', message: 'Missing code' } });
    if (!env.googleClientId || !env.googleClientSecret) {
      return res.status(500).json({ error: { code: 'CONFIG_ERROR', message: 'Google OAuth not configured' } });
    }
    // Exchange code for tokens
    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code: String(code),
        client_id: env.googleClientId,
        client_secret: env.googleClientSecret,
        redirect_uri: env.googleRedirectUri,
        grant_type: 'authorization_code',
      }),
    });
    const tokenData = await tokenRes.json();
    if (!tokenRes.ok) {
      return res.status(401).json({ error: { code: 'UNAUTHORIZED', message: tokenData.error_description || tokenData.error || 'Google token exchange failed' } });
    }
    const accessToken = tokenData.access_token;
    const idToken = tokenData.id_token;
    let email, name, googleSub;
    // Prefer id_token (no extra round-trip) — verify loosely by decoding
    if (idToken) {
      try {
        const payload = JSON.parse(Buffer.from(idToken.split('.')[1], 'base64url').toString());
        email = payload.email;
        name = payload.name || payload.given_name || email?.split('@')[0];
        googleSub = payload.sub;
      } catch (_) {}
    }
    if (!email && accessToken) {
      const userRes = await fetch('https://www.googleapis.com/oauth2/v2/userinfo', {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      const userInfo = await userRes.json();
      if (!userRes.ok) return res.status(401).json({ error: { code: 'UNAUTHORIZED', message: userInfo.error || 'Failed to fetch Google userinfo' } });
      email = userInfo.email;
      name = userInfo.name || userInfo.given_name || email?.split('@')[0];
      googleSub = userInfo.id;
    }
    if (!email) return res.status(401).json({ error: { code: 'UNAUTHORIZED', message: 'Google did not return email' } });
    const normalizedEmail = String(email).toLowerCase().trim();
    const displayName = String(name || normalizedEmail.split('@')[0]).slice(0, 100);

    // Reuse same user find-or-create + ban + admin bootstrap logic as mockLogin
    let userRes = await pool.query(`SELECT u.*, r.name as role_name, r.max_groups FROM users u JOIN roles r ON u.role_id=r.id WHERE email=$1`, [normalizedEmail]);
    if (userRes.rows.length && userRes.rows[0].is_banned) {
      // Redirect to frontend with error instead of JSON — user is in browser
      return res.redirect(`${env.frontendUrl}?error=${encodeURIComponent('Account is banned')}`);
    }
    let user;
    if (userRes.rows.length === 0) {
      const roleRes = await pool.query(`SELECT id FROM roles WHERE name='Free'`);
      const freeRoleId = roleRes.rows[0].id;
      let roleId = freeRoleId;
      if (env.adminEmail && normalizedEmail === env.adminEmail.toLowerCase()) {
        const adminRole = await pool.query(`SELECT id FROM roles WHERE name='Admin'`);
        if (adminRole.rows.length) roleId = adminRole.rows[0].id;
      }
      const insert = await pool.query(
        `INSERT INTO users (email, name, role_id, google_sub) VALUES ($1,$2,$3,$4) RETURNING *`,
        [normalizedEmail, displayName, roleId, googleSub || `google_${normalizedEmail}`]
      );
      user = insert.rows[0];
      const roleDetail = await pool.query(`SELECT name as role_name FROM roles WHERE id=$1`, [roleId]);
      user.role_name = roleDetail.rows[0].role_name;
    } else {
      user = userRes.rows[0];
      // Update google_sub if missing
      if (!user.google_sub && googleSub) {
        await pool.query(`UPDATE users SET google_sub=$1 WHERE id=$2`, [googleSub, user.id]);
      }
      // Update name if changed (optional)
      if (displayName && displayName !== user.name) {
        await pool.query(`UPDATE users SET name=$1 WHERE id=$2`, [displayName, user.id]);
        user.name = displayName;
      }
      if (env.adminEmail && normalizedEmail === env.adminEmail.toLowerCase() && user.role_name !== 'Admin') {
        const adminRole = await pool.query(`SELECT id FROM roles WHERE name='Admin'`);
        if (adminRole.rows.length) {
          await pool.query(`UPDATE users SET role_id=$1 WHERE id=$2`, [adminRole.rows[0].id, user.id]);
          user.role_name = 'Admin';
          user.role_id = adminRole.rows[0].id;
        }
      }
    }

    const payload = { id: user.id, email: user.email, name: user.name, role: user.role_name, roleId: user.role_id };
    const token = jwt.sign(payload, env.jwtSecret, { expiresIn: env.jwtExpiresIn });

    // Redirect back to frontend with token in query — frontend will pick it up and store in localStorage
    const redirectUrl = new URL(env.frontendUrl);
    redirectUrl.searchParams.set('token', token);
    res.redirect(redirectUrl.toString());
  } catch (e) {
    next(e);
  }
}

export async function me(req, res, next) {
  try {
    const userRes = await pool.query(
      `SELECT u.id, u.email, u.name, r.name as role FROM users u JOIN roles r ON u.role_id=r.id WHERE u.id=$1`,
      [req.user.id]
    );
    if (!userRes.rows.length) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'User not found' } });
    const settingsRes = await pool.query(`SELECT first_day FROM user_settings WHERE user_id=$1`, [req.user.id]);
    const firstDay = settingsRes.rows[0]?.first_day ?? 1;
    res.json({ user: userRes.rows[0], firstDay });
  } catch (e) {
    next(e);
  }
}

export const updateSettingsSchema = z.object({
  first_day: z.number().int().min(0).max(1),
});

export async function updateSettings(req, res, next) {
  try {
    const { first_day } = req.body;
    await pool.query(
      `INSERT INTO user_settings (user_id, first_day) VALUES ($1,$2) ON CONFLICT (user_id) DO UPDATE SET first_day=EXCLUDED.first_day`,
      [req.user.id, first_day]
    );
    res.json({ first_day });
  } catch (e) {
    next(e);
  }
}
