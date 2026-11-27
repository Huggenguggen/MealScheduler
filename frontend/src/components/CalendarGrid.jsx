import { useEffect, useState, useCallback } from 'react';
import { apiFetch } from '../utils/api.js';
import { useWeek } from '../context/WeekContext.jsx';
import { addDays, dayLabel, formatRange, isPast } from '../utils/week.js';

const MEALS = ['breakfast', 'lunch', 'dinner'];

export default function CalendarGrid({ group }) {
  const { weekStart, firstDay, prevWeek, nextWeek, goToday, setFirstDay } = useWeek();
  const [data, setData] = useState({});
  const [members, setMembers] = useState([]);
  const [myStatuses, setMyStatuses] = useState({}); // key: `${date}-${meal}` -> 'in'|'out'|null
  const [saving, setSaving] = useState('');
  const [selectedDate, setSelectedDate] = useState(null);

  const load = useCallback(async () => {
    if (!group) return;
    try {
      const res = await apiFetch(`/groups/${group.id}/schedules?weekStart=${weekStart}`);
      setData(res.data);
      setMembers(res.members);
      // For current user, we need to know own statuses - extract from data where userId matches?
      // We need current user id from token payload; decode roughly
      const token = localStorage.getItem('token');
      let myId = null;
      if (token) {
        try { myId = JSON.parse(atob(token.split('.')[1])).id; } catch { /* ignore */ }
      }
      const map = {};
      for (const [date, meals] of Object.entries(res.data)) {
        for (const meal of MEALS) {
          const entry = meals[meal].find((e) => e.userId === myId);
          map[`${date}-${meal}`] = entry ? entry.status : null;
        }
      }
      setMyStatuses(map);
    } catch (e) {
      console.error(e);
    }
  }, [group, weekStart]);

  useEffect(() => { load(); }, [load]);

  // close modal on Escape
  useEffect(() => {
    if (!selectedDate) return;
    function onKey(e) { if (e.key === 'Escape') setSelectedDate(null); }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selectedDate]);

  function getDayDetails(date) {
    const byId = new Map(members.map((m) => [m.id, m.name]));
    const result = {};
    for (const meal of MEALS) {
      const aggregates = data[date]?.[meal] || [];
      const inList = aggregates.filter((a) => a.status === 'in').map((a) => ({ userId: a.userId, name: byId.get(a.userId) || `User ${a.userId}` }));
      const outList = aggregates.filter((a) => a.status === 'out').map((a) => ({ userId: a.userId, name: byId.get(a.userId) || `User ${a.userId}` }));
      const presentIds = new Set(aggregates.map((a) => a.userId));
      const notSetList = members.filter((m) => !presentIds.has(m.id)).map((m) => ({ userId: m.id, name: m.name }));
      result[meal] = { inList, outList, notSetList };
    }
    return result;
  }

  async function toggle(date, meal) {
    if (isPast(date)) return;
    const key = `${date}-${meal}`;
    const current = myStatuses[key] || null;
    const next = current === null ? 'in' : current === 'in' ? 'out' : null;

    // optimistic
    const prev = current;
    setMyStatuses((s) => ({ ...s, [key]: next }));
    setSaving('Saving…');

    // also update data aggregates optimistically
    // rebuild data for that cell
    setData((prevData) => {
      const copy = JSON.parse(JSON.stringify(prevData));
      // need myId
      const token = localStorage.getItem('token');
      let myId = null;
      try { myId = JSON.parse(atob(token.split('.')[1])).id; } catch { /*ignore*/ }
      if (!copy[date]) copy[date] = { breakfast: [], lunch: [], dinner: [] };
      copy[date][meal] = copy[date][meal].filter((e) => e.userId !== myId);
      if (next) copy[date][meal].push({ userId: myId, status: next });
      return copy;
    });

    try {
      await apiFetch(`/groups/${group.id}/schedules`, { method: 'PATCH', body: { date, meal, status: next } });
      setSaving('Saved');
      setTimeout(() => setSaving(''), 1000);
    } catch (e) {
      // rollback
      setMyStatuses((s) => ({ ...s, [key]: prev }));
      setSaving(e.message);
      load();
    }
  }

  if (!group) return <div style={{ padding: 24, color: 'var(--text-muted)' }}>Select a group to view its weekly schedule.</div>;

  const dates = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));

  return (
    <div style={{ border: '1px solid var(--border)', borderRadius: 8, background: 'var(--surface)', overflow: 'hidden' }}>
      <style>{`
        .calendar-desktop { display: block; }
        .calendar-mobile { display: none; }
        @media (max-width: 768px) {
          .calendar-desktop { display: none !important; }
          .calendar-mobile { display: block !important; }
        }
      `}</style>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px 16px', borderBottom: '1px solid var(--border)', flexWrap: 'wrap', gap: 8 }}>
        <div>
          <h3 style={{ fontSize: 16 }}>{group.name} <span style={{ fontWeight: 400, color: 'var(--text-muted)', fontSize: 13 }}>· {group.join_code}</span></h3>
          <div style={{ fontSize: 13, color: 'var(--text-muted)' }}>{formatRange(weekStart)} · {saving && <span style={{ color: 'var(--success)' }}>{saving}</span>}</div>
        </div>
        <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
          <button onClick={prevWeek} style={btn}>‹ Prev</button>
          <button onClick={goToday} style={btn}>Today</button>
          <button onClick={nextWeek} style={btn}>Next ›</button>
          <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, marginLeft: 8 }}>
            Start:
            <select value={firstDay} onChange={(e) => setFirstDay(parseInt(e.target.value, 10))} style={{ padding: '4px 6px', borderRadius: 4, border: '1px solid var(--border-strong)' }}>
              <option value={1}>Monday</option>
              <option value={0}>Sunday</option>
            </select>
          </label>
        </div>
      </div>

      <div className="calendar-desktop" style={{ overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
          <thead>
            <tr>
              <th style={th}>Meal</th>
              {dates.map((d) => {
                const isSelected = selectedDate === d;
                return (
                  <th
                    key={d}
                    onClick={() => setSelectedDate(d)}
                    onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setSelectedDate(d); } }}
                    role="button"
                    tabIndex={0}
                    aria-label={`View details for ${dayLabel(d)}`}
                    title="Click to view who is in/out"
                    style={{ ...th, background: isSelected ? 'var(--selection-bg)' : isPast(d) ? 'var(--past-bg)' : 'var(--surface-subtle)', cursor: 'pointer', userSelect: 'none', outline: isSelected ? '2px solid var(--selection-border)' : 'none', outlineOffset: -2 }}
                  >
                    {dayLabel(d)}<br /><span style={{ fontSize: 11, color: 'var(--text-muted)' }}>{d}</span>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {MEALS.map((meal) => (
              <tr key={meal}>
                <td style={{ ...td, fontWeight: 600, textTransform: 'capitalize', background: 'var(--surface-subtle)' }}>{meal}</td>
                {dates.map((date) => {
                  const key = `${date}-${meal}`;
                  const status = myStatuses[key] || null;
                  const aggregates = data[date]?.[meal] || [];
                  const inCount = aggregates.filter((a) => a.status === 'in').length;
                  const outCount = aggregates.filter((a) => a.status === 'out').length;
                  const notSet = members.length - aggregates.length;
                  const past = isPast(date);
                  return (
                    <td key={date} style={{ ...td, background: past ? 'var(--past-bg)' : 'var(--surface)', textAlign: 'center' }}>
                      <button
                        onClick={() => toggle(date, meal)}
                        disabled={past}
                        aria-pressed={status !== null}
                        title={past ? 'Past date — read only' : status === null ? 'Click to mark In' : status === 'in' ? 'Click to mark Out' : 'Click to clear'}
                        style={{
                          width: '100%',
                          padding: '10px 4px',
                          borderRadius: 6,
                          border: '1px solid',
                          cursor: past ? 'not-allowed' : 'pointer',
                          borderColor: status === 'in' ? 'var(--success-border)' : status === 'out' ? 'var(--danger-border)' : 'var(--border)',
                          background: status === 'in' ? 'var(--success-bg)' : status === 'out' ? 'var(--danger-bg)' : 'var(--surface)',
                          color: status === 'in' ? 'var(--success-text)' : status === 'out' ? 'var(--danger-text)' : 'var(--text-muted)',
                          fontWeight: 600,
                        }}
                      >
                        {status === 'in' ? '✓ In' : status === 'out' ? '✗ Out' : '– Not set'}
                      </button>
                      <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 4 }}>{inCount} In · {outCount} Out · {notSet} Not set</div>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="calendar-mobile" style={{ padding: 12, background: 'var(--surface-subtle)' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {dates.map((date) => {
            const past = isPast(date);
            return (
              <div
                key={date}
                style={{
                  border: '1px solid var(--border)',
                  borderRadius: 8,
                  background: past ? 'var(--past-bg)' : 'var(--surface)',
                  overflow: 'hidden',
                }}
              >
                <div
                  onClick={() => setSelectedDate(date)}
                  onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setSelectedDate(date); } }}
                  role="button"
                  tabIndex={0}
                  aria-label={`View details for ${dayLabel(date)}`}
                  title="Click to view who is in/out"
                  style={{
                    padding: '10px 12px',
                    borderBottom: '1px solid var(--border)',
                    background: selectedDate === date ? 'var(--selection-bg)' : past ? 'var(--surface-muted)' : 'var(--surface-subtle)',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    cursor: 'pointer',
                    userSelect: 'none',
                  }}
                >
                  <span style={{ fontWeight: 700, fontSize: 14, color: past ? 'var(--text-muted)' : 'var(--text)' }}>{dayLabel(date)}</span>
                  <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>{date}{past ? ' · past' : ''} · tap for details</span>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: 10 }}>
                  {MEALS.map((meal) => {
                    const key = `${date}-${meal}`;
                    const status = myStatuses[key] || null;
                    const aggregates = data[date]?.[meal] || [];
                    const inCount = aggregates.filter((a) => a.status === 'in').length;
                    const outCount = aggregates.filter((a) => a.status === 'out').length;
                    const notSet = members.length - aggregates.length;
                    return (
                      <div
                        key={meal}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 10,
                          padding: '8px 10px',
                          border: '1px solid var(--border)',
                          borderRadius: 8,
                          background: 'var(--surface)',
                        }}
                      >
                        <span style={{ width: 78, fontSize: 13, fontWeight: 600, textTransform: 'capitalize', color: 'var(--text-secondary)', flexShrink: 0 }}>{meal}</span>
                        <button
                          onClick={() => toggle(date, meal)}
                          disabled={past}
                          aria-pressed={status !== null}
                          aria-label={`${dayLabel(date)} ${meal} ${status || 'not set'}`}
                          title={past ? 'Past date — read only' : status === null ? 'Click to mark In' : status === 'in' ? 'Click to mark Out' : 'Click to clear'}
                          style={{
                            flex: 1,
                            padding: '8px 6px',
                            borderRadius: 6,
                            border: '1px solid',
                            cursor: past ? 'not-allowed' : 'pointer',
                            borderColor: status === 'in' ? 'var(--success-border)' : status === 'out' ? 'var(--danger-border)' : 'var(--border)',
                            background: status === 'in' ? 'var(--success-bg)' : status === 'out' ? 'var(--danger-bg)' : 'var(--surface)',
                            color: status === 'in' ? 'var(--success-text)' : status === 'out' ? 'var(--danger-text)' : 'var(--text-muted)',
                            fontWeight: 600,
                            fontSize: 13,
                          }}
                        >
                          {status === 'in' ? '✓ In' : status === 'out' ? '✗ Out' : '– Not set'}
                        </button>
                        <span style={{ fontSize: 11, color: 'var(--text-muted)', textAlign: 'right', minWidth: 88, flexShrink: 0 }}>
                          {inCount} In · {outCount} Out<br />{notSet} Not set
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {members.length > 0 && (
        <div style={{ padding: '10px 16px', borderTop: '1px solid var(--border)', fontSize: 12, color: 'var(--text-muted)' }}>
          Members: {members.map((m) => m.name).join(', ')}
        </div>
      )}

      {selectedDate && (() => {
        const details = getDayDetails(selectedDate);
        return (
          <div
            onClick={() => setSelectedDate(null)}
            style={{ position: 'fixed', inset: 0, background: 'var(--overlay)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 50, padding: 16 }}
            aria-hidden="false"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              role="dialog"
              aria-modal="true"
              aria-label={`Details for ${dayLabel(selectedDate)}`}
              style={{ background: 'var(--surface)', borderRadius: 12, maxWidth: 520, width: '100%', maxHeight: '85vh', overflow: 'auto', boxShadow: 'var(--shadow)', border: '1px solid var(--border)' }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '16px 18px', borderBottom: '1px solid var(--border)', position: 'sticky', top: 0, background: 'var(--surface)', borderRadius: '12px 12px 0 0' }}>
                <div>
                  <div style={{ fontWeight: 700, fontSize: 16, color: 'var(--text-strong)' }}>{dayLabel(selectedDate)}</div>
                  <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{selectedDate}</div>
                </div>
                <button onClick={() => setSelectedDate(null)} aria-label="Close" style={{ border: '1px solid var(--border-strong)', background: 'var(--surface)', color: 'var(--text)', borderRadius: 8, padding: '6px 10px', cursor: 'pointer', fontSize: 13 }}>✕ Close</button>
              </div>
              <div style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 14 }}>
                {MEALS.map((meal) => {
                  const { inList, outList, notSetList } = details[meal];
                  return (
                    <div key={meal} style={{ border: '1px solid var(--border)', borderRadius: 10, overflow: 'hidden' }}>
                      <div style={{ padding: '10px 12px', background: 'var(--surface-subtle)', borderBottom: '1px solid var(--border)', fontWeight: 700, textTransform: 'capitalize', fontSize: 14, color: 'var(--text)' }}>{meal}</div>
                      <div style={{ padding: '10px 12px', display: 'flex', flexDirection: 'column', gap: 8, fontSize: 13 }}>
                        <div>
                          <span style={{ fontWeight: 600, color: 'var(--success-text)' }}>✓ In ({inList.length}): </span>
                          <span style={{ color: 'var(--text-secondary)' }}>{inList.length ? inList.map((p) => p.name).join(', ') : '— none'}</span>
                        </div>
                        <div>
                          <span style={{ fontWeight: 600, color: 'var(--danger-text)' }}>✗ Out ({outList.length}): </span>
                          <span style={{ color: 'var(--text-secondary)' }}>{outList.length ? outList.map((p) => p.name).join(', ') : '— none'}</span>
                        </div>
                        <div>
                          <span style={{ fontWeight: 600, color: 'var(--text-muted)' }}>– Not set ({notSetList.length}): </span>
                          <span style={{ color: 'var(--text-secondary)' }}>{notSetList.length ? notSetList.map((p) => p.name).join(', ') : '— none'}</span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}

const th = { padding: '10px 8px', borderBottom: '1px solid var(--border)', borderRight: '1px solid var(--border)', fontSize: 12, fontWeight: 600, background: 'var(--surface-subtle)', textAlign: 'center', minWidth: 110 };
const td = { padding: '8px', borderBottom: '1px solid var(--border)', borderRight: '1px solid var(--border)', verticalAlign: 'top' };
const btn = { padding: '6px 10px', border: '1px solid var(--border-strong)', borderRadius: 6, background: 'var(--surface)', color: 'var(--text)', cursor: 'pointer', fontSize: 13 };
