import { jest } from '@jest/globals';
import jwt from 'jsonwebtoken';

// Mock DB before importing app modules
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

const { mockLogin, mockLoginSchema } = await import('../src/controllers/auth.js');
const { createGroup, joinGroup, listMyGroups, leaveGroup } = await import('../src/controllers/groups.js');
const { patchSchedule, getWeekSchedules } = await import('../src/controllers/schedules.js');
const { enforceGroupLimit } = await import('../src/middleware/tierLimit.js');
const { authMiddleware } = await import('../src/middleware/auth.js');
const { generateJoinCode } = await import('../src/utils/code.js');
const { getWeekStart } = await import('../src/utils/week.js');

function mockRes() {
  const res = {};
  res.statusCode = 200;
  res.body = null;
  res.status = (code) => { res.statusCode = code; return res; };
  res.json = (obj) => { res.body = obj; return res; };
  return res;
}
function mockNext(err) { if (err) throw err; }

async function login(email, name) {
  const req = { body: { email, name } };
  const res = mockRes();
  await mockLogin(req, res, mockNext);
  // decode token to get payload
  const token = res.body.token;
  const payload = jwt.verify(token, 'test-secret-32-chars-long-please');
  return { token, payload, user: res.body.user };
}

beforeEach(() => { mockPool.reset(); });

describe('Week util', () => {
  test('getWeekStart Monday vs Sunday', () => {
    expect(getWeekStart('2026-08-05', 1)).toBe('2026-08-03');
    expect(getWeekStart('2026-08-05', 0)).toBe('2026-08-02');
    expect(getWeekStart('2026-08-03', 1)).toBe('2026-08-03');
    expect(getWeekStart('2026-08-02', 1)).toBe('2026-07-27');
    expect(getWeekStart('2026-08-02', 0)).toBe('2026-08-02');
  });
});

describe('Code generation', () => {
  test('6-char uppercase alphanumeric', () => {
    for (let i = 0; i < 20; i++) {
      const c = generateJoinCode();
      expect(c).toMatch(/^[A-Z0-9]{6}$/);
    }
  });
});

describe('Auth validation', () => {
  test('mockLoginSchema rejects bad email', () => {
    expect(() => mockLoginSchema.parse({ email: 'bad', name: 'x' })).toThrow();
  });
  test('mockLogin creates user and JWT, admin bootstrap', async () => {
    const { payload } = await login('alice@example.com', 'Alice');
    expect(payload.email).toBe('alice@example.com');
    const { payload: adminPayload } = await login('admin@example.com', 'Admin');
    expect(adminPayload.role).toBe('Admin');
  });
  test('authMiddleware rejects missing/invalid token', () => {
    const req = { headers: {} };
    const res = mockRes();
    let nextCalled = false;
    authMiddleware(req, res, () => { nextCalled = true; });
    expect(res.statusCode).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
    expect(nextCalled).toBe(false);
  });
  test('authMiddleware accepts valid token', async () => {
    const { token, payload } = await login('bob@example.com', 'Bob');
    const req = { headers: { authorization: `Bearer ${token}` } };
    const res = mockRes();
    let nextCalled = false;
    await authMiddleware(req, res, () => { nextCalled = true; });
    expect(nextCalled).toBe(true);
    expect(req.user.id).toBe(payload.id);
  });
  test('authMiddleware blocks banned user even with valid token', async () => {
    const { token, payload } = await login('banned@example.com', 'Banned');
    // ban via DB directly
    const state = mockPool._getState();
    state.users.find((u) => u.id === payload.id).is_banned = true;
    const req = { headers: { authorization: `Bearer ${token}` } };
    const res = mockRes();
    let nextCalled = false;
    await authMiddleware(req, res, () => { nextCalled = true; });
    expect(nextCalled).toBe(false);
    expect(res.statusCode).toBe(403);
    expect(res.body.error.code).toBe('BANNED');
  });
});

describe('Tier enforcement', () => {
  test('Free limit 2 enforced before create/join, leave frees slot', async () => {
    const { payload } = await login('alice@example.com', 'Alice');
    const req = { user: payload };
    const res = mockRes();
    // create 2 groups
    for (let i = 0; i < 2; i++) {
      const cr = mockRes();
      await createGroup({ user: payload, body: { name: `G${i}` } }, cr, mockNext);
      expect(cr.statusCode).toBe(201);
    }
    // 3rd should be blocked by middleware
    const tierRes = mockRes();
    let tierNext = false;
    await enforceGroupLimit(req, tierRes, () => { tierNext = true; });
    expect(tierRes.statusCode).toBe(403);
    expect(tierRes.body.error.code).toBe('TIER_LIMIT');
    expect(tierNext).toBe(false);

    // leave one group frees slot
    const listRes = mockRes();
    await listMyGroups({ user: payload }, listRes, mockNext);
    const gid = listRes.body[0].id;
    const leaveRes = mockRes();
    await leaveGroup({ user: payload, params: { id: String(gid) } }, leaveRes, mockNext);
    expect(leaveRes.body.message).toBe('Left group');

    // now tier check should pass
    const tierRes2 = mockRes();
    let tierNext2 = false;
    await enforceGroupLimit(req, tierRes2, () => { tierNext2 = true; });
    expect(tierNext2).toBe(true);
  });

  test('Premium can create 10, 11th blocked', async () => {
    const { payload } = await login('premium@example.com', 'Prem');
    // promote to Premium via mock state
    const state = mockPool._getState();
    const u = state.users.find((x) => x.email === 'premium@example.com');
    u.role_id = 2; // Premium
    for (let i = 0; i < 10; i++) {
      const cr = mockRes();
      await createGroup({ user: payload, body: { name: `P${i}` } }, cr, mockNext);
      expect(cr.statusCode).toBe(201);
    }
    const tierRes = mockRes();
    let next = false;
    await enforceGroupLimit({ user: payload }, tierRes, () => { next = true; });
    expect(tierRes.statusCode).toBe(403);
    expect(next).toBe(false);
  });

  test('Admin unlimited', async () => {
    const { payload } = await login('admin@example.com', 'Admin');
    for (let i = 0; i < 5; i++) {
      const cr = mockRes();
      await createGroup({ user: payload, body: { name: `A${i}` } }, cr, mockNext);
      expect(cr.statusCode).toBe(201);
    }
    const tierRes = mockRes();
    let next = false;
    await enforceGroupLimit({ user: payload }, tierRes, () => { next = true; });
    expect(next).toBe(true);
  });
});

describe('Groups join AND validation', () => {
  test('join requires matching name+code, idempotent, 404 on bad code', async () => {
    const { payload: alice } = await login('alice@example.com', 'Alice');
    const { payload: bob } = await login('bob@example.com', 'Bob');
    const cr = mockRes();
    await createGroup({ user: alice, body: { name: 'Tan Family' } }, cr, mockNext);
    const code = cr.body.join_code;

    // correct join
    const jr = mockRes();
    await joinGroup({ user: bob, body: { name: 'Tan Family', code } }, jr, mockNext);
    expect(jr.body.join_code).toBe(code);

    // wrong name -> 400
    const bad = mockRes();
    await joinGroup({ user: bob, body: { name: 'Wrong', code } }, bad, mockNext);
    expect(bad.statusCode).toBe(400);
    expect(bad.body.error.code).toBe('CODE_MISMATCH');

    // bad code -> 404
    const notFound = mockRes();
    await joinGroup({ user: bob, body: { name: 'Tan Family', code: 'ZZZZZZ' } }, notFound, mockNext);
    expect(notFound.statusCode).toBe(404);

    // idempotent re-join
    const re = mockRes();
    await joinGroup({ user: bob, body: { name: 'Tan Family', code } }, re, mockNext);
    expect(re.statusCode).toBe(200);
    expect(re.body.message).toBe('Already a member');
  });
});

describe('Schedules three-state', () => {
  test('PATCH null->in->out->null and GET week aggregates', async () => {
    const { payload } = await login('alice@example.com', 'Alice');
    const cr = mockRes();
    await createGroup({ user: payload, body: { name: 'Fam' } }, cr, mockNext);
    const gid = cr.body.id;
    const date = '2026-08-05';

    // in
    let pr = mockRes();
    await patchSchedule({ user: payload, params: { id: String(gid) }, body: { date, meal: 'breakfast', status: 'in' } }, pr, mockNext);
    expect(pr.body.status).toBe('in');

    let gr = mockRes();
    await getWeekSchedules({ user: payload, params: { id: String(gid) }, query: { weekStart: '2026-08-03' } }, gr, mockNext);
    expect(gr.body.data[date].breakfast).toHaveLength(1);
    expect(gr.body.data[date].breakfast[0].status).toBe('in');

    // out
    pr = mockRes();
    await patchSchedule({ user: payload, params: { id: String(gid) }, body: { date, meal: 'breakfast', status: 'out' } }, pr, mockNext);
    expect(pr.body.status).toBe('out');
    gr = mockRes();
    await getWeekSchedules({ user: payload, params: { id: String(gid) }, query: { weekStart: '2026-08-03' } }, gr, mockNext);
    expect(gr.body.data[date].breakfast[0].status).toBe('out');

    // null deletes
    pr = mockRes();
    await patchSchedule({ user: payload, params: { id: String(gid) }, body: { date, meal: 'breakfast', status: null } }, pr, mockNext);
    expect(pr.body.status).toBe(null);
    gr = mockRes();
    await getWeekSchedules({ user: payload, params: { id: String(gid) }, query: { weekStart: '2026-08-03' } }, gr, mockNext);
    expect(gr.body.data[date].breakfast).toHaveLength(0);
  });

  test('non-member cannot fetch/patch schedules', async () => {
    const { payload: alice } = await login('alice@example.com', 'Alice');
    const { payload: bob } = await login('bob@example.com', 'Bob');
    const cr = mockRes();
    await createGroup({ user: alice, body: { name: 'Fam' } }, cr, mockNext);
    const gid = cr.body.id;

    const gr = mockRes();
    await getWeekSchedules({ user: bob, params: { id: String(gid) }, query: { weekStart: '2026-08-03' } }, gr, mockNext);
    expect(gr.statusCode).toBe(403);

    const pr = mockRes();
    await patchSchedule({ user: bob, params: { id: String(gid) }, body: { date: '2026-08-05', meal: 'lunch', status: 'in' } }, pr, mockNext);
    expect(pr.statusCode).toBe(403);
  });
});
