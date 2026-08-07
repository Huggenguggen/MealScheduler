import { createContext, useContext, useEffect, useState } from 'react';
import { getWeekStart } from '../utils/week.js';
import { apiFetch } from '../utils/api.js';

const WeekCtx = createContext(null);

export function WeekProvider({ children }) {
  const [firstDay, setFirstDayState] = useState(() => {
    const v = localStorage.getItem('firstDay');
    return v !== null ? parseInt(v, 10) : 1;
  });
  const [weekStart, setWeekStart] = useState(() => getWeekStart(new Date(), firstDay));

  useEffect(() => {
    setWeekStart(getWeekStart(new Date(), firstDay));
  }, [firstDay]);

  async function setFirstDay(v) {
    setFirstDayState(v);
    localStorage.setItem('firstDay', String(v));
    try {
      await apiFetch('/auth/settings', { method: 'PATCH', body: { first_day: v } });
    } catch {
      // ignore if not authed
    }
  }

  function prevWeek() {
    const d = new Date(weekStart + 'T00:00:00');
    d.setDate(d.getDate() - 7);
    setWeekStart(getWeekStart(d, firstDay));
  }
  function nextWeek() {
    const d = new Date(weekStart + 'T00:00:00');
    d.setDate(d.getDate() + 7);
    setWeekStart(getWeekStart(d, firstDay));
  }
  function goToday() {
    setWeekStart(getWeekStart(new Date(), firstDay));
  }

  return (
    <WeekCtx.Provider value={{ firstDay, setFirstDay, weekStart, prevWeek, nextWeek, goToday }}>
      {children}
    </WeekCtx.Provider>
  );
}

export function useWeek() {
  return useContext(WeekCtx);
}
