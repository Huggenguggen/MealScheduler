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

  if (!group) return <div style={{ padding: 24, color: '#64748b' }}>Select a group to view its weekly schedule.</div>;

  const dates = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));

  return (
    <div style={{ border: '1px solid #e2e8f0', borderRadius: 8, background: '#fff', overflow: 'hidden' }}>
      <style>{`
        .calendar-desktop { display: block; }
        .calendar-mobile { display: none; }
        @media (max-width: 768px) {
          .calendar-desktop { display: none !important; }
          .calendar-mobile { display: block !important; }
        }
      `}</style>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px 16px', borderBottom: '1px solid #e2e8f0', flexWrap: 'wrap', gap: 8 }}>
        <div>
          <h3 style={{ fontSize: 16 }}>{group.name} <span style={{ fontWeight: 400, color: '#64748b', fontSize: 13 }}>· {group.join_code}</span></h3>
          <div style={{ fontSize: 13, color: '#64748b' }}>{formatRange(weekStart)} · {saving && <span style={{ color: '#059669' }}>{saving}</span>}</div>
        </div>
        <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
          <button onClick={prevWeek} style={btn}>‹ Prev</button>
          <button onClick={goToday} style={btn}>Today</button>
          <button onClick={nextWeek} style={btn}>Next ›</button>
          <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, marginLeft: 8 }}>
            Start:
            <select value={firstDay} onChange={(e) => setFirstDay(parseInt(e.target.value, 10))} style={{ padding: '4px 6px', borderRadius: 4, border: '1px solid #cbd5e1' }}>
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
              {dates.map((d) => (
                <th key={d} style={{ ...th, background: isPast(d) ? '#f1f5f9' : '#f8fafc' }}>{dayLabel(d)}<br /><span style={{ fontSize: 11, color: '#64748b' }}>{d}</span></th>
              ))}
            </tr>
          </thead>
          <tbody>
            {MEALS.map((meal) => (
              <tr key={meal}>
                <td style={{ ...td, fontWeight: 600, textTransform: 'capitalize', background: '#f8fafc' }}>{meal}</td>
                {dates.map((date) => {
                  const key = `${date}-${meal}`;
                  const status = myStatuses[key] || null;
                  const aggregates = data[date]?.[meal] || [];
                  const inCount = aggregates.filter((a) => a.status === 'in').length;
                  const outCount = aggregates.filter((a) => a.status === 'out').length;
                  const notSet = members.length - aggregates.length;
                  const past = isPast(date);
                  return (
                    <td key={date} style={{ ...td, background: past ? '#f1f5f9' : '#fff', textAlign: 'center' }}>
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
                          borderColor: status === 'in' ? '#86efac' : status === 'out' ? '#fca5a5' : '#e2e8f0',
                          background: status === 'in' ? '#dcfce7' : status === 'out' ? '#fee2e2' : '#fff',
                          color: status === 'in' ? '#166534' : status === 'out' ? '#991b1b' : '#64748b',
                          fontWeight: 600,
                        }}
                      >
                        {status === 'in' ? '✓ In' : status === 'out' ? '✗ Out' : '– Not set'}
                      </button>
                      <div style={{ fontSize: 11, color: '#64748b', marginTop: 4 }}>{inCount} In · {outCount} Out · {notSet} Not set</div>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="calendar-mobile" style={{ padding: 12, background: '#f8fafc' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {dates.map((date) => {
            const past = isPast(date);
            return (
              <div
                key={date}
                style={{
                  border: '1px solid #e2e8f0',
                  borderRadius: 8,
                  background: past ? '#f1f5f9' : '#fff',
                  overflow: 'hidden',
                }}
              >
                <div
                  style={{
                    padding: '10px 12px',
                    borderBottom: '1px solid #e2e8f0',
                    background: past ? '#e2e8f0' : '#f8fafc',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                  }}
                >
                  <span style={{ fontWeight: 700, fontSize: 14, color: past ? '#64748b' : '#1e293b' }}>{dayLabel(date)}</span>
                  <span style={{ fontSize: 12, color: '#64748b' }}>{date}{past ? ' · past' : ''}</span>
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
                          border: '1px solid #f1f5f9',
                          borderRadius: 8,
                          background: '#fff',
                        }}
                      >
                        <span style={{ width: 78, fontSize: 13, fontWeight: 600, textTransform: 'capitalize', color: '#334155', flexShrink: 0 }}>{meal}</span>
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
                            borderColor: status === 'in' ? '#86efac' : status === 'out' ? '#fca5a5' : '#e2e8f0',
                            background: status === 'in' ? '#dcfce7' : status === 'out' ? '#fee2e2' : '#fff',
                            color: status === 'in' ? '#166534' : status === 'out' ? '#991b1b' : '#64748b',
                            fontWeight: 600,
                            fontSize: 13,
                          }}
                        >
                          {status === 'in' ? '✓ In' : status === 'out' ? '✗ Out' : '– Not set'}
                        </button>
                        <span style={{ fontSize: 11, color: '#64748b', textAlign: 'right', minWidth: 88, flexShrink: 0 }}>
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
        <div style={{ padding: '10px 16px', borderTop: '1px solid #e2e8f0', fontSize: 12, color: '#64748b' }}>
          Members: {members.map((m) => m.name).join(', ')}
        </div>
      )}
    </div>
  );
}

const th = { padding: '10px 8px', borderBottom: '1px solid #e2e8f0', borderRight: '1px solid #e2e8f0', fontSize: 12, fontWeight: 600, background: '#f8fafc', textAlign: 'center', minWidth: 110 };
const td = { padding: '8px', borderBottom: '1px solid #e2e8f0', borderRight: '1px solid #e2e8f0', verticalAlign: 'top' };
const btn = { padding: '6px 10px', border: '1px solid #cbd5e1', borderRadius: 6, background: '#fff', cursor: 'pointer', fontSize: 13 };
