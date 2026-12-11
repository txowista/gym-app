import type { Exercise } from '../types';
import rawCatalog from './exerciseCatalog.json';
import { normalizeSearch } from '../utils/exerciseVisuals';

export const BASE_EXERCISE_CATALOG: Exercise[] = rawCatalog as Exercise[];

function compactKey(normalized: string): string {
  const stripped = normalized.replace(/[^a-z0-9]/g, '');
  if (stripped.length > 4 && stripped.endsWith('s')) {
    return stripped.slice(0, -1);
  }
  return stripped;
}

function buildNormalizedKeySet(ex: Pick<Exercise, 'id' | 'name' | 'aliases'>): string[] {
  const keys = new Set<string>();
  const addKey = (raw: string) => {
    const n = normalizeSearch(raw);
    if (!n) return;
    keys.add(n);
    const c = compactKey(n);
    if (c) keys.add(c);
  };
  addKey(ex.name);
  for (const a of ex.aliases ?? []) {
    addKey(a);
  }
  return Array.from(keys);
}

export function findCatalogExercise(
  exercise: Pick<Exercise, 'id' | 'name' | 'aliases'>
): Exercise | undefined {
  const byId = BASE_EXERCISE_CATALOG.find(
    (c) => c.id === exercise.id || c.id === `cat-${exercise.id}`
  );
  if (byId) return byId;

  const targetKeys = new Set(buildNormalizedKeySet(exercise));
  for (const c of BASE_EXERCISE_CATALOG) {
    const cKeys = buildNormalizedKeySet(c);
    if (cKeys.some((k) => targetKeys.has(k))) {
      return c;
    }
  }
  return undefined;
}

export function splitUserAndCatalogExercises(userExercises: Exercise[]): {
  userExercises: Exercise[];
  catalogOnly: Exercise[];
} {
  const userIdSet = new Set<string>();
  const userKeySet = new Set<string>();

  for (const u of userExercises) {
    userIdSet.add(u.id);
    for (const k of buildNormalizedKeySet(u)) {
      userKeySet.add(k);
    }
  }

  const catalogOnly = BASE_EXERCISE_CATALOG.filter((cat) => {
    if (userIdSet.has(cat.id) || userIdSet.has(cat.id.replace(/^cat-/, ''))) {
      return false;
    }
    const catKeys = buildNormalizedKeySet(cat);
    if (catKeys.some((k) => userKeySet.has(k))) {
      return false;
    }
    return true;
  });

  return { userExercises, catalogOnly };
}
