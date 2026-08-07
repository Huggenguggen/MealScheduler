import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { pool } from '../config/db.js';

export async function authMiddleware(req, res, next) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    return res.status(401).json({ error: { code: 'UNAUTHORIZED', message: 'Missing token' } });
  }
  const token = header.slice(7);
  try {
    const payload = jwt.verify(token, env.jwtSecret);
    // Enforce ban even if token still valid - query DB for is_banned
    // Fail open if DB error to avoid breaking all auth, but block if banned
    try {
      const r = await pool.query(`SELECT is_banned FROM users WHERE id=$1`, [payload.id]);
      if (r.rows.length && r.rows[0].is_banned) {
        return res.status(403).json({ error: { code: 'BANNED', message: 'Account is banned' } });
      }
    } catch (_) {
      // ignore DB check failure, fall back to JWT
    }
    req.user = payload; // { id, email, role, roleId }
    next();
  } catch (e) {
    return res.status(401).json({ error: { code: 'UNAUTHORIZED', message: 'Invalid or expired token' } });
  }
}
