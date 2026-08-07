import { jest } from '@jest/globals';
import pg from 'pg';

const mock = await import('./helpers.js');
const mockPool = mock.createMockPool();

jest.unstable_mockModule('../src/config/db.js', () => ({
  pool: { query: mockPool.query },
  query: mockPool.query,
}));

jest.unstable_mockModule('../src/config/env.js', () => ({
  env: {
    port: 4000,
    databaseUrl: 'mock',
    jwtSecret: 'test-secret-32-chars-long-please',
    jwtExpiresIn: '7d',
    adminEmail: 'admin@example.com',
    geoBlockEnabled: false,
    googleClientId: '',
    googleClientSecret: '',
    frontendUrl: 'http://localhost:5173',
    nodeEnv: 'test',
  },
}));

const { mockLogin } = await import('../src/controllers/auth.js');
const { createGroup } = await import('../src/controllers/groups.js');
const { getWeekSchedules, patchSchedule } = await import('../src/controllers/schedules.js');

function mockRes() {
  const res = {};
  res.statusCode = 200;
  res.body = null;
  res.status = (code) => { res.statusCode = code; return res; };
  res.json = (obj) => { res.body = obj; return res; };
  return res;
}
function mockNext(err) { if (err) throw err; }

beforeEach(() => { mockPool.reset(); });

describe('Schedule timezone bug - Friday lunch off-by-one', () => {
  test('pg DATE parsed as local-midnight Date must not shift via toISOString', async () => {
    const p1082 = pg.types.getTypeParser(1082, 'text');
    // This reproduces production behaviour in Asia/Singapore:
    // '2026-08-07' (Friday) parsed as Date -> local midnight SGT = 2026-08-06T16:00:00Z
    const friday = '2026-08-07';
    const thursday = '2026-08-06';
    const pgFridayDate = p1082(friday);
    // Sanity: before fix, toISOString would give thursday
    expect(pgFridayDate instanceof Date).toBe(true);
    // If host is SGT, toISOString shifts back one day. If host is UTC, it does not shift,
    // but toISODate must still equal the original string in either TZ.
    const { toISODate } = await import('../src/utils/week.js');
    expect(toISODate(pgFridayDate)).toBe(friday);

    // Create user + group via normal flow (stores date as string)
    const loginReq = { body: { email: 'tz@example.com', name: 'TZ' } };
    const loginRes = mockRes();
    await mockLogin(loginReq, loginRes, mockNext);
    const { default: jwt } = await import('jsonwebtoken');
    const payload = jwt.verify(loginRes.body.token, 'test-secret-32-chars-long-please');

    const cr = mockRes();
    await createGroup({ user: payload, body: { name: 'Fam' } }, cr, mockNext);
    const gid = cr.body.id;

    // Store avail via patchSchedule as the app does (string date)
    const pr = mockRes();
    await patchSchedule({ user: payload, params: { id: String(gid) }, body: { date: friday, meal: 'lunch', status: 'in' } }, pr, mockNext);
    expect(pr.body.status).toBe('in');

    // Now override pool.query to simulate PG returning a Date object (real DB does this)
    const origQuery = mockPool.query;
    mockPool.query = async (text, params) => {
      if (text.includes('SELECT user_id, date, meal_type, status FROM availabilities')) {
        return { rows: [{ user_id: payload.id, date: pgFridayDate, meal_type: 'lunch', status: 'in' }] };
      }
      return origQuery(text, params);
    };

    const gr = mockRes();
    await getWeekSchedules({ user: payload, params: { id: String(gid) }, query: { weekStart: '2026-08-03' } }, gr, mockNext);
    // Friday must have 1 entry, Thursday must be empty. Buggy toISOString would put it on Thursday.
    expect(gr.body.data[friday].lunch).toHaveLength(1);
    expect(gr.body.data[friday].lunch[0].status).toBe('in');
    expect(gr.body.data[thursday].lunch).toHaveLength(0);

    // Also verify string-path still works
    mockPool.query = async (text, params) => {
      if (text.includes('SELECT user_id, date, meal_type, status FROM availabilities')) {
        return { rows: [{ user_id: payload.id, date: friday, meal_type: 'lunch', status: 'in' }] };
      }
      return origQuery(text, params);
    };
    const gr2 = mockRes();
    await getWeekSchedules({ user: payload, params: { id: String(gid) }, query: { weekStart: '2026-08-03' } }, gr2, mockNext);
    expect(gr2.body.data[friday].lunch).toHaveLength(1);

    mockPool.query = origQuery;
  });

  test('multiple dates across week do not shift via toISODate unit', async () => {
    const p1082 = pg.types.getTypeParser(1082, 'text');
    const { addDays, toISODate } = await import('../src/utils/week.js');
    const weekStart = '2026-08-03'; // Mon
    const friday = addDays(weekStart, 4); // 2026-08-07
    const saturday = addDays(weekStart, 5);
    const sunday = addDays(weekStart, 6);
    // Simulate PG returning Date at local midnight for each day
    expect(toISODate(p1082(friday))).toBe(friday);
    expect(toISODate(p1082(saturday))).toBe(saturday);
    expect(toISODate(p1082(sunday))).toBe(sunday);
    // Before fix, toISOString would shift all by -1 in SGT
    if (new Date().getTimezoneOffset() === -480) {
      expect(p1082(friday).toISOString().slice(0, 10)).not.toBe(friday);
      expect(p1082(saturday).toISOString().slice(0, 10)).not.toBe(saturday);
    }
    // Also verify addDays round-trips across DST-free week
    const map = {};
    for (let i = 0; i < 7; i++) map[addDays(weekStart, i)] = { dinner: [], breakfast: [], lunch: [] };
    const rows = [
      { date: p1082(friday), meal_type: 'dinner', status: 'out' },
      { date: p1082(saturday), meal_type: 'breakfast', status: 'in' },
      { date: p1082(sunday), meal_type: 'lunch', status: 'in' },
    ];
    for (const r of rows) {
      const iso = r.date instanceof Date ? toISODate(r.date) : r.date;
      map[iso][r.meal_type].push(r);
    }
    expect(map[friday].dinner[0].status).toBe('out');
    expect(map[saturday].breakfast[0].status).toBe('in');
    expect(map[sunday].lunch[0].status).toBe('in');
  });
});
