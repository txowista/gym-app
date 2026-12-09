import type { LoggedSet, ProgramWeek, WeightUnit } from '../types';
import { slugify, uid } from '../store/selectors';

function roundToStep(val: number, step: number): number {
  const rounded = Math.round(val / step) * step;
  return Math.max(step, Math.round(rounded * 10) / 10);
}

export function generateWarmupSets(
  workingWeight: number,
  unit: WeightUnit,
  unilateral: boolean
): LoggedSet[] {
  if (workingWeight <= 0) return [];

  const isHeavy = unit === 'kg' ? workingWeight >= 20 : workingWeight >= 45;
  const heavyStep = unit === 'kg' ? 2.5 : 5;
  const lightStep = unit === 'kg' ? 1 : 2.5;

  const makeSet = (weight: number, reps: number): LoggedSet => ({
    id: uid('set'),
    weight,
    warmup: true,
    ...(unilateral ? { repsLeft: reps, repsRight: reps } : { reps }),
  });

  if (isHeavy) {
    const w1 = roundToStep(workingWeight * 0.5, heavyStep);
    const w2 = roundToStep(workingWeight * 0.75, heavyStep);
    return [makeSet(w1, 6), makeSet(w2, 3)];
  }

  const w1 = roundToStep(workingWeight * 0.6, lightStep);
  return [makeSet(w1, 6)];
}

export const STANDARD_PLATES_KG = [20, 15, 10, 5, 2.5, 1.25] as const;

export function computePlatesPerSide(
  totalKg: number,
  barKg: number
): {
  perSide: number[];
  achievableTotalKg: number;
  remainderKg: number;
} {
  if (totalKg <= barKg) {
    return {
      perSide: [],
      achievableTotalKg: Math.max(0, barKg),
      remainderKg: 0,
    };
  }

  let sideTarget = (totalKg - barKg) / 2;
  const perSide: number[] = [];

  for (const plate of STANDARD_PLATES_KG) {
    while (sideTarget + 1e-6 >= plate) {
      perSide.push(plate);
      sideTarget -= plate;
    }
  }

  const sideLoaded = perSide.reduce((acc, p) => acc + p, 0);
  const achievableTotalKg = Math.round((barKg + sideLoaded * 2) * 100) / 100;
  const remainderKg = Math.max(0, Math.round((totalKg - achievableTotalKg) * 100) / 100);

  return {
    perSide,
    achievableTotalKg,
    remainderKg,
  };
}

export function cloneProgramWeek(
  week: ProgramWeek,
  nextWeekNumber: number
): ProgramWeek {
  return {
    weekNumber: nextWeekNumber,
    name: `Semana ${nextWeekNumber}`,
    isDeload: Boolean(week.isDeload),
    days: week.days.map((day) => ({
      id: uid(`w${nextWeekNumber}-${slugify(day.name) || 'day'}`),
      name: day.name,
      dayInWeek: day.dayInWeek,
      slots: day.slots.map((slot) => ({
        ...slot,
        id: uid(`w${nextWeekNumber}-slot`),
        alternatives: [...slot.alternatives],
      })),
    })),
  };
}
