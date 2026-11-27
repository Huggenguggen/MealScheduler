import { useEffect, useState } from 'react';
import { apiFetch } from '../utils/api.js';

export default function GroupList({ onSelect, selectedId, onGroupsLoaded }) {
  const [groups, setGroups] = useState([]);
  const [name, setName] = useState('');
  const [joinName, setJoinName] = useState('');
  const [joinCode, setJoinCode] = useState('');
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  async function load() {
    try {
      const data = await apiFetch('/groups');
      setGroups(data);
      onGroupsLoaded?.(data);
    } catch (e) {
      setErr(e.message);
    }
  }

  useEffect(() => { load(); }, []);

  async function create(e) {
    e.preventDefault();
    setErr(''); setMsg('');
    try {
      const g = await apiFetch('/groups', { method: 'POST', body: { name } });
      setMsg(`Group "${g.name}" created — code: ${g.join_code}`);
      setName('');
      load();
    } catch (ex) { setErr(ex.message); }
  }

  async function join(e) {
    e.preventDefault();
    setErr(''); setMsg('');
    try {
      const g = await apiFetch('/groups/join', { method: 'POST', body: { name: joinName, code: joinCode } });
      setMsg(`Joined "${g.name}"`);
      setJoinName(''); setJoinCode('');
      load();
    } catch (ex) { setErr(ex.message); }
  }

  async function leave(id) {
    if (!confirm('Leave this group?')) return;
    try {
      await apiFetch(`/groups/${id}/leave`, { method: 'POST' });
      setMsg('Left group');
      if (selectedId === id) {
        try { localStorage.removeItem('selectedGroupId'); } catch { /* ignore */ }
        onSelect(null);
      }
      load();
    } catch (ex) { setErr(ex.message); }
  }

  function copyCode(code) {
    navigator.clipboard.writeText(code);
    setMsg(`Copied ${code}`);
  }

  return (
    <div style={{ border: '1px solid var(--border)', borderRadius: 8, padding: 16, background: 'var(--surface)' }}>
      <h3 style={{ marginBottom: 12 }}>My Groups</h3>
      {err && <div style={{ color: 'var(--error)', fontSize: 13, marginBottom: 8 }}>{err}</div>}
      {msg && <div style={{ color: 'var(--success)', fontSize: 13, marginBottom: 8 }}>{msg}</div>}

      {groups.length === 0 && <p style={{ fontSize: 14, color: 'var(--text-muted)' }}>No groups yet — create or join one.</p>}
      <ul style={{ listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 16 }}>
        {groups.map((g) => (
          <li key={g.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 10px', background: selectedId === g.id ? 'var(--accent-soft)' : 'var(--surface-subtle)', borderRadius: 6, border: selectedId === g.id ? '1px solid var(--accent-border)' : '1px solid var(--border)' }}>
            <div style={{ cursor: 'pointer' }} onClick={() => onSelect(g)}>
              <strong>{g.name}</strong> <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>· {g.member_count} members</span>
              <div style={{ fontSize: 12 }}>Code: <code>{g.join_code}</code> <button onClick={(e) => { e.stopPropagation(); copyCode(g.join_code); }} style={smallBtn}>Copy</button></div>
            </div>
            <div style={{ display: 'flex', gap: 6 }}>
              <button onClick={() => onSelect(g)} style={smallPrimary}>View</button>
              <button onClick={() => leave(g.id)} style={smallBtn}>Leave</button>
            </div>
          </li>
        ))}
      </ul>

      <form onSubmit={create} style={{ display: 'flex', gap: 8, marginBottom: 12, flexWrap: 'wrap' }}>
        <input placeholder="New group name (3–50 chars)" value={name} onChange={(e) => setName(e.target.value)} style={input} required minLength={3} maxLength={50} />
        <button type="submit" style={btnPrimary}>Create Group</button>
      </form>

      <form onSubmit={join} style={{ display: 'flex', gap: 8, flexWrap: 'wrap', borderTop: '1px solid var(--border)', paddingTop: 12 }}>
        <input placeholder="Group name" value={joinName} onChange={(e) => setJoinName(e.target.value)} style={input} required />
        <input placeholder="Code (e.g., A3F9K2)" value={joinCode} onChange={(e) => setJoinCode(e.target.value.toUpperCase())} style={{ ...input, textTransform: 'uppercase' }} required />
        <button type="submit" style={btnPrimary}>Join Group</button>
      </form>
    </div>
  );
}

const input = { padding: '8px 10px', border: '1px solid var(--border-strong)', borderRadius: 6, fontSize: 14, flex: 1, minWidth: 140 };
const btnPrimary = { padding: '8px 14px', background: 'var(--accent)', color: 'var(--accent-text)', border: 'none', borderRadius: 6, cursor: 'pointer', fontSize: 14 };
const smallBtn = { padding: '4px 8px', background: 'var(--surface-muted)', color: 'var(--text)', border: 'none', borderRadius: 4, cursor: 'pointer', fontSize: 12 };
const smallPrimary = { padding: '4px 8px', background: 'var(--accent)', color: 'var(--accent-text)', border: 'none', borderRadius: 4, cursor: 'pointer', fontSize: 12 };
