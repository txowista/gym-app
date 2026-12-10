import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import type { WorkoutSession } from '../types';
import { computeSessionAvgRpe } from '../store/analytics';
import { getTodayLocalDate } from '../store/selectors';

interface WorkoutCalendarProps {
  sessions: WorkoutSession[];
  selectedDate: string | null;
  onSelectDate: (date: string | null) => void;
}

const WEEKDAYS = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];

export const WorkoutCalendar: React.FC<WorkoutCalendarProps> = ({
  sessions,
  selectedDate,
  onSelectDate,
}) => {
  const initialYm = useMemo(() => {
    const ref = sessions[0]?.date ?? getTodayLocalDate();
    const [y, m] = ref.split('-').map(Number);
    return { year: y, month: m }; // month 1..12
  }, [sessions]);

  const [ym, setYm] = useState(initialYm);

  const sessionsByDate = useMemo(() => {
    const map = new Map<string, WorkoutSession[]>();
    for (const s of sessions) {
      const list = map.get(s.date) ?? [];
      list.push(s);
      map.set(s.date, list);
    }
    return map;
  }, [sessions]);

  const monthPrefix = `${ym.year}-${String(ym.month).padStart(2, '0')}`;
  const monthSessions = useMemo(
    () => sessions.filter((s) => s.date.startsWith(monthPrefix)),
    [sessions, monthPrefix]
  );

  const monthMinutes = useMemo(
    () =>
      monthSessions.reduce(
        (acc, s) => acc + Math.round((s.durationSeconds ?? 0) / 60),
        0
      ),
    [monthSessions]
  );

  const monthAvgRpe = useMemo(() => {
    const vals = monthSessions
      .filter((s) => s.sessionType !== 'rehab')
      .map(computeSessionAvgRpe)
      .filter((v): v is number => v !== null);
    if (vals.length === 0) return null;
    return Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 10) / 10;
  }, [monthSessions]);

  const monthLabel = useMemo(() => {
    const d = new Date(ym.year, ym.month - 1, 1);
    return new Intl.DateTimeFormat('es-ES', {
      month: 'long',
      year: 'numeric',
    }).format(d);
  }, [ym]);

  // Build Monday-first calendar cells
  const cells = useMemo(() => {
    const firstDay = new Date(ym.year, ym.month - 1, 1);
    const daysInMonth = new Date(ym.year, ym.month, 0).getDate();
    // JS getDay(): 0=Sun..6=Sat -> convert to Mon=0..Sun=6
    const startOffset = (firstDay.getDay() + 6) % 7;

    const list: (number | null)[] = Array(startOffset).fill(null);
    for (let d = 1; d <= daysInMonth; d++) list.push(d);
    while (list.length % 7 !== 0) list.push(null);
    return list;
  }, [ym]);

  const shiftMonth = (delta: number) => {
    setYm((prev) => {
      const d = new Date(prev.year, prev.month - 1 + delta, 1);
      return { year: d.getFullYear(), month: d.getMonth() + 1 };
    });
  };

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs">
      <div className="mb-2 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => shiftMonth(-1)}
          aria-label="Mes anterior"
          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
        <h2 className="text-sm font-bold capitalize text-slate-900">{monthLabel}</h2>
        <button
          type="button"
          onClick={() => shiftMonth(1)}
          aria-label="Mes siguiente"
          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>

      {/* Month summary */}
      <div className="mb-2.5 flex flex-wrap items-center justify-center gap-1.5 text-[11px]">
        <span className="tabular-nums rounded-lg bg-slate-100 px-2 py-0.5 font-semibold text-slate-700">
          {monthSessions.length} {monthSessions.length === 1 ? 'sesión' : 'sesiones'}
        </span>
        {monthMinutes > 0 && (
          <span className="tabular-nums rounded-lg bg-slate-100 px-2 py-0.5 font-medium text-slate-600">
            {monthMinutes} min
          </span>
        )}
        {monthAvgRpe !== null && (
          <span className="tabular-nums rounded-lg bg-indigo-50 px-2 py-0.5 font-semibold text-indigo-700">
            RPE medio {monthAvgRpe}
          </span>
        )}
      </div>

      <div className="grid grid-cols-7 gap-1 text-center">
        {WEEKDAYS.map((wd) => (
          <div
            key={wd}
            className="py-1 text-[10px] font-bold uppercase text-slate-400"
          >
            {wd}
          </div>
        ))}
        {cells.map((day, idx) => {
          if (day === null) return <div key={`empty-${idx}`} className="h-8" />;
          const dateStr = `${monthPrefix}-${String(day).padStart(2, '0')}`;
          const daySessions = sessionsByDate.get(dateStr) ?? [];
          const hasSes = daySessions.length > 0;
          const hasGym = daySessions.some(
            (s) => (s.sessionType ?? 'gym') === 'gym'
          );
          const hasKendo = daySessions.some(
            (s) => s.sessionType === 'kendo' || s.kendoContext === 'today'
          );
          const hasRehab = daySessions.some((s) => s.sessionType === 'rehab');
          const isOnlyKendo = hasKendo && !hasGym && !hasRehab;
          const isOnlyRehab = hasRehab && !hasGym && !hasKendo;
          const isSelected = selectedDate === dateStr;
          return (
            <button
              key={dateStr}
              type="button"
              disabled={!hasSes}
              onClick={() => onSelectDate(isSelected ? null : dateStr)}
              className={`tabular-nums relative flex h-8 items-center justify-center rounded-lg text-xs transition ${
                isSelected
                  ? 'bg-indigo-600 font-bold text-white shadow-xs'
                  : isOnlyKendo
                  ? 'bg-teal-100 font-bold text-teal-800 hover:bg-teal-200'
                  : isOnlyRehab
                  ? 'bg-emerald-100 font-bold text-emerald-800 hover:bg-emerald-200'
                  : hasSes
                  ? 'bg-indigo-100 font-bold text-indigo-800 hover:bg-indigo-200'
                  : 'text-slate-400'
              }`}
            >
              {day}
              {hasRehab && (hasGym || hasKendo) && (
                <span
                  title="Incluye Rehab pie"
                  className={`absolute bottom-0.5 left-0.5 h-1.5 w-1.5 rounded-full ${
                    isSelected ? 'bg-emerald-200' : 'bg-emerald-500'
                  }`}
                />
              )}
              {(hasGym || hasRehab) && hasKendo && (
                <span
                  title="Incluye Kendo"
                  className={`absolute bottom-0.5 right-0.5 h-1.5 w-1.5 rounded-full ${
                    isSelected ? 'bg-teal-200' : 'bg-teal-500'
                  }`}
                />
              )}
            </button>
          );
        })}
      </div>

      {selectedDate && (
        <button
          type="button"
          onClick={() => onSelectDate(null)}
          className="mt-2.5 flex w-full items-center justify-center gap-1 rounded-xl border border-slate-200 bg-slate-50 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
        >
          <X className="h-3.5 w-3.5" />
          Quitar filtro de fecha ({selectedDate})
        </button>
      )}
    </section>
  );
};
