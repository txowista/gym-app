import React, { useMemo, useState } from 'react';
import {
  Camera,
  Check,
  FileText,
  History,
  Link as LinkIcon,
  Pin,
  Plus,
  Trash2,
  TrendingUp,
  Trophy,
  X,
} from 'lucide-react';
import type { Exercise, WeightUnit } from '../types';
import { useApp } from '../store/AppContext';
import {
  compressImageFile,
  getEquipmentLabel,
  getExerciseImageSrc,
  getMuscleGroupLabel,
  getMuscleIconSrc,
  inferEquipment,
  inferMuscleGroup,
} from '../utils/exerciseVisuals';
import {
  formatDateShort,
  formatSetSingle,
  getExerciseHistory,
} from '../store/selectors';
import {
  computeExerciseMetrics,
  computePRMap,
  convertWeight,
} from '../store/analytics';
import { rpeBadgeClass } from './RpePicker';
import { findCatalogExercise } from '../data/exerciseCatalog';

interface ExerciseDetailModalProps {
  exercise: Exercise;
  slotNote?: string;
  isCatalogOnly?: boolean;
  onAddToLibrary?: (exercise: Exercise) => Promise<void> | void;
  onClose: () => void;
}

type DetailTab = 'info' | 'history';

export const ExerciseDetailModal: React.FC<ExerciseDetailModalProps> = ({
  exercise,
  slotNote,
  isCatalogOnly = false,
  onAddToLibrary,
  onClose,
}) => {
  const { exercises, sessions, upsertExercise, showToast } = useApp();
  const liveExercise = useMemo(
    () => exercises.find((e) => e.id === exercise.id) ?? exercise,
    [exercises, exercise]
  );

  const [activeTab, setActiveTab] = useState<DetailTab>('info');
  const [urlInput, setUrlInput] = useState(
    liveExercise.imageUrl && !liveExercise.imageUrl.startsWith('data:')
      ? liveExercise.imageUrl
      : ''
  );
  const [showUrlForm, setShowUrlForm] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);

  const [editingPinned, setEditingPinned] = useState(false);
  const [pinnedDraft, setPinnedDraft] = useState(liveExercise.pinnedNote ?? '');
  const [savingPinned, setSavingPinned] = useState(false);

  const catalogMatch = useMemo(
    () => findCatalogExercise(liveExercise),
    [liveExercise]
  );

  const muscleGroup = inferMuscleGroup(liveExercise);
  const equipment = inferEquipment(liveExercise);
  const targetMuscles =
    liveExercise.targetMuscles && liveExercise.targetMuscles.length > 0
      ? liveExercise.targetMuscles
      : catalogMatch?.targetMuscles;
  const synergists =
    liveExercise.synergistMuscles && liveExercise.synergistMuscles.length > 0
      ? liveExercise.synergistMuscles
      : catalogMatch?.synergistMuscles;
  const instructions =
    liveExercise.instructions && liveExercise.instructions.length > 0
      ? liveExercise.instructions
      : catalogMatch?.instructions;

  const history = useMemo(
    () => getExerciseHistory(sessions, liveExercise.id),
    [sessions, liveExercise.id]
  );
  const { prKeys } = useMemo(() => computePRMap(sessions), [sessions]);

  const displayUnit: WeightUnit =
    history[0]?.exercise.unit ?? liveExercise.defaultUnit ?? 'kg';

  const historyStats = useMemo(() => {
    if (history.length === 0) return null;
    const latest = computeExerciseMetrics(history[0].exercise);
    const all = history.map((h) => ({
      m: computeExerciseMetrics(h.exercise),
      ex: h.exercise,
    }));
    const bestE1rm = Math.max(
      ...all.map((x) =>
        x.m.bestE1RM !== null
          ? convertWeight(x.m.bestE1RM, x.ex.unit, displayUnit)
          : 0
      ),
      0
    );
    const bestWeight = Math.max(
      ...all.map((x) => convertWeight(x.m.maxWeight, x.ex.unit, displayUnit)),
      0
    );
    const bestReps = Math.max(...all.map((x) => x.m.totalReps), 0);
    const isTime = history[0].exercise.trackingType === 'time';

    const bestLabel =
      bestE1rm > 0
        ? `${bestWeight}${displayUnit} (e1RM ${bestE1rm})`
        : isTime
        ? `${bestReps}s`
        : `${bestReps} reps`;

    return {
      count: history.length,
      bestLabel,
      latestRpe: latest.avgRpe !== null ? `@${latest.avgRpe}` : '—',
    };
  }, [history, displayUnit]);

  const chartPoints = useMemo(() => {
    return [...history]
      .reverse()
      .map((item) => {
        const m = computeExerciseMetrics(item.exercise);
        const useWeight = m.maxWeight > 0;
        const val = useWeight
          ? convertWeight(m.maxWeight, item.exercise.unit, displayUnit)
          : m.totalReps;
        return {
          date: item.date,
          value: val,
          suffix: useWeight
            ? displayUnit
            : item.exercise.trackingType === 'time'
            ? 's'
            : 'r',
        };
      });
  }, [history, displayUnit]);

  const hasCustomImage =
    Boolean(liveExercise.imageUrl && liveExercise.imageUrl.trim()) && !imgFailed;
  const imgSrc = hasCustomImage
    ? getExerciseImageSrc(liveExercise)
    : getMuscleIconSrc(muscleGroup);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const compressed = await compressImageFile(file);
      await upsertExercise({ ...liveExercise, imageUrl: compressed });
      setImgFailed(false);
      showToast('Foto guardada');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Error al procesar imagen');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleSaveUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = urlInput.trim();
    await upsertExercise({
      ...liveExercise,
      imageUrl: clean || undefined,
    });
    setImgFailed(false);
    setShowUrlForm(false);
    showToast(clean ? 'Imagen enlazada' : 'Imagen eliminada');
  };

  const handleRemoveImage = async () => {
    await upsertExercise({ ...liveExercise, imageUrl: undefined });
    setUrlInput('');
    setImgFailed(false);
    showToast('Foto eliminada (icono muscular restaurado)');
  };

  const handleSavePinnedNote = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPinned(true);
    try {
      const clean = pinnedDraft.trim();
      await upsertExercise({
        ...liveExercise,
        pinnedNote: clean || undefined,
      });
      setEditingPinned(false);
      showToast(clean ? 'Nota técnica fija guardada' : 'Nota técnica eliminada');
    } finally {
      setSavingPinned(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/45 sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="flex max-h-[90vh] w-full max-w-md flex-col rounded-t-2xl bg-white shadow-xl sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="border-b border-slate-100 p-4 pb-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="inline-block rounded-lg bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-700">
                  {getMuscleGroupLabel(muscleGroup)}
                </span>
                <span className="inline-block rounded-lg bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                  {getEquipmentLabel(equipment)}
                </span>
              </div>
              <h2 className="mt-1 text-lg font-bold text-slate-900">
                {liveExercise.name}
              </h2>
              <p className="text-xs text-slate-500">
                {liveExercise.defaultUnit} ·{' '}
                {liveExercise.trackingType === 'time'
                  ? 'Tiempo (s)'
                  : 'Repeticiones'}
                {liveExercise.unilateral ? ' · Unilateral' : ''}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* Modal Tabs */}
          <div className="mt-3 grid grid-cols-2 gap-1 rounded-xl border border-slate-200 bg-slate-50 p-1">
            <button
              type="button"
              onClick={() => setActiveTab('info')}
              className={`rounded-lg py-1.5 text-xs font-semibold transition ${
                activeTab === 'info'
                  ? 'bg-white text-indigo-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Técnica e Info
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('history')}
              className={`inline-flex items-center justify-center gap-1 rounded-lg py-1.5 text-xs font-semibold transition ${
                activeTab === 'history'
                  ? 'bg-white text-indigo-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <History className="h-3.5 w-3.5" />
              Historial ({history.length})
            </button>
          </div>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 space-y-3 overflow-y-auto p-4">
          {activeTab === 'info' ? (
            <>
              {/* Visual preview */}
              <div className="flex items-center justify-center overflow-hidden rounded-2xl border border-slate-200 bg-slate-50 p-3">
                <img
                  src={imgSrc}
                  alt={liveExercise.name}
                  onError={() => {
                    if (hasCustomImage) setImgFailed(true);
                  }}
                  className={
                    hasCustomImage
                      ? 'max-h-56 w-full rounded-xl object-contain'
                      : 'h-32 w-32 object-contain'
                  }
                />
              </div>

              {isCatalogOnly && onAddToLibrary ? (
                <button
                  type="button"
                  onClick={async () => {
                    await onAddToLibrary(liveExercise);
                    onClose();
                  }}
                  className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-indigo-600 py-2.5 text-xs font-semibold text-white hover:bg-indigo-700"
                >
                  <Plus className="h-4 w-4" />
                  Añadir a mis ejercicios
                </button>
              ) : (
                <>
                  {/* Photo controls */}
                  <div className="flex flex-wrap gap-2">
                    <label className="inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50">
                      <Camera className="h-4 w-4 text-indigo-600" />
                      {uploading ? 'Procesando...' : 'Subir / hacer foto'}
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleFileChange}
                        className="hidden"
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() => setShowUrlForm(!showUrlForm)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <LinkIcon className="h-3.5 w-3.5 text-slate-500" />
                      URL
                    </button>
                    {liveExercise.imageUrl && (
                      <button
                        type="button"
                        onClick={handleRemoveImage}
                        title="Volver al icono anatómico"
                        className="inline-flex items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>

                  {showUrlForm && (
                    <form onSubmit={handleSaveUrl} className="flex gap-2">
                      <input
                        type="url"
                        value={urlInput}
                        onChange={(e) => setUrlInput(e.target.value)}
                        placeholder="https://.../imagen.jpg"
                        className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none"
                      />
                      <button
                        type="submit"
                        className="rounded-xl bg-indigo-600 px-3 py-2 text-xs font-semibold text-white"
                      >
                        Guardar
                      </button>
                    </form>
                  )}

                  {/* Permanent exercise pinned note */}
                  <div className="rounded-xl border border-indigo-200/80 bg-indigo-50/40 p-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-indigo-900">
                        <Pin className="h-3.5 w-3.5 text-indigo-600" />
                        Nota técnica fija
                      </span>
                      {!editingPinned && (
                        <button
                          type="button"
                          onClick={() => {
                            setPinnedDraft(liveExercise.pinnedNote ?? '');
                            setEditingPinned(true);
                          }}
                          className="text-xs font-semibold text-indigo-700 hover:underline"
                        >
                          {liveExercise.pinnedNote ? 'Editar' : '+ Añadir'}
                        </button>
                      )}
                    </div>

                    {editingPinned ? (
                      <form onSubmit={handleSavePinnedNote} className="mt-2 space-y-2">
                        <textarea
                          rows={2}
                          value={pinnedDraft}
                          onChange={(e) => setPinnedDraft(e.target.value)}
                          placeholder="Ej. Asiento en el 4, agarre neutro, pausa de 1s abajo..."
                          className="w-full rounded-xl border border-indigo-200 bg-white px-2.5 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none"
                        />
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingPinned(false)}
                            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-600"
                          >
                            Cancelar
                          </button>
                          <button
                            type="submit"
                            disabled={savingPinned}
                            className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-3 py-1 text-xs font-semibold text-white"
                          >
                            <Check className="h-3 w-3" />
                            Guardar
                          </button>
                        </div>
                      </form>
                    ) : liveExercise.pinnedNote ? (
                      <p className="mt-1 text-xs leading-relaxed text-slate-700">
                        {liveExercise.pinnedNote}
                      </p>
                    ) : (
                      <p className="mt-1 text-[11px] text-slate-500">
                        Guarda aquí ajustes fijos de máquina, agarre o técnica para verlos siempre.
                      </p>
                    )}
                  </div>
                </>
              )}

              {slotNote && (
                <div className="flex items-start gap-2 rounded-xl border border-blue-200 bg-blue-50/80 px-3 py-2 text-xs text-blue-900">
                  <FileText className="mt-0.5 h-3.5 w-3.5 shrink-0 text-blue-600" />
                  <div>
                    <p className="font-semibold text-blue-800">Nota del programa</p>
                    <p className="mt-0.5">{slotNote}</p>
                  </div>
                </div>
              )}

              {targetMuscles && targetMuscles.length > 0 && (
                <div>
                  <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                    Músculos principales
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {targetMuscles.map((m) => (
                      <span
                        key={m}
                        className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-700"
                      >
                        {m}
                      </span>
                    ))}
                    {synergists?.map((s) => (
                      <span
                        key={`syn-${s}`}
                        className="rounded-lg border border-slate-100 bg-white px-2 py-0.5 text-[11px] text-slate-500"
                      >
                        {s}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {instructions && instructions.length > 0 && (
                <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3">
                  <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                    Ejecución
                  </p>
                  <ol className="list-decimal space-y-1 pl-4 text-xs leading-relaxed text-slate-700">
                    {instructions.map((step, i) => (
                      <li key={i}>{step}</li>
                    ))}
                  </ol>
                </div>
              )}
            </>
          ) : history.length > 0 && historyStats ? (
            <>
              <div className="grid grid-cols-3 gap-2">
                <div className="rounded-xl bg-slate-50 px-2.5 py-2">
                  <p className="text-[10px] font-semibold uppercase text-slate-400">
                    Sesiones
                  </p>
                  <p className="tabular-nums text-xs font-bold text-slate-800">
                    {historyStats.count}
                  </p>
                </div>
                <div className="rounded-xl bg-slate-50 px-2.5 py-2">
                  <p className="text-[10px] font-semibold uppercase text-slate-400">
                    Mejor marca
                  </p>
                  <p className="tabular-nums truncate text-xs font-bold text-slate-800">
                    {historyStats.bestLabel}
                  </p>
                </div>
                <div className="rounded-xl bg-slate-50 px-2.5 py-2">
                  <p className="text-[10px] font-semibold uppercase text-slate-400">
                    Último RPE
                  </p>
                  <p className="tabular-nums text-xs font-bold text-indigo-700">
                    {historyStats.latestRpe}
                  </p>
                </div>
              </div>

              {chartPoints.length >= 2 && (
                <div className="rounded-xl border border-slate-200 bg-white p-3">
                  <div className="mb-1 flex items-center gap-1.5 text-[11px] font-semibold text-slate-600">
                    <TrendingUp className="h-3.5 w-3.5 text-indigo-600" />
                    Evolución reciente ({chartPoints[0].suffix})
                  </div>
                  <MiniHistoryChart points={chartPoints} />
                </div>
              )}

              <div className="space-y-2">
                {history.slice(0, 8).map((item) => {
                  const isPr = prKeys.has(`${item.sessionId}::${liveExercise.id}`);
                  return (
                    <div
                      key={item.sessionId}
                      className="rounded-xl border border-slate-200 bg-slate-50/70 p-2.5"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-1.5">
                          <span className="font-semibold text-slate-800">
                            {formatDateShort(item.date)}
                          </span>
                          {isPr && (
                            <span className="inline-flex items-center gap-0.5 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                              <Trophy className="h-2.5 w-2.5" />
                              PR
                            </span>
                          )}
                        </div>
                        <span className="text-slate-500">{item.dayName}</span>
                      </div>
                      <div className="mt-1.5 flex flex-wrap gap-1">
                        {item.exercise.sets.map((s) => (
                          <span
                            key={s.id}
                            className={`tabular-nums rounded-md border px-1.5 py-0.5 text-[11px] font-medium ${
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
                        <p className="mt-1.5 text-[11px] text-amber-900">
                          {item.exercise.note}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            </>
          ) : (
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-6 text-center text-xs text-slate-500">
              Todavía no tienes registros guardados para este ejercicio.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

const MiniHistoryChart: React.FC<{
  points: { date: string; value: number; suffix: string }[];
}> = ({ points }) => {
  const width = 300;
  const height = 90;
  const padX = 18;
  const padY = 16;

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
      height - padY - ((p.value - minVal) / range) * (height - padY * 2);
    return { x, y, p };
  });

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="w-full overflow-visible">
      <line
        x1={padX}
        y1={height - padY}
        x2={width - padX}
        y2={height - padY}
        stroke="#e2e8f0"
        strokeWidth="1"
      />
      <polyline
        fill="none"
        stroke="#4f46e5"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={coords.map((c) => `${c.x},${c.y}`).join(' ')}
      />
      {coords.map(({ x, y, p }, i) => (
        <g key={`${p.date}-${i}`}>
          <circle
            cx={x}
            cy={y}
            r="3.5"
            fill="#4f46e5"
            stroke="#ffffff"
            strokeWidth="1.2"
          />
          {(i === 0 || i === coords.length - 1) && (
            <text
              x={x}
              y={y - 7}
              textAnchor="middle"
              fontSize="9"
              fontWeight="600"
              fill="#334155"
            >
              {p.value}
              {p.suffix}
            </text>
          )}
        </g>
      ))}
    </svg>
  );
};
