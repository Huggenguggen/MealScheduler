import { pool } from '../config/db.js';

export async function enforceGroupLimit(req, res, next) {
  const userId = req.user.id;
  try {
    const roleRes = await pool.query(
      `SELECT r.max_groups, r.name as role_name FROM users u JOIN roles r ON u.role_id = r.id WHERE u.id = $1`,
      [userId]
    );
    if (roleRes.rows.length === 0) {
      return res.status(500).json({ error: { code: 'ROLE_MISSING', message: 'User role not found' } });
    }
    const { max_groups } = roleRes.rows[0];
    if (max_groups === null) return next(); // unlimited

    const countRes = await pool.query(`SELECT COUNT(*)::int as count FROM group_members WHERE user_id = $1`, [userId]);
    const count = countRes.rows[0].count;
    if (count >= max_groups) {
      return res.status(403).json({
        error: {
          code: 'TIER_LIMIT',
          message: `Free tier limit (${max_groups} groups) — leave a group or upgrade`,
        },
      });
    }
    next();
  } catch (e) {
    next(e);
  }
}
