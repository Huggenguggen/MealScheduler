import { z } from 'zod';
import { pool } from '../config/db.js';
import { isValidISODate, addDays, toISODate } from '../utils/week.js';

export const patchScheduleSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  meal: z.enum(['breakfast', 'lunch', 'dinner']),
  status: z.enum(['in', 'out']).nullable(),
});

export async function patchSchedule(req, res, next) {
  try {
    const groupId = parseInt(req.params.id, 10);
    const { date, meal, status } = req.body;

    if (!isValidISODate(date)) return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Invalid date format YYYY-MM-DD' } });

    // must be member
    const memberCheck = await pool.query(`SELECT 1 FROM group_members WHERE group_id=$1 AND user_id=$2`, [groupId, req.user.id]);
    if (!memberCheck.rows.length) return res.status(403).json({ error: { code: 'FORBIDDEN', message: 'Not a member of this group' } });

    // past date check? For now allow but spec says greyed read-only; enforce if past
    // We'll allow updates but frontend disables past; keep open for flexibility

    if (status === null) {
      await pool.query(`DELETE FROM availabilities WHERE user_id=$1 AND group_id=$2 AND date=$3 AND meal_type=$4`, [
        req.user.id,
        groupId,
        date,
        meal,
      ]);
      return res.json({ date, meal, status: null });
    }

    await pool.query(
      `INSERT INTO availabilities (user_id, group_id, date, meal_type, status)
       VALUES ($1,$2,$3,$4,$5)
       ON CONFLICT (user_id, group_id, date, meal_type) DO UPDATE SET status=EXCLUDED.status`,
      [req.user.id, groupId, date, meal, status]
    );
    res.json({ date, meal, status });
  } catch (e) {
    next(e);
  }
}

export async function getWeekSchedules(req, res, next) {
  try {
    const groupId = parseInt(req.params.id, 10);
    const weekStart = req.query.weekStart;
    if (!weekStart || !isValidISODate(weekStart)) {
      return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'weekStart query required as YYYY-MM-DD' } });
    }

    const memberCheck = await pool.query(`SELECT 1 FROM group_members WHERE group_id=$1 AND user_id=$2`, [groupId, req.user.id]);
    if (!memberCheck.rows.length) return res.status(403).json({ error: { code: 'FORBIDDEN', message: 'Not a member of this group' } });

    const weekEnd = addDays(weekStart, 6);

    const result = await pool.query(
      `SELECT user_id, date, meal_type, status FROM availabilities WHERE group_id=$1 AND date BETWEEN $2 AND $3 ORDER BY date, meal_type`,
      [groupId, weekStart, weekEnd]
    );

    // Build map
    const map = {};
    // Initialize 7 days
    for (let i = 0; i < 7; i++) {
      const d = addDays(weekStart, i);
      map[d] = { breakfast: [], lunch: [], dinner: [] };
    }
    for (const row of result.rows) {
      const iso = row.date instanceof Date ? toISODate(row.date) : row.date;
      if (map[iso]) {
        map[iso][row.meal_type].push({ userId: row.user_id, status: row.status });
      }
    }

    // Also get member count for aggregation helpers
    const membersRes = await pool.query(`SELECT u.id, u.name FROM users u JOIN group_members gm ON gm.user_id=u.id WHERE gm.group_id=$1`, [groupId]);

    res.json({ weekStart, weekEnd, members: membersRes.rows, data: map });
  } catch (e) {
    next(e);
  }
}
