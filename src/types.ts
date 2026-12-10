export type WeightUnit = 'kg' | 'lb';
export type TrackingType = 'reps' | 'time';
export type EquipmentType =
  | 'barbell'
  | 'dumbbell'
  | 'cable'
  | 'machine'
  | 'kettlebell'
  | 'suspension'
  | 'bodyweight'
  | 'band'
  | 'other';
export type MuscleGroup =
  | 'chest'
  | 'back'
  | 'shoulders'
  | 'biceps'
  | 'triceps'
  | 'forearms'
  | 'abs'
  | 'quadriceps'
  | 'hamstrings'
  | 'glutes'
  | 'calves';

export interface Exercise {
  id: string;
  name: string;
  defaultUnit: WeightUnit;
  trackingType: TrackingType;
  unilateral: boolean;
  muscleGroup?: MuscleGroup;
  equipment?: EquipmentType;
  aliases?: string[];
  pinnedNote?: string;
  instructions?: string[];
  imageUrl?: string;
  targetMuscles?: string[];
  synergistMuscles?: string[];
  types?: string[];
}

export interface ProgramSlot {
  id: string;
  exerciseId: string;
  alternatives: string[];
  superset?: string;
  targetSets: number;
  targetReps?: string;
  targetWeight?: number;
  targetUnit?: WeightUnit;
  targetRpe?: string;
  restSeconds?: number;
  note?: string;
}

export interface ProgramDay {
  id: string;
  name: string;
  dayInWeek: number;
  slots: ProgramSlot[];
}

export interface ProgramWeek {
  weekNumber: number;
  name: string;
  isDeload?: boolean;
  days: ProgramDay[];
}

export interface Program {
  id: string;
  name: string;
  weeks: ProgramWeek[];
}

export interface LoggedSet {
  id: string;
  weight: number;
  reps?: number;
  repsLeft?: number;
  repsRight?: number;
  seconds?: number;
  secondsLeft?: number;
  secondsRight?: number;
  rpe?: number;
  warmup?: boolean;
}

export interface LoggedExercise {
  id: string;
  exerciseId: string;
  exerciseName: string;
  unit: WeightUnit;
  trackingType: TrackingType;
  unilateral: boolean;
  superset?: string;
  slotId?: string;
  targetSummary?: string;
  note?: string;
  sets: LoggedSet[];
}

export interface WorkoutSession {
  id: string;
  date: string; // YYYY-MM-DD local date
  sessionType?: 'gym' | 'kendo' | 'rehab';
  kendoContext?: 'none' | 'yesterday' | 'today';
  footPain?: number;
  energy?: 1 | 2 | 3 | 4 | 5;
  programId?: string;
  programName?: string;
  weekNumber?: number;
  dayInWeek?: number;
  dayName: string;
  durationSeconds?: number;
  note?: string;
  exercises: LoggedExercise[];
  createdAt: string;
  updatedAt: string;
}

export interface GitHubSyncConfig {
  owner: string;
  repo: string;
  branch: string;
  token: string;
  lastSyncedAt?: string;
}

export type SyncStatus =
  | 'idle'
  | 'syncing'
  | 'synced'
  | 'pending'
  | 'offline'
  | 'error';

export interface SeedManifest {
  historyMonths: string[];
}
