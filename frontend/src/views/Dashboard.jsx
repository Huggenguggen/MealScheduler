import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import GroupList from '../components/GroupList.jsx';
import CalendarGrid from '../components/CalendarGrid.jsx';
import LoginButton from '../components/LoginButton.jsx';
import ThemeToggle from '../components/ThemeToggle.jsx';
import { useAuth } from '../context/AuthContext.jsx';

const STORAGE_KEY = 'selectedGroupId';

export default function Dashboard() {
  const { user, loading } = useAuth();
  const [selectedGroup, setSelectedGroup] = useState(() => {
    // Restore from localStorage on initial load; actual group object will be
    // re-hydrated via GroupList's groups fetch (see onGroupsLoaded).
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      return saved ? { id: parseInt(saved, 10), _placeholder: true } : null;
    } catch {
      return null;
    }
  });

  // Persist selection across refresh
  useEffect(() => {
    try {
      if (selectedGroup?.id && !selectedGroup._placeholder) {
        localStorage.setItem(STORAGE_KEY, String(selectedGroup.id));
      } else if (!selectedGroup) {
        localStorage.removeItem(STORAGE_KEY);
      }
    } catch { /* ignore quota */ }
  }, [selectedGroup]);

  // Clear in-memory selection when logged out (after auth resolved)
  useEffect(() => {
    if (!loading && !user) {
      setSelectedGroup(null);
    }
  }, [user, loading]);

  // Called when GroupList finishes loading groups; reconciles placeholder id
  function handleGroupsLoaded(groups) {
    if (!groups?.length) {
      // No groups at all — clear stale selection
      if (selectedGroup) setSelectedGroup(null);
      return;
    }
    if (selectedGroup?._placeholder) {
      const found = groups.find((g) => g.id === selectedGroup.id);
      if (found) setSelectedGroup(found);
      else {
        // Stale id (left group / deleted) — clear and fallback to first group
        localStorage.removeItem(STORAGE_KEY);
        setSelectedGroup(null);
      }
    } else if (selectedGroup) {
      // Keep selection in sync if group name/code/member_count changed
      const updated = groups.find((g) => g.id === selectedGroup.id);
      if (updated && JSON.stringify(updated) !== JSON.stringify(selectedGroup)) {
        setSelectedGroup(updated);
      } else if (!updated) {
        // Was viewing a group you just left
        localStorage.removeItem(STORAGE_KEY);
        setSelectedGroup(null);
      }
    }
  }

  function handleSelect(group) {
    setSelectedGroup(group);
  }

  if (loading) return <div style={{ padding: 24 }}>Loading…</div>;

  return (
    <div style={{ maxWidth: 1100, margin: '0 auto', padding: 16 }}>
      <style>{`
        .dashboard-layout { display: grid; grid-template-columns: 360px 1fr; gap: 16px; align-items: start; }
        @media (max-width: 900px) {
          .dashboard-layout { grid-template-columns: 1fr; }
        }
      `}</style>
      <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16, flexWrap: 'wrap', gap: 12 }}>
        <h1 style={{ fontSize: 22 }}>Meal Scheduler</h1>
        <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
          {user?.role === 'Admin' && <Link to="/admin" style={{ padding: '6px 10px', border: '1px solid var(--warning-border)', borderRadius: 6, background: 'var(--warning-bg)', fontSize: 13, textDecoration: 'none', color: 'var(--warning-text)' }}>Admin · Users</Link>}
          <ThemeToggle />
          <LoginButton />
        </div>
      </header>

      {!user && (
        <div style={{ padding: 24, background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 8, textAlign: 'center', color: 'var(--text-muted)' }}>
          Please log in to manage groups and meal schedules.
        </div>
      )}

      {user && (
        <div className="dashboard-layout">
          <GroupList onSelect={handleSelect} selectedId={selectedGroup?.id} onGroupsLoaded={handleGroupsLoaded} />
          <CalendarGrid group={selectedGroup?._placeholder ? null : selectedGroup} />
        </div>
      )}

      <footer style={{ marginTop: 24, fontSize: 12, color: 'var(--text-faint)', textAlign: 'center' }}>
        Free tier 2 groups
      </footer>
    </div>
  );
}
