import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type {
  Exercise,
  GitHubSyncConfig,
  Program,
  SyncStatus,
  WorkoutSession,
} from '../types';
import {
  fetchSeedData,
  isAlreadySeeded,
  loadDraftSession,
  loadExercises,
  loadProgram,
  loadSessions,
  loadSyncConfig,
  markSeeded,
  saveDraftSession,
  saveExercises,
  saveProgram,
  saveSessions,
  saveSyncConfig,
} from './storage';
import { sortSessionsDesc } from './selectors';
import { isGitHubConfigured, pullFromGitHub, pushToGitHub } from '../sync/github';
import { inferMuscleGroup } from '../utils/exerciseVisuals';

interface AppContextValue {
  ready: boolean;
  exercises: Exercise[];
  program: Program | null;
  sessions: WorkoutSession[];
  syncConfig: GitHubSyncConfig;
  syncStatus: SyncStatus;
  syncError: string | null;
  draftSession: WorkoutSession | null;
  toast: string | null;
  showToast: (msg: string) => void;
  setDraftSession: (draft: WorkoutSession | null) => void;
  upsertSession: (session: WorkoutSession) => Promise<void>;
  deleteSession: (sessionId: string) => Promise<void>;
  upsertExercise: (exercise: Exercise) => Promise<void>;
  updateProgram: (program: Program) => Promise<void>;
  updateSyncConfig: (config: GitHubSyncConfig) => void;
  syncPushNow: () => Promise<void>;
  syncPullNow: () => Promise<void>;
  resetToSeedData: () => Promise<void>;
  importBackupJson: (data: {
    exercises?: Exercise[];
    program?: Program | null;
    sessions?: WorkoutSession[];
  }) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [ready, setReady] = useState(false);
  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [program, setProgram] = useState<Program | null>(null);
  const [sessions, setSessions] = useState<WorkoutSession[]>([]);
  const [syncConfig, setSyncConfig] = useState<GitHubSyncConfig>(() => loadSyncConfig());
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('idle');
  const [syncError, setSyncError] = useState<string | null>(null);
  const [draftSession, setDraftState] = useState<WorkoutSession | null>(() => loadDraftSession());
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2800);
    return () => clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    let active = true;
    async function init() {
      const localEx = loadExercises();
      const localProg = loadProgram();
      const localSes = loadSessions();

      if (isAlreadySeeded() && (localEx.length > 0 || localProg !== null)) {
        if (!active) return;
        let backfilled = false;
        let normalizedEx = localEx.map((ex) => {
          if (ex.muscleGroup) return ex;
          backfilled = true;
          return { ...ex, muscleGroup: inferMuscleGroup(ex) };
        });

        try {
          const base = import.meta.env.BASE_URL || './';
          const prefix = base.endsWith('/') ? base : `${base}/`;
          const res = await fetch(`${prefix}seed-data/exercises.json`);
          if (res.ok && active) {
            const seedEx = (await res.json()) as Exercise[];
            const seedImgMap = new Map(
              seedEx.filter((s) => Boolean(s.imageUrl)).map((s) => [s.id, s.imageUrl!])
            );
            normalizedEx = normalizedEx.map((ex) => {
              if (!ex.imageUrl && seedImgMap.has(ex.id)) {
                backfilled = true;
                return { ...ex, imageUrl: seedImgMap.get(ex.id) };
              }
              return ex;
            });
          }
        } catch {
          // Offline or seed unavailable; continue with local exercises
        }

        if (!active) return;
        if (backfilled) {
          saveExercises(normalizedEx);
        }
        setExercises(normalizedEx);
        setProgram(localProg);
        setSessions(sortSessionsDesc(localSes));
        setReady(true);
        return;
      }

      try {
        const seed = await fetchSeedData();
        if (!active) return;
        const sorted = sortSessionsDesc(seed.sessions);
        saveExercises(seed.exercises);
        saveProgram(seed.program);
        saveSessions(sorted);
        markSeeded();
        setExercises(seed.exercises);
        setProgram(seed.program);
        setSessions(sorted);
      } catch (err) {
        console.error(err);
      } finally {
        if (active) setReady(true);
      }
    }
    init();
    return () => {
      active = false;
    };
  }, []);

  const setDraftSession = useCallback((draft: WorkoutSession | null) => {
    setDraftState(draft);
    saveDraftSession(draft);
  }, []);

  const runBackgroundPush = useCallback(
    async (
      nextExercises: Exercise[],
      nextProgram: Program | null,
      nextSessions: WorkoutSession[],
      cfg: GitHubSyncConfig,
      months?: string[]
    ) => {
      if (!isGitHubConfigured(cfg)) return;
      if (!navigator.onLine) {
        setSyncStatus('offline');
        setSyncError('Sin conexión. Guardado localmente.');
        return;
      }
      setSyncStatus('syncing');
      setSyncError(null);
      try {
        await pushToGitHub(
          cfg,
          { exercises: nextExercises, program: nextProgram, sessions: nextSessions },
          months
        );
        const updatedCfg = { ...cfg, lastSyncedAt: new Date().toISOString() };
        setSyncConfig(updatedCfg);
        saveSyncConfig(updatedCfg);
        setSyncStatus('synced');
      } catch (err) {
        setSyncStatus('error');
        setSyncError(err instanceof Error ? err.message : 'Error de sincronización');
      }
    },
    []
  );

  const upsertSession = useCallback(
    async (session: WorkoutSession) => {
      const nowIso = new Date().toISOString();
      const normalized: WorkoutSession = { ...session, updatedAt: nowIso };
      const existing = sessions.find((s) => s.id === normalized.id);
      const next = sortSessionsDesc(
        existing
          ? sessions.map((s) => (s.id === normalized.id ? normalized : s))
          : [normalized, ...sessions]
      );
      setSessions(next);
      saveSessions(next);

      const affectedMonths = new Set<string>([normalized.date.slice(0, 7)]);
      if (existing) affectedMonths.add(existing.date.slice(0, 7));
      await runBackgroundPush(exercises, program, next, syncConfig, Array.from(affectedMonths));
    },
    [sessions, exercises, program, syncConfig, runBackgroundPush]
  );

  const deleteSession = useCallback(
    async (sessionId: string) => {
      const target = sessions.find((s) => s.id === sessionId);
      const next = sessions.filter((s) => s.id !== sessionId);
      setSessions(next);
      saveSessions(next);
      if (target) {
        await runBackgroundPush(exercises, program, next, syncConfig, [target.date.slice(0, 7)]);
      }
    },
    [sessions, exercises, program, syncConfig, runBackgroundPush]
  );

  const upsertExercise = useCallback(
    async (exercise: Exercise) => {
      const exists = exercises.some((e) => e.id === exercise.id);
      const next = (exists
        ? exercises.map((e) => (e.id === exercise.id ? exercise : e))
        : [...exercises, exercise]
      ).sort((a, b) => a.name.localeCompare(b.name, 'es'));

      setExercises(next);
      saveExercises(next);
      await runBackgroundPush(next, program, sessions, syncConfig, []);
    },
    [exercises, program, sessions, syncConfig, runBackgroundPush]
  );

  const updateProgram = useCallback(
    async (nextProgram: Program) => {
      setProgram(nextProgram);
      saveProgram(nextProgram);
      await runBackgroundPush(exercises, nextProgram, sessions, syncConfig, []);
    },
    [exercises, sessions, syncConfig, runBackgroundPush]
  );

  const updateSyncConfig = useCallback((cfg: GitHubSyncConfig) => {
    setSyncConfig(cfg);
    saveSyncConfig(cfg);
    setSyncError(null);
  }, []);

  const syncPushNow = useCallback(async () => {
    if (!isGitHubConfigured(syncConfig)) {
      throw new Error('Configura primero el repositorio y el token.');
    }
    setSyncStatus('syncing');
    setSyncError(null);
    try {
      await pushToGitHub(syncConfig, { exercises, program, sessions });
      const updatedCfg = { ...syncConfig, lastSyncedAt: new Date().toISOString() };
      setSyncConfig(updatedCfg);
      saveSyncConfig(updatedCfg);
      setSyncStatus('synced');
      showToast('Datos subidos a GitHub');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Error subiendo a GitHub';
      setSyncStatus('error');
      setSyncError(msg);
      throw err;
    }
  }, [syncConfig, exercises, program, sessions, showToast]);

  const syncPullNow = useCallback(async () => {
    if (!isGitHubConfigured(syncConfig)) {
      throw new Error('Configura primero el repositorio y el token.');
    }
    setSyncStatus('syncing');
    setSyncError(null);
    try {
      const pulled = await pullFromGitHub(syncConfig);
      if (pulled.exercises) {
        setExercises(pulled.exercises);
        saveExercises(pulled.exercises);
      }
      if (pulled.program) {
        setProgram(pulled.program);
        saveProgram(pulled.program);
      }
      if (pulled.sessions) {
        const sorted = sortSessionsDesc(pulled.sessions);
        setSessions(sorted);
        saveSessions(sorted);
      }
      const updatedCfg = { ...syncConfig, lastSyncedAt: new Date().toISOString() };
      setSyncConfig(updatedCfg);
      saveSyncConfig(updatedCfg);
      markSeeded();
      setSyncStatus('synced');
      showToast('Datos descargados de GitHub');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Error descargando de GitHub';
      setSyncStatus('error');
      setSyncError(msg);
      throw err;
    }
  }, [syncConfig, showToast]);

  const resetToSeedData = useCallback(async () => {
    const seed = await fetchSeedData();
    const sorted = sortSessionsDesc(seed.sessions);
    saveExercises(seed.exercises);
    saveProgram(seed.program);
    saveSessions(sorted);
    saveDraftSession(null);
    markSeeded();
    setExercises(seed.exercises);
    setProgram(seed.program);
    setSessions(sorted);
    setDraftState(null);
    showToast('Datos iniciales restaurados');
  }, [showToast]);

  const importBackupJson = useCallback(
    (data: {
      exercises?: Exercise[];
      program?: Program | null;
      sessions?: WorkoutSession[];
    }) => {
      if (Array.isArray(data.exercises)) {
        setExercises(data.exercises);
        saveExercises(data.exercises);
      }
      if (data.program) {
        setProgram(data.program);
        saveProgram(data.program);
      }
      if (Array.isArray(data.sessions)) {
        const sorted = sortSessionsDesc(data.sessions);
        setSessions(sorted);
        saveSessions(sorted);
      }
      showToast('Copia de seguridad importada');
    },
    [showToast]
  );

  return (
    <AppContext.Provider
      value={{
        ready,
        exercises,
        program,
        sessions,
        syncConfig,
        syncStatus,
        syncError,
        draftSession,
        toast,
        showToast,
        setDraftSession,
        upsertSession,
        deleteSession,
        upsertExercise,
        updateProgram,
        updateSyncConfig,
        syncPushNow,
        syncPullNow,
        resetToSeedData,
        importBackupJson,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp debe usarse dentro de AppProvider');
  return ctx;
}
