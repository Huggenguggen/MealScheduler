import { z } from 'zod';
import { pool } from '../config/db.js';
import { generateJoinCode } from '../utils/code.js';

export const createGroupSchema = z.object({
  name: z.string().min(3).max(50).trim(),
});

export const joinGroupSchema = z.object({
  name: z.string().min(1).max(50).trim(),
  code: z.string().min(6).max(10).trim(),
});

export async function createGroup(req, res, next) {
  try {
    const { name } = req.body;
    let code;
    let attempts = 0;
    let group;
    while (attempts < 5) {
      code = generateJoinCode(6);
      try {
        const result = await pool.query(
          `INSERT INTO groups (name, join_code, owner_id) VALUES ($1,$2,$3) RETURNING *`,
          [name, code, req.user.id]
        );
        group = result.rows[0];
        break;
      } catch (e) {
        if (e.code === '23505' && e.constraint?.includes('join_code')) {
          attempts++;
          continue;
        }
        throw e;
      }
    }
    if (!group) return res.status(500).json({ error: { code: 'CODE_GEN_FAILED', message: 'Failed to generate unique code' } });

    await pool.query(`INSERT INTO group_members (group_id, user_id) VALUES ($1,$2) ON CONFLICT DO NOTHING`, [group.id, req.user.id]);

    res.status(201).json({ id: group.id, name: group.name, join_code: group.join_code, owner_id: group.owner_id });
  } catch (e) {
    next(e);
  }
}

export async function joinGroup(req, res, next) {
  try {
    const { name, code } = req.body;
    const normalizedCode = code.toUpperCase().trim();
    const normalizedName = name.trim();

    const groupRes = await pool.query(`SELECT * FROM groups WHERE join_code=$1`, [normalizedCode]);
    if (!groupRes.rows.length) {
      return res.status(404).json({ error: { code: 'GROUP_NOT_FOUND', message: 'Group not found' } });
    }
    const group = groupRes.rows[0];
    if (group.name !== normalizedName) {
      return res.status(400).json({ error: { code: 'CODE_MISMATCH', message: "Code doesn't match group name" } });
    }

    // check if already member -> idempotent success
    const memberCheck = await pool.query(`SELECT 1 FROM group_members WHERE group_id=$1 AND user_id=$2`, [group.id, req.user.id]);
    if (memberCheck.rows.length) {
      return res.json({ id: group.id, name: group.name, join_code: group.join_code, message: 'Already a member' });
    }

    await pool.query(`INSERT INTO group_members (group_id, user_id) VALUES ($1,$2)`, [group.id, req.user.id]);
    res.json({ id: group.id, name: group.name, join_code: group.join_code });
  } catch (e) {
    next(e);
  }
}

export async function listMyGroups(req, res, next) {
  try {
    const result = await pool.query(
      `SELECT g.id, g.name, g.join_code, g.owner_id, g.created_at,
              (SELECT COUNT(*)::int FROM group_members gm WHERE gm.group_id=g.id) as member_count
       FROM groups g
       JOIN group_members gm ON gm.group_id=g.id AND gm.user_id=$1
       ORDER BY g.created_at DESC`,
      [req.user.id]
    );
    res.json(result.rows);
  } catch (e) {
    next(e);
  }
}

export async function leaveGroup(req, res, next) {
  try {
    const groupId = parseInt(req.params.id, 10);
    const del = await pool.query(`DELETE FROM group_members WHERE group_id=$1 AND user_id=$2 RETURNING *`, [groupId, req.user.id]);
    if (!del.rows.length) return res.status(404).json({ error: { code: 'NOT_MEMBER', message: 'Not a member of this group' } });
    // Optionally delete availabilities for this user+group
    await pool.query(`DELETE FROM availabilities WHERE group_id=$1 AND user_id=$2`, [groupId, req.user.id]);
    res.json({ message: 'Left group' });
  } catch (e) {
    next(e);
  }
}

export async function getGroup(req, res, next) {
  try {
    const groupId = parseInt(req.params.id, 10);
    const memberCheck = await pool.query(`SELECT 1 FROM group_members WHERE group_id=$1 AND user_id=$2`, [groupId, req.user.id]);
    if (!memberCheck.rows.length) return res.status(403).json({ error: { code: 'FORBIDDEN', message: 'Not a member of this group' } });
    const groupRes = await pool.query(
      `SELECT g.*, (SELECT COUNT(*)::int FROM group_members WHERE group_id=g.id) as member_count FROM groups g WHERE id=$1`,
      [groupId]
    );
    if (!groupRes.rows.length) return res.status(404).json({ error: { code: 'GROUP_NOT_FOUND', message: 'Group not found' } });
    const members = await pool.query(
      `SELECT u.id, u.name, u.email FROM users u JOIN group_members gm ON gm.user_id=u.id WHERE gm.group_id=$1`,
      [groupId]
    );
    res.json({ ...groupRes.rows[0], members: members.rows });
  } catch (e) {
    next(e);
  }
}
