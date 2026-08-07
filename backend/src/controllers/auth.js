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
