import type {
  Exercise,
  LoggedExercise,
  LoggedSet,
  Program,
  ProgramDay,
  ProgramSlot,
  WorkoutSession,
} from '../types';

export function slugify(str: string): string {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function uid(prefix = 'id'): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function getTodayLocalDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatDateShort(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d) return dateStr;
  const dt = new Date(y, m - 1, d);
  return new Intl.DateTimeFormat('es-ES', {
    day: 'numeric',
    month: 'short',
  }).format(dt);
}

export function formatDateFull(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d) return dateStr;
  const dt = new Date(y, m - 1, d);
  return new Intl.DateTimeFormat('es-ES', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(dt);
}

export function sortSessionsDesc(sessions: WorkoutSession[]): WorkoutSession[] {
  return [...sessions].sort((a, b) => {
    if (a.date !== b.date) return b.date.localeCompare(a.date);
    return b.createdAt.localeCompare(a.createdAt);
  });
}

export function groupSessionsByMonth(
  sessions: WorkoutSession[]
): Record<string, WorkoutSession[]> {
  const grouped: Record<string, WorkoutSession[]> = {};
  for (const s of sortSessionsDesc(sessions)) {
    const month = s.date.slice(0, 7);
    if (!grouped[month]) grouped[month] = [];
    grouped[month].push(s);
  }
  return grouped;
}

export interface LastPerformance {
  date: string;
  sessionId: string;
  dayName: string;
  exercise: LoggedExercise;
}

export function getLastPerformanceForExercise(
  sessions: WorkoutSession[],
  exerciseId: string,
  excludeSessionId?: string
): LastPerformance | null {
  const sorted = sortSessionsDesc(sessions);
  for (const ses of sorted) {
    if (excludeSessionId && ses.id === excludeSessionId) continue;
    const found = ses.exercises.find((e) => e.exerciseId === exerciseId);
    if (found) {
      return {
        date: ses.date,
        sessionId: ses.id,
        dayName: ses.dayName,
        exercise: found,
      };
    }
  }
  return null;
}

export function getExerciseHistory(
  sessions: WorkoutSession[],
  exerciseId: string
): LastPerformance[] {
  const sorted = sortSessionsDesc(sessions);
  const res: LastPerformance[] = [];
  for (const ses of sorted) {
    const found = ses.exercises.find((e) => e.exerciseId === exerciseId);
    if (found) {
      res.push({
        date: ses.date,
        sessionId: ses.id,
        dayName: ses.dayName,
        exercise: found,
      });
    }
  }
  return res;
}

export function suggestNextWorkout(
  program: Program | null,
  sessions: WorkoutSession[]
): { weekNumber: number; dayInWeek: number } {
  if (!program || program.weeks.length === 0) {
    return { weekNumber: 1, dayInWeek: 1 };
  }
  const sorted = sortSessionsDesc(sessions);
  const lastProgramSession = sorted.find(
    (s) =>
      (s.sessionType ?? 'gym') === 'gym' &&
      s.weekNumber !== undefined &&
      s.dayInWeek !== undefined
  );
  if (!lastProgramSession) {
    return {
      weekNumber: program.weeks[0].weekNumber,
      dayInWeek: program.weeks[0].days[0]?.dayInWeek ?? 1,
    };
  }

  const lastW = lastProgramSession.weekNumber!;
  const lastD = lastProgramSession.dayInWeek!;
  const weekIdx = program.weeks.findIndex((w) => w.weekNumber === lastW);
  if (weekIdx === -1) {
    return {
      weekNumber: program.weeks[0].weekNumber,
      dayInWeek: program.weeks[0].days[0]?.dayInWeek ?? 1,
    };
  }

  const week = program.weeks[weekIdx];
  const dayIdx = week.days.findIndex((d) => d.dayInWeek === lastD);
  if (dayIdx !== -1 && dayIdx + 1 < week.days.length) {
    return {
      weekNumber: week.weekNumber,
      dayInWeek: week.days[dayIdx + 1].dayInWeek,
    };
  }

  const nextWeek = program.weeks[(weekIdx + 1) % program.weeks.length];
  return {
    weekNumber: nextWeek.weekNumber,
    dayInWeek: nextWeek.days[0]?.dayInWeek ?? 1,
  };
}

export function formatSlotTarget(slot: ProgramSlot): string {
  const parts: string[] = [];
  const repsClean = slot.targetReps?.replace(/^1\s+/, '');
  if (repsClean) {
    parts.push(`${slot.targetSets}×${repsClean}`);
  } else {
    parts.push(`${slot.targetSets} series`);
  }
  if (slot.targetWeight !== undefined && slot.targetWeight !== 0) {
    parts.push(`${slot.targetWeight}${slot.targetUnit ?? 'kg'}`);
  }
  if (slot.targetRpe) {
    parts.push(`@${slot.targetRpe}`);
  }
  return parts.join(' · ');
}

export function formatSetSingle(
  set: LoggedSet,
  unit: string,
  trackingType: 'reps' | 'time',
  unilateral: boolean
): string {
  const weightStr = set.weight !== 0 ? ` ${set.weight}${unit}` : '';
  const rpeStr = set.rpe !== undefined ? ` @${set.rpe}` : '';
  const warmupPrefix = set.warmup ? 'W ' : '';

  if (trackingType === 'time') {
    if (unilateral) {
      const l = set.secondsLeft ?? set.seconds ?? 0;
      const r = set.secondsRight ?? set.seconds ?? 0;
      return `${warmupPrefix}${l}s|${r}s${weightStr}${rpeStr}`;
    }
    const s = set.seconds ?? 0;
    return `${warmupPrefix}${s}s${weightStr}${rpeStr}`;
  }

  if (unilateral) {
    const l = set.repsLeft ?? set.reps ?? 0;
    const r = set.repsRight ?? set.reps ?? 0;
    return `${warmupPrefix}${l}|${r}${weightStr}${rpeStr}`;
  }
  const reps = set.reps ?? 0;
  return `${warmupPrefix}${reps}r${weightStr}${rpeStr}`;
}

export function formatSetsCompact(ex: LoggedExercise): string {
  const workSets = ex.sets.filter((s) => !s.warmup);
  const targetSets = workSets.length > 0 ? workSets : ex.sets;
  if (targetSets.length === 0) return 'Sin series';

  // Group consecutive identical sets for compact display like "3×6 0kg @8.5"
  const groups: { text: string; count: number }[] = [];
  for (const s of targetSets) {
    const single = formatSetSingle(
      { ...s, warmup: false },
      ex.unit,
      ex.trackingType,
      ex.unilateral
    );
    const last = groups[groups.length - 1];
    if (last && last.text === single) {
      last.count += 1;
    } else {
      groups.push({ text: single, count: 1 });
    }
  }

  return groups
    .map((g) => (g.count > 1 ? `${g.count}× ${g.text}` : g.text))
    .join(' · ');
}

export function createInitialSetsForExercise(
  exDef: Exercise | undefined,
  lastPerf: LastPerformance | null,
  slot?: ProgramSlot
): {
  unit: 'kg' | 'lb';
  trackingType: 'reps' | 'time';
  unilateral: boolean;
  sets: LoggedSet[];
} {
  if (lastPerf && lastPerf.exercise.sets.length > 0) {
    const workSets = lastPerf.exercise.sets.filter((s) => !s.warmup);
    const baseSets = workSets.length > 0 ? workSets : lastPerf.exercise.sets;
    return {
      unit: lastPerf.exercise.unit,
      trackingType: lastPerf.exercise.trackingType,
      unilateral: lastPerf.exercise.unilateral,
      sets: baseSets.map((s) => ({
        ...s,
        id: uid('set'),
        warmup: false,
      })),
    };
  }

  const unit = slot?.targetUnit ?? exDef?.defaultUnit ?? 'kg';
  const isTime =
    exDef?.trackingType === 'time' ||
    Boolean(slot?.targetReps && /s/.test(slot.targetReps));
  const isUni =
    exDef?.unilateral || Boolean(slot?.targetReps && slot.targetReps.includes('|'));
  const trackingType: 'reps' | 'time' = isTime ? 'time' : 'reps';

  const count = slot?.targetSets ?? 3;
  const weight = slot?.targetWeight ?? 0;
  const rpeParsed = slot?.targetRpe
    ? parseFloat(slot.targetRpe.replace('+', ''))
    : undefined;
  const validRpe =
    rpeParsed !== undefined && !Number.isNaN(rpeParsed) ? rpeParsed : undefined;

  let repsNum = 8;
  let secNum = 30;
  let secLeft = 30;
  let secRight = 30;
  if (slot?.targetReps) {
    if (isTime) {
      const mUni = slot.targetReps.match(/(\d+)s\|(\d+)s/);
      const mSingle = slot.targetReps.match(/(\d+)s/);
      if (mUni) {
        secLeft = Number(mUni[1]);
        secRight = Number(mUni[2]);
      } else if (mSingle) {
        secNum = Number(mSingle[1]);
      }
    } else {
      const mNum = slot.targetReps.match(/(\d+)/);
      if (mNum) repsNum = Number(mNum[1]);
    }
  }

  const sets: LoggedSet[] = Array.from({ length: count }, () => {
    const s: LoggedSet = {
      id: uid('set'),
      weight,
      rpe: validRpe,
    };
    if (trackingType === 'time') {
      if (isUni) {
        s.secondsLeft = secLeft;
        s.secondsRight = secRight;
      } else {
        s.seconds = secNum;
      }
    } else if (isUni) {
      s.repsLeft = repsNum;
      s.repsRight = repsNum;
    } else {
      s.reps = repsNum;
    }
    return s;
  });

  return { unit, trackingType, unilateral: isUni, sets };
}

export function buildDraftSessionFromDay(
  program: Program,
  weekNumber: number,
  day: ProgramDay,
  exercises: Exercise[],
  sessions: WorkoutSession[],
  selectedSlotOverrides: Record<string, string>
): WorkoutSession {
  const exMap = new Map(exercises.map((e) => [e.id, e]));
  const nowIso = new Date().toISOString();

  const loggedExercises: LoggedExercise[] = day.slots.map((slot) => {
    const chosenId = selectedSlotOverrides[slot.id] ?? slot.exerciseId;
    const exDef = exMap.get(chosenId);
    const lastPerf = getLastPerformanceForExercise(sessions, chosenId);
    const init = createInitialSetsForExercise(exDef, lastPerf, slot);

    return {
      id: uid('lex'),
      exerciseId: chosenId,
      exerciseName: exDef?.name ?? chosenId,
      unit: init.unit,
      trackingType: init.trackingType,
      unilateral: init.unilateral,
      superset: slot.superset,
      slotId: slot.id,
      targetSummary: formatSlotTarget(slot),
      sets: init.sets,
    };
  });

  return {
    id: uid('ses'),
    date: getTodayLocalDate(),
    sessionType: 'gym',
    programId: program.id,
    programName: program.name,
    weekNumber,
    dayInWeek: day.dayInWeek,
    dayName: day.name,
    exercises: loggedExercises,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export function buildBlankDraftSession(): WorkoutSession {
  const nowIso = new Date().toISOString();
  return {
    id: uid('ses'),
    date: getTodayLocalDate(),
    sessionType: 'gym',
    dayName: 'Sesión libre',
    exercises: [],
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export function buildKendoDraftSession(): WorkoutSession {
  const nowIso = new Date().toISOString();
  return {
    id: uid('ses'),
    date: getTodayLocalDate(),
    sessionType: 'kendo',
    kendoContext: 'today',
    dayName: 'Kendo',
    durationSeconds: 3600,
    exercises: [],
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export interface RehabExerciseTemplate {
  exerciseId: string;
  fallbackName: string;
  targetSets: number;
  targetReps: string;
  targetSummary: string;
  trackingType: 'reps' | 'time';
}

export const REHAB_FOOT_EXERCISES: RehabExerciseTemplate[] = [
  {
    exerciseId: 'rehab-flexores-dedos-manual',
    fallbackName: 'Flexores de dedos (resistencia manual)',
    targetSets: 3,
    targetReps: '8',
    targetSummary: '3×8–10 · 5s/3s',
    trackingType: 'reps',
  },
  {
    exerciseId: 'rehab-short-foot-sentado',
    fallbackName: 'Short-Foot sentado (activación arco)',
    targetSets: 3,
    targetReps: '8',
    targetSummary: '3×8–10 · 5–8s',
    trackingType: 'reps',
  },
  {
    exerciseId: 'rehab-tibial-posterior-banda',
    fallbackName: 'Tibial posterior (inversión con banda)',
    targetSets: 3,
    targetReps: '12',
    targetSummary: '3×12–15 · 3-2-3s',
    trackingType: 'reps',
  },
  {
    exerciseId: 'rehab-sentado-a-pie-dedos-activos',
    fallbackName: 'Sentado a de pie (dedos activos)',
    targetSets: 2,
    targetReps: '10',
    targetSummary: '2–3×10 · bajada 3s',
    trackingType: 'reps',
  },
  {
    exerciseId: 'rehab-estiramiento-extensores-empeine',
    fallbackName: 'Estiramiento de extensores (empeine)',
    targetSets: 2,
    targetReps: '20s',
    targetSummary: '2–3×15–20s',
    trackingType: 'time',
  },
];

export function buildRehabFootDraftSession(
  exercises: Exercise[],
  sessions: WorkoutSession[]
): WorkoutSession {
  const exMap = new Map(exercises.map((e) => [e.id, e]));
  const nowIso = new Date().toISOString();

  const loggedExercises: LoggedExercise[] = REHAB_FOOT_EXERCISES.map((tpl) => {
    const exDef = exMap.get(tpl.exerciseId);
    const lastPerf = getLastPerformanceForExercise(sessions, tpl.exerciseId);
    const syntheticSlot: ProgramSlot = {
      id: `rehab-${tpl.exerciseId}`,
      exerciseId: tpl.exerciseId,
      alternatives: [],
      targetSets: tpl.targetSets,
      targetReps: tpl.targetReps,
      targetWeight: 0,
      targetUnit: 'kg',
    };
    const init = createInitialSetsForExercise(exDef, lastPerf, syntheticSlot);

    return {
      id: uid('lex'),
      exerciseId: tpl.exerciseId,
      exerciseName: exDef?.name ?? tpl.fallbackName,
      unit: init.unit,
      trackingType: exDef?.trackingType ?? tpl.trackingType,
      unilateral: init.unilateral,
      targetSummary: tpl.targetSummary,
      sets: init.sets,
    };
  });

  return {
    id: uid('ses'),
    date: getTodayLocalDate(),
    sessionType: 'rehab',
    dayName: 'Rehab pie izquierdo',
    durationSeconds: 600,
    exercises: loggedExercises,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}
