import type {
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
import { getMuscleGroupLabel, inferMuscleGroup } from '../utils/exerciseVisuals';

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

  let maxWeight = 0;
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
    let sesPrs = 0;
    for (const ex of ses.exercises) {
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
}

export function getProgressionSuggestion(
  slot: ProgramSlot,
  lastPerf: LastPerformance | null,
  isDeload?: boolean
): ProgressionSuggestion | null {
  if (isDeload) {
    return {
      tone: 'slate',
      text: 'Descarga: prioriza técnica y esfuerzo suave (~RPE 6–7)',
    };
  }
  if (!lastPerf) return null;

  const metrics = computeExerciseMetrics(lastPerf.exercise);
  const targetRpeRaw = slot.targetRpe?.replace('+', '').trim();
  const targetRpe =
    targetRpeRaw && !Number.isNaN(Number(targetRpeRaw))
      ? Number(targetRpeRaw)
      : null;

  const isTimeSlot =
    lastPerf.exercise.trackingType === 'time' ||
    Boolean(slot.targetReps && /s/.test(slot.targetReps));
  let targetReps: number | null = null;
  if (!isTimeSlot && slot.targetReps) {
    const m = slot.targetReps.match(/(\d+)/);
    if (m) targetReps = Number(m[1]);
  }

  const workSets = lastPerf.exercise.sets.filter((s) => !s.warmup);
  const baseSets = workSets.length > 0 ? workSets : lastPerf.exercise.sets;
  const achievedRepsAvg =
    baseSets.length > 0 && !isTimeSlot
      ? baseSets.reduce((acc, s) => {
          const r = lastPerf.exercise.unilateral
            ? ((s.repsLeft ?? 0) + (s.repsRight ?? 0)) / 2
            : s.reps ?? 0;
          return acc + r;
        }, 0) / baseSets.length
      : null;

  if (metrics.avgRpe !== null && targetRpe !== null) {
    if (
      metrics.avgRpe <= targetRpe - 0.5 &&
      (targetReps === null || achievedRepsAvg === null || achievedRepsAvg >= targetReps)
    ) {
      return {
        tone: 'emerald',
        text: `Margen (@${metrics.avgRpe}): prueba +1–2 reps o subir un poco el peso`,
      };
    }
    if (metrics.avgRpe >= 9 || metrics.avgRpe >= targetRpe + 1) {
      return {
        tone: 'amber',
        text: `Última vez exigente (@${metrics.avgRpe}): consolida el peso actual y técnica`,
      };
    }
    if (targetReps !== null && achievedRepsAvg !== null && achievedRepsAvg < targetReps) {
      return {
        tone: 'indigo',
        text: `Mantén carga actual e intenta completar ${targetReps} reps por serie`,
      };
    }
    return {
      tone: 'indigo',
      text: `En objetivo (@${metrics.avgRpe}): mantén carga e intenta consolidar o +1 rep`,
    };
  }

  if (targetReps !== null && achievedRepsAvg !== null) {
    if (achievedRepsAvg >= targetReps) {
      return {
        tone: 'emerald',
        text: 'Objetivo cumplido la última vez: puedes probar +1 rep o subir carga',
      };
    }
    return {
      tone: 'indigo',
      text: `Mantén peso actual hasta completar ${targetReps} reps por serie`,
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
    (s) => s.sessionType !== 'kendo'
  ).length;
  const kendoSessions = weekSessions.filter(
    (s) => s.sessionType === 'kendo' || s.kendoContext === 'today'
  ).length;
  const totalMinutes = weekSessions.reduce(
    (acc, s) => acc + Math.round((s.durationSeconds ?? 0) / 60),
    0
  );

  const rpes = weekSessions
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
    const typeLabel = ses.sessionType === 'kendo' ? 'Kendo' : 'Gym';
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
