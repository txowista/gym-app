import type {
  EquipmentType,
  Exercise,
  LoggedExercise,
  LoggedSet,
  MuscleGroup,
  Program,
  ProgramSlot,
  TrackingType,
  WeightUnit,
  WorkoutSession,
} from '../types';
import type { LastPerformance } from './selectors';
import {
  formatSetsCompact,
  getTodayLocalDate,
  sortSessionsDesc,
  suggestNextWorkout,
} from './selectors';
import {
  getMuscleGroupLabel,
  inferEquipment,
  inferMuscleGroup,
} from '../utils/exerciseVisuals';

export const MUSCLE_WEEKLY_TARGETS: Record<MuscleGroup, [number, number]> = {
  chest: [8, 16],
  back: [10, 18],
  shoulders: [8, 16],
  quadriceps: [8, 16],
  hamstrings: [6, 14],
  glutes: [6, 14],
  biceps: [6, 12],
  triceps: [6, 12],
  abs: [6, 14],
  calves: [6, 12],
  forearms: [2, 8],
};

export function getWeightIncrement(
  equipment: EquipmentType,
  unit: WeightUnit
): number {
  if (equipment === 'bodyweight' || equipment === 'suspension' || equipment === 'band') {
    return 0;
  }
  if (equipment === 'dumbbell' || equipment === 'kettlebell') {
    return unit === 'lb' ? 5 : 2;
  }
  return unit === 'lb' ? 5 : 2.5;
}

export const LB_TO_KG = 0.45359237;

export function convertWeight(
  weight: number,
  from: WeightUnit,
  to: WeightUnit
): number {
  if (from === to) return weight;
  const converted = from === 'lb' ? weight * LB_TO_KG : weight / LB_TO_KG;
  return Math.round(converted * 10) / 10;
}

export function computeSetE1RM(
  set: LoggedSet,
  trackingType: TrackingType,
  unilateral: boolean
): number | null {
  if (trackingType === 'time' || set.weight <= 0) return null;
  const reps = unilateral
    ? ((set.repsLeft ?? 0) + (set.repsRight ?? 0)) / 2
    : set.reps ?? 0;
  if (reps <= 0) return null;

  const rir = set.rpe !== undefined ? Math.max(0, 10 - set.rpe) : 0;
  const effReps = reps + rir;
  const raw = effReps <= 1 ? set.weight : set.weight * (1 + effReps / 30);
  return Math.round(raw * 10) / 10;
}

export interface ExerciseMetrics {
  maxWeight: number;
  bestE1RM: number | null;
  totalReps: number;
  avgRpe: number | null;
  performanceScore: number;
}

export function computeExerciseMetrics(ex: LoggedExercise): ExerciseMetrics {
  const workSets = ex.sets.filter((s) => !s.warmup);
  const sets = workSets.length > 0 ? workSets : ex.sets;

  let maxWeight = sets.length > 0 ? sets[0].weight : 0;
  let bestE1RM: number | null = null;
  let totalReps = 0;
  let maxSeconds = 0;
  const rpes: number[] = [];

  for (const s of sets) {
    if (s.weight > maxWeight) maxWeight = s.weight;
    const e1rm = computeSetE1RM(s, ex.trackingType, ex.unilateral);
    if (e1rm !== null && (bestE1RM === null || e1rm > bestE1RM)) {
      bestE1RM = e1rm;
    }

    if (ex.trackingType === 'time') {
      const sec = ex.unilateral
        ? Math.round(((s.secondsLeft ?? 0) + (s.secondsRight ?? 0)) / 2)
        : s.seconds ?? 0;
      totalReps += sec;
      if (sec > maxSeconds) maxSeconds = sec;
    } else {
      const r = ex.unilateral
        ? ((s.repsLeft ?? 0) + (s.repsRight ?? 0)) / 2
        : s.reps ?? 0;
      totalReps += r;
    }

    if (s.rpe !== undefined) rpes.push(s.rpe);
  }

  const avgRpe =
    rpes.length > 0
      ? Math.round((rpes.reduce((a, b) => a + b, 0) / rpes.length) * 10) / 10
      : null;

  const performanceScore =
    bestE1RM !== null
      ? convertWeight(bestE1RM, ex.unit, 'kg')
      : ex.trackingType === 'time'
      ? maxSeconds
      : totalReps;

  return {
    maxWeight,
    bestE1RM,
    totalReps,
    avgRpe,
    performanceScore,
  };
}

export function computeSessionAvgRpe(session: WorkoutSession): number | null {
  const rpes: number[] = [];
  for (const ex of session.exercises) {
    for (const s of ex.sets) {
      if (!s.warmup && s.rpe !== undefined) {
        rpes.push(s.rpe);
      }
    }
  }
  if (rpes.length === 0) return null;
  return Math.round((rpes.reduce((a, b) => a + b, 0) / rpes.length) * 10) / 10;
}

export function computePRMap(sessions: WorkoutSession[]): {
  prKeys: Set<string>;
  prCountBySession: Record<string, number>;
} {
  const chrono = [...sessions].sort((a, b) => {
    if (a.date !== b.date) return a.date.localeCompare(b.date);
    return a.createdAt.localeCompare(b.createdAt);
  });

  const bestByExercise = new Map<string, { score: number; count: number }>();
  const prKeys = new Set<string>();
  const prCountBySession: Record<string, number> = {};

  for (const ses of chrono) {
    if (ses.sessionType === 'rehab') continue;
    let sesPrs = 0;
    for (const ex of ses.exercises) {
      const workSets = ex.sets.filter((s) => !s.warmup);
      const checkSets = workSets.length > 0 ? workSets : ex.sets;
      if (checkSets.some((s) => s.weight < 0)) continue;
      const { performanceScore } = computeExerciseMetrics(ex);
      if (performanceScore <= 0) continue;

      const prev = bestByExercise.get(ex.exerciseId);
      if (!prev) {
        bestByExercise.set(ex.exerciseId, { score: performanceScore, count: 1 });
      } else {
        if (performanceScore > prev.score) {
          prKeys.add(`${ses.id}::${ex.exerciseId}`);
          sesPrs += 1;
          bestByExercise.set(ex.exerciseId, {
            score: performanceScore,
            count: prev.count + 1,
          });
        } else {
          bestByExercise.set(ex.exerciseId, {
            score: prev.score,
            count: prev.count + 1,
          });
        }
      }
    }
    if (sesPrs > 0) {
      prCountBySession[ses.id] = sesPrs;
    }
  }

  return { prKeys, prCountBySession };
}

export interface ProgressionSuggestion {
  tone: 'emerald' | 'indigo' | 'amber' | 'slate';
  text: string;
  recommendedTarget?: string;
}

const LOWER_BODY_GROUPS = new Set<MuscleGroup>([
  'quadriceps',
  'hamstrings',
  'glutes',
  'calves',
]);

function roundToStep(val: number, step: number): number {
  if (step <= 0) return Math.round(val);
  return Math.round(val / step) * step;
}

function parseRepRange(raw?: string): { minReps: number | null; maxReps: number | null } {
  if (!raw) return { minReps: null, maxReps: null };
  const rangeMatch = raw.match(/(\d+)\s*[-–]\s*(\d+)/);
  if (rangeMatch) {
    const minR = Number(rangeMatch[1]);
    const maxR = Number(rangeMatch[2]);
    return { minReps: minR, maxReps: Math.max(minR, maxR) };
  }
  const singleMatch = raw.match(/(\d+)/);
  if (singleMatch) {
    const r = Number(singleMatch[1]);
    return { minReps: r, maxReps: r };
  }
  return { minReps: null, maxReps: null };
}

export interface ProgressionOptions {
  isDeload?: boolean;
  exercise?: Exercise;
  latestFootPain?: number | null;
}

export function getProgressionSuggestion(
  slot: ProgramSlot,
  lastPerf: LastPerformance | null,
  options?: ProgressionOptions
): ProgressionSuggestion | null {
  const isDeload = options?.isDeload ?? false;
  const workSets = lastPerf
    ? lastPerf.exercise.sets.filter((s) => !s.warmup)
    : [];
  const baseSets = lastPerf
    ? workSets.length > 0
      ? workSets
      : lastPerf.exercise.sets
    : [];
  const lastWeight =
    baseSets.length > 0 ? Math.max(...baseSets.map((s) => s.weight)) : 0;
  const unit: WeightUnit = lastPerf?.exercise.unit ?? slot.targetUnit ?? 'kg';

  if (isDeload) {
    const deloadWeight =
      lastWeight > 0
        ? roundToStep(lastWeight * 0.85, unit === 'lb' ? 5 : 2.5)
        : 0;
    return {
      tone: 'slate',
      text: 'Descarga: prioriza técnica y esfuerzo suave (~RPE 6–7)',
      recommendedTarget:
        deloadWeight > 0 ? `~${deloadWeight} ${unit} (RPE 6–7)` : undefined,
    };
  }
  if (!lastPerf) return null;

  const exForMeta = options?.exercise ?? {
    id: lastPerf.exercise.exerciseId,
    name: lastPerf.exercise.exerciseName,
  };
  const muscle = inferMuscleGroup(exForMeta);
  const equipment = inferEquipment(exForMeta);
  const inc = getWeightIncrement(equipment, unit);

  const metrics = computeExerciseMetrics(lastPerf.exercise);
  const targetRpeRaw = slot.targetRpe?.replace('+', '').trim();
  const targetRpe =
    targetRpeRaw && !Number.isNaN(Number(targetRpeRaw))
      ? Number(targetRpeRaw)
      : null;

  const isTimeSlot =
    lastPerf.exercise.trackingType === 'time' ||
    Boolean(slot.targetReps && /s/.test(slot.targetReps));

  if (
    options?.latestFootPain !== undefined &&
    options.latestFootPain !== null &&
    options.latestFootPain >= 4 &&
    LOWER_BODY_GROUPS.has(muscle)
  ) {
    const softWeight =
      lastWeight > 0
        ? roundToStep(lastWeight * 0.9, unit === 'lb' ? 5 : 2.5)
        : 0;
    return {
      tone: 'amber',
      text: `Dolor de pies reciente (${options.latestFootPain}/10): mantén o suaviza carga en tren inferior y prioriza técnica`,
      recommendedTarget:
        softWeight > 0 ? `${softWeight}–${lastWeight} ${unit}` : undefined,
    };
  }

  if (isTimeSlot) {
    const avgSec =
      baseSets.length > 0
        ? Math.round(
            baseSets.reduce((acc, s) => {
              const sec = lastPerf.exercise.unilateral
                ? ((s.secondsLeft ?? s.seconds ?? 0) +
                    (s.secondsRight ?? s.seconds ?? 0)) /
                  2
                : s.seconds ?? 0;
              return acc + sec;
            }, 0) / baseSets.length
          )
        : 0;
    if (avgSec <= 0) return null;

    if (
      metrics.avgRpe !== null &&
      targetRpe !== null &&
      metrics.avgRpe <= targetRpe - 0.5
    ) {
      return {
        tone: 'emerald',
        text: `Margen (@${metrics.avgRpe}): prueba añadir +5s manteniendo postura`,
        recommendedTarget: `${avgSec + 5}s`,
      };
    }
    if (
      metrics.avgRpe !== null &&
      (metrics.avgRpe >= 9 || (targetRpe !== null && metrics.avgRpe >= targetRpe + 1))
    ) {
      return {
        tone: 'amber',
        text: `Última vez exigente (@${metrics.avgRpe}): consolida la duración actual`,
        recommendedTarget: `${avgSec}s`,
      };
    }
    return {
      tone: 'indigo',
      text: 'Consolida tiempo y estabilidad antes de ampliar duración',
      recommendedTarget: `${avgSec}s`,
    };
  }

  const { minReps, maxReps } = parseRepRange(slot.targetReps);
  const achievedRepsAvg =
    baseSets.length > 0
      ? baseSets.reduce((acc, s) => {
          const r = lastPerf.exercise.unilateral
            ? ((s.repsLeft ?? 0) + (s.repsRight ?? 0)) / 2
            : s.reps ?? 0;
          return acc + r;
        }, 0) / baseSets.length
      : null;

  const roundedReps = achievedRepsAvg !== null ? Math.round(achievedRepsAvg) : null;

  const formatTarget = (w: number, reps: number | null) => {
    if (w > 0 && reps !== null) return `${w} ${unit} × ${reps}`;
    if (reps !== null) return `${reps} reps`;
    if (w > 0) return `${w} ${unit}`;
    return undefined;
  };

  if (metrics.avgRpe !== null && targetRpe !== null) {
    if (
      metrics.avgRpe <= targetRpe - 0.5 &&
      (minReps === null || achievedRepsAvg === null || achievedRepsAvg >= minReps)
    ) {
      const canBumpWeight =
        lastWeight > 0 &&
        inc > 0 &&
        maxReps !== null &&
        achievedRepsAvg !== null &&
        achievedRepsAvg >= maxReps;
      const recommendedTarget = canBumpWeight
        ? formatTarget(lastWeight + inc, minReps ?? maxReps)
        : formatTarget(lastWeight, roundedReps !== null ? roundedReps + 1 : null);
      return {
        tone: 'emerald',
        text: canBumpWeight
          ? `Margen (@${metrics.avgRpe}): toca subir peso (+${inc} ${unit})`
          : `Margen (@${metrics.avgRpe}): prueba +1 rep o subir carga`,
        recommendedTarget,
      };
    }
    if (metrics.avgRpe >= 9 || metrics.avgRpe >= targetRpe + 1) {
      return {
        tone: 'amber',
        text: `Última vez exigente (@${metrics.avgRpe}): consolida el peso actual y técnica`,
        recommendedTarget: formatTarget(lastWeight, roundedReps),
      };
    }
    if (minReps !== null && achievedRepsAvg !== null && achievedRepsAvg < minReps) {
      return {
        tone: 'indigo',
        text: `Mantén carga actual e intenta completar ${minReps} reps por serie`,
        recommendedTarget: formatTarget(lastWeight, minReps),
      };
    }
    const nextRep =
      roundedReps !== null && (maxReps === null || roundedReps < maxReps)
        ? roundedReps + 1
        : roundedReps;
    return {
      tone: 'indigo',
      text: `En objetivo (@${metrics.avgRpe}): mantén carga e intenta consolidar o +1 rep`,
      recommendedTarget: formatTarget(lastWeight, nextRep),
    };
  }

  if (minReps !== null && achievedRepsAvg !== null) {
    if (achievedRepsAvg >= minReps) {
      const canBumpWeight =
        lastWeight > 0 &&
        inc > 0 &&
        maxReps !== null &&
        achievedRepsAvg >= maxReps;
      const recommendedTarget = canBumpWeight
        ? formatTarget(lastWeight + inc, minReps ?? maxReps)
        : formatTarget(lastWeight, roundedReps !== null ? roundedReps + 1 : null);
      return {
        tone: 'emerald',
        text: canBumpWeight
          ? `Objetivo cumplido: prueba subir +${inc} ${unit}`
          : 'Objetivo cumplido la última vez: prueba +1 rep o subir carga',
        recommendedTarget,
      };
    }
    return {
      tone: 'indigo',
      text: `Mantén peso actual hasta completar ${minReps} reps por serie`,
      recommendedTarget: formatTarget(lastWeight, minReps),
    };
  }

  return null;
}

export interface MuscleVolumeItem {
  group: MuscleGroup;
  label: string;
  sets: number;
}

export function computeMuscleVolume(
  sessions: WorkoutSession[],
  exercises: Exercise[],
  daysWindow: 7 | 30
): MuscleVolumeItem[] {
  if (sessions.length === 0) return [];

  const today = getTodayLocalDate();
  const latestSessionDate = sessions.reduce(
    (max, s) => (s.date > max ? s.date : max),
    today
  );
  const refStr = latestSessionDate > today ? latestSessionDate : today;
  const [ry, rm, rd] = refStr.split('-').map(Number);
  const refDate = new Date(ry, rm - 1, rd);
  const startDate = new Date(refDate);
  startDate.setDate(startDate.getDate() - (daysWindow - 1));
  const startStr = `${startDate.getFullYear()}-${String(
    startDate.getMonth() + 1
  ).padStart(2, '0')}-${String(startDate.getDate()).padStart(2, '0')}`;

  const exMap = new Map(exercises.map((e) => [e.id, e]));
  const counts = new Map<MuscleGroup, number>();

  for (const ses of sessions) {
    if (ses.sessionType === 'rehab' || ses.sessionType === 'kendo') continue;
    if (ses.date < startStr || ses.date > refStr) continue;
    for (const ex of ses.exercises) {
      const def = exMap.get(ex.exerciseId);
      const group = inferMuscleGroup(
        def ?? { id: ex.exerciseId, name: ex.exerciseName }
      );
      const effSets = ex.sets.filter((s) => !s.warmup).length;
      if (effSets > 0) {
        counts.set(group, (counts.get(group) ?? 0) + effSets);
      }
    }
  }

  return Array.from(counts.entries())
    .map(([group, sets]) => ({
      group,
      label: getMuscleGroupLabel(group),
      sets,
    }))
    .sort((a, b) => b.sets - a.sets);
}

function toLocalYmd(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

export interface WeeklySummary {
  weekStart: string;
  weekEnd: string;
  gymSessions: number;
  targetSessions: number;
  kendoSessions: number;
  rehabSessions: number;
  totalMinutes: number;
  avgRpe: number | null;
  latestFootPain: { value: number; date: string } | null;
}

export function computeWeeklySummary(
  sessions: WorkoutSession[],
  program: Program | null
): WeeklySummary {
  const today = getTodayLocalDate();
  const [y, m, d] = today.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  const dayOffset = (dt.getDay() + 6) % 7; // Mon=0..Sun=6
  const monday = new Date(y, m - 1, d - dayOffset);
  const sunday = new Date(y, m - 1, d - dayOffset + 6);
  const day14Ago = new Date(y, m - 1, d - 14);

  const weekStart = toLocalYmd(monday);
  const weekEnd = toLocalYmd(sunday);
  const cutoffStr = toLocalYmd(day14Ago);

  const weekSessions = sessions.filter(
    (s) => s.date >= weekStart && s.date <= weekEnd
  );

  const gymSessions = weekSessions.filter(
    (s) => (s.sessionType ?? 'gym') === 'gym'
  ).length;
  const kendoSessions = weekSessions.filter(
    (s) => s.sessionType === 'kendo' || s.kendoContext === 'today'
  ).length;
  const rehabSessions = weekSessions.filter(
    (s) => s.sessionType === 'rehab'
  ).length;
  const totalMinutes = weekSessions.reduce(
    (acc, s) => acc + Math.round((s.durationSeconds ?? 0) / 60),
    0
  );

  const rpes = weekSessions
    .filter((s) => s.sessionType !== 'rehab')
    .map(computeSessionAvgRpe)
    .filter((v): v is number => v !== null);
  const avgRpe =
    rpes.length > 0
      ? Math.round((rpes.reduce((a, b) => a + b, 0) / rpes.length) * 10) / 10
      : null;

  const sorted = sortSessionsDesc(sessions);
  const footEntry = sorted.find(
    (s) => s.footPain !== undefined && s.date >= cutoffStr
  );

  return {
    weekStart,
    weekEnd,
    gymSessions,
    targetSessions: program?.weeks[0]?.days.length ?? 4,
    kendoSessions,
    rehabSessions,
    totalMinutes,
    avgRpe,
    latestFootPain:
      footEntry && footEntry.footPain !== undefined
        ? { value: footEntry.footPain, date: footEntry.date }
        : null,
  };
}

export function buildAiSummaryMarkdown(
  sessions: WorkoutSession[],
  program: Program | null,
  limit = 6
): string {
  const lines: string[] = [];
  const weekly = computeWeeklySummary(sessions, program);
  const next = suggestNextWorkout(program, sessions);
  const nextWeek = program?.weeks.find((w) => w.weekNumber === next.weekNumber);
  const nextDay = nextWeek?.days.find((d) => d.dayInWeek === next.dayInWeek);

  lines.push(`# Resumen de Entrenamientos (${getTodayLocalDate()})`);
  if (program) {
    lines.push(`- **Programa activo:** ${program.name}`);
    if (nextWeek && nextDay) {
      lines.push(
        `- **Próxima sesión sugerida:** Semana ${nextWeek.weekNumber}${
          nextWeek.isDeload ? ' (Deload)' : ''
        } · ${nextDay.name}`
      );
    }
  }

  const weekBits = [
    `Gym ${weekly.gymSessions}/${weekly.targetSessions}`,
    ...(weekly.kendoSessions > 0 ? [`Kendo ${weekly.kendoSessions}`] : []),
    ...(weekly.rehabSessions > 0 ? [`Rehab ${weekly.rehabSessions}`] : []),
    ...(weekly.totalMinutes > 0 ? [`${weekly.totalMinutes} min`] : []),
    ...(weekly.avgRpe !== null ? [`RPE medio ${weekly.avgRpe}`] : []),
    ...(weekly.latestFootPain
      ? [
          `Último dolor pies ${weekly.latestFootPain.value}/10 (${weekly.latestFootPain.date})`,
        ]
      : []),
  ];
  lines.push(`- **Semana actual (${weekly.weekStart} a ${weekly.weekEnd}):** ${weekBits.join(' · ')}`);
  lines.push('');

  const recent = sortSessionsDesc(sessions).slice(0, limit);
  lines.push(`## Últimas ${recent.length} sesiones`);
  if (recent.length === 0) {
    lines.push('Sin sesiones registradas todavía.');
    return lines.join('\n');
  }

  for (const ses of recent) {
    const typeLabel =
      ses.sessionType === 'kendo'
        ? 'Kendo'
        : ses.sessionType === 'rehab'
        ? 'Rehab'
        : 'Gym';
    const avgRpe = computeSessionAvgRpe(ses);
    const meta: string[] = [typeLabel];
    if (ses.weekNumber !== undefined) meta.push(`S${ses.weekNumber}`);
    if (ses.durationSeconds && ses.durationSeconds > 0) {
      meta.push(`${Math.round(ses.durationSeconds / 60)} min`);
    }
    if (avgRpe !== null) meta.push(`RPE ${avgRpe}`);
    if (ses.sessionType !== 'kendo' && ses.kendoContext && ses.kendoContext !== 'none') {
      meta.push(ses.kendoContext === 'today' ? 'Kendo hoy' : 'Kendo ayer');
    }
    if (ses.footPain !== undefined) meta.push(`Pies ${ses.footPain}/10`);
    if (ses.energy !== undefined) meta.push(`Energía ${ses.energy}/5`);

    lines.push(`### ${ses.date} — ${ses.dayName} (${meta.join(' · ')})`);
    if (ses.note) lines.push(`> Nota sesión: ${ses.note}`);
    for (const ex of ses.exercises) {
      const notePart = ex.note ? ` — *${ex.note}*` : '';
      lines.push(`- **${ex.exerciseName}**: ${formatSetsCompact(ex)}${notePart}`);
    }
    lines.push('');
  }

  return lines.join('\n').trim();
}

export interface SessionSummary {
  durationMinutes: number;
  exerciseCount: number;
  effectiveSets: number;
  totalTonnageKg: number;
  avgRpe: number | null;
  prsAchieved: {
    exerciseId: string;
    exerciseName: string;
    summary: string;
  }[];
}

export function computeSessionSummary(
  session: WorkoutSession,
  allSessions: WorkoutSession[]
): SessionSummary {
  const withSession = allSessions.some((s) => s.id === session.id)
    ? allSessions
    : [session, ...allSessions];
  const { prKeys } = computePRMap(withSession);

  let effectiveSets = 0;
  let totalTonnageKg = 0;
  const prsAchieved: SessionSummary['prsAchieved'] = [];

  for (const ex of session.exercises) {
    const workSets = ex.sets.filter((s) => !s.warmup);
    const setsToCount = workSets.length > 0 ? workSets : ex.sets;
    effectiveSets += setsToCount.length;

    if (ex.trackingType !== 'time') {
      for (const s of setsToCount) {
        if (s.weight <= 0) continue;
        const wKg = convertWeight(s.weight, ex.unit, 'kg');
        const repsSum = ex.unilateral
          ? (s.repsLeft ?? 0) + (s.repsRight ?? 0)
          : s.reps ?? 0;
        totalTonnageKg += wKg * repsSum;
      }
    }

    if (prKeys.has(`${session.id}::${ex.exerciseId}`)) {
      prsAchieved.push({
        exerciseId: ex.exerciseId,
        exerciseName: ex.exerciseName,
        summary: formatSetsCompact(ex),
      });
    }
  }

  return {
    durationMinutes:
      session.durationSeconds && session.durationSeconds > 0
        ? Math.round(session.durationSeconds / 60)
        : 0,
    exerciseCount: session.exercises.length,
    effectiveSets,
    totalTonnageKg: Math.round(totalTonnageKg),
    avgRpe: computeSessionAvgRpe(session),
    prsAchieved,
  };
}

export interface MesocycleWeekStat {
  weekNumber: number;
  name: string;
  isDeload: boolean;
  sessionsCount: number;
  targetDays: number;
  effectiveSets: number;
  avgRpe: number | null;
  totalMinutes: number;
  prCount: number;
}

export function computeMesocycleStats(
  sessions: WorkoutSession[],
  program: Program | null
): MesocycleWeekStat[] {
  if (!program || program.weeks.length === 0) return [];

  const today = getTodayLocalDate();
  const [y, m, d] = today.split('-').map(Number);
  const cutoff = new Date(y, m - 1, d - 45);
  const cutoffStr = toLocalYmd(cutoff);

  const recentGym = sessions.filter(
    (s) =>
      (s.sessionType ?? 'gym') === 'gym' &&
      s.weekNumber !== undefined &&
      s.date >= cutoffStr
  );
  const pool =
    recentGym.length > 0
      ? recentGym
      : sessions.filter(
          (s) => (s.sessionType ?? 'gym') === 'gym' && s.weekNumber !== undefined
        );

  const { prCountBySession } = computePRMap(sessions);

  return program.weeks.map((week) => {
    const matching = pool.filter((s) => s.weekNumber === week.weekNumber);
    let effectiveSets = 0;
    let totalMinutes = 0;
    let prCount = 0;
    const rpes: number[] = [];

    for (const ses of matching) {
      totalMinutes += Math.round((ses.durationSeconds ?? 0) / 60);
      prCount += prCountBySession[ses.id] ?? 0;
      const rpe = computeSessionAvgRpe(ses);
      if (rpe !== null) rpes.push(rpe);
      for (const ex of ses.exercises) {
        effectiveSets += ex.sets.filter((s) => !s.warmup).length;
      }
    }

    const avgRpe =
      rpes.length > 0
        ? Math.round((rpes.reduce((a, b) => a + b, 0) / rpes.length) * 10) / 10
        : null;

    return {
      weekNumber: week.weekNumber,
      name: week.name,
      isDeload: Boolean(week.isDeload),
      sessionsCount: matching.length,
      targetDays: week.days.length,
      effectiveSets,
      avgRpe,
      totalMinutes,
      prCount,
    };
  });
}

export interface BudoRecoveryPoint {
  date: string;
  footPain?: number;
  hasKendo: boolean;
  dayName: string;
}

export function computeBudoRecoveryTimeline(
  sessions: WorkoutSession[],
  daysWindow = 45
): BudoRecoveryPoint[] {
  if (sessions.length === 0) return [];
  const today = getTodayLocalDate();
  const [y, m, d] = today.split('-').map(Number);
  const cutoff = toLocalYmd(new Date(y, m - 1, d - (daysWindow - 1)));

  const chrono = [...sessions]
    .filter((s) => s.date >= cutoff)
    .sort((a, b) => a.date.localeCompare(b.date));

  const byDate = new Map<string, BudoRecoveryPoint>();
  for (const s of chrono) {
    const hasKendo = s.sessionType === 'kendo' || s.kendoContext === 'today';
    if (s.footPain === undefined && !hasKendo) continue;

    const prev = byDate.get(s.date);
    if (!prev) {
      byDate.set(s.date, {
        date: s.date,
        footPain: s.footPain,
        hasKendo,
        dayName: s.dayName,
      });
    } else {
      byDate.set(s.date, {
        date: s.date,
        footPain:
          s.footPain !== undefined
            ? prev.footPain !== undefined
              ? Math.max(prev.footPain, s.footPain)
              : s.footPain
            : prev.footPain,
        hasKendo: prev.hasKendo || hasKendo,
        dayName: prev.dayName,
      });
    }
  }

  return Array.from(byDate.values());
}

export interface YearRecapStats {
  year: number;
  totalSessions: number;
  gymSessions: number;
  kendoSessions: number;
  rehabSessions: number;
  totalEffectiveSets: number;
  totalTonnageKg: number;
  totalMinutes: number;
  estimatedTimeSessions: number;
  activeWeeks: number;
  longestStreakWeeks: number;
  prCount: number;
  avgRpe: number | null;
  favoriteWeekday: { label: string; count: number } | null;
  topExercises: {
    exerciseId: string;
    name: string;
    sessionsCount: number;
    effectiveSets: number;
  }[];
  topMuscleGroups: { group: MuscleGroup; label: string; sets: number }[];
  monthlyCounts: number[];
  footPain: {
    count: number;
    avg: number;
    min: number;
    max: number;
    firstAvg: number | null;
    recentAvg: number | null;
  } | null;
}

const WEEKDAY_LABELS = [
  'Domingo',
  'Lunes',
  'Martes',
  'Miércoles',
  'Jueves',
  'Viernes',
  'Sábado',
];

function ymdToUtcDayNumber(ymd: string): number {
  const [y, m, d] = ymd.split('-').map(Number);
  return Math.floor(Date.UTC(y, m - 1, d) / 86400000);
}

export function getAvailableRecapYears(sessions: WorkoutSession[]): number[] {
  const years = new Set<number>();
  for (const s of sessions) {
    const y = Number(s.date.slice(0, 4));
    if (Number.isInteger(y) && y > 1900) {
      years.add(y);
    }
  }
  return Array.from(years).sort((a, b) => b - a);
}

export function computeYearRecap(
  sessions: WorkoutSession[],
  exercises: Exercise[],
  year: number
): YearRecapStats {
  const prefix = `${year}-`;
  const yearSessions = sessions
    .filter((s) => s.date.startsWith(prefix))
    .sort((a, b) => {
      if (a.date !== b.date) return a.date.localeCompare(b.date);
      return a.createdAt.localeCompare(b.createdAt);
    });

  const { prCountBySession } = computePRMap(sessions);
  const exMap = new Map(exercises.map((e) => [e.id, e]));

  let gymSessions = 0;
  let kendoSessions = 0;
  let rehabSessions = 0;
  let totalEffectiveSets = 0;
  let totalTonnageKg = 0;
  let totalMinutes = 0;
  let estimatedTimeSessions = 0;
  let prCount = 0;

  const rpes: number[] = [];
  const weekdayCounts = new Array<number>(7).fill(0);
  const monthlyCounts = new Array<number>(12).fill(0);
  const activeWeekMondays = new Set<string>();
  const exerciseAgg = new Map<
    string,
    { exerciseId: string; name: string; sessionsCount: number; effectiveSets: number }
  >();
  const muscleCounts = new Map<MuscleGroup, number>();
  const footValues: number[] = [];

  for (const s of yearSessions) {
    const type = s.sessionType ?? 'gym';
    const isGym = type === 'gym';
    if (isGym) gymSessions += 1;
    if (type === 'kendo' || s.kendoContext === 'today') kendoSessions += 1;
    if (type === 'rehab') rehabSessions += 1;

    prCount += prCountBySession[s.id] ?? 0;

    const [sy, sm, sd] = s.date.split('-').map(Number);
    if (sm >= 1 && sm <= 12) {
      monthlyCounts[sm - 1] += 1;
    }
    const dt = new Date(sy, sm - 1, sd);
    weekdayCounts[dt.getDay()] += 1;
    const dayOffset = (dt.getDay() + 6) % 7; // Mon=0..Sun=6
    activeWeekMondays.add(toLocalYmd(new Date(sy, sm - 1, sd - dayOffset)));

    if (s.footPain !== undefined) {
      footValues.push(s.footPain);
    }

    let sessionEffSets = 0;
    if (isGym) {
      const sesRpe = computeSessionAvgRpe(s);
      if (sesRpe !== null) rpes.push(sesRpe);

      const seenInSession = new Set<string>();
      for (const ex of s.exercises) {
        const workSets = ex.sets.filter((st) => !st.warmup);
        const effCount = workSets.length;
        sessionEffSets += effCount;
        totalEffectiveSets += effCount;

        if (ex.trackingType !== 'time') {
          for (const st of workSets) {
            if (st.weight <= 0) continue;
            const wKg = convertWeight(st.weight, ex.unit, 'kg');
            const repsSum = ex.unilateral
              ? (st.repsLeft ?? 0) + (st.repsRight ?? 0)
              : st.reps ?? 0;
            totalTonnageKg += wKg * repsSum;
          }
        }

        const existing = exerciseAgg.get(ex.exerciseId);
        if (existing) {
          existing.effectiveSets += effCount;
          if (!seenInSession.has(ex.exerciseId)) {
            existing.sessionsCount += 1;
          }
        } else {
          exerciseAgg.set(ex.exerciseId, {
            exerciseId: ex.exerciseId,
            name: ex.exerciseName,
            sessionsCount: 1,
            effectiveSets: effCount,
          });
        }
        seenInSession.add(ex.exerciseId);

        if (effCount > 0) {
          const def = exMap.get(ex.exerciseId);
          const group = inferMuscleGroup(
            def ?? { id: ex.exerciseId, name: ex.exerciseName }
          );
          muscleCounts.set(group, (muscleCounts.get(group) ?? 0) + effCount);
        }
      }
    }

    if (s.durationSeconds && s.durationSeconds > 0) {
      totalMinutes += Math.round(s.durationSeconds / 60);
    } else if (isGym && sessionEffSets > 0) {
      totalMinutes += Math.round(sessionEffSets * 2.5);
      estimatedTimeSessions += 1;
    }
  }

  const sortedMondays = Array.from(activeWeekMondays).sort();
  let longestStreakWeeks = 0;
  let currentStreak = 0;
  let prevDayNum: number | null = null;
  for (const mon of sortedMondays) {
    const dayNum = ymdToUtcDayNumber(mon);
    if (prevDayNum !== null && dayNum - prevDayNum === 7) {
      currentStreak += 1;
    } else {
      currentStreak = 1;
    }
    if (currentStreak > longestStreakWeeks) {
      longestStreakWeeks = currentStreak;
    }
    prevDayNum = dayNum;
  }

  let favoriteWeekday: YearRecapStats['favoriteWeekday'] = null;
  for (let i = 0; i < 7; i += 1) {
    if (weekdayCounts[i] > 0 && (!favoriteWeekday || weekdayCounts[i] > favoriteWeekday.count)) {
      favoriteWeekday = { label: WEEKDAY_LABELS[i], count: weekdayCounts[i] };
    }
  }

  const avgRpe =
    rpes.length > 0
      ? Math.round((rpes.reduce((a, b) => a + b, 0) / rpes.length) * 10) / 10
      : null;

  const topExercises = Array.from(exerciseAgg.values())
    .sort((a, b) => {
      if (b.sessionsCount !== a.sessionsCount) return b.sessionsCount - a.sessionsCount;
      return b.effectiveSets - a.effectiveSets;
    })
    .slice(0, 3);

  const topMuscleGroups = Array.from(muscleCounts.entries())
    .map(([group, sets]) => ({
      group,
      label: getMuscleGroupLabel(group),
      sets,
    }))
    .sort((a, b) => b.sets - a.sets)
    .slice(0, 3);

  let footPain: YearRecapStats['footPain'] = null;
  if (footValues.length > 0) {
    const count = footValues.length;
    const avg =
      Math.round((footValues.reduce((a, b) => a + b, 0) / count) * 10) / 10;
    const min = Math.min(...footValues);
    const max = Math.max(...footValues);
    let firstAvg: number | null = null;
    let recentAvg: number | null = null;
    if (count >= 4) {
      const span = Math.min(5, Math.floor(count / 2));
      const firstSlice = footValues.slice(0, span);
      const recentSlice = footValues.slice(-span);
      firstAvg =
        Math.round((firstSlice.reduce((a, b) => a + b, 0) / span) * 10) / 10;
      recentAvg =
        Math.round((recentSlice.reduce((a, b) => a + b, 0) / span) * 10) / 10;
    }
    footPain = { count, avg, min, max, firstAvg, recentAvg };
  }

  return {
    year,
    totalSessions: yearSessions.length,
    gymSessions,
    kendoSessions,
    rehabSessions,
    totalEffectiveSets,
    totalTonnageKg: Math.round(totalTonnageKg),
    totalMinutes,
    estimatedTimeSessions,
    activeWeeks: sortedMondays.length,
    longestStreakWeeks,
    prCount,
    avgRpe,
    favoriteWeekday,
    topExercises,
    topMuscleGroups,
    monthlyCounts,
    footPain,
  };
}
