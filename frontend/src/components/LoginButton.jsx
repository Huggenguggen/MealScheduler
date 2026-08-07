import { useState } from 'react';
import { useAuth } from '../context/AuthContext.jsx';

export default function LoginButton() {
  const { user, login, logout } = useAuth();
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [err, setErr] = useState('');

  if (user) {
    return (
      <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
        <span style={{ fontSize: 14 }}>{user.name} ({user.email}) · {user.role}</span>
        <button onClick={logout} style={btnSecondary}>Logout</button>
      </div>
    );
  }

  async function handle(e) {
    e.preventDefault();
    setErr('');
    try {
      await login(email, name || email.split('@')[0]);
    } catch (ex) {
      setErr(ex.message);
    }
  }

  return (
    <form onSubmit={handle} style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
      <input placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} style={input} required />
      <input placeholder="Name (optional)" value={name} onChange={(e) => setName(e.target.value)} style={input} />
      <button type="submit" style={btnPrimary}>Mock Google Login</button>
      {err && <span style={{ color: '#dc2626', fontSize: 13 }}>{err}</span>}
      <span style={{ fontSize: 12, color: '#64748b' }}>(POC mock — prod will use real Google OAuth)</span>
    </form>
  );
}

const input = { padding: '8px 10px', border: '1px solid #cbd5e1', borderRadius: 6, fontSize: 14 };
const btnPrimary = { padding: '8px 14px', background: '#2563eb', color: '#fff', border: 'none', borderRadius: 6, cursor: 'pointer', fontSize: 14 };
const btnSecondary = { padding: '8px 14px', background: '#e2e8f0', border: 'none', borderRadius: 6, cursor: 'pointer', fontSize: 14 };
