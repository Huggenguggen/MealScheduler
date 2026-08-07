import { jest } from '@jest/globals';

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
const { listUsers, getUser, updateUserRole, setBanStatus, listRoles } = await import('../src/controllers/admin.js');
const { requireAdmin } = await import('../src/middleware/requireAdmin.js');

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
  const token = res.body.token;
  const payload = res.body.user;
  return { token, payload };
}

beforeEach(() => { mockPool.reset(); });

describe('Admin user management', () => {
  test('non-admin cannot access admin routes (requireAdmin 403)', async () => {
    const { payload } = await login('alice@example.com', 'Alice');
    const req = { user: payload };
    const res = mockRes();
    let nextCalled = false;
    await requireAdmin(req, res, () => { nextCalled = true; });
    expect(nextCalled).toBe(false);
    expect(res.statusCode).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
  });

  test('admin can list users and roles', async () => {
    const { payload: admin } = await login('admin@example.com', 'Admin');
    await login('bob@example.com', 'Bob');
    await login('carol@example.com', 'Carol');

    const req = { user: admin, query: {} };
    const res = mockRes();
    await listUsers(req, res, mockNext);
    expect(res.body.length).toBe(3);
    const emails = res.body.map((u) => u.email);
    expect(emails).toContain('admin@example.com');

    const roleRes = mockRes();
    await listRoles({ user: admin }, roleRes, mockNext);
    expect(roleRes.body.map((r) => r.name)).toEqual(expect.arrayContaining(['Free', 'Premium', 'Admin']));
  });

  test('admin can upgrade tier and grant admin', async () => {
    const { payload: admin } = await login('admin@example.com', 'Admin');
    const { payload: bob } = await login('bob@example.com', 'Bob');

    // upgrade Bob to Premium
    let req = { user: admin, params: { id: String(bob.id) }, body: { role: 'Premium' } };
    let res = mockRes();
    await updateUserRole(req, res, mockNext);
    expect(res.body.role).toBe('Premium');

    // grant admin
    req = { user: admin, params: { id: String(bob.id) }, body: { role: 'Admin' } };
    res = mockRes();
    await updateUserRole(req, res, mockNext);
    expect(res.body.role).toBe('Admin');

    // downgrade back to Free
    req = { user: admin, params: { id: String(bob.id) }, body: { role: 'Free' } };
    res = mockRes();
    await updateUserRole(req, res, mockNext);
    expect(res.body.role).toBe('Free');

    // verify via getUser
    const getRes = mockRes();
    await getUser({ user: admin, params: { id: String(bob.id) } }, getRes, mockNext);
    expect(getRes.body.user.role).toBe('Free');
  });

  test('admin cannot change own role away from Admin or ban self', async () => {
    const { payload: admin } = await login('admin@example.com', 'Admin');
    let res = mockRes();
    await updateUserRole({ user: admin, params: { id: String(admin.id) }, body: { role: 'Free' } }, res, mockNext);
    expect(res.statusCode).toBe(400);

    res = mockRes();
    await setBanStatus({ user: admin, params: { id: String(admin.id) }, body: { banned: true } }, res, mockNext);
    expect(res.statusCode).toBe(400);
  });

  test('admin can ban and unban user, banned cannot login', async () => {
    const { payload: admin } = await login('admin@example.com', 'Admin');
    const { payload: bob } = await login('bob@example.com', 'Bob');

    // ban Bob
    let res = mockRes();
    await setBanStatus({ user: admin, params: { id: String(bob.id) }, body: { banned: true } }, res, mockNext);
    expect(res.body.is_banned).toBe(true);

    // banned login attempt should be blocked
    const banLoginRes = mockRes();
    await mockLogin({ body: { email: 'bob@example.com', name: 'Bob' } }, banLoginRes, mockNext);
    expect(banLoginRes.statusCode).toBe(403);
    expect(banLoginRes.body.error.code).toBe('BANNED');

    // list with banned filter
    const listRes = mockRes();
    await listUsers({ user: admin, query: { banned: 'true' } }, listRes, mockNext);
    expect(listRes.body.some((u) => u.email === 'bob@example.com')).toBe(true);

    // unban
    res = mockRes();
    await setBanStatus({ user: admin, params: { id: String(bob.id) }, body: { banned: false } }, res, mockNext);
    expect(res.body.is_banned).toBe(false);

    // now login works
    const okRes = mockRes();
    await mockLogin({ body: { email: 'bob@example.com', name: 'Bob' } }, okRes, mockNext);
    expect(okRes.body.user.email).toBe('bob@example.com');
  });

  test('getUser returns groups', async () => {
    const { payload: admin } = await login('admin@example.com', 'Admin');
    const { payload: bob } = await login('bob@example.com', 'Bob');
    // Bob has no groups yet
    const res = mockRes();
    await getUser({ user: admin, params: { id: String(bob.id) } }, res, mockNext);
    expect(res.body.user.email).toBe('bob@example.com');
    expect(Array.isArray(res.body.groups)).toBe(true);
  });

  test('search filter works', async () => {
    const { payload: admin } = await login('admin@example.com', 'Admin');
    await login('alice@example.com', 'Alice');
    await login('alicia@example.com', 'Alicia');
    const res = mockRes();
    await listUsers({ user: admin, query: { search: 'ali' } }, res, mockNext);
    const emails = res.body.map((u) => u.email);
    expect(emails).toContain('alice@example.com');
    expect(emails).toContain('alicia@example.com');
  });
});
