import { z } from 'zod';
import { pool } from '../config/db.js';

export const updateRoleSchema = z.object({
  role: z.enum(['Free', 'Premium', 'Admin']),
});

export const banSchema = z.object({
  banned: z.boolean(),
});

export async function listUsers(req, res, next) {
  try {
    const { search, role, banned } = req.query;
    // Build filtered query - keep it parameterized and lightweight
    let whereClauses = [];
    const params = [];
    let idx = 1;

    if (search) {
      whereClauses.push(`(u.email ILIKE $${idx} OR u.name ILIKE $${idx})`);
      params.push(`%${search}%`);
      idx++;
    }
    if (role) {
      whereClauses.push(`r.name = $${idx}`);
      params.push(role);
      idx++;
    }
    if (banned !== undefined && banned !== '') {
      const wantBanned = banned === 'true' || banned === '1';
      whereClauses.push(`u.is_banned = $${idx}`);
      params.push(wantBanned);
      idx++;
    }

    const where = whereClauses.length ? `WHERE ${whereClauses.join(' AND ')}` : '';

    const result = await pool.query(
      `SELECT u.id, u.email, u.name, u.is_banned, u.created_at, u.role_id, r.name as role, r.max_groups,
              (SELECT COUNT(*)::int FROM group_members gm WHERE gm.user_id = u.id) as group_count
       FROM users u JOIN roles r ON u.role_id = r.id
       ${where}
       ORDER BY u.id ASC
       LIMIT 200`,
      params
    );
    res.json(result.rows);
  } catch (e) {
    next(e);
  }
}

export async function getUser(req, res, next) {
  try {
    const id = parseInt(req.params.id, 10);
    if (Number.isNaN(id)) return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Invalid user id' } });

    const userRes = await pool.query(
      `SELECT u.id, u.email, u.name, u.is_banned, u.created_at, u.role_id, r.name as role, r.max_groups
       FROM users u JOIN roles r ON u.role_id = r.id WHERE u.id = $1`,
      [id]
    );
    if (!userRes.rows.length) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'User not found' } });

    const groupsRes = await pool.query(
      `SELECT g.id, g.name, g.join_code, g.owner_id,
              (SELECT COUNT(*)::int FROM group_members gm2 WHERE gm2.group_id = g.id) as member_count
       FROM groups g JOIN group_members gm ON gm.group_id = g.id
       WHERE gm.user_id = $1 ORDER BY g.id`,
      [id]
    );

    res.json({ user: userRes.rows[0], groups: groupsRes.rows });
  } catch (e) {
    next(e);
  }
}

export async function updateUserRole(req, res, next) {
  try {
    const id = parseInt(req.params.id, 10);
    if (Number.isNaN(id)) return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Invalid user id' } });
    const { role } = req.body;

    // Prevent self-role change to avoid accidental lockout - admin can still change others
    if (id === req.user.id && role !== 'Admin') {
      return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Cannot change your own role away from Admin' } });
    }

    const userCheck = await pool.query(`SELECT id FROM users WHERE id=$1`, [id]);
    if (!userCheck.rows.length) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'User not found' } });

    const roleRes = await pool.query(`SELECT id FROM roles WHERE name=$1`, [role]);
    if (!roleRes.rows.length) return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Invalid role' } });

    await pool.query(`UPDATE users SET role_id=$1 WHERE id=$2`, [roleRes.rows[0].id, id]);

    const updated = await pool.query(
      `SELECT u.id, u.email, u.name, u.is_banned, r.name as role FROM users u JOIN roles r ON u.role_id=r.id WHERE u.id=$1`,
      [id]
    );
    res.json(updated.rows[0]);
  } catch (e) {
    next(e);
  }
}

export async function setBanStatus(req, res, next) {
  try {
    const id = parseInt(req.params.id, 10);
    if (Number.isNaN(id)) return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Invalid user id' } });
    const { banned } = req.body;

    if (id === req.user.id) {
      return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Cannot ban yourself' } });
    }

    const userCheck = await pool.query(`SELECT id, is_banned FROM users WHERE id=$1`, [id]);
    if (!userCheck.rows.length) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'User not found' } });

    await pool.query(`UPDATE users SET is_banned=$1 WHERE id=$2`, [banned, id]);

    const updated = await pool.query(
      `SELECT u.id, u.email, u.name, u.is_banned, r.name as role FROM users u JOIN roles r ON u.role_id=r.id WHERE u.id=$1`,
      [id]
    );
    res.json(updated.rows[0]);
  } catch (e) {
    next(e);
  }
}

export async function listRoles(req, res, next) {
  try {
    const result = await pool.query(`SELECT id, name, max_groups FROM roles ORDER BY id`);
    res.json(result.rows);
  } catch (e) {
    next(e);
  }
}
