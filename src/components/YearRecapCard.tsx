import React, { useMemo, useState } from 'react';
import { CalendarDays, Sparkles, Trophy } from 'lucide-react';
import type { Exercise, WorkoutSession } from '../types';
import { computeYearRecap, getAvailableRecapYears } from '../store/analytics';
import { getMuscleIconSrc } from '../utils/exerciseVisuals';
import { triggerHaptic } from '../utils/haptics';

type RecapTab = 'resumen' | 'top' | 'budo';

const MONTH_LABELS = ['E', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];
const MONTH_NAMES = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
];

function formatTonnage(kg: number): string {
  if (kg >= 1000) {
    return `${(kg / 1000).toFixed(1).replace('.', ',')} t`;
  }
  return `${Math.round(kg)} kg`;
}

function formatTotalTime(minutes: number): string {
  if (minutes < 60) return `${minutes}m`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m > 0 ? `${h}h ${m}m` : `${h}h`;
}

export const YearRecapCard: React.FC<{
  sessions: WorkoutSession[];
  exercises: Exercise[];
}> = ({ sessions, exercises }) => {
  const years = useMemo(() => getAvailableRecapYears(sessions), [sessions]);
  const [selectedYear, setSelectedYear] = useState<number>(() => years[0] ?? new Date().getFullYear());
  const [tab, setTab] = useState<RecapTab>('resumen');

  const activeYear = years.includes(selectedYear) ? selectedYear : years[0];

  const stats = useMemo(() => {
    if (activeYear === undefined) return null;
    return computeYearRecap(sessions, exercises, activeYear);
  }, [sessions, exercises, activeYear]);

  if (!stats || years.length === 0) return null;

  const maxMonthCount = Math.max(...stats.monthlyCounts, 1);

  const footTrend = (() => {
    const fp = stats.footPain;
    if (!fp || fp.firstAvg === null || fp.recentAvg === null) return null;
    const diff = Math.round((fp.recentAvg - fp.firstAvg) * 10) / 10;
    if (diff <= -0.4) {
      return { label: 'Mejorando', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' };
    }
    if (diff >= 0.4) {
      return { label: 'Más sensible', cls: 'bg-rose-50 text-rose-700 border-rose-200' };
    }
    return { label: 'Estable', cls: 'bg-amber-50 text-amber-800 border-amber-200' };
  })();

  const breakdownParts = [
    `${stats.gymSessions} Gym`,
    ...(stats.kendoSessions > 0 ? [`${stats.kendoSessions} Kendo`] : []),
    ...(stats.rehabSessions > 0 ? [`${stats.rehabSessions} Rehab`] : []),
  ];

  return (
    <section className="rounded-2xl border border-indigo-200/80 bg-gradient-to-br from-white via-white to-indigo-50/50 p-3.5 shadow-xs">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-xl bg-indigo-600 text-white">
            <Sparkles className="h-3.5 w-3.5" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-slate-900">
              Resumen anual {stats.year}
            </h2>
            <p className="text-[11px] text-slate-500">
              {stats.activeWeeks}{' '}
              {stats.activeWeeks === 1 ? 'semana activa' : 'semanas activas'} · racha máx.{' '}
              {stats.longestStreakWeeks} sem.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {years.length > 1 && (
            <select
              aria-label="Año del resumen"
              value={stats.year}
              onChange={(e) => {
                triggerHaptic('selection');
                setSelectedYear(Number(e.target.value));
              }}
              className="tabular-nums rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-semibold text-slate-700 focus:border-indigo-500 focus:outline-none"
            >
              {years.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          )}

          <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-0.5">
            {([
              ['resumen', 'Resumen'],
              ['top', 'Top'],
              ['budo', 'Pie & Budo'],
            ] as const).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => {
                  triggerHaptic('selection');
                  setTab(key);
                }}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                  tab === key
                    ? 'bg-white text-indigo-700 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {tab === 'resumen' && (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <div className="rounded-xl border border-slate-100 bg-white/90 px-3 py-2">
              <p className="text-[10px] font-semibold uppercase text-slate-400">
                Sesiones
              </p>
              <p className="tabular-nums text-base font-bold text-slate-900">
                {stats.totalSessions}
              </p>
              <p className="truncate text-[10px] font-medium text-slate-500">
                {breakdownParts.join(' · ')}
              </p>
            </div>
            <div className="rounded-xl border border-slate-100 bg-white/90 px-3 py-2">
              <p className="text-[10px] font-semibold uppercase text-slate-400">
                Tonelaje
              </p>
              <p className="tabular-nums text-base font-bold text-indigo-700">
                {formatTonnage(stats.totalTonnageKg)}
              </p>
              <p className="text-[10px] font-medium text-slate-500">
                Series efectivas
              </p>
            </div>
            <div className="rounded-xl border border-slate-100 bg-white/90 px-3 py-2">
              <p className="text-[10px] font-semibold uppercase text-slate-400">
                Series y PRs
              </p>
              <p className="tabular-nums text-base font-bold text-slate-900">
                {stats.totalEffectiveSets}
              </p>
              <p className="inline-flex items-center gap-1 text-[10px] font-semibold text-amber-700">
                <Trophy className="h-2.5 w-2.5 text-amber-600" />
                {stats.prCount} PR{stats.prCount === 1 ? '' : 's'}
              </p>
            </div>
            <div className="rounded-xl border border-slate-100 bg-white/90 px-3 py-2">
              <p className="text-[10px] font-semibold uppercase text-slate-400">
                Tiempo y racha
              </p>
              <p className="tabular-nums text-base font-bold text-slate-900">
                {stats.estimatedTimeSessions > 0 ? '~' : ''}
                {formatTotalTime(stats.totalMinutes)}
              </p>
              <p className="text-[10px] font-medium text-slate-500">
                {stats.estimatedTimeSessions > 0
                  ? `${stats.estimatedTimeSessions} est. · `
                  : ''}
                Racha {stats.longestStreakWeeks}s
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-slate-100 bg-white/80 px-3 py-2.5">
            <div className="mb-2 flex items-center justify-between text-[11px]">
              <span className="font-semibold text-slate-700">
                Actividad por mes
              </span>
              <span className="tabular-nums text-slate-400">
                Máx. {maxMonthCount} {maxMonthCount === 1 ? 'sesión' : 'sesiones'}
              </span>
            </div>
            <div className="grid grid-cols-12 items-end gap-1.5 h-14">
              {stats.monthlyCounts.map((count, idx) => {
                const heightPct =
                  count > 0 ? Math.max(18, Math.round((count / maxMonthCount) * 100)) : 6;
                return (
                  <div
                    key={MONTH_NAMES[idx]}
                    title={`${MONTH_NAMES[idx]}: ${count} ${count === 1 ? 'sesión' : 'sesiones'}`}
                    className="flex h-full flex-col items-center justify-end gap-1"
                  >
                    <div
                      className={`w-full rounded-t-md transition-all ${
                        count > 0 ? 'bg-indigo-500' : 'bg-slate-200/80'
                      }`}
                      style={{ height: `${heightPct}%` }}
                    />
                    <span className="text-[9px] font-semibold text-slate-400">
                      {MONTH_LABELS[idx]}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {tab === 'top' && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="rounded-xl border border-slate-100 bg-white/90 p-3">
            <p className="mb-2 text-[11px] font-bold uppercase tracking-wide text-slate-400">
              Top ejercicios
            </p>
            {stats.topExercises.length > 0 ? (
              <div className="space-y-2">
                {stats.topExercises.map((ex, i) => (
                  <div
                    key={ex.exerciseId}
                    className="flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="tabular-nums flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-indigo-50 text-[10px] font-bold text-indigo-700">
                        {i + 1}
                      </span>
                      <span className="truncate font-semibold text-slate-800">
                        {ex.name}
                      </span>
                    </div>
                    <span className="tabular-nums shrink-0 text-[11px] text-slate-500">
                      {ex.sessionsCount} ses. · {ex.effectiveSets} s
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-500">Sin ejercicios registrados.</p>
            )}
          </div>

          <div className="space-y-2.5">
            <div className="rounded-xl border border-slate-100 bg-white/90 p-3">
              <p className="mb-2 text-[11px] font-bold uppercase tracking-wide text-slate-400">
                Grupos más trabajados
              </p>
              {stats.topMuscleGroups.length > 0 ? (
                <div className="space-y-1.5">
                  {stats.topMuscleGroups.map((m) => (
                    <div
                      key={m.group}
                      className="flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <img
                          src={getMuscleIconSrc(m.group)}
                          alt={m.label}
                          className="h-6 w-6 shrink-0 object-contain"
                        />
                        <span className="truncate font-semibold text-slate-800">
                          {m.label}
                        </span>
                      </div>
                      <span className="tabular-nums font-bold text-indigo-700">
                        {m.sets} s
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-500">Sin series efectivas.</p>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-xl border border-slate-100 bg-white/90 px-3 py-2">
                <p className="flex items-center gap-1 text-[10px] font-semibold uppercase text-slate-400">
                  <CalendarDays className="h-3 w-3" />
                  Día favorito
                </p>
                <p className="mt-0.5 text-xs font-bold text-slate-800">
                  {stats.favoriteWeekday
                    ? `${stats.favoriteWeekday.label} (${stats.favoriteWeekday.count})`
                    : '—'}
                </p>
              </div>
              <div className="rounded-xl border border-slate-100 bg-white/90 px-3 py-2">
                <p className="text-[10px] font-semibold uppercase text-slate-400">
                  RPE medio anual
                </p>
                <p className="tabular-nums mt-0.5 text-xs font-bold text-indigo-700">
                  {stats.avgRpe !== null ? `@${stats.avgRpe}` : '—'}
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === 'budo' && (
        <div className="space-y-2.5">
          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-xl border border-teal-100 bg-teal-50/60 px-3 py-2">
              <p className="text-[10px] font-semibold uppercase text-teal-700">
                Sesiones Kendo
              </p>
              <p className="tabular-nums text-base font-bold text-teal-900">
                {stats.kendoSessions}
              </p>
            </div>
            <div className="rounded-xl border border-emerald-100 bg-emerald-50/60 px-3 py-2">
              <p className="text-[10px] font-semibold uppercase text-emerald-700">
                Sesiones Rehab pie
              </p>
              <p className="tabular-nums text-base font-bold text-emerald-900">
                {stats.rehabSessions}
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-slate-100 bg-white/90 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-bold text-slate-800">
                Evolución del dolor de pies
              </p>
              {footTrend && (
                <span
                  className={`rounded-md border px-2 py-0.5 text-[10px] font-bold ${footTrend.cls}`}
                >
                  {footTrend.label}
                </span>
              )}
            </div>

            {stats.footPain ? (
              <div className="mt-2.5 grid grid-cols-3 gap-2">
                <div className="rounded-lg bg-slate-50 px-2.5 py-1.5">
                  <p className="text-[10px] font-semibold uppercase text-slate-400">
                    Media ({stats.footPain.count})
                  </p>
                  <p className="tabular-nums text-sm font-bold text-slate-900">
                    {stats.footPain.avg}/10
                  </p>
                </div>
                <div className="rounded-lg bg-slate-50 px-2.5 py-1.5">
                  <p className="text-[10px] font-semibold uppercase text-slate-400">
                    Mín – Máx
                  </p>
                  <p className="tabular-nums text-sm font-bold text-slate-900">
                    {stats.footPain.min} – {stats.footPain.max}
                  </p>
                </div>
                <div className="rounded-lg bg-slate-50 px-2.5 py-1.5">
                  <p className="text-[10px] font-semibold uppercase text-slate-400">
                    Inicio → Rec.
                  </p>
                  <p className="tabular-nums text-sm font-bold text-indigo-700">
                    {stats.footPain.firstAvg !== null &&
                    stats.footPain.recentAvg !== null
                      ? `${stats.footPain.firstAvg} → ${stats.footPain.recentAvg}`
                      : '—'}
                  </p>
                </div>
              </div>
            ) : (
              <p className="mt-1.5 text-xs text-slate-500">
                Todavía no hay registros de dolor de pies (0–10) en {stats.year}.
              </p>
            )}
          </div>
        </div>
      )}
    </section>
  );
};
