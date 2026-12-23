import React, { useEffect, useRef, useState } from 'react';
import {
  CalendarDays,
  Dumbbell,
  History,
  RefreshCw,
  SlidersHorizontal,
  TrendingUp,
} from 'lucide-react';
import type { WorkoutSession } from './types';
import { AppProvider, useApp } from './store/AppContext';
import { TodayView } from './views/TodayView';
import { WorkoutEditor } from './views/WorkoutEditor';
import { HistoryView } from './views/HistoryView';
import { ProgressView } from './views/ProgressView';
import { ProgramAndSettingsView } from './views/ProgramAndSettingsView';
import { SyncBadge } from './components/SyncBadge';
import { WorkoutSummaryModal } from './components/WorkoutSummaryModal';
import { buildAiSummaryMarkdown } from './store/analytics';
import { copyTextToClipboard } from './utils/clipboard';
import { applyPwaUpdate, subscribePwaUpdate } from './utils/pwaUpdate';
import { triggerHaptic } from './utils/haptics';

type MainTab = 'today' | 'history' | 'progress' | 'settings';

const NAV_ITEMS: [MainTab, string, string, React.ComponentType<{ className?: string }>][] = [
  ['today', 'Hoy', 'Hoy (Pre-entreno)', CalendarDays],
  ['history', 'Historial', 'Historial', History],
  ['progress', 'Progreso', 'Progreso y RPE', TrendingUp],
  ['settings', 'Programa', 'Programa y Ajustes', SlidersHorizontal],
];

const AppShell: React.FC = () => {
  const {
    ready,
    sessions,
    program,
    draftSession,
    setDraftSession,
    toast,
    showToast,
    dismissToast,
  } = useApp();
  const toastTouchYRef = useRef<number | null>(null);
  const [tab, setTab] = useState<MainTab>('today');
  const [settingsSubTab, setSettingsSubTab] = useState<'program' | 'exercises' | 'sync'>(
    'program'
  );
  const [editorState, setEditorState] = useState<{
    session: WorkoutSession;
    isEditingExisting: boolean;
  } | null>(null);
  const [savedSummarySession, setSavedSummarySession] =
    useState<WorkoutSession | null>(null);
  const [needRefresh, setNeedRefresh] = useState(false);

  useEffect(() => subscribePwaUpdate(setNeedRefresh), []);

  if (!ready) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
        <p className="text-sm font-medium text-slate-500">Cargando entrenamientos...</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Desktop Sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-slate-200 bg-white md:flex">
        <div className="flex items-center gap-2.5 border-b border-slate-100 px-5 py-4">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-xs">
            <Dumbbell className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-bold text-slate-900">Entrenos</p>
            <p className="truncate text-[11px] font-medium text-slate-500">
              Fuerza y Budo
            </p>
          </div>
        </div>

        <nav className="flex-1 space-y-1 p-3">
          {NAV_ITEMS.map(([key, , longLabel, Icon]) => {
            const active = tab === key && !editorState;
            return (
              <button
                key={key}
                type="button"
                onClick={() => {
                  setEditorState(null);
                  if (key === 'settings') setSettingsSubTab('program');
                  setTab(key);
                }}
                className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition ${
                  active
                    ? 'bg-indigo-50 text-indigo-700'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <Icon className="h-4.5 w-4.5 shrink-0" />
                <span>{longLabel}</span>
              </button>
            );
          })}
        </nav>

        <div className="border-t border-slate-100 p-4">
          <SyncBadge
            onClick={() => {
              setEditorState(null);
              setSettingsSubTab('sync');
              setTab('settings');
            }}
          />
        </div>
      </aside>

      {/* Main Content */}
      <div className="md:pl-64">
        <main className="mx-auto max-w-lg px-3.5 pt-3 md:max-w-5xl md:px-8 md:pt-6">
          {needRefresh && (
            <div className="mb-3 flex items-center justify-between gap-2 rounded-2xl border border-indigo-200 bg-indigo-50 px-3.5 py-2.5 text-xs">
              <span className="font-semibold text-indigo-900">
                Nueva versión de la app lista
              </span>
              <button
                type="button"
                onClick={applyPwaUpdate}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-1.5 font-semibold text-white hover:bg-indigo-700"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Actualizar
              </button>
            </div>
          )}

          {editorState ? (
            <WorkoutEditor
              key={editorState.session.id}
              initialSession={editorState.session}
              isEditingExisting={editorState.isEditingExisting}
              onCancel={() => setEditorState(null)}
              onSaved={(saved) => {
                const wasEditing = editorState.isEditingExisting;
                setEditorState(null);
                if (!wasEditing) {
                  setSavedSummarySession(saved);
                }
                setTab('history');
              }}
            />
          ) : (
            <>
              {tab === 'today' && (
                <TodayView
                  onStartWorkout={(draft) => {
                    setDraftSession(draft);
                    setEditorState({ session: draft, isEditingExisting: false });
                  }}
                  onResumeDraft={() => {
                    if (draftSession) {
                      setEditorState({ session: draftSession, isEditingExisting: false });
                    }
                  }}
                  onGoToSettings={() => {
                    setSettingsSubTab('sync');
                    setTab('settings');
                  }}
                />
              )}
              {tab === 'history' && (
                <HistoryView
                  onEditSession={(ses) =>
                    setEditorState({
                      session: JSON.parse(JSON.stringify(ses)) as WorkoutSession,
                      isEditingExisting: true,
                    })
                  }
                />
              )}
              {tab === 'progress' && <ProgressView />}
              {tab === 'settings' && (
                <ProgramAndSettingsView initialSubTab={settingsSubTab} />
              )}
            </>
          )}
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      {!editorState && (
        <nav className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 backdrop-blur-sm md:hidden">
          <div className="mx-auto grid max-w-lg grid-cols-4">
            {NAV_ITEMS.map(([key, shortLabel, , Icon]) => {
              const active = tab === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => {
                    if (key === 'settings') setSettingsSubTab('program');
                    setTab(key);
                  }}
                  className={`flex flex-col items-center justify-center gap-0.5 py-2.5 text-[11px] font-semibold transition ${
                    active ? 'text-indigo-600' : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  <Icon className={`h-5 w-5 ${active ? 'stroke-[2.25]' : ''}`} />
                  <span>{shortLabel}</span>
                </button>
              );
            })}
          </div>
        </nav>
      )}

      {/* Post-workout summary modal */}
      {savedSummarySession && (
        <WorkoutSummaryModal
          session={savedSummarySession}
          allSessions={sessions}
          program={program}
          onCopyAiSummary={async () => {
            const md = buildAiSummaryMarkdown(sessions, program);
            const ok = await copyTextToClipboard(md);
            showToast(
              ok
                ? 'Resumen copiado para pegar en tu IA'
                : 'No se pudo copiar al portapapeles'
            );
          }}
          onClose={() => setSavedSummarySession(null)}
        />
      )}

      {/* Toast */}
      {toast && (
        <div className="pointer-events-none fixed inset-x-0 top-4 z-50 flex justify-center px-4 md:left-64">
          <div
            role="status"
            onClick={() => {
              triggerHaptic('selection');
              dismissToast();
            }}
            onTouchStart={(e) => {
              toastTouchYRef.current = e.touches[0]?.clientY ?? null;
            }}
            onTouchEnd={(e) => {
              const startY = toastTouchYRef.current;
              const endY = e.changedTouches[0]?.clientY ?? null;
              toastTouchYRef.current = null;
              if (startY !== null && endY !== null && endY - startY < -18) {
                triggerHaptic('selection');
                dismissToast();
              }
            }}
            title="Pulsa o desliza hacia arriba para cerrar"
            className="animate-toast-in pointer-events-auto cursor-pointer select-none rounded-full bg-slate-900 px-4 py-2 text-xs font-semibold text-white shadow-lg"
          >
            {toast}
          </div>
        </div>
      )}
    </div>
  );
};

export function App() {
  return (
    <AppProvider>
      <AppShell />
    </AppProvider>
  );
}

export default App;
