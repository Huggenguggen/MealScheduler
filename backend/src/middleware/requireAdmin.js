import { pool } from '../config/db.js';

export async function requireAdmin(req, res, next) {
  try {
    // Prefer DB as source of truth (handles role changes after JWT issued)
    const userId = req.user?.id;
    if (!userId) return res.status(401).json({ error: { code: 'UNAUTHORIZED', message: 'Missing user' } });

    // If JWT already says Admin and we want fast path, still verify DB not banned/demoted
    const result = await pool.query(
      `SELECT u.is_banned, r.name as role FROM users u JOIN roles r ON u.role_id = r.id WHERE u.id = $1`,
      [userId]
    );
    if (!result.rows.length) {
      return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'User not found' } });
    }
    const { is_banned, role } = result.rows[0];
    if (is_banned) {
      return res.status(403).json({ error: { code: 'BANNED', message: 'Account is banned' } });
    }
    if (role !== 'Admin') {
      return res.status(403).json({ error: { code: 'FORBIDDEN', message: 'Admin access required' } });
    }
    // refresh req.user.role in case it changed since token issue
    req.user.role = role;
    next();
  } catch (e) {
    next(e);
  }
}
