import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeftRight,
  ArrowUp,
  Calculator,
  Check,
  Clock,
  Copy,
  Equal,
  Flame,
  Pin,
  Plus,
  Timer,
  Trash2,
  X,
} from 'lucide-react';
import type {
  Exercise,
  LoggedExercise,
  LoggedSet,
  ProgramSlot,
  WorkoutSession,
} from '../types';
import { useApp } from '../store/AppContext';
import {
  createInitialSetsForExercise,
  formatDateShort,
  getLastPerformanceForExercise,
  uid,
  type LastPerformance,
} from '../store/selectors';

function formatPrevSetCell(
  set: LoggedSet | undefined,
  trackingType: 'reps' | 'time',
  unilateral: boolean
): string {
  if (!set) return '—';
  const rpeStr = set.rpe !== undefined ? ` @${set.rpe}` : '';
  if (trackingType === 'time') {
    if (unilateral) {
      return `${set.secondsLeft ?? set.seconds ?? 0}|${set.secondsRight ?? set.seconds ?? 0}s${rpeStr}`;
    }
    return `${set.seconds ?? 0}s${rpeStr}`;
  }
  const repPart = unilateral
    ? `${set.repsLeft ?? set.reps ?? 0}|${set.repsRight ?? set.reps ?? 0}`
    : `${set.reps ?? 0}`;
  return set.weight !== 0
    ? `${set.weight}×${repPart}${rpeStr}`
    : `${repPart}r${rpeStr}`;
}
import { ExercisePickerModal } from '../components/ExercisePickerModal';
import { RpePickerModal, rpeBadgeClass } from '../components/RpePicker';
import { ExerciseThumbnail } from '../components/ExerciseThumbnail';
import { ExerciseDetailModal } from '../components/ExerciseDetailModal';
import { ExerciseThumbnailStrip } from '../components/ExerciseThumbnailStrip';
import { NumericInput } from '../components/NumericInput';
import { WorkoutTimerBar, type TimerTrigger } from '../components/WorkoutTimerBar';
import { WeightHelperModal } from '../components/WeightHelperModal';
import { generateWarmupSets } from '../utils/weightTools';
import { triggerHaptic, type HapticKind } from '../utils/haptics';

interface WorkoutEditorProps {
  initialSession: WorkoutSession;
  isEditingExisting: boolean;
  onCancel: () => void;
  onSaved: (savedSession: WorkoutSession) => void;
}

export const WorkoutEditor: React.FC<WorkoutEditorProps> = ({
  initialSession,
  isEditingExisting,
  onCancel,
  onSaved,
}) => {
  const {
    program,
    exercises,
    sessions,
    upsertSession,
    upsertExercise,
    setDraftSession,
    showToast,
  } = useApp();

  const [session, setSession] = useState<WorkoutSession>(initialSession);
  const [saving, setSaving] = useState(false);
  const [addingExercise, setAddingExercise] = useState(false);
  const [substitutingIndex, setSubstitutingIndex] = useState<number | null>(null);
  const [rpeTarget, setRpeTarget] = useState<{ exIdx: number; setIdx: number } | null>(null);
  const [confirmDeleteExIdx, setConfirmDeleteExIdx] = useState<number | null>(null);
  const [detailTarget, setDetailTarget] = useState<{
    exercise: Exercise;
    slotNote?: string;
  } | null>(null);
  const [activeExId, setActiveExId] = useState<string | undefined>(
    () => initialSession.exercises[0]?.id
  );
  const [timerTrigger, setTimerTrigger] = useState<TimerTrigger | null>(null);
  const [showWeightHelper, setShowWeightHelper] = useState(false);
  const [justCompletedSet, setJustCompletedSet] = useState<{
    id: string;
    seq: number;
  } | null>(null);
  const flashTimerRef = useRef<number | null>(null);
  const flashSeqRef = useRef(0);

  useEffect(() => {
    return () => {
      if (flashTimerRef.current !== null) {
        window.clearTimeout(flashTimerRef.current);
      }
    };
  }, []);

  const flashSet = (setId: string, kind: HapticKind = 'medium') => {
    triggerHaptic(kind);
    flashSeqRef.current += 1;
    setJustCompletedSet({ id: setId, seq: flashSeqRef.current });
    if (flashTimerRef.current !== null) {
      window.clearTimeout(flashTimerRef.current);
    }
    flashTimerRef.current = window.setTimeout(() => {
      setJustCompletedSet(null);
      flashTimerRef.current = null;
    }, 450);
  };
  const [assistedExIds, setAssistedExIds] = useState<Set<string>>(
    () =>
      new Set(
        initialSession.exercises
          .filter((e) => e.sets.some((s) => s.weight < 0))
          .map((e) => e.id)
      )
  );

  const exMap = useMemo(() => new Map(exercises.map((e) => [e.id, e])), [exercises]);
  const slotById = useMemo(() => {
    const map = new Map<string, ProgramSlot>();
    if (!program) return map;
    for (const w of program.weeks) {
      for (const d of w.days) {
        for (const sl of d.slots) {
          map.set(sl.id, sl);
        }
      }
    }
    return map;
  }, [program]);

  const updateSession = (updater: (prev: WorkoutSession) => WorkoutSession) => {
    setSession((prev) => {
      const next = updater(prev);
      if (!isEditingExisting) {
        setDraftSession(next);
      }
      return next;
    });
  };

  const handleAddExercise = (exDef: Exercise) => {
    const lastPerf = getLastPerformanceForExercise(
      sessions,
      exDef.id,
      isEditingExisting ? session.id : undefined
    );
    const init = createInitialSetsForExercise(exDef, lastPerf);
    const newEx: LoggedExercise = {
      id: uid('lex'),
      exerciseId: exDef.id,
      exerciseName: exDef.name,
      unit: init.unit,
      trackingType: init.trackingType,
      unilateral: init.unilateral,
      sets: init.sets,
    };
    updateSession((prev) => ({
      ...prev,
      exercises: [...prev.exercises, newEx],
    }));
  };

  const handleSubstituteExercise = (exIdx: number, exDef: Exercise) => {
    const lastPerf = getLastPerformanceForExercise(
      sessions,
      exDef.id,
      isEditingExisting ? session.id : undefined
    );
    const init = createInitialSetsForExercise(exDef, lastPerf);
    updateSession((prev) => ({
      ...prev,
      exercises: prev.exercises.map((item, idx) =>
        idx === exIdx
          ? {
              ...item,
              exerciseId: exDef.id,
              exerciseName: exDef.name,
              unit: init.unit,
              trackingType: init.trackingType,
              unilateral: init.unilateral,
              sets: init.sets,
            }
          : item
      ),
    }));
  };

  const moveExercise = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= session.exercises.length) return;
    updateSession((prev) => {
      const arr = [...prev.exercises];
      const [item] = arr.splice(idx, 1);
      arr.splice(target, 0, item);
      return { ...prev, exercises: arr };
    });
  };

  const deleteExercise = (idx: number) => {
    triggerHaptic('warning');
    setConfirmDeleteExIdx(null);
    updateSession((prev) => ({
      ...prev,
      exercises: prev.exercises.filter((_, i) => i !== idx),
    }));
  };

  const toggleMode = (
    exIdx: number,
    mode: 'unit' | 'tracking' | 'unilateral'
  ) => {
    triggerHaptic('selection');
    updateSession((prev) => ({
      ...prev,
      exercises: prev.exercises.map((ex, idx) => {
        if (idx !== exIdx) return ex;
        if (mode === 'unit') {
          return { ...ex, unit: ex.unit === 'kg' ? 'lb' : 'kg' };
        }
        if (mode === 'tracking') {
          const nextTracking = ex.trackingType === 'reps' ? 'time' : 'reps';
          return {
            ...ex,
            trackingType: nextTracking,
            sets: ex.sets.map((s) => {
              if (nextTracking === 'time') {
                return {
                  ...s,
                  seconds: s.seconds ?? 30,
                  secondsLeft: ex.unilateral ? s.secondsLeft ?? 30 : s.secondsLeft,
                  secondsRight: ex.unilateral ? s.secondsRight ?? 30 : s.secondsRight,
                };
              }
              return {
                ...s,
                reps: s.reps ?? 8,
                repsLeft: ex.unilateral ? s.repsLeft ?? 8 : s.repsLeft,
                repsRight: ex.unilateral ? s.repsRight ?? 8 : s.repsRight,
              };
            }),
          };
        }
        // unilateral toggle
        const nextUni = !ex.unilateral;
        return {
          ...ex,
          unilateral: nextUni,
          sets: ex.sets.map((s) => {
            if (nextUni) {
              return ex.trackingType === 'time'
                ? {
                    ...s,
                    secondsLeft: s.secondsLeft ?? s.seconds ?? 30,
                    secondsRight: s.secondsRight ?? s.seconds ?? 30,
                  }
                : {
                    ...s,
                    repsLeft: s.repsLeft ?? s.reps ?? 8,
                    repsRight: s.repsRight ?? s.reps ?? 8,
                  };
            }
            return ex.trackingType === 'time'
              ? { ...s, seconds: s.seconds ?? s.secondsLeft ?? 30 }
              : { ...s, reps: s.reps ?? s.repsLeft ?? 8 };
          }),
        };
      }),
    }));
  };

  const toggleAssisted = (exIdx: number) => {
    const target = session.exercises[exIdx];
    if (!target) return;
    triggerHaptic('selection');
    const currentlyAssisted =
      target.sets.some((s) => s.weight < 0) || assistedExIds.has(target.id);
    setAssistedExIds((prev) => {
      const next = new Set(prev);
      if (currentlyAssisted) {
        next.delete(target.id);
      } else {
        next.add(target.id);
      }
      return next;
    });
    updateSession((prev) => ({
      ...prev,
      exercises: prev.exercises.map((ex, idx) => {
        if (idx !== exIdx) return ex;
        return {
          ...ex,
          sets: ex.sets.map((s) => ({
            ...s,
            weight: currentlyAssisted
              ? Math.abs(s.weight)
              : s.weight > 0
              ? -s.weight
              : s.weight,
          })),
        };
      }),
    }));
  };

  const updateSet = (
    exIdx: number,
    setIdx: number,
    patch: Partial<LoggedSet>
  ) => {
    updateSession((prev) => ({
      ...prev,
      exercises: prev.exercises.map((ex, i) =>
        i === exIdx
          ? {
              ...ex,
              sets: ex.sets.map((s, j) => (j === setIdx ? { ...s, ...patch } : s)),
            }
          : ex
      ),
    }));
  };

  const addSet = (exIdx: number) => {
    triggerHaptic('light');
    updateSession((prev) => ({
      ...prev,
      exercises: prev.exercises.map((ex, i) => {
        if (i !== exIdx) return ex;
        const last = ex.sets[ex.sets.length - 1];
        const newSet: LoggedSet = last
          ? { ...last, id: uid('set'), warmup: false }
          : {
              id: uid('set'),
              weight: 0,
              ...(ex.trackingType === 'time'
                ? ex.unilateral
                  ? { secondsLeft: 30, secondsRight: 30 }
                  : { seconds: 30 }
                : ex.unilateral
                ? { repsLeft: 8, repsRight: 8 }
                : { reps: 8 }),
            };
        return { ...ex, sets: [...ex.sets, newSet] };
      }),
    }));
  };

  const deleteSet = (exIdx: number, setIdx: number) => {
    triggerHaptic('warning');
    updateSession((prev) => ({
      ...prev,
      exercises: prev.exercises.map((ex, i) =>
        i === exIdx
          ? { ...ex, sets: ex.sets.filter((_, j) => j !== setIdx) }
          : ex
      ),
    }));
  };

  const copyAllFromLastPerf = (exIdx: number, lastPerf: LastPerformance) => {
    const prevWork = lastPerf.exercise.sets.filter((s) => !s.warmup);
    const source = prevWork.length > 0 ? prevWork : lastPerf.exercise.sets;
    if (source.length === 0) return;

    updateSession((prev) => ({
      ...prev,
      exercises: prev.exercises.map((ex, i) => {
        if (i !== exIdx) return ex;
        let workCursor = 0;
        const nextSets = ex.sets.map((s) => {
          if (s.warmup) return s;
          const match = source[workCursor++];
          if (!match) return s;
          return {
            ...s,
            weight: match.weight,
            reps: match.reps,
            repsLeft: match.repsLeft,
            repsRight: match.repsRight,
            seconds: match.seconds,
            secondsLeft: match.secondsLeft,
            secondsRight: match.secondsRight,
            rpe: match.rpe,
          };
        });
        return { ...ex, sets: nextSets };
      }),
    }));
    showToast('Series anteriores copiadas');
    triggerHaptic('light');
  };

  const equalizeWeight = (exIdx: number) => {
    updateSession((prev) => ({
      ...prev,
      exercises: prev.exercises.map((ex, i) => {
        if (i !== exIdx) return ex;
        const firstWork = ex.sets.find((s) => !s.warmup) ?? ex.sets[0];
        if (!firstWork) return ex;
        const targetWeight = firstWork.weight;
        return {
          ...ex,
          sets: ex.sets.map((s) =>
            s.warmup ? s : { ...s, weight: targetWeight }
          ),
        };
      }),
    }));
    showToast('Peso igualado en todas las series');
    triggerHaptic('light');
  };

  const addWarmupSets = (exIdx: number, workingWeight: number) => {
    const target = session.exercises[exIdx];
    if (!target || workingWeight <= 0) return;
    const warmups = generateWarmupSets(
      workingWeight,
      target.unit,
      target.unilateral
    );
    if (warmups.length === 0) return;
    updateSession((prev) => ({
      ...prev,
      exercises: prev.exercises.map((ex, i) =>
        i === exIdx ? { ...ex, sets: [...warmups, ...ex.sets] } : ex
      ),
    }));
    showToast('Calentamiento añadido (+W)');
  };

  const handleSave = async () => {
    if (
      session.exercises.length === 0 &&
      session.sessionType !== 'kendo' &&
      session.sessionType !== 'rehab'
    ) {
      showToast('Añade al menos un ejercicio');
      return;
    }
    setSaving(true);
    try {
      await upsertSession(session);
      triggerHaptic('success');
      if (!isEditingExisting) {
        setDraftSession(null);
      }
      showToast(isEditingExisting ? 'Cambios guardados' : 'Entrenamiento guardado');
      onSaved(session);
    } finally {
      setSaving(false);
    }
  };

  const activeRpeSet =
    rpeTarget !== null
      ? session.exercises[rpeTarget.exIdx]?.sets[rpeTarget.setIdx]
      : undefined;

  const substitutingSuggestedIds = useMemo(() => {
    if (substitutingIndex === null) return [];
    const targetEx = session.exercises[substitutingIndex];
    if (!targetEx) return [];
    if (targetEx.slotId && program) {
      for (const week of program.weeks) {
        for (const day of week.days) {
          const foundSlot: ProgramSlot | undefined = day.slots.find(
            (sl) => sl.id === targetEx.slotId
          );
          if (foundSlot) {
            return [foundSlot.exerciseId, ...foundSlot.alternatives];
          }
        }
      }
    }
    return exMap.has(targetEx.exerciseId) ? [targetEx.exerciseId] : [];
  }, [substitutingIndex, session.exercises, program, exMap]);

  const durationMinutes =
    session.durationSeconds !== undefined && session.durationSeconds > 0
      ? Math.round(session.durationSeconds / 60)
      : '';

  const setDurationMinutes = (mins: number | undefined) => {
    updateSession((prev) => ({
      ...prev,
      durationSeconds: mins && mins > 0 ? Math.round(mins * 60) : undefined,
    }));
  };

  return (
    <div className="mx-auto max-w-2xl space-y-4 pb-28">
      {/* Top session metadata */}
      <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h1 className="text-base font-bold text-slate-900">
            {isEditingExisting ? 'Editar entrenamiento' : 'Registrar entrenamiento'}
          </h1>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setShowWeightHelper(true)}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              <Calculator className="h-3.5 w-3.5 text-indigo-600" />
              kg↔lb / Discos
            </button>
            <button
              type="button"
              onClick={onCancel}
              className="rounded-xl px-2.5 py-1 text-xs font-medium text-slate-500 hover:bg-slate-100"
            >
              Salir
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Fecha
            </label>
            <input
              type="date"
              value={session.date}
              onChange={(e) =>
                updateSession((prev) => ({ ...prev, date: e.target.value }))
              }
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-medium text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Sesión / Día
            </label>
            <input
              type="text"
              value={session.dayName}
              onChange={(e) =>
                updateSession((prev) => ({ ...prev, dayName: e.target.value }))
              }
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-medium text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none"
            />
          </div>
          <div className="col-span-2 sm:col-span-1">
            <label className="mb-1 flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              <Clock className="h-3 w-3" />
              Duración (min)
            </label>
            <input
              type="number"
              min="0"
              inputMode="numeric"
              placeholder="Ej. 45"
              value={durationMinutes}
              onChange={(e) => {
                const raw = e.target.value.trim();
                if (!raw) {
                  setDurationMinutes(undefined);
                } else {
                  const n = Number(raw);
                  if (!Number.isNaN(n)) setDurationMinutes(n);
                }
              }}
              className="tabular-nums w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-medium text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none"
            />
          </div>
        </div>

        {/* Quick duration chips */}
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-medium text-slate-400">Duración rápida:</span>
          {(session.sessionType === 'rehab'
            ? [5, 8, 10, 12, 15]
            : [30, 40, 45, 50, 60]
          ).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setDurationMinutes(m)}
              className={`tabular-nums rounded-lg border px-2 py-1 text-[11px] font-semibold transition ${
                durationMinutes === m
                  ? 'border-indigo-600 bg-indigo-50 text-indigo-700'
                  : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
              }`}
            >
              {m}m
            </button>
          ))}
        </div>

        {/* Budo / Kendo & Recovery Context */}
        <div className="mt-3 space-y-2 rounded-xl border border-slate-100 bg-slate-50/70 p-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] font-semibold text-slate-500">Tipo:</span>
              {(['gym', 'kendo', 'rehab'] as const).map((tp) => {
                const active = (session.sessionType ?? 'gym') === tp;
                const defaultNames = new Set([
                  'Sesión libre',
                  'Kendo',
                  'Rehab pie izquierdo',
                ]);
                return (
                  <button
                    key={tp}
                    type="button"
                    onClick={() =>
                      updateSession((prev) => ({
                        ...prev,
                        sessionType: tp,
                        kendoContext: tp === 'kendo' ? 'today' : prev.kendoContext,
                        dayName: defaultNames.has(prev.dayName)
                          ? tp === 'kendo'
                            ? 'Kendo'
                            : tp === 'rehab'
                            ? 'Rehab pie izquierdo'
                            : 'Sesión libre'
                          : prev.dayName,
                      }))
                    }
                    className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition ${
                      active
                        ? tp === 'kendo'
                          ? 'border-teal-600 bg-teal-600 text-white'
                          : tp === 'rehab'
                          ? 'border-emerald-600 bg-emerald-600 text-white'
                          : 'border-indigo-600 bg-indigo-600 text-white'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    {tp === 'gym' ? 'Gimnasio' : tp === 'kendo' ? 'Kendo' : 'Rehab pie'}
                  </button>
                );
              })}
            </div>

            {(session.sessionType ?? 'gym') === 'gym' && (
              <div className="flex items-center gap-1">
                <span className="text-[11px] font-semibold text-slate-500">Kendo:</span>
                {([
                  ['none', 'No'],
                  ['yesterday', 'Ayer'],
                  ['today', 'Hoy'],
                ] as const).map(([val, label]) => {
                  const active = (session.kendoContext ?? 'none') === val;
                  return (
                    <button
                      key={val}
                      type="button"
                      onClick={() =>
                        updateSession((prev) => ({
                          ...prev,
                          kendoContext: val,
                        }))
                      }
                      className={`rounded-lg border px-2 py-0.5 text-[11px] font-semibold transition ${
                        active
                          ? 'border-teal-600 bg-teal-50 text-teal-800'
                          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-semibold text-slate-500">
              Dolor pies (0–10):
            </span>
            <button
              type="button"
              onClick={() =>
                updateSession((prev) => ({ ...prev, footPain: undefined }))
              }
              className={`rounded-lg border px-2 py-0.5 text-[11px] font-semibold transition ${
                session.footPain === undefined
                  ? 'border-slate-700 bg-slate-800 text-white'
                  : 'border-slate-200 bg-white text-slate-500'
              }`}
            >
              —
            </button>
            {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => {
              const active = session.footPain === n;
              const activeCls =
                n <= 2
                  ? 'border-emerald-600 bg-emerald-600 text-white'
                  : n <= 4
                  ? 'border-amber-500 bg-amber-500 text-white'
                  : 'border-rose-600 bg-rose-600 text-white';
              return (
                <button
                  key={n}
                  type="button"
                  onClick={() =>
                    updateSession((prev) => ({
                      ...prev,
                      footPain: prev.footPain === n ? undefined : n,
                    }))
                  }
                  className={`tabular-nums h-6 min-w-[24px] rounded-md border px-1 text-[11px] font-bold transition ${
                    active
                      ? activeCls
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {n}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-semibold text-slate-500">
              Energía (1–5):
            </span>
            {([1, 2, 3, 4, 5] as const).map((lvl) => {
              const active = session.energy === lvl;
              return (
                <button
                  key={lvl}
                  type="button"
                  onClick={() =>
                    updateSession((prev) => ({
                      ...prev,
                      energy: prev.energy === lvl ? undefined : lvl,
                    }))
                  }
                  className={`tabular-nums h-6 min-w-[26px] rounded-md border px-1.5 text-[11px] font-bold transition ${
                    active
                      ? 'border-indigo-600 bg-indigo-600 text-white'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {lvl}
                </button>
              );
            })}
          </div>
        </div>

        <div className="mt-2.5">
          <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            Nota general de la sesión
          </label>
          <textarea
            rows={2}
            value={session.note ?? ''}
            onChange={(e) =>
              updateSession((prev) => ({
                ...prev,
                note: e.target.value || undefined,
              }))
            }
            placeholder="Sensaciones generales, Kendo, sueño, ajustes del día..."
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none"
          />
        </div>
      </div>

      {/* Discrete rest / isometric timer bar */}
      <WorkoutTimerBar externalTrigger={timerTrigger} />

      {/* Sticky horizontal thumbnail strip */}
      {session.exercises.length > 0 && (
        <div className="sticky top-2 z-20 rounded-2xl border border-slate-200 bg-white/95 px-3 py-2 shadow-xs backdrop-blur-sm">
          <ExerciseThumbnailStrip
            items={session.exercises.map((ex) => {
              const workSets = ex.sets.filter((s) => !s.warmup);
              const totalWork = workSets.length > 0 ? workSets.length : ex.sets.length;
              const filled = (workSets.length > 0 ? workSets : ex.sets).filter(
                (s) =>
                  s.rpe !== undefined ||
                  s.weight !== 0 ||
                  (s.reps ?? 0) > 0 ||
                  (s.repsLeft ?? 0) > 0 ||
                  (s.seconds ?? 0) > 0 ||
                  (s.secondsLeft ?? 0) > 0
              ).length;
              return {
                id: ex.id,
                exercise: exMap.get(ex.exerciseId),
                fallbackId: ex.exerciseId,
                fallbackName: ex.exerciseName,
                badgeText: `${filled}/${totalWork}`,
                superset: ex.superset,
              };
            })}
            activeId={activeExId}
            onSelect={(id) => {
              setActiveExId(id);
              document
                .getElementById(`editor-ex-${id}`)
                ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }}
          />
        </div>
      )}

      {/* Rehab Phase 1 banner */}
      {session.sessionType === 'rehab' && (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/90 px-3.5 py-2.5 text-xs font-medium text-emerald-900">
          Fase 1 · Dolor ≤ 1–2/10 · Cero estiramiento plantar · Toca la miniatura de cada ejercicio para ver la ilustración ampliada.
        </div>
      )}

      {/* Exercise cards */}
      <div className="space-y-3">
        {session.exercises.map((ex, exIdx) => {
          const lastPerf = getLastPerformanceForExercise(
            sessions,
            ex.exerciseId,
            isEditingExisting ? session.id : undefined
          );
          const isTime = ex.trackingType === 'time';
          const isAssisted =
            ex.sets.some((s) => s.weight < 0) || assistedExIds.has(ex.id);

          return (
            <section
              key={ex.id}
              id={`editor-ex-${ex.id}`}
              onFocus={() => setActiveExId(ex.id)}
              className={`scroll-mt-24 rounded-2xl border bg-white p-3.5 shadow-xs transition ${
                activeExId === ex.id
                  ? 'border-indigo-300 ring-1 ring-indigo-100'
                  : 'border-slate-200'
              }`}
            >
              {/* Card header */}
              <div className="flex items-start justify-between gap-2">
                <div className="flex min-w-0 flex-1 items-start gap-2.5">
                  <ExerciseThumbnail
                    exercise={exMap.get(ex.exerciseId)}
                    fallbackId={ex.exerciseId}
                    fallbackName={ex.exerciseName}
                    size="sm"
                    onClick={() => {
                      const def = exMap.get(ex.exerciseId) ?? {
                        id: ex.exerciseId,
                        name: ex.exerciseName,
                        defaultUnit: ex.unit,
                        trackingType: ex.trackingType,
                        unilateral: ex.unilateral,
                      };
                      setDetailTarget({
                        exercise: def,
                        slotNote: ex.slotId ? slotById.get(ex.slotId)?.note : undefined,
                      });
                    }}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {ex.superset && (
                        <span className="rounded-md bg-indigo-50 px-1.5 py-0.5 text-[11px] font-bold text-indigo-700">
                          SS {ex.superset}
                        </span>
                      )}
                      {ex.targetSummary && (
                        <span className="tabular-nums text-[11px] font-medium text-slate-500">
                          Obj: {ex.targetSummary}
                        </span>
                      )}
                    </div>
                    <h2 className="mt-0.5 text-[15px] font-bold text-slate-900">
                      {ex.exerciseName}
                    </h2>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    title="Mover arriba"
                    disabled={exIdx === 0}
                    onClick={() => moveExercise(exIdx, -1)}
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-30"
                  >
                    <ArrowUp className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    title="Mover abajo"
                    disabled={exIdx === session.exercises.length - 1}
                    onClick={() => moveExercise(exIdx, 1)}
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-30"
                  >
                    <ArrowDown className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    title="Sustituir ejercicio"
                    onClick={() => setSubstitutingIndex(exIdx)}
                    className="rounded-lg p-1.5 text-indigo-600 hover:bg-indigo-50"
                  >
                    <ArrowLeftRight className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    title="Borrar ejercicio"
                    onClick={() =>
                      setConfirmDeleteExIdx(
                        confirmDeleteExIdx === exIdx ? null : exIdx
                      )
                    }
                    className="rounded-lg p-1.5 text-rose-500 hover:bg-rose-50"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {confirmDeleteExIdx === exIdx && (
                <div className="mt-2 flex items-center justify-between rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
                  <span>¿Quitar este ejercicio de la sesión?</span>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteExIdx(null)}
                      className="rounded-lg bg-white px-2.5 py-1 font-medium text-slate-700"
                    >
                      No
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteExercise(exIdx)}
                      className="rounded-lg bg-rose-600 px-2.5 py-1 font-semibold text-white"
                    >
                      Quitar
                    </button>
                  </div>
                </div>
              )}

              {/* Quick mode pills */}
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => toggleMode(exIdx, 'unit')}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                >
                  Unidad: {ex.unit}
                </button>
                <button
                  type="button"
                  onClick={() => toggleMode(exIdx, 'tracking')}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                >
                  {isTime ? 'Tiempo (s)' : 'Repeticiones'}
                </button>
                <button
                  type="button"
                  onClick={() => toggleMode(exIdx, 'unilateral')}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                >
                  {ex.unilateral ? 'Unilateral (I | D)' : 'Bilateral'}
                </button>
                <button
                  type="button"
                  onClick={() => toggleAssisted(exIdx)}
                  title="Marca pesos negativos (asistencia en máquina o goma)"
                  className={`rounded-lg border px-2 py-1 text-[11px] font-semibold transition ${
                    isAssisted
                      ? 'border-sky-500 bg-sky-50 text-sky-800'
                      : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  Asistido (−)
                </button>
              </div>

              {exMap.get(ex.exerciseId)?.pinnedNote && (
                <div className="mt-2 flex items-start gap-1.5 rounded-xl border border-indigo-200/70 bg-indigo-50/50 px-2.5 py-1.5 text-[11px] text-indigo-900">
                  <Pin className="mt-0.5 h-3 w-3 shrink-0 text-indigo-600" />
                  <span>{exMap.get(ex.exerciseId)?.pinnedNote}</span>
                </div>
              )}

              {/* Last time note & quick fill actions */}
              {(() => {
                const slotRestSeconds = ex.slotId
                  ? slotById.get(ex.slotId)?.restSeconds
                  : undefined;
                const firstWork = ex.sets.find((s) => !s.warmup) ?? ex.sets[0];
                const firstWorkWeight = firstWork?.weight ?? 0;
                const workSetCount = ex.sets.filter((s) => !s.warmup).length;
                const hasQuickActions =
                  Boolean(lastPerf) ||
                  isTime ||
                  workSetCount > 1 ||
                  (!isTime && firstWorkWeight > 0) ||
                  Boolean(slotRestSeconds && slotRestSeconds > 0);

                if (!hasQuickActions) return null;

                return (
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 px-2.5 py-1.5 text-[11px] text-slate-600">
                    <div className="min-w-0 flex-1">
                      {lastPerf ? (
                        <>
                          <span className="font-semibold text-slate-700">
                            Última vez: {formatDateShort(lastPerf.date)}
                          </span>
                          {lastPerf.exercise.note && (
                            <p className="mt-0.5 text-amber-800">
                              Nota anterior: {lastPerf.exercise.note}
                            </p>
                          )}
                        </>
                      ) : (
                        <span className="text-slate-400">Acciones rápidas</span>
                      )}
                    </div>
                    <div className="flex flex-wrap shrink-0 items-center gap-1.5">
                      {isTime && (
                        <button
                          type="button"
                          onClick={() => {
                            triggerHaptic('light');
                            const sec = ex.unilateral
                              ? firstWork?.secondsLeft ??
                                firstWork?.seconds ??
                                30
                              : firstWork?.seconds ?? 30;
                            setTimerTrigger({
                              seconds: sec > 0 ? sec : 30,
                              label: ex.exerciseName,
                              token: Date.now(),
                            });
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-teal-200 bg-teal-50 px-2 py-1 text-[11px] font-semibold text-teal-800 hover:bg-teal-100"
                        >
                          <Timer className="h-3 w-3" />
                          Crono{' '}
                          {(() => {
                            const sec = ex.unilateral
                              ? firstWork?.secondsLeft ??
                                firstWork?.seconds ??
                                30
                              : firstWork?.seconds ?? 30;
                            return `${sec > 0 ? sec : 30}s`;
                          })()}
                        </button>
                      )}
                      {slotRestSeconds !== undefined && slotRestSeconds > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            triggerHaptic('light');
                            setTimerTrigger({
                              seconds: slotRestSeconds,
                              label: `Descanso · ${ex.exerciseName}`,
                              token: Date.now(),
                            });
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                        >
                          <Timer className="h-3 w-3 text-indigo-600" />
                          Desc. {slotRestSeconds}s
                        </button>
                      )}
                      {!isTime && firstWorkWeight > 0 && (
                        <button
                          type="button"
                          onClick={() => addWarmupSets(exIdx, firstWorkWeight)}
                          className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2 py-1 text-[11px] font-semibold text-amber-800 hover:bg-amber-100"
                        >
                          <Flame className="h-3 w-3" />
                          +W
                        </button>
                      )}
                      {lastPerf && (
                        <button
                          type="button"
                          onClick={() => copyAllFromLastPerf(exIdx, lastPerf)}
                          className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-white px-2 py-1 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-50"
                        >
                          <Copy className="h-3 w-3" />
                          Copiar anterior
                        </button>
                      )}
                      {workSetCount > 1 && (
                        <button
                          type="button"
                          onClick={() => equalizeWeight(exIdx)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                        >
                          <Equal className="h-3 w-3" />
                          Igualar peso
                        </button>
                      )}
                    </div>
                  </div>
                );
              })()}

              {/* Sets table with Anterior column */}
              {(() => {
                const prevWorkSets = lastPerf
                  ? lastPerf.exercise.sets.filter((ps) => !ps.warmup)
                  : [];
                const prevFallback =
                  lastPerf && prevWorkSets.length === 0
                    ? lastPerf.exercise.sets
                    : prevWorkSets;
                let workIdxCounter = 0;

                return (
                  <div className="mt-3 space-y-1.5">
                    <div className="grid grid-cols-[30px_minmax(64px,0.9fr)_minmax(56px,0.85fr)_minmax(66px,1.05fr)_52px_26px] items-center gap-1 px-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-400 sm:gap-1.5">
                      <span>Set</span>
                      <span className="text-center">Anterior</span>
                      <span className="text-center">Peso ({ex.unit})</span>
                      <span className="text-center">
                        {isTime
                          ? ex.unilateral
                            ? 'Seg I|D'
                            : 'Seg'
                          : ex.unilateral
                          ? 'Reps I|D'
                          : 'Reps'}
                      </span>
                      <span className="text-center">RPE</span>
                      <span />
                    </div>

                    {ex.sets.map((s, setIdx) => {
                      const effectiveNum = s.warmup ? null : ++workIdxCounter;
                      const prevMatch =
                        effectiveNum !== null
                          ? prevFallback[effectiveNum - 1]
                          : undefined;
                      const prevLabel = formatPrevSetCell(
                        prevMatch,
                        lastPerf?.exercise.trackingType ?? ex.trackingType,
                        lastPerf?.exercise.unilateral ?? ex.unilateral
                      );

                      return (
                        <div
                          key={s.id}
                          className={`grid grid-cols-[30px_minmax(64px,0.9fr)_minmax(56px,0.85fr)_minmax(66px,1.05fr)_52px_26px] items-center gap-1 rounded-xl px-0.5 py-1 sm:gap-1.5 ${
                            s.warmup
                              ? 'bg-amber-50/70'
                              : justCompletedSet?.id === s.id
                              ? 'animate-row-flash'
                              : ''
                          }`}
                        >
                          <button
                            type="button"
                            title="Toca para marcar/desmarcar calentamiento (W)"
                            onClick={() => {
                              triggerHaptic('selection');
                              updateSet(exIdx, setIdx, { warmup: !s.warmup });
                            }}
                            className={`tabular-nums flex h-10 w-[30px] items-center justify-center rounded-xl border text-xs font-bold transition ${
                              s.warmup
                                ? 'border-amber-300 bg-amber-100 text-amber-800'
                                : 'border-slate-200 bg-slate-50 text-slate-700'
                            }`}
                          >
                            {s.warmup ? 'W' : effectiveNum}
                          </button>

                          <button
                            type="button"
                            disabled={!prevMatch}
                            title={
                              prevMatch
                                ? 'Copiar esta serie anterior'
                                : 'Sin serie previa'
                            }
                            onClick={() => {
                              if (!prevMatch) return;
                              updateSet(exIdx, setIdx, {
                                weight: prevMatch.weight,
                                reps: prevMatch.reps,
                                repsLeft: prevMatch.repsLeft,
                                repsRight: prevMatch.repsRight,
                                seconds: prevMatch.seconds,
                                secondsLeft: prevMatch.secondsLeft,
                                secondsRight: prevMatch.secondsRight,
                                rpe: prevMatch.rpe,
                              });
                              flashSet(s.id, 'light');
                            }}
                            className={`tabular-nums h-10 truncate rounded-xl px-1 text-center text-[11px] font-medium transition ${
                              prevMatch
                                ? 'bg-slate-50 text-slate-600 hover:bg-indigo-50 hover:text-indigo-700'
                                : 'text-slate-300'
                            }`}
                          >
                            {prevLabel}
                          </button>

                          <NumericInput
                            allowDecimal
                            allowNegative
                            ariaLabel={`Peso serie ${effectiveNum ?? 'W'}`}
                            value={s.weight}
                            onChangeValue={(weight) =>
                              updateSet(exIdx, setIdx, {
                                weight: isAssisted && weight > 0 ? -weight : weight,
                              })
                            }
                            className={`tabular-nums h-10 w-full rounded-xl border px-1.5 text-center text-sm font-semibold focus:border-indigo-500 focus:outline-none ${
                              s.weight < 0
                                ? 'border-sky-300 bg-sky-50/60 text-sky-900'
                                : 'border-slate-200 bg-white text-slate-900'
                            }`}
                          />

                          {ex.unilateral ? (
                            <div className="grid grid-cols-2 gap-1">
                              <NumericInput
                                ariaLabel={`Izquierda serie ${effectiveNum ?? 'W'}`}
                                value={
                                  isTime ? s.secondsLeft ?? 0 : s.repsLeft ?? 0
                                }
                                onChangeValue={(val) =>
                                  updateSet(
                                    exIdx,
                                    setIdx,
                                    isTime
                                      ? { secondsLeft: val }
                                      : { repsLeft: val }
                                  )
                                }
                                className="tabular-nums h-10 w-full rounded-xl border border-slate-200 bg-white px-0.5 text-center text-sm font-semibold text-slate-900 focus:border-indigo-500 focus:outline-none"
                              />
                              <NumericInput
                                ariaLabel={`Derecha serie ${effectiveNum ?? 'W'}`}
                                value={
                                  isTime ? s.secondsRight ?? 0 : s.repsRight ?? 0
                                }
                                onChangeValue={(val) =>
                                  updateSet(
                                    exIdx,
                                    setIdx,
                                    isTime
                                      ? { secondsRight: val }
                                      : { repsRight: val }
                                  )
                                }
                                className="tabular-nums h-10 w-full rounded-xl border border-slate-200 bg-white px-0.5 text-center text-sm font-semibold text-slate-900 focus:border-indigo-500 focus:outline-none"
                              />
                            </div>
                          ) : (
                            <NumericInput
                              ariaLabel={`${
                                isTime ? 'Segundos' : 'Repeticiones'
                              } serie ${effectiveNum ?? 'W'}`}
                              value={isTime ? s.seconds ?? 0 : s.reps ?? 0}
                              onChangeValue={(val) =>
                                updateSet(
                                  exIdx,
                                  setIdx,
                                  isTime ? { seconds: val } : { reps: val }
                                )
                              }
                              className="tabular-nums h-10 w-full rounded-xl border border-slate-200 bg-white px-1.5 text-center text-sm font-semibold text-slate-900 focus:border-indigo-500 focus:outline-none"
                            />
                          )}

                          <button
                            key={`${s.id}-rpe-${justCompletedSet?.id === s.id ? justCompletedSet.seq : 0}`}
                            type="button"
                            onClick={() => setRpeTarget({ exIdx, setIdx })}
                            className={`tabular-nums h-10 w-full rounded-xl border text-xs font-bold transition ${
                              justCompletedSet?.id === s.id ? 'animate-set-pop ' : ''
                            }${rpeBadgeClass(s.rpe)}`}
                          >
                            {s.rpe !== undefined ? `@${s.rpe}` : 'RPE'}
                          </button>

                          <button
                            type="button"
                            title="Borrar serie"
                            onClick={() => deleteSet(exIdx, setIdx)}
                            className="flex h-10 w-6 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                          >
                            <X className="h-4 w-4" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                );
              })()}

              <button
                type="button"
                onClick={() => addSet(exIdx)}
                className="mt-2 flex w-full items-center justify-center gap-1 rounded-xl border border-dashed border-slate-300 py-2 text-xs font-semibold text-slate-600 hover:border-indigo-300 hover:bg-indigo-50/40 hover:text-indigo-700"
              >
                <Plus className="h-3.5 w-3.5" />
                Añadir serie
              </button>

              {/* Exercise note */}
              <div className="mt-2.5">
                <textarea
                  rows={1}
                  value={ex.note ?? ''}
                  onChange={(e) =>
                    updateSession((prev) => ({
                      ...prev,
                      exercises: prev.exercises.map((item, i) =>
                        i === exIdx
                          ? { ...item, note: e.target.value || undefined }
                          : item
                      ),
                    }))
                  }
                  placeholder="Nota del ejercicio (cadencia, sensaciones, molestias...)"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none"
                />
              </div>
            </section>
          );
        })}
      </div>

      {/* Add exercise button */}
      <button
        type="button"
        onClick={() => setAddingExercise(true)}
        className="flex w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-indigo-300 bg-indigo-50/40 py-3.5 text-sm font-semibold text-indigo-700 hover:bg-indigo-50"
      >
        <Plus className="h-4 w-4" />
        Añadir ejercicio al entrenamiento
      </button>

      {/* Sticky save bar */}
      <div className="pb-safe fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white/95 backdrop-blur-sm md:left-64">
        <div className="mx-auto flex max-w-2xl items-center gap-2.5 px-4 py-3">
          <button
            type="button"
            onClick={onCancel}
            className="flex-1 rounded-xl border border-slate-200 bg-white py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={handleSave}
            className="flex-[2] inline-flex items-center justify-center gap-1.5 rounded-xl bg-indigo-600 py-3 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 disabled:opacity-60"
          >
            <Check className="h-4 w-4" />
            {saving
              ? 'Guardando...'
              : isEditingExisting
              ? 'Guardar cambios'
              : 'Guardar entrenamiento'}
          </button>
        </div>
      </div>

      {addingExercise && (
        <ExercisePickerModal
          title="Añadir ejercicio"
          exercises={exercises}
          onSelect={handleAddExercise}
          onCreateExercise={upsertExercise}
          onClose={() => setAddingExercise(false)}
        />
      )}

      {substitutingIndex !== null && (
        <ExercisePickerModal
          title="Sustituir por otro ejercicio"
          exercises={exercises}
          selectedId={session.exercises[substitutingIndex]?.exerciseId}
          suggestedIds={substitutingSuggestedIds}
          onSelect={(ex) => handleSubstituteExercise(substitutingIndex, ex)}
          onCreateExercise={upsertExercise}
          onClose={() => setSubstitutingIndex(null)}
        />
      )}

      {rpeTarget !== null && (
        <RpePickerModal
          value={activeRpeSet?.rpe}
          onSelect={(rpe) => {
            const targetSet =
              session.exercises[rpeTarget.exIdx]?.sets[rpeTarget.setIdx];
            updateSet(rpeTarget.exIdx, rpeTarget.setIdx, { rpe });
            if (rpe !== undefined && targetSet) {
              flashSet(targetSet.id, 'medium');
            } else {
              triggerHaptic('selection');
            }
          }}
          onClose={() => setRpeTarget(null)}
        />
      )}

      {detailTarget && (
        <ExerciseDetailModal
          exercise={exMap.get(detailTarget.exercise.id) ?? detailTarget.exercise}
          slotNote={detailTarget.slotNote}
          onClose={() => setDetailTarget(null)}
        />
      )}

      {showWeightHelper && (
        <WeightHelperModal onClose={() => setShowWeightHelper(false)} />
      )}
    </div>
  );
};
