import React, { useMemo } from 'react';
import { CheckCircle2, Copy, Trophy, X } from 'lucide-react';
import type { Program, WorkoutSession } from '../types';
import { computeSessionSummary } from '../store/analytics';
import { formatDateFull } from '../store/selectors';

interface WorkoutSummaryModalProps {
  session: WorkoutSession;
  allSessions: WorkoutSession[];
  program: Program | null;
  onCopyAiSummary: () => Promise<void> | void;
  onClose: () => void;
}

export const WorkoutSummaryModal: React.FC<WorkoutSummaryModalProps> = ({
  session,
  allSessions,
  onCopyAiSummary,
  onClose,
}) => {
  const summary = useMemo(
    () => computeSessionSummary(session, allSessions),
    [session, allSessions]
  );

  const isKendoOnly =
    session.sessionType === 'kendo' && session.exercises.length === 0;
  const isRehab = session.sessionType === 'rehab';

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/45 sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-t-2xl bg-white p-5 shadow-xl sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
              <CheckCircle2 className="h-6 w-6" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                {isKendoOnly
                  ? '¡Sesión de Kendo guardada!'
                  : isRehab
                  ? '¡Rehab de pie guardada!'
                  : '¡Entrenamiento guardado!'}
              </h2>
              <p className="text-xs capitalize text-slate-500">
                {formatDateFull(session.date)} · {session.dayName}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* 2x2 metrics */}
        <div className="mt-4 grid grid-cols-2 gap-2.5">
          <div className="rounded-xl bg-slate-50 px-3 py-2.5">
            <p className="text-[10px] font-semibold uppercase text-slate-400">
              Duración
            </p>
            <p className="tabular-nums text-sm font-bold text-slate-900">
              {summary.durationMinutes > 0 ? `${summary.durationMinutes} min` : '—'}
            </p>
          </div>
          <div className="rounded-xl bg-slate-50 px-3 py-2.5">
            <p className="text-[10px] font-semibold uppercase text-slate-400">
              {isKendoOnly || isRehab ? 'Modalidad' : 'Series efectivas'}
            </p>
            <p className="tabular-nums text-sm font-bold text-slate-900">
              {isKendoOnly
                ? 'Kendo / Budo'
                : isRehab
                ? `Rehab pie (${summary.exerciseCount} ej.)`
                : `${summary.effectiveSets} (${summary.exerciseCount} ej.)`}
            </p>
          </div>
          <div className="rounded-xl bg-slate-50 px-3 py-2.5">
            <p className="text-[10px] font-semibold uppercase text-slate-400">
              {isRehab ? 'Series completadas' : 'Tonelaje total'}
            </p>
            <p className="tabular-nums text-sm font-bold text-slate-900">
              {isRehab
                ? `${summary.effectiveSets} series`
                : summary.totalTonnageKg > 0
                ? `${summary.totalTonnageKg.toLocaleString('es-ES')} kg`
                : '—'}
            </p>
          </div>
          <div className="rounded-xl bg-slate-50 px-3 py-2.5">
            <p className="text-[10px] font-semibold uppercase text-slate-400">
              RPE medio
            </p>
            <p className="tabular-nums text-sm font-bold text-indigo-700">
              {summary.avgRpe !== null ? `@${summary.avgRpe}` : '—'}
            </p>
          </div>
        </div>

        {/* Context badges */}
        {(session.kendoContext && session.kendoContext !== 'none') ||
        session.footPain !== undefined ||
        session.energy !== undefined ? (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {session.kendoContext && session.kendoContext !== 'none' && (
              <span className="rounded-lg border border-teal-200 bg-teal-50 px-2 py-0.5 text-[11px] font-semibold text-teal-800">
                {session.kendoContext === 'today' ? 'Kendo hoy' : 'Kendo ayer'}
              </span>
            )}
            {session.footPain !== undefined && (
              <span
                className={`tabular-nums rounded-lg px-2 py-0.5 text-[11px] font-bold ${
                  session.footPain <= 2
                    ? 'bg-emerald-50 text-emerald-700'
                    : session.footPain <= 4
                    ? 'bg-amber-50 text-amber-800'
                    : 'bg-rose-50 text-rose-700'
                }`}
              >
                Pies {session.footPain}/10
              </span>
            )}
            {session.energy !== undefined && (
              <span className="tabular-nums rounded-lg bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                Energía {session.energy}/5
              </span>
            )}
          </div>
        ) : null}

        {/* PRs achieved */}
        {summary.prsAchieved.length > 0 && (
          <div className="mt-3.5 rounded-2xl border border-amber-200 bg-amber-50/80 p-3">
            <div className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-amber-900">
              <Trophy className="h-4 w-4 text-amber-600" />
              {summary.prsAchieved.length === 1
                ? '1 nuevo PR conseguido hoy'
                : `${summary.prsAchieved.length} nuevos PRs conseguidos hoy`}
            </div>
            <ul className="space-y-1 text-xs text-amber-950">
              {summary.prsAchieved.map((pr) => (
                <li key={pr.exerciseId} className="flex items-baseline justify-between gap-2">
                  <span className="truncate font-semibold">{pr.exerciseName}</span>
                  <span className="tabular-nums shrink-0 text-[11px] text-amber-800">
                    {pr.summary}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="mt-5 flex gap-2">
          <button
            type="button"
            onClick={() => void onCopyAiSummary()}
            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 py-2.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
          >
            <Copy className="h-3.5 w-3.5" />
            Copiar resumen IA
          </button>
          <button
            type="button"
            onClick={onClose}
            className="flex-1 rounded-xl bg-indigo-600 py-2.5 text-xs font-semibold text-white hover:bg-indigo-700"
          >
            Ver historial
          </button>
        </div>
      </div>
    </div>
  );
};
