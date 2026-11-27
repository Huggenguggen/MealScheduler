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

  const isProd = window.location.hostname !== 'localhost' && window.location.hostname !== '127.0.0.1';
  const googleHref = '/auth/google';

  return (
    <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
      <a href={googleHref} style={{ ...btnPrimary, textDecoration: 'none', display: 'inline-block', background: 'var(--surface)', color: 'var(--text)', border: '1px solid var(--border-strong)' }}>
        <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span style={{ width: 18, height: 18, background: '#4285F4', color: '#fff', borderRadius: 2, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: 12, fontWeight: 700 }}>G</span>
          Sign in with Google
        </span>
      </a>
      {!isProd && (
        <form onSubmit={handle} style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', borderLeft: '1px solid var(--border)', paddingLeft: 8 }}>
          <input placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} style={input} required />
          <input placeholder="Name (optional)" value={name} onChange={(e) => setName(e.target.value)} style={input} />
          <button type="submit" style={btnPrimary}>Mock Login (dev)</button>
          {err && <span style={{ color: 'var(--error)', fontSize: 13 }}>{err}</span>}
        </form>
      )}
      {isProd && err && <span style={{ color: 'var(--error)', fontSize: 13 }}>{err}</span>}
    </div>
  );
}

const input = { padding: '8px 10px', border: '1px solid var(--border-strong)', borderRadius: 6, fontSize: 14 };
const btnPrimary = { padding: '8px 14px', background: 'var(--accent)', color: 'var(--accent-text)', border: 'none', borderRadius: 6, cursor: 'pointer', fontSize: 14 };
const btnSecondary = { padding: '8px 14px', background: 'var(--surface-muted)', color: 'var(--text)', border: 'none', borderRadius: 6, cursor: 'pointer', fontSize: 14 };
