import React, { useMemo, useState } from 'react';
import {
  Activity,
  BarChart3,
  Copy,
  Layers,
  Search,
  TrendingUp,
  Trophy,
} from 'lucide-react';
import type { WeightUnit } from '../types';
import { useApp } from '../store/AppContext';
import {
  formatDateShort,
  formatSetSingle,
  getExerciseHistory,
  sortSessionsDesc,
} from '../store/selectors';
import {
  buildAiSummaryMarkdown,
  computeBudoRecoveryTimeline,
  computeExerciseMetrics,
  computeMesocycleStats,
  computeMuscleVolume,
  computePRMap,
  computeWeeklySummary,
  convertWeight,
  MUSCLE_WEEKLY_TARGETS,
  type BudoRecoveryPoint,
} from '../store/analytics';
import { rpeBadgeClass } from '../components/RpePicker';
import { ExerciseThumbnail } from '../components/ExerciseThumbnail';
import { YearRecapCard } from '../components/YearRecapCard';
import { getMuscleIconSrc } from '../utils/exerciseVisuals';
import { copyTextToClipboard } from '../utils/clipboard';

type ChartMetric = 'load' | 'e1rm' | 'rpe';

export const ProgressView: React.FC = () => {
  const { sessions, exercises, program, showToast } = useApp();
  const [query, setQuery] = useState('');
  const [volumeWindow, setVolumeWindow] = useState<7 | 30>(7);
  const [metric, setMetric] = useState<ChartMetric>('load');

  const exMap = useMemo(() => new Map(exercises.map((e) => [e.id, e])), [exercises]);
  const { prKeys } = useMemo(() => computePRMap(sessions), [sessions]);
  const weeklySummary = useMemo(
    () => computeWeeklySummary(sessions, program),
    [sessions, program]
  );
  const mesocycleStats = useMemo(
    () => computeMesocycleStats(sessions, program),
    [sessions, program]
  );
  const budoTimeline = useMemo(
    () => computeBudoRecoveryTimeline(sessions, 45),
    [sessions]
  );

  const muscleVolume = useMemo(
    () => computeMuscleVolume(sessions, exercises, volumeWindow),
    [sessions, exercises, volumeWindow]
  );

  const loggedExercises = useMemo(() => {
    const map = new Map<
      string,
      { id: string; name: string; count: number; lastDate: string }
    >();
    for (const ses of sortSessionsDesc(sessions)) {
      for (const ex of ses.exercises) {
        const existing = map.get(ex.exerciseId);
        if (existing) {
          existing.count += 1;
        } else {
          map.set(ex.exerciseId, {
            id: ex.exerciseId,
            name: ex.exerciseName,
            count: 1,
            lastDate: ses.date,
          });
        }
      }
    }
    return Array.from(map.values());
  }, [sessions]);

  const [selectedId, setSelectedId] = useState<string>(
    () => loggedExercises[0]?.id ?? ''
  );

  const filteredList = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return loggedExercises;
    return loggedExercises.filter((e) => e.name.toLowerCase().includes(q));
  }, [loggedExercises, query]);

  const activeId = loggedExercises.some((e) => e.id === selectedId)
    ? selectedId
    : loggedExercises[0]?.id ?? '';

  const history = useMemo(
    () => (activeId ? getExerciseHistory(sessions, activeId) : []),
    [sessions, activeId]
  );

  const hasWeightedSets = useMemo(
    () =>
      history.some((item) => {
        const m = computeExerciseMetrics(item.exercise);
        return m.bestE1RM !== null;
      }),
    [history]
  );

  const hasRpeSets = useMemo(
    () =>
      history.some((item) => {
        const m = computeExerciseMetrics(item.exercise);
        return m.avgRpe !== null;
      }),
    [history]
  );

  const activeMetric: ChartMetric =
    metric === 'e1rm' && !hasWeightedSets
      ? 'load'
      : metric === 'rpe' && !hasRpeSets
      ? 'load'
      : metric;

  const displayUnit: WeightUnit = history[0]?.exercise.unit ?? 'kg';

  const chartPoints = useMemo(() => {
    const chrono = [...history].reverse();
    return chrono
      .map((item): ChartPoint | null => {
        const m = computeExerciseMetrics(item.exercise);
        const useWeight = m.maxWeight > 0;
        let value: number | null = null;
        let suffix = '';

        if (activeMetric === 'e1rm') {
          value =
            m.bestE1RM !== null
              ? convertWeight(m.bestE1RM, item.exercise.unit, displayUnit)
              : null;
          suffix = displayUnit;
        } else if (activeMetric === 'rpe') {
          value = m.avgRpe;
          suffix = '';
        } else {
          value = useWeight
            ? convertWeight(m.maxWeight, item.exercise.unit, displayUnit)
            : m.totalReps;
          suffix = useWeight
            ? displayUnit
            : item.exercise.trackingType === 'time'
            ? 's'
            : 'r';
        }

        if (value === null) return null;
        return {
          date: item.date,
          value,
          suffix,
          isWeight: useWeight,
          unit: displayUnit,
          trackingType: item.exercise.trackingType,
          avgRpe: m.avgRpe ?? undefined,
        };
      })
      .filter((pt): pt is ChartPoint => pt !== null);
  }, [history, activeMetric, displayUnit]);

  const kpis = useMemo(() => {
    if (history.length === 0) return null;
    const latest = computeExerciseMetrics(history[0].exercise);
    const allMetrics = history.map((h) => ({
      m: computeExerciseMetrics(h.exercise),
      ex: h.exercise,
    }));
    const bestE1rm = Math.max(
      ...allMetrics.map((x) =>
        x.m.bestE1RM !== null
          ? convertWeight(x.m.bestE1RM, x.ex.unit, displayUnit)
          : 0
      ),
      0
    );
    const bestWeight = Math.max(
      ...allMetrics.map((x) =>
        convertWeight(x.m.maxWeight, x.ex.unit, displayUnit)
      ),
      0
    );
    const bestReps = Math.max(
      ...allMetrics.map((x) => x.m.totalReps),
      0
    );
    const unit = displayUnit;
    const isTime = history[0].exercise.trackingType === 'time';
    const bestLabel =
      bestE1rm > 0
        ? `${bestWeight}${unit} (e1RM ${bestE1rm})`
        : isTime
        ? `${bestReps}s`
        : `${bestReps} reps`;

    return {
      sessionsCount: history.length,
      bestLabel,
      latestRpe: latest.avgRpe !== null ? `@${latest.avgRpe}` : '—',
    };
  }, [history, displayUnit]);

  const handleCopyAiSummary = async () => {
    const md = buildAiSummaryMarkdown(sessions, program);
    const ok = await copyTextToClipboard(md);
    showToast(
      ok
        ? 'Resumen copiado para pegar en tu IA'
        : 'No se pudo copiar al portapapeles'
    );
  };

  const activeName =
    loggedExercises.find((e) => e.id === activeId)?.name ?? 'Ejercicio';

  const maxMuscleSets = muscleVolume[0]?.sets ?? 1;

  return (
    <div className="space-y-4 pb-28">
      <header className="pt-1">
        <p className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
          Evolución y RPE
        </p>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="text-xl font-bold tracking-tight text-slate-900 md:text-2xl">
            Progreso y Volumen
          </h1>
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

      {/* Weekly summary strip */}
      <section className="grid grid-cols-2 gap-2 rounded-2xl border border-slate-200 bg-white p-3 shadow-xs sm:grid-cols-4">
        <div className="rounded-xl bg-slate-50 px-3 py-2">
          <p className="text-[10px] font-semibold uppercase text-slate-400">
            Gym semana
          </p>
          <p className="tabular-nums text-sm font-bold text-indigo-700">
            {weeklySummary.gymSessions}/{weeklySummary.targetSessions}
          </p>
        </div>
        <div className="rounded-xl bg-slate-50 px-3 py-2">
          <p className="text-[10px] font-semibold uppercase text-slate-400">
            Kendo / Tiempo
          </p>
          <p className="tabular-nums text-sm font-bold text-slate-800">
            {weeklySummary.kendoSessions > 0
              ? `${weeklySummary.kendoSessions} Kendo`
              : '0 Kendo'}
            {weeklySummary.rehabSessions > 0
              ? ` · ${weeklySummary.rehabSessions} Rehab`
              : ''}
            {weeklySummary.totalMinutes > 0
              ? ` · ${weeklySummary.totalMinutes}m`
              : ''}
          </p>
        </div>
        <div className="rounded-xl bg-slate-50 px-3 py-2">
          <p className="text-[10px] font-semibold uppercase text-slate-400">
            RPE medio sem.
          </p>
          <p className="tabular-nums text-sm font-bold text-slate-800">
            {weeklySummary.avgRpe !== null ? `@${weeklySummary.avgRpe}` : '—'}
          </p>
        </div>
        <div className="rounded-xl bg-slate-50 px-3 py-2">
          <p className="text-[10px] font-semibold uppercase text-slate-400">
            Dolor pies rec.
          </p>
          <p
            className={`tabular-nums text-sm font-bold ${
              !weeklySummary.latestFootPain
                ? 'text-slate-400'
                : weeklySummary.latestFootPain.value <= 2
                ? 'text-emerald-700'
                : weeklySummary.latestFootPain.value <= 4
                ? 'text-amber-700'
                : 'text-rose-700'
            }`}
          >
            {weeklySummary.latestFootPain
              ? `${weeklySummary.latestFootPain.value}/10`
              : '—'}
          </p>
        </div>
      </section>

      {/* Year recap card */}
      <YearRecapCard sessions={sessions} exercises={exercises} />

      {/* Muscle volume distribution (7d / 30d) */}
      <section className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <BarChart3 className="h-4 w-4 text-indigo-600" />
            <h2 className="text-sm font-bold text-slate-900">
              Series por grupo muscular
            </h2>
          </div>
          <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-0.5">
            {([7, 30] as const).map((win) => (
              <button
                key={win}
                type="button"
                onClick={() => setVolumeWindow(win)}
                className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                  volumeWindow === win
                    ? 'bg-white text-indigo-700 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {win} días
              </button>
            ))}
          </div>
        </div>

        {muscleVolume.length > 0 ? (
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 md:grid-cols-3">
            {muscleVolume.map((item) => {
              const [minTarget, maxTarget] = MUSCLE_WEEKLY_TARGETS[item.group];
              const pct = Math.max(8, Math.round((item.sets / maxMuscleSets) * 100));
              const zoneBadge =
                volumeWindow === 7
                  ? item.sets < minTarget
                    ? { label: 'Bajo', cls: 'bg-amber-50 text-amber-800' }
                    : item.sets <= maxTarget
                    ? { label: 'Óptimo', cls: 'bg-emerald-50 text-emerald-700' }
                    : { label: 'Alto', cls: 'bg-indigo-50 text-indigo-700' }
                  : null;
              return (
                <div
                  key={item.group}
                  className="flex items-center gap-2.5 rounded-xl border border-slate-100 bg-slate-50/70 px-2.5 py-2"
                >
                  <img
                    src={getMuscleIconSrc(item.group)}
                    alt={item.label}
                    className="h-8 w-8 shrink-0 object-contain"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-1.5 text-xs">
                      <span className="truncate font-semibold text-slate-800">
                        {item.label}
                      </span>
                      <div className="flex shrink-0 items-center gap-1">
                        {zoneBadge && (
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${zoneBadge.cls}`}
                          >
                            {zoneBadge.label}
                          </span>
                        )}
                        <span className="tabular-nums font-bold text-indigo-700">
                          {item.sets}
                          {volumeWindow === 7 ? `/${minTarget}–${maxTarget}` : ' s'}
                        </span>
                      </div>
                    </div>
                    <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                      <div
                        className="h-full rounded-full bg-indigo-500 transition-all"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <p className="text-xs text-slate-500">
            Sin series efectivas en este periodo.
          </p>
        )}
      </section>

      {/* Mesocycle comparison + Budo / Foot pain timeline */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {mesocycleStats.length > 0 && (
          <section className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs">
            <div className="mb-2.5 flex items-center gap-2">
              <Layers className="h-4 w-4 text-indigo-600" />
              <h2 className="text-sm font-bold text-slate-900">
                Comparativa del mesociclo
              </h2>
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {mesocycleStats.map((w) => (
                <div
                  key={w.weekNumber}
                  className={`rounded-xl border p-2.5 ${
                    w.isDeload
                      ? 'border-slate-200 bg-slate-50/80'
                      : 'border-slate-100 bg-slate-50/50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs font-bold text-slate-900">
                      S{w.weekNumber}
                      {w.isDeload ? ' DL' : ''}
                    </span>
                    <span className="tabular-nums text-[11px] font-semibold text-indigo-700">
                      {w.sessionsCount}/{w.targetDays}
                    </span>
                  </div>
                  <p className="tabular-nums mt-1 text-[11px] text-slate-600">
                    {w.effectiveSets} series
                  </p>
                  <div className="mt-0.5 flex items-center justify-between text-[11px]">
                    <span className="tabular-nums text-slate-500">
                      {w.avgRpe !== null ? `@${w.avgRpe}` : '—'}
                    </span>
                    {w.prCount > 0 && (
                      <span className="tabular-nums font-bold text-amber-700">
                        {w.prCount} PR
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        <section className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs">
          <div className="mb-2.5 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-teal-600" />
              <h2 className="text-sm font-bold text-slate-900">
                Budo y Dolor de pies (45 días)
              </h2>
            </div>
            <span className="flex items-center gap-1 text-[10px] font-semibold text-teal-700">
              <span className="h-2 w-2 rounded-full bg-teal-500" />
              Kendo
            </span>
          </div>
          {budoTimeline.some((p) => p.footPain !== undefined) ? (
            <BudoFootPainChart points={budoTimeline} />
          ) : budoTimeline.length > 0 ? (
            <div className="space-y-1.5 text-xs text-slate-600">
              <p>
                {budoTimeline.length}{' '}
                {budoTimeline.length === 1 ? 'día de Kendo' : 'días de Kendo'} registrados en los últimos 45 días.
              </p>
              <p className="text-[11px] text-slate-400">
                Anota tu dolor de pies (0–10) al guardar una sesión para ver su evolución respecto a las clases de Kendo.
              </p>
            </div>
          ) : (
            <p className="text-xs leading-relaxed text-slate-500">
              Registra sesiones de <strong>Kendo</strong> o anota tu{' '}
              <strong>dolor de pies (0–10)</strong> en el editor para seguir la evolución de la fascitis plantar aquí.
            </p>
          )}
        </section>
      </div>

      {/* Responsive 2-col layout on desktop */}
      <div className="space-y-4 md:grid md:grid-cols-[280px_1fr] md:items-start md:gap-5 md:space-y-0">
        {/* Exercise selector */}
        <div className="rounded-2xl border border-slate-200 bg-white p-3 shadow-xs">
          <div className="relative mb-2">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filtrar ejercicios..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none"
            />
          </div>
          <div className="flex max-h-36 flex-wrap gap-1.5 overflow-y-auto md:max-h-[60vh] md:flex-col md:flex-nowrap">
            {filteredList.map((ex) => {
              const active = ex.id === activeId;
              return (
                <button
                  key={ex.id}
                  type="button"
                  onClick={() => setSelectedId(ex.id)}
                  className={`rounded-xl border px-2.5 py-1.5 text-left text-xs font-medium transition ${
                    active
                      ? 'border-indigo-600 bg-indigo-600 text-white'
                      : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {ex.name}{' '}
                  <span className={active ? 'text-indigo-200' : 'text-slate-400'}>
                    ({ex.count})
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-4">
          {history.length > 0 ? (
            <>
              {/* Summary + SVG Chart */}
              <section className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <ExerciseThumbnail
                      exercise={exMap.get(activeId)}
                      fallbackId={activeId}
                      fallbackName={activeName}
                      size="sm"
                    />
                    <div className="flex items-center gap-1.5">
                      <TrendingUp className="h-4 w-4 text-indigo-600" />
                      <h2 className="text-sm font-bold text-slate-900">
                        {activeName}
                      </h2>
                    </div>
                  </div>

                  {/* Metric switcher */}
                  <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-0.5">
                    <button
                      type="button"
                      onClick={() => setMetric('load')}
                      className={`rounded-lg px-2 py-1 text-[11px] font-semibold transition ${
                        activeMetric === 'load'
                          ? 'bg-white text-indigo-700 shadow-xs'
                          : 'text-slate-600'
                      }`}
                    >
                      {hasWeightedSets ? 'Peso máx' : 'Volumen'}
                    </button>
                    {hasWeightedSets && (
                      <button
                        type="button"
                        onClick={() => setMetric('e1rm')}
                        className={`rounded-lg px-2 py-1 text-[11px] font-semibold transition ${
                          activeMetric === 'e1rm'
                            ? 'bg-white text-indigo-700 shadow-xs'
                            : 'text-slate-600'
                        }`}
                      >
                        e1RM (RPE)
                      </button>
                    )}
                    {hasRpeSets && (
                      <button
                        type="button"
                        onClick={() => setMetric('rpe')}
                        className={`rounded-lg px-2 py-1 text-[11px] font-semibold transition ${
                          activeMetric === 'rpe'
                            ? 'bg-white text-indigo-700 shadow-xs'
                            : 'text-slate-600'
                        }`}
                      >
                        RPE medio
                      </button>
                    )}
                  </div>
                </div>

                {kpis && (
                  <div className="mb-3 grid grid-cols-3 gap-2">
                    <div className="rounded-xl bg-slate-50 px-2.5 py-1.5">
                      <p className="text-[10px] font-semibold uppercase text-slate-400">
                        Sesiones
                      </p>
                      <p className="tabular-nums text-xs font-bold text-slate-800">
                        {kpis.sessionsCount}
                      </p>
                    </div>
                    <div className="rounded-xl bg-slate-50 px-2.5 py-1.5">
                      <p className="text-[10px] font-semibold uppercase text-slate-400">
                        Mejor marca
                      </p>
                      <p className="tabular-nums truncate text-xs font-bold text-slate-800">
                        {kpis.bestLabel}
                      </p>
                    </div>
                    <div className="rounded-xl bg-slate-50 px-2.5 py-1.5">
                      <p className="text-[10px] font-semibold uppercase text-slate-400">
                        Último RPE
                      </p>
                      <p className="tabular-nums text-xs font-bold text-indigo-700">
                        {kpis.latestRpe}
                      </p>
                    </div>
                  </div>
                )}

                {chartPoints.length >= 2 ? (
                  <SimpleProgressChart
                    points={chartPoints}
                    metric={activeMetric}
                  />
                ) : (
                  <p className="py-3 text-xs text-slate-500">
                    Hace falta al menos 2 registros con esta métrica para dibujar la
                    gráfica.
                  </p>
                )}
              </section>

              {/* Detailed chronological list */}
              <section className="space-y-2">
                {history.map((item) => {
                  const isPr = prKeys.has(`${item.sessionId}::${activeId}`);
                  return (
                    <article
                      key={item.sessionId}
                      className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-slate-700">
                            {formatDateShort(item.date)}
                          </span>
                          {isPr && (
                            <span className="inline-flex items-center gap-0.5 rounded-md border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                              <Trophy className="h-2.5 w-2.5 text-amber-600" />
                              PR
                            </span>
                          )}
                        </div>
                        <span>{item.dayName}</span>
                      </div>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {item.exercise.sets.map((s) => (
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
                              item.exercise.unit,
                              item.exercise.trackingType,
                              item.exercise.unilateral
                            )}
                          </span>
                        ))}
                      </div>
                      {item.exercise.note && (
                        <p className="mt-2 rounded-xl border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-xs text-amber-900">
                          {item.exercise.note}
                        </p>
                      )}
                    </article>
                  );
                })}
              </section>
            </>
          ) : (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
              Todavía no hay sesiones registradas.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

interface ChartPoint {
  date: string;
  value: number;
  suffix: string;
  isWeight: boolean;
  unit: WeightUnit;
  trackingType: 'reps' | 'time';
  avgRpe?: number;
}

const SimpleProgressChart: React.FC<{
  points: ChartPoint[];
  metric: ChartMetric;
}> = ({ points, metric }) => {
  const width = 340;
  const height = 140;
  const padX = 28;
  const padY = 22;

  const vals = points.map((p) => p.value);
  const minVal = Math.min(...vals);
  const maxVal = Math.max(...vals);
  const range = maxVal - minVal || 1;

  const coords = points.map((p, idx) => {
    const x =
      points.length === 1
        ? width / 2
        : padX + (idx / (points.length - 1)) * (width - padX * 2);
    const y =
      height -
      padY -
      ((p.value - minVal) / range) * (height - padY * 2);
    return { x, y, p };
  });

  const polyline = coords.map((c) => `${c.x},${c.y}`).join(' ');
  const last = points[points.length - 1];
  const metricLabel =
    metric === 'e1rm'
      ? `e1RM estimado (${last.unit})`
      : metric === 'rpe'
      ? 'RPE medio por sesión'
      : last.isWeight
      ? `Peso máx (${last.unit})`
      : last.trackingType === 'time'
      ? 'Segundos totales'
      : 'Reps totales';

  return (
    <div>
      <div className="mb-1 flex items-center justify-between text-[11px] text-slate-500">
        <span>{metricLabel}</span>
        <span className="tabular-nums font-medium text-slate-700">
          Min {minVal} · Máx {maxVal}
        </span>
      </div>
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full overflow-visible">
        <line
          x1={padX}
          y1={height - padY}
          x2={width - padX}
          y2={height - padY}
          stroke="#e2e8f0"
          strokeWidth="1"
        />
        <line
          x1={padX}
          y1={padY}
          x2={width - padX}
          y2={padY}
          stroke="#f1f5f9"
          strokeWidth="1"
        />
        <polyline
          fill="none"
          stroke="#4f46e5"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          points={polyline}
        />
        {coords.map(({ x, y, p }, i) => (
          <g key={`${p.date}-${i}`}>
            <circle
              cx={x}
              cy={y}
              r="4.5"
              fill="#4f46e5"
              stroke="#ffffff"
              strokeWidth="1.5"
            />
            <text
              x={x}
              y={y - 9}
              textAnchor="middle"
              fontSize="9.5"
              fontWeight="600"
              fill="#334155"
            >
              {metric === 'rpe'
                ? `@${p.value}`
                : `${p.value}${p.suffix && metric !== 'e1rm' ? p.suffix : ''}`}
              {metric === 'load' && p.avgRpe ? ` @${p.avgRpe}` : ''}
            </text>
            {(i === 0 || i === coords.length - 1) && (
              <text
                x={x}
                y={height - 4}
                textAnchor="middle"
                fontSize="9"
                fill="#64748b"
              >
                {formatDateShort(p.date)}
              </text>
            )}
          </g>
        ))}
      </svg>
    </div>
  );
};

const BudoFootPainChart: React.FC<{ points: BudoRecoveryPoint[] }> = ({
  points,
}) => {
  const width = 340;
  const height = 115;
  const padX = 24;
  const padY = 18;
  const painPoints = points
    .map((p, idx) => ({ ...p, idx }))
    .filter((p): p is BudoRecoveryPoint & { footPain: number; idx: number } =>
      p.footPain !== undefined
    );

  const xForIndex = (idx: number) =>
    points.length <= 1
      ? width / 2
      : padX + (idx / (points.length - 1)) * (width - padX * 2);
  const yForPain = (val: number) =>
    height - padY - (val / 10) * (height - padY * 2);

  const polyline = painPoints
    .map((p) => `${xForIndex(p.idx)},${yForPain(p.footPain)}`)
    .join(' ');

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="w-full overflow-visible">
      {[0, 3, 5, 10].map((tick) => {
        const y = yForPain(tick);
        return (
          <g key={tick}>
            <line
              x1={padX}
              y1={y}
              x2={width - padX}
              y2={y}
              stroke={tick === 3 || tick === 5 ? '#fde68a' : '#e2e8f0'}
              strokeDasharray={tick === 3 || tick === 5 ? '3 3' : undefined}
              strokeWidth="1"
            />
            <text
              x={padX - 6}
              y={y + 3}
              textAnchor="end"
              fontSize="8.5"
              fill="#94a3b8"
            >
              {tick}
            </text>
          </g>
        );
      })}

      {/* Kendo day markers on bottom axis */}
      {points.map((p, idx) =>
        p.hasKendo ? (
          <circle
            key={`k-${p.date}`}
            cx={xForIndex(idx)}
            cy={height - 6}
            r="3"
            fill="#0d9488"
          />
        ) : null
      )}

      {painPoints.length >= 2 && (
        <polyline
          fill="none"
          stroke="#64748b"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          points={polyline}
        />
      )}

      {painPoints.map((p) => {
        const x = xForIndex(p.idx);
        const y = yForPain(p.footPain);
        const color =
          p.footPain <= 2
            ? '#059669'
            : p.footPain <= 4
            ? '#d97706'
            : '#e11d48';
        return (
          <g key={`pt-${p.date}`}>
            <circle
              cx={x}
              cy={y}
              r="4.2"
              fill={color}
              stroke="#ffffff"
              strokeWidth="1.4"
            />
            <text
              x={x}
              y={y - 7}
              textAnchor="middle"
              fontSize="8.5"
              fontWeight="700"
              fill={color}
            >
              {p.footPain}
            </text>
          </g>
        );
      })}
    </svg>
  );
};
