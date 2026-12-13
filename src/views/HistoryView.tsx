import React, { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  Edit3,
  MessageSquare,
  Search,
  Trash2,
  Trophy,
} from 'lucide-react';
import type { WorkoutSession } from '../types';
import { useApp } from '../store/AppContext';
import {
  formatDateFull,
  formatSetSingle,
  formatSetsCompact,
  sortSessionsDesc,
} from '../store/selectors';
import {
  buildAiSummaryMarkdown,
  computePRMap,
  computeSessionAvgRpe,
} from '../store/analytics';
import { rpeBadgeClass } from '../components/RpePicker';
import { ExerciseThumbnail } from '../components/ExerciseThumbnail';
import { WorkoutCalendar } from '../components/WorkoutCalendar';
import { copyTextToClipboard } from '../utils/clipboard';

interface HistoryViewProps {
  onEditSession: (session: WorkoutSession) => void;
}

export const HistoryView: React.FC<HistoryViewProps> = ({ onEditSession }) => {
  const { sessions, exercises, program, deleteSession, showToast } = useApp();
  const [query, setQuery] = useState('');
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(
    () => sessions[0]?.id ?? null
  );
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const exMap = useMemo(() => new Map(exercises.map((e) => [e.id, e])), [exercises]);
  const { prKeys, prCountBySession } = useMemo(
    () => computePRMap(sessions),
    [sessions]
  );

  const filtered = useMemo(() => {
    const sorted = sortSessionsDesc(sessions);
    const q = query.trim().toLowerCase();
    return sorted.filter((s) => {
      if (selectedDate && s.date !== selectedDate) return false;
      if (!q) return true;
      if (s.dayName.toLowerCase().includes(q)) return true;
      if (s.date.includes(q)) return true;
      if (s.note?.toLowerCase().includes(q)) return true;
      return s.exercises.some(
        (e) =>
          e.exerciseName.toLowerCase().includes(q) ||
          e.note?.toLowerCase().includes(q)
      );
    });
  }, [sessions, query, selectedDate]);

  const handleDelete = async (id: string) => {
    await deleteSession(id);
    setConfirmDeleteId(null);
    showToast('Sesión eliminada');
  };

  const handleCopyAiSummary = async () => {
    const md = buildAiSummaryMarkdown(sessions, program);
    const ok = await copyTextToClipboard(md);
    showToast(
      ok
        ? 'Resumen copiado para pegar en tu IA'
        : 'No se pudo copiar al portapapeles'
    );
  };

  return (
    <div className="space-y-4 pb-28">
      <header className="pt-1">
        <p className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
          Registro
        </p>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-baseline gap-2.5">
            <h1 className="text-xl font-bold tracking-tight text-slate-900 md:text-2xl">
              Historial
            </h1>
            <span className="text-xs font-medium text-slate-500">
              {sessions.length} sesiones
            </span>
          </div>
          <button
            type="button"
            onClick={handleCopyAiSummary}
            className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
          >
            <Copy className="h-3.5 w-3.5" />
            Resumen IA
          </button>
        </div>
      </header>

      <div className="space-y-4 md:grid md:grid-cols-[290px_1fr] md:items-start md:gap-5 md:space-y-0">
        <div className="space-y-3">
          <WorkoutCalendar
            sessions={sessions}
            selectedDate={selectedDate}
            onSelectDate={(d) => {
              setSelectedDate(d);
              if (d) {
                const match = sessions.find((s) => s.date === d);
                if (match) setExpandedId(match.id);
              }
            }}
          />
        </div>

        <div className="space-y-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar por ejercicio, día, nota o fecha..."
              className="w-full rounded-2xl border border-slate-200 bg-white py-2.5 pl-9 pr-3 text-sm text-slate-900 shadow-xs focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div className="space-y-2.5">
            {filtered.map((ses) => {
              const isOpen = expandedId === ses.id;
              const totalSets = ses.exercises.reduce(
                (acc, e) => acc + e.sets.length,
                0
              );
              const avgRpe = computeSessionAvgRpe(ses);
              const prCount = prCountBySession[ses.id] ?? 0;

              return (
                <article
                  key={ses.id}
                  className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs"
                >
                  <div className="flex items-start justify-between gap-2 p-3.5 hover:bg-slate-50/70">
                    <button
                      type="button"
                      onClick={() => setExpandedId(isOpen ? null : ses.id)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-xs font-medium capitalize text-slate-500">
                          {formatDateFull(ses.date)}
                        </span>
                        {ses.weekNumber !== undefined && (
                          <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-600">
                            S{ses.weekNumber}
                          </span>
                        )}
                        {ses.sessionType === 'kendo' && (
                          <span className="rounded-md border border-teal-200 bg-teal-50 px-1.5 py-0.5 text-[10px] font-bold text-teal-800">
                            Kendo
                          </span>
                        )}
                        {ses.sessionType === 'rehab' && (
                          <span className="rounded-md border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold text-emerald-800">
                            Rehab
                          </span>
                        )}
                        {ses.sessionType !== 'kendo' &&
                          ses.kendoContext &&
                          ses.kendoContext !== 'none' && (
                            <span className="rounded-md border border-teal-200 bg-teal-50 px-1.5 py-0.5 text-[10px] font-semibold text-teal-800">
                              {ses.kendoContext === 'today' ? 'Kendo hoy' : 'Kendo ayer'}
                            </span>
                          )}
                        {ses.footPain !== undefined && (
                          <span
                            className={`tabular-nums rounded-md px-1.5 py-0.5 text-[10px] font-bold ${
                              ses.footPain <= 2
                                ? 'bg-emerald-50 text-emerald-700'
                                : ses.footPain <= 4
                                ? 'bg-amber-50 text-amber-800'
                                : 'bg-rose-50 text-rose-700'
                            }`}
                          >
                            Pies {ses.footPain}/10
                          </span>
                        )}
                        {ses.energy !== undefined && (
                          <span className="tabular-nums rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                            Energía {ses.energy}/5
                          </span>
                        )}
                        {prCount > 0 && (
                          <span className="inline-flex items-center gap-1 rounded-md border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                            <Trophy className="h-3 w-3 text-amber-600" />
                            {prCount} PR
                          </span>
                        )}
                      </div>
                      <h2 className="mt-0.5 text-[15px] font-bold text-slate-900">
                        {ses.dayName}
                      </h2>
                      <p className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-slate-500">
                        <span>
                          {ses.sessionType === 'kendo' && ses.exercises.length === 0
                            ? 'Sesión de Kendo'
                            : ses.sessionType === 'rehab' && ses.exercises.length === 0
                            ? 'Rutina de rehabilitación'
                            : `${ses.exercises.length} ejercicios · ${totalSets} series`}
                        </span>
                        {ses.durationSeconds !== undefined &&
                          ses.durationSeconds > 0 && (
                            <span className="tabular-nums inline-flex items-center gap-1 font-medium text-slate-600">
                              <Clock className="h-3 w-3 text-slate-400" />
                              {Math.round(ses.durationSeconds / 60)} min
                            </span>
                          )}
                        {avgRpe !== null && (
                          <span className="tabular-nums rounded-md bg-indigo-50 px-1.5 py-0.5 text-[11px] font-semibold text-indigo-700">
                            RPE {avgRpe}
                          </span>
                        )}
                      </p>
                      {ses.note && (
                        <p className="mt-1.5 inline-flex items-start gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs text-amber-900">
                          <MessageSquare className="mt-0.5 h-3 w-3 shrink-0 text-amber-600" />
                          <span>{ses.note}</span>
                        </p>
                      )}
                    </button>
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onEditSession(ses)}
                        title="Editar sesión guardada"
                        className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50/80 px-2 py-1 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-100"
                      >
                        <Edit3 className="h-3 w-3" />
                        Editar
                      </button>
                      <button
                        type="button"
                        onClick={() => setExpandedId(isOpen ? null : ses.id)}
                        aria-label={isOpen ? 'Contraer sesión' : 'Expandir sesión'}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                      >
                        {isOpen ? (
                          <ChevronUp className="h-4 w-4" />
                        ) : (
                          <ChevronDown className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  {isOpen && (
                    <div className="border-t border-slate-100 bg-slate-50/60 p-3.5">
                      <div className="space-y-2.5">
                        {ses.exercises.map((ex) => {
                          const isPr = prKeys.has(`${ses.id}::${ex.exerciseId}`);
                          return (
                            <div
                              key={ex.id}
                              className="rounded-xl border border-slate-200/80 bg-white p-2.5"
                            >
                              <div className="flex items-center gap-2.5">
                                <ExerciseThumbnail
                                  exercise={exMap.get(ex.exerciseId)}
                                  fallbackId={ex.exerciseId}
                                  fallbackName={ex.exerciseName}
                                  size="sm"
                                />
                                <div className="flex min-w-0 flex-1 items-center justify-between gap-2">
                                  <h3 className="truncate text-sm font-semibold text-slate-900">
                                    {ex.exerciseName}
                                  </h3>
                                  <div className="flex shrink-0 items-center gap-1.5">
                                    {isPr && (
                                      <span className="inline-flex items-center gap-0.5 rounded-md border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                                        <Trophy className="h-2.5 w-2.5 text-amber-600" />
                                        PR
                                      </span>
                                    )}
                                    <span className="text-[11px] font-medium text-slate-400">
                                      {ex.unit}
                                    </span>
                                  </div>
                                </div>
                              </div>

                              <div className="mt-1.5 flex flex-wrap gap-1.5">
                                {ex.sets.map((s) => (
                                  <span
                                    key={s.id}
                                    className={`tabular-nums inline-flex items-center rounded-lg border px-2 py-0.5 text-xs font-medium ${
                                      s.warmup
                                        ? 'border-amber-200 bg-amber-50 text-amber-800'
                                        : rpeBadgeClass(s.rpe)
                                    }`}
                                  >
                                    {formatSetSingle(
                                      s,
                                      ex.unit,
                                      ex.trackingType,
                                      ex.unilateral
                                    )}
                                  </span>
                                ))}
                              </div>

                              {ex.note && (
                                <p className="mt-1.5 text-xs leading-relaxed text-amber-900">
                                  {ex.note}
                                </p>
                              )}
                            </div>
                          );
                        })}
                      </div>

                      <div className="mt-3 flex items-center justify-between gap-2">
                        {confirmDeleteId === ses.id ? (
                          <div className="flex w-full items-center justify-between rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
                            <span>¿Borrar esta sesión?</span>
                            <div className="flex gap-2">
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="rounded-lg bg-white px-2.5 py-1 font-medium text-slate-700"
                              >
                                No
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDelete(ses.id)}
                                className="rounded-lg bg-rose-600 px-2.5 py-1 font-semibold text-white"
                              >
                                Borrar
                              </button>
                            </div>
                          </div>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(ses.id)}
                              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              Borrar
                            </button>
                            <button
                              type="button"
                              onClick={() => onEditSession(ses)}
                              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                              Editar sesión
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  )}

                  {!isOpen && ses.exercises.length > 0 && (
                    <div className="border-t border-slate-100 px-3.5 py-2 text-[11px] text-slate-500">
                      {ses.exercises
                        .slice(0, 3)
                        .map((e) => `${e.exerciseName}: ${formatSetsCompact(e)}`)
                        .join(' · ')}
                      {ses.exercises.length > 3 ? ' …' : ''}
                    </div>
                  )}
                </article>
              );
            })}

            {filtered.length === 0 && (
              <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
                No se encontraron sesiones.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
