// Mock pg pool with in-memory store for regression tests (no Postgres required)
export function createMockPool() {
  const roles = [
    { id: 1, name: 'Free', max_groups: 2 },
    { id: 2, name: 'Premium', max_groups: 10 },
    { id: 3, name: 'Admin', max_groups: null },
  ];
  let users = [];
  let groups = [];
  let members = []; // {group_id, user_id}
  let avail = []; // {id, user_id, group_id, date, meal_type, status}
  let settings = []; // {user_id, first_day}
  let nextUserId = 1;
  let nextGroupId = 1;
  let nextAvailId = 1;

  function reset() {
    users = [];
    groups = [];
    members = [];
    avail = [];
    settings = [];
    nextUserId = 1;
    nextGroupId = 1;
    nextAvailId = 1;
  }

  async function query(text, params) {
    const t = text.trim().replace(/\s+/g, ' ');
    // Admin list users - must be before generic r.name handler
    if (t.includes('FROM users u JOIN roles r ON u.role_id = r.id') && t.includes('ORDER BY u.id ASC')) {
      let filtered = [...users];
      for (const p of params || []) {
        if (typeof p === 'string' && p.startsWith('%') && p.endsWith('%')) {
          const term = p.slice(1, -1).toLowerCase();
          filtered = filtered.filter((u) => u.email.toLowerCase().includes(term) || u.name.toLowerCase().includes(term));
        } else if (typeof p === 'string' && ['Free', 'Premium', 'Admin'].includes(p)) {
          filtered = filtered.filter((u) => {
            const r = roles.find((x) => x.id === u.role_id);
            return r.name === p;
          });
        } else if (typeof p === 'boolean') {
          filtered = filtered.filter((u) => !!u.is_banned === p);
        }
      }
      return {
        rows: filtered.map((u) => {
          const r = roles.find((x) => x.id === u.role_id);
          return {
            id: u.id,
            email: u.email,
            name: u.name,
            is_banned: !!u.is_banned,
            created_at: u.created_at,
            role_id: u.role_id,
            role: r.name,
            max_groups: r.max_groups,
            group_count: members.filter((m) => m.user_id === u.id).length,
          };
        }),
      };
    }
    if (t.includes('SELECT u.id, u.email, u.name, u.is_banned, u.created_at, u.role_id, r.name as role, r.max_groups') && t.includes('WHERE u.id = $1')) {
      const id = params[0];
      const u = users.find((x) => x.id === id);
      if (!u) return { rows: [] };
      const r = roles.find((x) => x.id === u.role_id);
      return { rows: [{ id: u.id, email: u.email, name: u.name, is_banned: !!u.is_banned, created_at: u.created_at, role_id: u.role_id, role: r.name, max_groups: r.max_groups }] };
    }
    if (t.includes('SELECT u.id, u.email, u.name, u.is_banned, r.name as role FROM users u JOIN roles r ON u.role_id=r.id WHERE u.id=$1')) {
      const id = params[0];
      const u = users.find((x) => x.id === id);
      if (!u) return { rows: [] };
      const r = roles.find((x) => x.id === u.role_id);
      return { rows: [{ id: u.id, email: u.email, name: u.name, is_banned: !!u.is_banned, role: r.name }] };
    }
    if (t.includes('SELECT g.id, g.name, g.join_code, g.owner_id') && t.includes('JOIN group_members gm ON gm.group_id = g.id')) {
      const uid = params[0];
      const gids = members.filter((m) => m.user_id === uid).map((m) => m.group_id);
      return {
        rows: groups
          .filter((g) => gids.includes(g.id))
          .map((g) => ({ ...g, member_count: members.filter((m) => m.group_id === g.id).length })),
      };
    }
    if (t.startsWith('SELECT id, name, max_groups FROM roles ORDER BY id')) {
      return { rows: [...roles] };
    }
    if (t.startsWith('SELECT r.max_groups')) {
      const uid = params[0];
      const u = users.find((x) => x.id === uid);
      const r = roles.find((x) => x.id === (u?.role_id || 1));
      return { rows: [{ max_groups: r.max_groups, role_name: r.name }] };
    }
    // SELECT users by email - must be before generic FROM users u JOIN roles r
    if (t.includes('SELECT u.*, r.name as role_name') && t.includes('WHERE email=')) {
      const email = params[0];
      const u = users.find((x) => x.email === email);
      if (!u) return { rows: [] };
      const r = roles.find((x) => x.id === u.role_id);
      return { rows: [{ ...u, role_name: r.name, max_groups: r.max_groups }] };
    }
    // SELECT roles - generic single user by id (for requireAdmin)
    if (t.includes('SELECT u.is_banned, r.name as role FROM users u JOIN roles r')) {
      const id = params[0];
      const u = users.find((x) => x.id === id);
      if (!u) return { rows: [] };
      const r = roles.find((x) => x.id === u.role_id);
      return { rows: [{ is_banned: !!u.is_banned, role: r.name }] };
    }
    if (t.includes('SELECT is_banned FROM users WHERE id=')) {
      const id = params[0];
      const u = users.find((x) => x.id === id);
      if (!u) return { rows: [] };
      return { rows: [{ is_banned: !!u.is_banned }] };
    }
    if (t.includes('FROM users u JOIN roles r') && t.includes('WHERE u.id = $1') && t.includes('r.name as role FROM')) {
      // for me() - SELECT u.id, u.email, u.name, r.name as role FROM users u JOIN roles r ON u.role_id=r.id WHERE u.id=$1
      // use ' as role FROM' to avoid catching 'as role_name'
      const id = params[0];
      const u = users.find((x) => x.id === id);
      if (!u) return { rows: [] };
      const r = roles.find((x) => x.id === u.role_id);
      return { rows: [{ id: u.id, email: u.email, name: u.name, role: r.name }] };
    }
    if (t.includes('FROM users u JOIN roles r')) {
      const id = params[0];
      const u = users.find((x) => x.id === id);
      if (!u) return { rows: [] };
      const r = roles.find((x) => x.id === u.role_id);
      return { rows: [{ ...u, role_name: r.name, role: r.name, max_groups: r.max_groups }] };
    }
    if (t.includes('SELECT id FROM roles WHERE name=')) {
      const name = (params && params[0]) || text.match(/name='(\w+)'/)?.[1];
      const r = roles.find((x) => x.name === name);
      return { rows: r ? [{ id: r.id }] : [] };
    }
    if (t.includes("SELECT name as role_name FROM roles WHERE id=")) {
      const id = params[0];
      const r = roles.find((x) => x.id === id);
      return { rows: [{ role_name: r.name }] };
    }
    if (t.includes('FROM roles') && t.includes('WHERE name=')) {
      // generic
      const m = text.match(/WHERE name='(\w+)'/);
      if (m) {
        const r = roles.find((x) => x.name === m[1]);
        return { rows: r ? [{ id: r.id, name: r.name, max_groups: r.max_groups }] : [] };
      }
    }
    if (t.includes('INSERT INTO roles')) {
      return { rows: [] };
    }
    if (t.startsWith('SELECT COUNT(*)::int as count FROM group_members WHERE user_id')) {
      const uid = params[0];
      return { rows: [{ count: members.filter((m) => m.user_id === uid).length }] };
    }
    if (t.startsWith('INSERT INTO users')) {
      const [email, name, role_id, google_sub] = params;
      const u = { id: nextUserId++, email, name, role_id, google_sub, is_banned: false, created_at: new Date() };
      users.push(u);
      return { rows: [u], rowCount: 1 };
    }
    if (t.startsWith('UPDATE users SET role_id')) {
      const [role_id, id] = params;
      const u = users.find((x) => x.id === id);
      if (u) u.role_id = role_id;
      return { rows: [] };
    }
    if (t.startsWith('UPDATE users SET is_banned')) {
      const [is_banned, id] = params;
      const u = users.find((x) => x.id === id);
      if (u) u.is_banned = is_banned;
      return { rows: [] };
    }
    if (t.includes('SELECT id, is_banned FROM users WHERE id=')) {
      const id = params[0];
      const u = users.find((x) => x.id === id);
      if (!u) return { rows: [] };
      return { rows: [{ id: u.id, is_banned: !!u.is_banned }] };
    }
    if (t.startsWith('SELECT id FROM users WHERE id=')) {
      const id = params[0];
      const u = users.find((x) => x.id === id);
      if (!u) return { rows: [] };
      return { rows: [{ id: u.id }] };
    }
    if (t.includes('SELECT is_banned FROM users WHERE id=')) {
      const id = params[0];
      const u = users.find((x) => x.id === id);
      if (!u) return { rows: [] };
      return { rows: [{ is_banned: !!u.is_banned }] };
    }
    if (t.includes('SELECT u.is_banned, r.name as role FROM users u JOIN roles r')) {
      const id = params[0];
      const u = users.find((x) => x.id === id);
      if (!u) return { rows: [] };
      const r = roles.find((x) => x.id === u.role_id);
      return { rows: [{ is_banned: !!u.is_banned, role: r.name }] };
    }
    if (t.includes('SELECT u.id, u.email, u.name, r.name as role FROM users')) {
      const id = params[0];
      const u = users.find((x) => x.id === id);
      if (!u) return { rows: [] };
      const r = roles.find((x) => x.id === u.role_id);
      return { rows: [{ id: u.id, email: u.email, name: u.name, role: r.name }] };
    }
    if (t.includes('SELECT first_day FROM user_settings')) {
      const uid = params[0];
      const s = settings.find((x) => x.user_id === uid);
      return { rows: s ? [s] : [] };
    }
    if (t.includes('INSERT INTO user_settings')) {
      const [user_id, first_day] = params;
      const existing = settings.find((x) => x.user_id === user_id);
      if (existing) existing.first_day = first_day;
      else settings.push({ user_id, first_day });
      return { rows: [] };
    }
    // groups
    if (t.startsWith('INSERT INTO groups')) {
      const [name, join_code, owner_id] = params;
      if (groups.some((g) => g.join_code === join_code)) {
        const e = new Error('duplicate');
        e.code = '23505';
        e.constraint = 'groups_join_code_key';
        throw e;
      }
      const g = { id: nextGroupId++, name, join_code, owner_id, created_at: new Date() };
      groups.push(g);
      return { rows: [g] };
    }
    if (t.startsWith('SELECT * FROM groups WHERE join_code=')) {
      const code = params[0];
      const g = groups.find((x) => x.join_code === code);
      return { rows: g ? [g] : [] };
    }
    if (t.startsWith('SELECT 1 FROM group_members WHERE group_id=')) {
      const [gid, uid] = params;
      return { rows: members.some((m) => m.group_id === gid && m.user_id === uid) ? [{ '1': 1 }] : [] };
    }
    if (t.startsWith('INSERT INTO group_members')) {
      const [gid, uid] = params;
      if (!members.some((m) => m.group_id === gid && m.user_id === uid)) {
        members.push({ group_id: gid, user_id: uid, joined_at: new Date() });
      }
      return { rows: [] };
    }
    if (t.includes('SELECT g.id, g.name, g.join_code') && t.includes('JOIN group_members gm')) {
      const uid = params[0];
      const gids = members.filter((m) => m.user_id === uid).map((m) => m.group_id);
      const rows = groups.filter((g) => gids.includes(g.id)).map((g) => ({
        ...g,
        member_count: members.filter((m) => m.group_id === g.id).length,
      }));
      return { rows };
    }
    if (t.startsWith('DELETE FROM group_members WHERE group_id=')) {
      const [gid, uid] = params;
      const before = members.length;
      members = members.filter((m) => !(m.group_id === gid && m.user_id === uid));
      return { rows: before !== members.length ? [{}] : [], rowCount: before !== members.length ? 1 : 0 };
    }
    if (t.startsWith('DELETE FROM availabilities WHERE group_id=') && t.includes('AND user_id=')) {
      const [gid, uid] = params;
      avail = avail.filter((a) => !(a.group_id === gid && a.user_id === uid));
      return { rows: [] };
    }
    if (t.includes('SELECT g.*, (SELECT COUNT(*)::int FROM group_members')) {
      const gid = params[0];
      const g = groups.find((x) => x.id === gid);
      if (!g) return { rows: [] };
      return { rows: [{ ...g, member_count: members.filter((m) => m.group_id === gid).length }] };
    }
    if (t.includes('SELECT u.id, u.name, u.email FROM users u JOIN group_members')) {
      const gid = params[0];
      const uids = members.filter((m) => m.group_id === gid).map((m) => m.user_id);
      const rows = users.filter((u) => uids.includes(u.id)).map((u) => ({ id: u.id, name: u.name, email: u.email }));
      return { rows };
    }
    if (t.startsWith('DELETE FROM availabilities WHERE user_id=')) {
      const [uid, gid, date, meal] = params;
      avail = avail.filter((a) => !(a.user_id === uid && a.group_id === gid && a.date === date && a.meal_type === meal));
      return { rows: [] };
    }
    if (t.startsWith('INSERT INTO availabilities')) {
      const [uid, gid, date, meal_type, status] = params;
      const existing = avail.find((a) => a.user_id === uid && a.group_id === gid && a.date === date && a.meal_type === meal_type);
      if (existing) existing.status = status;
      else avail.push({ id: nextAvailId++, user_id: uid, group_id: gid, date, meal_type, status });
      return { rows: [] };
    }
    if (t.includes('SELECT user_id, date, meal_type, status FROM availabilities WHERE group_id=')) {
      const [gid, start, end] = params;
      const rows = avail.filter((a) => a.group_id === gid && a.date >= start && a.date <= end);
      return { rows };
    }
    if (t.includes('SELECT u.id, u.name FROM users u JOIN group_members')) {
      const gid = params[0];
      const uids = members.filter((m) => m.group_id === gid).map((m) => m.user_id);
      return { rows: users.filter((u) => uids.includes(u.id)).map((u) => ({ id: u.id, name: u.name })) };
    }
    // Admin routes - list users
    if (t.includes('FROM users u JOIN roles r ON u.role_id = r.id') && t.includes('ORDER BY u.id ASC')) {
      // filtered list: handle search/role/banned via params parsing from whereClauses
      // For mock simplicity, return all users with computed fields
      let filtered = [...users];
      // If params contain search pattern %...%, filter
      for (const p of params || []) {
        if (typeof p === 'string' && p.startsWith('%') && p.endsWith('%')) {
          const term = p.slice(1, -1).toLowerCase();
          filtered = filtered.filter((u) => u.email.toLowerCase().includes(term) || u.name.toLowerCase().includes(term));
        } else if (typeof p === 'string' && ['Free', 'Premium', 'Admin'].includes(p)) {
          filtered = filtered.filter((u) => {
            const r = roles.find((x) => x.id === u.role_id);
            return r.name === p;
          });
        } else if (typeof p === 'boolean') {
          filtered = filtered.filter((u) => !!u.is_banned === p);
        }
      }
      return {
        rows: filtered.map((u) => {
          const r = roles.find((x) => x.id === u.role_id);
          return {
            id: u.id,
            email: u.email,
            name: u.name,
            is_banned: !!u.is_banned,
            created_at: u.created_at,
            role_id: u.role_id,
            role: r.name,
            max_groups: r.max_groups,
            group_count: members.filter((m) => m.user_id === u.id).length,
          };
        }),
      };
    }
    if (t.includes('SELECT u.id, u.email, u.name, u.is_banned, u.created_at, u.role_id, r.name as role, r.max_groups') && t.includes('WHERE u.id = $1')) {
      const id = params[0];
      const u = users.find((x) => x.id === id);
      if (!u) return { rows: [] };
      const r = roles.find((x) => x.id === u.role_id);
      return { rows: [{ id: u.id, email: u.email, name: u.name, is_banned: !!u.is_banned, created_at: u.created_at, role_id: u.role_id, role: r.name, max_groups: r.max_groups }] };
    }
    if (t.includes('SELECT u.id, u.email, u.name, u.is_banned, r.name as role FROM users u JOIN roles r ON u.role_id=r.id WHERE u.id=$1')) {
      const id = params[0];
      const u = users.find((x) => x.id === id);
      if (!u) return { rows: [] };
      const r = roles.find((x) => x.id === u.role_id);
      return { rows: [{ id: u.id, email: u.email, name: u.name, is_banned: !!u.is_banned, role: r.name }] };
    }
    if (t.includes('SELECT g.id, g.name, g.join_code, g.owner_id') && t.includes('JOIN group_members gm ON gm.group_id = g.id')) {
      const uid = params[0];
      const gids = members.filter((m) => m.user_id === uid).map((m) => m.group_id);
      return {
        rows: groups
          .filter((g) => gids.includes(g.id))
          .map((g) => ({ ...g, member_count: members.filter((m) => m.group_id === g.id).length })),
      };
    }
    if (t.startsWith('SELECT id, name, max_groups FROM roles ORDER BY id')) {
      return { rows: [...roles] };
    }
    if (t.startsWith('ALTER TABLE users ADD COLUMN IF NOT EXISTS is_banned')) {
      return { rows: [] };
    }
    // initDb creates
    if (t.startsWith('CREATE TABLE') || t.startsWith('CREATE INDEX') || t.startsWith('INSERT INTO roles')) {
      return { rows: [] };
    }
    console.warn('Unhandled mock query:', text, params);
    return { rows: [] };
  }

  return { query, reset, _getState: () => ({ roles, users, groups, members, avail, settings }) };
}
