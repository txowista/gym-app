import type {
  Exercise,
  GitHubSyncConfig,
  Program,
  SeedManifest,
  WorkoutSession,
} from '../types';

const KEYS = {
  EXERCISES: 'gym_app_v1_exercises',
  PROGRAM: 'gym_app_v1_program',
  SESSIONS: 'gym_app_v1_sessions',
  SYNC_CONFIG: 'gym_app_v1_sync_config',
  DRAFT_SESSION: 'gym_app_v1_draft_session',
  SEEDED: 'gym_app_v1_seeded',
  PENDING_SYNC: 'gym_app_v1_pending_sync',
} as const;

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson<T>(key: string, value: T): void {
  localStorage.setItem(key, JSON.stringify(value));
}

export function loadExercises(): Exercise[] {
  return readJson<Exercise[]>(KEYS.EXERCISES, []);
}

export function saveExercises(exercises: Exercise[]): void {
  writeJson(KEYS.EXERCISES, exercises);
}

export function loadProgram(): Program | null {
  return readJson<Program | null>(KEYS.PROGRAM, null);
}

export function saveProgram(program: Program): void {
  writeJson(KEYS.PROGRAM, program);
}

export function loadSessions(): WorkoutSession[] {
  return readJson<WorkoutSession[]>(KEYS.SESSIONS, []);
}

export function saveSessions(sessions: WorkoutSession[]): void {
  writeJson(KEYS.SESSIONS, sessions);
}

export function loadSyncConfig(): GitHubSyncConfig {
  return readJson<GitHubSyncConfig>(KEYS.SYNC_CONFIG, {
    owner: 'txowista',
    repo: 'entrenamientos-data',
    branch: 'main',
    token: '',
  });
}

export function saveSyncConfig(config: GitHubSyncConfig): void {
  writeJson(KEYS.SYNC_CONFIG, config);
}

export function loadDraftSession(): WorkoutSession | null {
  return readJson<WorkoutSession | null>(KEYS.DRAFT_SESSION, null);
}

export function saveDraftSession(draft: WorkoutSession | null): void {
  if (!draft) {
    localStorage.removeItem(KEYS.DRAFT_SESSION);
  } else {
    writeJson(KEYS.DRAFT_SESSION, draft);
  }
}

export function isAlreadySeeded(): boolean {
  return localStorage.getItem(KEYS.SEEDED) === '1';
}

export async function fetchSeedData(): Promise<{
  exercises: Exercise[];
  program: Program;
  sessions: WorkoutSession[];
}> {
  const base = import.meta.env.BASE_URL || './';
  const prefix = base.endsWith('/') ? base : `${base}/`;

  const [exRes, progRes, manRes] = await Promise.all([
    fetch(`${prefix}seed-data/exercises.json`),
    fetch(`${prefix}seed-data/program.json`),
    fetch(`${prefix}seed-data/manifest.json`),
  ]);

  if (!exRes.ok || !progRes.ok || !manRes.ok) {
    throw new Error('No se pudieron cargar los datos iniciales.');
  }

  const exercises = (await exRes.json()) as Exercise[];
  const program = (await progRes.json()) as Program;
  const manifest = (await manRes.json()) as SeedManifest;

  const monthResponses = await Promise.all(
    manifest.historyMonths.map(async (month) => {
      const r = await fetch(`${prefix}seed-data/history/${month}.json`);
      if (!r.ok) return [] as WorkoutSession[];
      return (await r.json()) as WorkoutSession[];
    })
  );

  const sessions = monthResponses.flat();
  return { exercises, program, sessions };
}

export function markSeeded(): void {
  localStorage.setItem(KEYS.SEEDED, '1');
}

export function loadPendingSync(): boolean {
  return localStorage.getItem(KEYS.PENDING_SYNC) === '1';
}

export function savePendingSync(pending: boolean): void {
  if (pending) {
    localStorage.setItem(KEYS.PENDING_SYNC, '1');
  } else {
    localStorage.removeItem(KEYS.PENDING_SYNC);
  }
}
