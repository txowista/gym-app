import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  CalendarCheck,
  Dumbbell,
  FileText,
  HeartPulse,
  Pin,
  Play,
  Plus,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import { useApp } from '../store/AppContext';
import {
  buildBlankDraftSession,
  buildDraftSessionFromDay,
  buildKendoDraftSession,
  buildRehabFootDraftSession,
  formatDateShort,
  formatSetsCompact,
  formatSlotTarget,
  getLastPerformanceForExercise,
  suggestNextWorkout,
} from '../store/selectors';
import { computeWeeklySummary, getProgressionSuggestion } from '../store/analytics';
import { SyncBadge } from '../components/SyncBadge';
import { ExercisePickerModal } from '../components/ExercisePickerModal';
import { ExerciseThumbnail } from '../components/ExerciseThumbnail';
import { ExerciseDetailModal } from '../components/ExerciseDetailModal';
import { ExerciseThumbnailStrip } from '../components/ExerciseThumbnailStrip';
import type { Exercise, ProgramSlot, WorkoutSession } from '../types';

interface TodayViewProps {
  onStartWorkout: (draft: WorkoutSession) => void;
  onResumeDraft: () => void;
  onGoToSettings: () => void;
}

const SUPERSET_STYLES: Record<string, { border: string; badge: string; bg: string }> = {
  A: {
    border: 'border-l-indigo-500',
    badge: 'bg-indigo-100 text-indigo-800',
    bg: 'bg-indigo-50/35 border-indigo-200/80',
  },
  B: {
    border: 'border-l-teal-500',
    badge: 'bg-teal-100 text-teal-800',
    bg: 'bg-teal-50/35 border-teal-200/80',
  },
  C: {
    border: 'border-l-amber-500',
    badge: 'bg-amber-100 text-amber-800',
    bg: 'bg-amber-50/35 border-amber-200/80',
  },
};

function getSupersetStyle(letter: string) {
  return (
    SUPERSET_STYLES[letter] ?? {
      border: 'border-l-slate-400',
      badge: 'bg-slate-200 text-slate-800',
      bg: 'bg-slate-100/60 border-slate-200',
    }
  );
}

export const TodayView: React.FC<TodayViewProps> = ({
  onStartWorkout,
  onResumeDraft,
  onGoToSettings,
}) => {
  const { program, exercises, sessions, draftSession, upsertExercise } = useApp();
  const suggested = useMemo(
    () => suggestNextWorkout(program, sessions),
    [program, sessions]
  );

  const [selectedWeek, setSelectedWeek] = useState<number>(suggested.weekNumber);
  const [selectedDayInWeek, setSelectedDayInWeek] = useState<number>(suggested.dayInWeek);
  const [slotOverrides, setSlotOverrides] = useState<Record<string, string>>({});
  const [pickingSlot, setPickingSlot] = useState<ProgramSlot | null>(null);
  const [activeSlotId, setActiveSlotId] = useState<string | undefined>(undefined);
  const [detailTarget, setDetailTarget] = useState<{
    exercise: Exercise;
    slotNote?: string;
  } | null>(null);

  useEffect(() => {
    setSelectedWeek(suggested.weekNumber);
    setSelectedDayInWeek(suggested.dayInWeek);
  }, [suggested.weekNumber, suggested.dayInWeek]);

  const exMap = useMemo(() => new Map(exercises.map((e) => [e.id, e])), [exercises]);

  const currentWeek = useMemo(
    () =>
      program?.weeks.find((w) => w.weekNumber === selectedWeek) ??
      program?.weeks[0] ??
      null,
    [program, selectedWeek]
  );

  const currentDay = useMemo(
    () =>
      currentWeek?.days.find((d) => d.dayInWeek === selectedDayInWeek) ??
      currentWeek?.days[0] ??
      null,
    [currentWeek, selectedDayInWeek]
  );

  // Group consecutive slots by superset letter
  const slotGroups = useMemo(() => {
    if (!currentDay) return [];
    const groups: {
      superset?: string;
      items: { slot: ProgramSlot; index: number }[];
    }[] = [];

    currentDay.slots.forEach((slot, index) => {
      const last = groups[groups.length - 1];
      if (slot.superset && last && last.superset === slot.superset) {
        last.items.push({ slot, index });
      } else {
        groups.push({ superset: slot.superset, items: [{ slot, index }] });
      }
    });
    return groups;
  }, [currentDay]);

  const isSuggestedDay =
    currentWeek?.weekNumber === suggested.weekNumber &&
    currentDay?.dayInWeek === suggested.dayInWeek;

  const weeklySummary = useMemo(
    () => computeWeeklySummary(sessions, program),
    [sessions, program]
  );

  if (!program || !currentWeek || !currentDay) {
    return (
      <div className="space-y-4 pb-28 pt-2">
        <header className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
              Bienvenido
            </p>
            <h1 className="text-xl font-bold tracking-tight text-slate-900">
              Entrenos · Fuerza y Budo
            </h1>
          </div>
          <div className="md:hidden">
            <SyncBadge onClick={onGoToSettings} />
          </div>
        </header>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-xs">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600">
            <Dumbbell className="h-6 w-6" />
          </div>
          <h2 className="text-base font-bold text-slate-900">
            Conecta tu repositorio de datos
          </h2>
          <p className="mx-auto mt-1.5 max-w-sm text-xs leading-relaxed text-slate-500">
            Tus rutinas e historial se sincronizan desde tu repositorio privado en
            GitHub (<code className="rounded bg-slate-100 px-1 py-0.5">entrenamientos-data</code>).
            Introduce tu token y pulsa <strong>Bajar</strong>.
          </p>
          <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:justify-center">
            <button
              type="button"
              onClick={onGoToSettings}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-indigo-700"
            >
              Conectar con GitHub y descargar datos
            </button>
            <button
              type="button"
              onClick={() => onStartWorkout(buildBlankDraftSession())}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              <Plus className="h-4 w-4" />
              Empezar sesión libre
            </button>
          </div>
        </div>
      </div>
    );
  }

  const renderSlotCard = (slot: ProgramSlot, index: number) => {
    const activeExId = slotOverrides[slot.id] ?? slot.exerciseId;
    const exDef = exMap.get(activeExId);
    const lastPerf = getLastPerformanceForExercise(sessions, activeExId);
    const hasAlternatives = slot.alternatives.length > 0;
    const isOverridden = Boolean(
      slotOverrides[slot.id] && slotOverrides[slot.id] !== slot.exerciseId
    );

    const openDetail = () => {
      const targetEx: Exercise = exDef ?? {
        id: activeExId,
        name: activeExId,
        defaultUnit: slot.targetUnit ?? 'kg',
        trackingType: 'reps',
        unilateral: false,
      };
      setDetailTarget({ exercise: targetEx, slotNote: slot.note });
    };

    return (
      <article
        key={slot.id}
        id={`slot-card-${slot.id}`}
        className={`scroll-mt-4 rounded-2xl border bg-white p-3.5 shadow-xs transition ${
          activeSlotId === slot.id
            ? 'border-indigo-400 ring-2 ring-indigo-100'
            : 'border-slate-200'
        }`}
      >
        <div className="flex items-start justify-between gap-2.5">
          <div className="flex min-w-0 flex-1 items-start gap-3">
            <ExerciseThumbnail
              exercise={exDef}
              fallbackId={activeExId}
              fallbackName={exDef?.name ?? activeExId}
              size="md"
              onClick={openDetail}
            />
            <div className="min-w-0 flex-1">
              <div className="mb-1 flex flex-wrap items-center gap-1.5">
                <span className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-md bg-slate-100 px-1.5 text-[11px] font-bold text-slate-600">
                  {index + 1}
                </span>
                <span className="tabular-nums rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                  Objetivo: {formatSlotTarget(slot)}
                </span>
                {isOverridden && (
                  <span className="rounded-md bg-amber-50 px-1.5 py-0.5 text-[11px] font-medium text-amber-700">
                    Sustituido
                  </span>
                )}
              </div>
              <h2 className="text-[15px] font-semibold leading-snug text-slate-900">
                {exDef?.name ?? activeExId}
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setPickingSlot(slot)}
            className={`inline-flex shrink-0 items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-medium transition ${
              hasAlternatives
                ? 'border-indigo-200 bg-indigo-50/60 text-indigo-700 hover:bg-indigo-100'
                : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
            }`}
          >
            <ArrowLeftRight className="h-3.5 w-3.5" />
            Cambiar
          </button>
        </div>

        {/* Fixed technical note from program */}
        {slot.note && (
          <div className="mt-2.5 flex items-start gap-2 rounded-xl border border-blue-200 bg-blue-50/70 px-3 py-2 text-xs text-blue-900">
            <FileText className="mt-0.5 h-3.5 w-3.5 shrink-0 text-blue-600" />
            <p className="leading-relaxed">{slot.note}</p>
          </div>
        )}

        {/* Exercise permanent pinned note */}
        {exDef?.pinnedNote && exDef.pinnedNote !== slot.note && (
          <div className="mt-2 flex items-start gap-2 rounded-xl border border-indigo-200/70 bg-indigo-50/50 px-3 py-1.5 text-xs text-indigo-900">
            <Pin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-indigo-600" />
            <p className="leading-relaxed">{exDef.pinnedNote}</p>
          </div>
        )}

        {/* Last performance */}
        <div className="mt-2.5 rounded-xl border border-slate-100 bg-slate-50/90 px-3 py-2">
          {lastPerf ? (
            <>
              <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
                <span className="inline-flex items-center gap-1 font-medium text-slate-600">
                  <CalendarCheck className="h-3.5 w-3.5 text-slate-400" />
                  Última vez · {formatDateShort(lastPerf.date)}
                </span>
                <span>{lastPerf.dayName}</span>
              </div>
              <p className="tabular-nums mt-1 text-xs font-semibold text-slate-800">
                {formatSetsCompact(lastPerf.exercise)}
              </p>
              {lastPerf.exercise.note && (
                <p className="mt-1.5 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-xs leading-relaxed text-amber-900">
                  {lastPerf.exercise.note}
                </p>
              )}
            </>
          ) : (
            <p className="text-xs text-slate-400">Sin registros previos</p>
          )}
        </div>

        {/* Smart RPE progression suggestion */}
        {(() => {
          const suggestion = getProgressionSuggestion(slot, lastPerf, {
            isDeload: currentWeek.isDeload,
            exercise: exDef,
            latestFootPain: weeklySummary.latestFootPain?.value ?? null,
          });
          if (!suggestion) return null;
          const toneMap = {
            emerald: 'border-emerald-200 bg-emerald-50/75 text-emerald-900',
            indigo: 'border-indigo-200 bg-indigo-50/70 text-indigo-900',
            amber: 'border-amber-200 bg-amber-50/75 text-amber-900',
            slate: 'border-slate-200 bg-slate-100/80 text-slate-700',
          };
          return (
            <div
              className={`mt-2 flex flex-wrap items-center justify-between gap-2 rounded-xl border px-2.5 py-1.5 text-[11px] font-medium ${toneMap[suggestion.tone]}`}
            >
              <div className="flex min-w-0 flex-1 items-center gap-1.5">
                <TrendingUp className="h-3.5 w-3.5 shrink-0 opacity-80" />
                <span>{suggestion.text}</span>
              </div>
              {suggestion.recommendedTarget && (
                <span className="tabular-nums shrink-0 rounded-lg bg-white/85 px-2 py-0.5 text-[11px] font-bold text-slate-800 shadow-2xs">
                  Hoy: {suggestion.recommendedTarget}
                </span>
              )}
            </div>
          );
        })()}
      </article>
    );
  };

  return (
    <div className="space-y-4 pb-28">
      {/* Header */}
      <header className="flex items-start justify-between gap-3 pt-1">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
            Pre-entreno
          </p>
          <h1 className="text-xl font-bold tracking-tight text-slate-900 md:text-2xl">
            {program.name}
          </h1>
        </div>
        <div className="md:hidden">
          <SyncBadge onClick={onGoToSettings} />
        </div>
      </header>

      {/* Draft resume banner */}
      {draftSession && (
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-indigo-200 bg-indigo-50 px-3.5 py-2.5">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-indigo-900">
              Tienes un registro en curso
            </p>
            <p className="truncate text-xs text-indigo-700">
              {draftSession.dayName} · {draftSession.exercises.length} ejercicios
            </p>
          </div>
          <button
            type="button"
            onClick={onResumeDraft}
            className="shrink-0 rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
          >
            Continuar
          </button>
        </div>
      )}

      {/* Compact Weekly Summary */}
      <section className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white px-3.5 py-2.5 shadow-xs">
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <span className="font-bold text-slate-800">Esta semana:</span>
          <span className="tabular-nums rounded-lg bg-indigo-50 px-2 py-0.5 font-semibold text-indigo-700">
            Gym {weeklySummary.gymSessions}/{weeklySummary.targetSessions}
          </span>
          {weeklySummary.kendoSessions > 0 && (
            <span className="tabular-nums rounded-lg bg-teal-50 px-2 py-0.5 font-semibold text-teal-800">
              Kendo {weeklySummary.kendoSessions}
            </span>
          )}
          {weeklySummary.rehabSessions > 0 && (
            <span className="tabular-nums rounded-lg bg-emerald-50 px-2 py-0.5 font-semibold text-emerald-700">
              Rehab {weeklySummary.rehabSessions}
            </span>
          )}
          {weeklySummary.avgRpe !== null && (
            <span className="tabular-nums rounded-lg bg-slate-100 px-2 py-0.5 font-medium text-slate-700">
              RPE {weeklySummary.avgRpe}
            </span>
          )}
          {weeklySummary.latestFootPain !== null && (
            <span
              className={`tabular-nums rounded-lg px-2 py-0.5 font-semibold ${
                weeklySummary.latestFootPain.value <= 2
                  ? 'bg-emerald-50 text-emerald-700'
                  : weeklySummary.latestFootPain.value <= 4
                  ? 'bg-amber-50 text-amber-800'
                  : 'bg-rose-50 text-rose-700'
              }`}
            >
              Pies {weeklySummary.latestFootPain.value}/10
            </span>
          )}
        </div>
        {currentWeek.isDeload && (
          <span className="rounded-lg border border-slate-200 bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
            Semana de descarga
          </span>
        )}
      </section>

      {/* Week & Day selectors + desktop action bar */}
      <section className="space-y-2.5 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs">
        <div className="flex flex-col gap-2.5 md:flex-row md:items-center md:justify-between">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            {program.weeks.map((w) => {
              const active = w.weekNumber === currentWeek.weekNumber;
              return (
                <button
                  key={w.weekNumber}
                  type="button"
                  onClick={() => setSelectedWeek(w.weekNumber)}
                  className={`shrink-0 rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                    active
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {w.isDeload ? `S${w.weekNumber} Deload` : `Semana ${w.weekNumber}`}
                </button>
              );
            })}
          </div>

          <div className="hidden items-center gap-2 md:flex">
            <button
              type="button"
              onClick={() =>
                onStartWorkout(buildRehabFootDraftSession(exercises, sessions))
              }
              className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50/80 px-3 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
            >
              <HeartPulse className="h-3.5 w-3.5" />
              Rehab pie
            </button>
            <button
              type="button"
              onClick={() => onStartWorkout(buildKendoDraftSession())}
              className="inline-flex items-center gap-1.5 rounded-xl border border-teal-200 bg-teal-50/70 px-3 py-2 text-xs font-semibold text-teal-800 hover:bg-teal-100"
            >
              Kendo / Check-in
            </button>
            <button
              type="button"
              onClick={() => onStartWorkout(buildBlankDraftSession())}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Dumbbell className="h-3.5 w-3.5" />
              Sesión libre
            </button>
            <button
              type="button"
              onClick={() => {
                const draft = buildDraftSessionFromDay(
                  program,
                  currentWeek.weekNumber,
                  currentDay,
                  exercises,
                  sessions,
                  slotOverrides
                );
                onStartWorkout(draft);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-indigo-700"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              Registrar {currentDay.name}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-4 gap-1.5">
          {currentWeek.days.map((d) => {
            const active = d.dayInWeek === currentDay.dayInWeek;
            const isSug =
              currentWeek.weekNumber === suggested.weekNumber &&
              d.dayInWeek === suggested.dayInWeek;
            return (
              <button
                key={d.id}
                type="button"
                onClick={() => setSelectedDayInWeek(d.dayInWeek)}
                className={`relative rounded-xl border px-2 py-2 text-center text-xs font-semibold transition ${
                  active
                    ? 'border-indigo-600 bg-indigo-50 text-indigo-700'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                {d.name}
                {isSug && (
                  <span
                    title="Toca hoy"
                    className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full border-2 border-white bg-emerald-500"
                  />
                )}
              </button>
            );
          })}
        </div>

        <div className="flex items-center justify-between pt-0.5 text-xs text-slate-500">
          <span>
            {currentWeek.name} · <strong className="text-slate-800">{currentDay.name}</strong>
            <span className="ml-2 text-slate-400">
              (Toca la imagen para ver músculos o subir foto)
            </span>
          </span>
          {isSuggestedDay && (
            <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
              <Sparkles className="h-3 w-3" />
              Toca hoy
            </span>
          )}
        </div>

        {/* Mobile quick-access pills for daily Rehab & Kendo */}
        <div className="grid grid-cols-2 gap-1.5 pt-0.5 md:hidden">
          <button
            type="button"
            onClick={() =>
              onStartWorkout(buildRehabFootDraftSession(exercises, sessions))
            }
            className="flex items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50/80 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
          >
            <HeartPulse className="h-3.5 w-3.5 text-emerald-600" />
            Rehab pie
          </button>
          <button
            type="button"
            onClick={() => onStartWorkout(buildKendoDraftSession())}
            className="flex items-center justify-center gap-1.5 rounded-xl border border-teal-200 bg-teal-50/70 py-2 text-xs font-semibold text-teal-800 hover:bg-teal-100"
          >
            Kendo / Check-in
          </button>
        </div>
      </section>

      {/* Horizontal exercise thumbnail strip */}
      <section className="rounded-2xl border border-slate-200 bg-white px-3 py-2.5 shadow-xs">
        <ExerciseThumbnailStrip
          items={currentDay.slots.map((slot) => {
            const activeExId = slotOverrides[slot.id] ?? slot.exerciseId;
            const exDef = exMap.get(activeExId);
            return {
              id: slot.id,
              exercise: exDef,
              fallbackId: activeExId,
              fallbackName: exDef?.name ?? activeExId,
              badgeText: `${slot.targetSets}×`,
              superset: slot.superset,
            };
          })}
          activeId={activeSlotId ?? currentDay.slots[0]?.id}
          onSelect={(slotId) => {
            setActiveSlotId(slotId);
            document
              .getElementById(`slot-card-${slotId}`)
              ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }}
        />
      </section>

      {/* Exercise briefing cards (grouped by superset) */}
      <section className="space-y-3">
        {slotGroups.map((group, gIdx) => {
          if (group.superset && group.items.length > 1) {
            const st = getSupersetStyle(group.superset);
            return (
              <div
                key={`ss-${group.superset}-${gIdx}`}
                className={`rounded-2xl border border-l-4 p-2.5 ${st.border} ${st.bg}`}
              >
                <div className="mb-2 flex items-center gap-2 px-1">
                  <span className={`rounded-md px-2 py-0.5 text-[11px] font-bold ${st.badge}`}>
                    Superserie {group.superset}
                  </span>
                  <span className="text-[11px] text-slate-500">Alternar series</span>
                </div>
                <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
                  {group.items.map(({ slot, index }) => renderSlotCard(slot, index))}
                </div>
              </div>
            );
          }

          return (
            <div
              key={`single-${group.items[0].slot.id}`}
              className={
                group.superset
                  ? `rounded-2xl border border-l-4 p-2.5 ${
                      getSupersetStyle(group.superset).border
                    } ${getSupersetStyle(group.superset).bg}`
                  : ''
              }
            >
              {group.superset && (
                <div className="mb-2 px-1">
                  <span
                    className={`rounded-md px-2 py-0.5 text-[11px] font-bold ${
                      getSupersetStyle(group.superset).badge
                    }`}
                  >
                    Superserie {group.superset}
                  </span>
                </div>
              )}
              {group.items.map(({ slot, index }) => renderSlotCard(slot, index))}
            </div>
          );
        })}
      </section>

      {/* Mobile Primary actions */}
      <div className="space-y-2 pt-1 md:hidden">
        <button
          type="button"
          onClick={() => {
            const draft = buildDraftSessionFromDay(
              program,
              currentWeek.weekNumber,
              currentDay,
              exercises,
              sessions,
              slotOverrides
            );
            onStartWorkout(draft);
          }}
          className="flex w-full items-center justify-center gap-2 rounded-2xl bg-indigo-600 py-3.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 active:scale-[0.99]"
        >
          <Play className="h-4 w-4 fill-current" />
          Registrar esta sesión ({currentDay.name})
        </button>

        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={() => onStartWorkout(buildBlankDraftSession())}
            className="flex items-center justify-center gap-1.5 rounded-2xl border border-slate-200 bg-white py-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Dumbbell className="h-4 w-4 text-slate-500" />
            Sesión libre
          </button>
          <button
            type="button"
            onClick={() => onStartWorkout(buildKendoDraftSession())}
            className="flex items-center justify-center gap-1.5 rounded-2xl border border-teal-200 bg-teal-50/70 py-3 text-xs font-semibold text-teal-800 hover:bg-teal-100"
          >
            Kendo
          </button>
          <button
            type="button"
            onClick={() =>
              onStartWorkout(buildRehabFootDraftSession(exercises, sessions))
            }
            className="flex items-center justify-center gap-1.5 rounded-2xl border border-emerald-200 bg-emerald-50/80 py-3 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
          >
            <HeartPulse className="h-4 w-4 text-emerald-600" />
            Rehab pie
          </button>
        </div>
      </div>

      {pickingSlot && (
        <ExercisePickerModal
          title="Elegir o sustituir ejercicio"
          exercises={exercises}
          suggestedIds={[pickingSlot.exerciseId, ...pickingSlot.alternatives]}
          selectedId={slotOverrides[pickingSlot.id] ?? pickingSlot.exerciseId}
          onSelect={(ex: Exercise) =>
            setSlotOverrides((prev) => ({
              ...prev,
              [pickingSlot.id]: ex.id,
            }))
          }
          onCreateExercise={upsertExercise}
          onClose={() => setPickingSlot(null)}
        />
      )}

      {detailTarget && (
        <ExerciseDetailModal
          exercise={exMap.get(detailTarget.exercise.id) ?? detailTarget.exercise}
          slotNote={detailTarget.slotNote}
          onClose={() => setDetailTarget(null)}
        />
      )}
    </div>
  );
};
