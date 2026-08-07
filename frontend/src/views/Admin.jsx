import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { apiFetch } from '../utils/api.js';

export default function Admin() {
  const { user, loading } = useAuth();
  const [users, setUsers] = useState([]);
  const [q, setQ] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [bannedFilter, setBannedFilter] = useState('');
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');
  const [fetching, setFetching] = useState(false);
  const [selected, setSelected] = useState(null); // detail drawer

  const isAdmin = user?.role === 'Admin';

  async function load() {
    if (!isAdmin) return;
    setFetching(true);
    setErr('');
    try {
      const params = new URLSearchParams();
      if (q) params.set('search', q);
      if (roleFilter) params.set('role', roleFilter);
      if (bannedFilter) params.set('banned', bannedFilter);
      const qs = params.toString() ? `?${params.toString()}` : '';
      const data = await apiFetch(`/admin/users${qs}`);
      setUsers(Array.isArray(data) ? data : data.users || []);
    } catch (e) {
      setErr(e.message);
    } finally {
      setFetching(false);
    }
  }

  useEffect(() => { if (!loading && isAdmin) load(); }, [loading, isAdmin]);

  async function updateRole(id, role) {
    setErr(''); setMsg('');
    try {
      const updated = await apiFetch(`/admin/users/${id}/role`, { method: 'PATCH', body: { role } });
      setUsers((prev) => prev.map((u) => (u.id === id ? { ...u, role: updated.role, role_id: updated.role_id ?? u.role_id } : u)));
      if (selected?.user?.id === id) setSelected((s) => ({ ...s, user: { ...s.user, role: updated.role } }));
      setMsg(`Role updated to ${role}`);
      setTimeout(() => setMsg(''), 2000);
    } catch (e) {
      setErr(e.message);
    }
  }

  async function toggleBan(id, currentlyBanned) {
    if (!confirm(currentlyBanned ? 'Unban this user?' : 'Ban this user? They will be blocked from logging in.')) return;
    setErr(''); setMsg('');
    try {
      const updated = await apiFetch(`/admin/users/${id}/ban`, { method: 'PATCH', body: { banned: !currentlyBanned } });
      setUsers((prev) => prev.map((u) => (u.id === id ? { ...u, is_banned: updated.is_banned } : u)));
      if (selected?.user?.id === id) setSelected((s) => ({ ...s, user: { ...s.user, is_banned: updated.is_banned } }));
      setMsg(updated.is_banned ? 'User banned' : 'User unbanned');
      setTimeout(() => setMsg(''), 2000);
    } catch (e) {
      setErr(e.message);
    }
  }

  async function openDetail(id) {
    setErr('');
    try {
      const data = await apiFetch(`/admin/users/${id}`);
      setSelected(data);
    } catch (e) {
      setErr(e.message);
    }
  }

  if (loading) return <div style={{ padding: 24 }}>Loading…</div>;
  if (!user) return <div style={{ padding: 24 }}>Please <Link to="/">log in</Link> first.</div>;
  if (!isAdmin) return <div style={{ padding: 24, color: '#dc2626' }}>403 — Admin access required. Your role: {user.role}</div>;

  return (
    <div style={{ maxWidth: 1100, margin: '0 auto', padding: 16 }}>
      <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
        <h1 style={{ fontSize: 22 }}>User Management <span style={{ fontSize: 14, color: '#64748b', fontWeight: 400 }}>· Admin only</span></h1>
        <Link to="/" style={{ ...btn, textDecoration: 'none', display: 'inline-block' }}>← Dashboard</Link>
      </header>

      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12, alignItems: 'center' }}>
        <input placeholder="Search email / name" value={q} onChange={(e) => setQ(e.target.value)} style={input} />
        <select value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)} style={input}>
          <option value="">All tiers</option>
          <option value="Free">Free</option>
          <option value="Premium">Premium</option>
          <option value="Admin">Admin</option>
        </select>
        <select value={bannedFilter} onChange={(e) => setBannedFilter(e.target.value)} style={input}>
          <option value="">All statuses</option>
          <option value="false">Active</option>
          <option value="true">Banned</option>
        </select>
        <button onClick={load} style={btnPrimary} disabled={fetching}>{fetching ? 'Loading…' : 'Search'}</button>
        <button onClick={() => { setQ(''); setRoleFilter(''); setBannedFilter(''); setTimeout(load, 0); }} style={btn}>Clear</button>
      </div>

      {err && <div style={{ color: '#dc2626', marginBottom: 8 }}>{err}</div>}
      {msg && <div style={{ color: '#059669', marginBottom: 8 }}>{msg}</div>}

      <div style={{ border: '1px solid #e2e8f0', borderRadius: 8, overflow: 'hidden', background: '#fff' }}>
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
            <thead>
              <tr style={{ background: '#f8fafc', textAlign: 'left' }}>
                <th style={th}>ID</th>
                <th style={th}>Email / Name</th>
                <th style={th}>Tier</th>
                <th style={th}>Status</th>
                <th style={th}>Groups</th>
                <th style={th}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {users.length === 0 && <tr><td colSpan={6} style={{ padding: 16, color: '#64748b', textAlign: 'center' }}>{fetching ? 'Loading…' : 'No users found'}</td></tr>}
              {users.map((u) => (
                <tr key={u.id} style={{ borderTop: '1px solid #e2e8f0', background: u.is_banned ? '#fef2f2' : '#fff' }}>
                  <td style={td}>{u.id}</td>
                  <td style={td}>
                    <div style={{ fontWeight: 600 }}>{u.email}</div>
                    <div style={{ color: '#64748b', fontSize: 12 }}>{u.name} · <button onClick={() => openDetail(u.id)} style={linkBtn}>view</button></div>
                  </td>
                  <td style={td}>
                    <select value={u.role} onChange={(e) => updateRole(u.id, e.target.value)} style={{ padding: '4px 6px', borderRadius: 6, border: '1px solid #cbd5e1', background: u.role === 'Admin' ? '#fef3c7' : u.role === 'Premium' ? '#dbeafe' : '#f1f5f9' }}>
                      <option value="Free">Free (2)</option>
                      <option value="Premium">Premium (10)</option>
                      <option value="Admin">Admin (∞)</option>
                    </select>
                  </td>
                  <td style={td}><span style={{ padding: '2px 8px', borderRadius: 999, fontSize: 12, background: u.is_banned ? '#fee2e2' : '#dcfce7', color: u.is_banned ? '#991b1b' : '#166534' }}>{u.is_banned ? 'Banned' : 'Active'}</span></td>
                  <td style={td}>{u.group_count ?? 0}</td>
                  <td style={td}>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      {u.role !== 'Admin' && <button onClick={() => updateRole(u.id, 'Admin')} style={btnSmall} title="Grant admin">Grant Admin</button>}
                      <button onClick={() => toggleBan(u.id, u.is_banned)} style={u.is_banned ? btnSmallPrimary : btnSmallDanger} disabled={u.id === user.id}>{u.is_banned ? 'Unban' : 'Ban'}</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {selected && (
        <div style={{ marginTop: 16, border: '1px solid #e2e8f0', borderRadius: 8, background: '#fff', padding: 16 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h3 style={{ fontSize: 16 }}>User #{selected.user.id} — {selected.user.email}</h3>
            <button onClick={() => setSelected(null)} style={btn}>Close</button>
          </div>
          <div style={{ fontSize: 13, color: '#64748b', marginTop: 4 }}>
            Name: {selected.user.name} · Role: {selected.user.role} · Max groups: {selected.user.max_groups ?? '∞'} · Status: {selected.user.is_banned ? 'Banned' : 'Active'} · Joined: {new Date(selected.user.created_at).toLocaleString()}
          </div>
          <h4 style={{ marginTop: 12, fontSize: 14 }}>Groups ({selected.groups.length})</h4>
          {selected.groups.length === 0 ? <div style={{ color: '#64748b', fontSize: 13 }}>No groups</div> : (
            <ul style={{ fontSize: 13, marginTop: 4 }}>
              {selected.groups.map((g) => <li key={g.id}>{g.name} ({g.join_code}) — {g.member_count} members {g.owner_id === selected.user.id && '· owner'}</li>)}
            </ul>
          )}
        </div>
      )}

      <div style={{ marginTop: 16, fontSize: 12, color: '#64748b' }}>Admin can change any tier, grant/revoke Admin (not self), and ban/unban (not self). Banned users get 403 BANNED on next request / login.</div>
    </div>
  );
}

const th = { padding: '10px 8px', borderBottom: '1px solid #e2e8f0', fontWeight: 600, fontSize: 12, whiteSpace: 'nowrap' };
const td = { padding: '8px', verticalAlign: 'middle' };
const input = { padding: '8px 10px', border: '1px solid #cbd5e1', borderRadius: 6, fontSize: 14 };
const btn = { padding: '8px 12px', border: '1px solid #cbd5e1', borderRadius: 6, background: '#fff', cursor: 'pointer', fontSize: 13 };
const btnPrimary = { ...btn, background: '#0f172a', color: '#fff', borderColor: '#0f172a' };
const btnSmall = { padding: '4px 8px', border: '1px solid #cbd5e1', borderRadius: 6, background: '#fff', cursor: 'pointer', fontSize: 12 };
const btnSmallPrimary = { ...btnSmall, background: '#dcfce7', borderColor: '#86efac' };
const btnSmallDanger = { ...btnSmall, background: '#fee2e2', borderColor: '#fca5a5' };
const linkBtn = { background: 'none', border: 'none', color: '#2563eb', cursor: 'pointer', padding: 0, fontSize: 12, textDecoration: 'underline' };
