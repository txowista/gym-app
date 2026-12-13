import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeftRight,
  ArrowUp,
  Check,
  Copy,
  Edit3,
  Plus,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import type {
  Exercise,
  Program,
  ProgramDay,
  ProgramSlot,
  ProgramWeek,
  WeightUnit,
} from '../types';
import { formatSlotTarget, slugify, uid } from '../store/selectors';
import { cloneProgramWeek } from '../utils/weightTools';
import { ExercisePickerModal } from './ExercisePickerModal';
import { NumericInput } from './NumericInput';

interface ProgramEditorSectionProps {
  program: Program;
  exercises: Exercise[];
  onUpdateProgram: (next: Program) => Promise<void>;
  onCreateExercise: (exercise: Exercise) => Promise<void>;
  showToast: (msg: string) => void;
}

const RPE_CHIPS = ['', '7', '7.5', '8', '8+', '8.5', '9'] as const;
const SUPERSET_CHIPS = ['', 'A', 'B', 'C'] as const;

const BlurTextInput: React.FC<{
  value: string;
  onCommit: (next: string) => void;
  placeholder?: string;
  className?: string;
}> = ({ value, onCommit, placeholder, className = '' }) => {
  const [text, setText] = useState(value);
  const focusedRef = useRef(false);

  useEffect(() => {
    if (!focusedRef.current) setText(value);
  }, [value]);

  return (
    <input
      type="text"
      value={text}
      placeholder={placeholder}
      onFocus={() => {
        focusedRef.current = true;
      }}
      onChange={(e) => setText(e.target.value)}
      onBlur={() => {
        focusedRef.current = false;
        const clean = text.trim();
        if (clean && clean !== value) {
          onCommit(clean);
        } else {
          setText(value);
        }
      }}
      className={className}
    />
  );
};

export const ProgramEditorSection: React.FC<ProgramEditorSectionProps> = ({
  program,
  exercises,
  onUpdateProgram,
  onCreateExercise,
  showToast,
}) => {
  const [selectedWeek, setSelectedWeek] = useState<number>(
    () => program.weeks[0]?.weekNumber ?? 1
  );
  const [editMode, setEditMode] = useState(false);
  const [editingSlotKey, setEditingSlotKey] = useState<{
    dayId: string;
    slotId: string;
  } | null>(null);
  const [slotDraft, setSlotDraft] = useState<ProgramSlot | null>(null);
  const [pickerState, setPickerState] = useState<
    | { mode: 'add-slot'; dayId: string }
    | { mode: 'replace-slot'; dayId: string; slotId: string; currentExId: string }
    | { mode: 'add-alternative'; dayId: string; slotId: string }
    | null
  >(null);

  const exMap = useMemo(
    () => new Map(exercises.map((e) => [e.id, e])),
    [exercises]
  );

  const activeWeek: ProgramWeek | undefined =
    program.weeks.find((w) => w.weekNumber === selectedWeek) ?? program.weeks[0];

  const updateWeek = async (
    weekNumber: number,
    updater: (w: ProgramWeek) => ProgramWeek
  ) => {
    await onUpdateProgram({
      ...program,
      weeks: program.weeks.map((w) =>
        w.weekNumber === weekNumber ? updater(w) : w
      ),
    });
  };

  const handleDuplicateWeek = async () => {
    if (!activeWeek) return;
    const maxWeek = Math.max(...program.weeks.map((w) => w.weekNumber), 0);
    const nextNumber = maxWeek + 1;
    const cloned = cloneProgramWeek(activeWeek, nextNumber);
    await onUpdateProgram({
      ...program,
      weeks: [...program.weeks, cloned],
    });
    setSelectedWeek(nextNumber);
    showToast(`Semana ${nextNumber} duplicada`);
  };

  const handleDeleteWeek = async () => {
    if (!activeWeek || program.weeks.length <= 1) return;
    if (
      !window.confirm(
        `¿Eliminar la ${activeWeek.name} y todos sus días del programa?`
      )
    ) {
      return;
    }
    const remaining = program.weeks.filter(
      (w) => w.weekNumber !== activeWeek.weekNumber
    );
    await onUpdateProgram({ ...program, weeks: remaining });
    setSelectedWeek(remaining[0]?.weekNumber ?? 1);
    setEditingSlotKey(null);
    setSlotDraft(null);
    showToast('Semana eliminada');
  };

  const handleAddDay = async () => {
    if (!activeWeek) return;
    const maxDay = Math.max(...activeWeek.days.map((d) => d.dayInWeek), 0);
    const nextDayNum = maxDay + 1;
    const newDay: ProgramDay = {
      id: uid(`w${activeWeek.weekNumber}-day`),
      name: `Día ${nextDayNum}`,
      dayInWeek: nextDayNum,
      slots: [],
    };
    await updateWeek(activeWeek.weekNumber, (w) => ({
      ...w,
      days: [...w.days, newDay],
    }));
    showToast(`Día ${nextDayNum} añadido`);
  };

  const handleDeleteDay = async (day: ProgramDay) => {
    if (!activeWeek || activeWeek.days.length <= 1) return;
    if (!window.confirm(`¿Eliminar "${day.name}" de esta semana?`)) return;
    await updateWeek(activeWeek.weekNumber, (w) => ({
      ...w,
      days: w.days.filter((d) => d.id !== day.id),
    }));
    if (editingSlotKey?.dayId === day.id) {
      setEditingSlotKey(null);
      setSlotDraft(null);
    }
    showToast('Día eliminado');
  };

  const moveSlot = async (dayId: string, idx: number, dir: -1 | 1) => {
    if (!activeWeek) return;
    const day = activeWeek.days.find((d) => d.id === dayId);
    if (!day) return;
    const target = idx + dir;
    if (target < 0 || target >= day.slots.length) return;
    const arr = [...day.slots];
    const [item] = arr.splice(idx, 1);
    arr.splice(target, 0, item);
    await updateWeek(activeWeek.weekNumber, (w) => ({
      ...w,
      days: w.days.map((d) => (d.id === dayId ? { ...d, slots: arr } : d)),
    }));
  };

  const deleteSlot = async (dayId: string, slot: ProgramSlot) => {
    if (!activeWeek) return;
    const exName = exMap.get(slot.exerciseId)?.name ?? slot.exerciseId;
    if (!window.confirm(`¿Quitar "${exName}" de este día?`)) return;
    await updateWeek(activeWeek.weekNumber, (w) => ({
      ...w,
      days: w.days.map((d) =>
        d.id === dayId
          ? { ...d, slots: d.slots.filter((s) => s.id !== slot.id) }
          : d
      ),
    }));
    if (editingSlotKey?.slotId === slot.id) {
      setEditingSlotKey(null);
      setSlotDraft(null);
    }
    showToast('Ejercicio quitado del día');
  };

  const openSlotEditor = (dayId: string, slot: ProgramSlot) => {
    if (editingSlotKey?.slotId === slot.id) {
      setEditingSlotKey(null);
      setSlotDraft(null);
      return;
    }
    setEditingSlotKey({ dayId, slotId: slot.id });
    setSlotDraft({
      ...slot,
      alternatives: [...slot.alternatives],
    });
  };

  const saveSlotDraft = async () => {
    if (!activeWeek || !editingSlotKey || !slotDraft) return;
    const cleanSlot: ProgramSlot = {
      ...slotDraft,
      targetSets: Math.max(1, slotDraft.targetSets || 1),
      targetReps: slotDraft.targetReps?.trim() || undefined,
      targetWeight:
        slotDraft.targetWeight !== undefined && slotDraft.targetWeight > 0
          ? slotDraft.targetWeight
          : undefined,
      targetRpe: slotDraft.targetRpe?.trim() || undefined,
      superset: slotDraft.superset?.trim() || undefined,
      restSeconds:
        slotDraft.restSeconds !== undefined && slotDraft.restSeconds > 0
          ? Math.round(slotDraft.restSeconds)
          : undefined,
      note: slotDraft.note?.trim() || undefined,
      alternatives: slotDraft.alternatives,
    };
    await updateWeek(activeWeek.weekNumber, (w) => ({
      ...w,
      days: w.days.map((d) =>
        d.id === editingSlotKey.dayId
          ? {
              ...d,
              slots: d.slots.map((s) =>
                s.id === editingSlotKey.slotId ? cleanSlot : s
              ),
            }
          : d
      ),
    }));
    setEditingSlotKey(null);
    setSlotDraft(null);
    showToast('Slot actualizado');
  };

  const replicateMetaAcrossWeeks = async () => {
    if (!activeWeek || !editingSlotKey || !slotDraft) return;
    const sourceDay = activeWeek.days.find((d) => d.id === editingSlotKey.dayId);
    if (!sourceDay) return;

    const cleanNote = slotDraft.note?.trim() || undefined;
    const cleanSs = slotDraft.superset?.trim() || undefined;
    const cleanAlts = [...slotDraft.alternatives];

    await onUpdateProgram({
      ...program,
      weeks: program.weeks.map((w) => ({
        ...w,
        days: w.days.map((d) => {
          if (d.dayInWeek !== sourceDay.dayInWeek) return d;
          return {
            ...d,
            slots: d.slots.map((s) =>
              s.exerciseId === slotDraft.exerciseId
                ? {
                    ...s,
                    note: cleanNote,
                    superset: cleanSs,
                    alternatives: [...cleanAlts],
                  }
                : s
            ),
          };
        }),
      })),
    });
    showToast('Nota, alternativas y superserie replicadas a todas las semanas');
  };

  const handlePickerSelect = async (ex: Exercise) => {
    if (!activeWeek || !pickerState) return;
    if (pickerState.mode === 'add-slot') {
      const newSlot: ProgramSlot = {
        id: uid(`w${activeWeek.weekNumber}-slot-${slugify(ex.id).slice(0, 12)}`),
        exerciseId: ex.id,
        alternatives: [],
        targetSets: 3,
        targetReps: ex.trackingType === 'time' ? '30s' : '8-10',
        targetUnit: ex.defaultUnit,
        targetRpe: '8',
        restSeconds: 60,
      };
      await updateWeek(activeWeek.weekNumber, (w) => ({
        ...w,
        days: w.days.map((d) =>
          d.id === pickerState.dayId ? { ...d, slots: [...d.slots, newSlot] } : d
        ),
      }));
      showToast(`${ex.name} añadido al día`);
      return;
    }

    if (pickerState.mode === 'replace-slot') {
      await updateWeek(activeWeek.weekNumber, (w) => ({
        ...w,
        days: w.days.map((d) =>
          d.id === pickerState.dayId
            ? {
                ...d,
                slots: d.slots.map((s) =>
                  s.id === pickerState.slotId
                    ? {
                        ...s,
                        exerciseId: ex.id,
                        targetUnit: ex.defaultUnit,
                      }
                    : s
                ),
              }
            : d
        ),
      }));
      if (slotDraft && editingSlotKey?.slotId === pickerState.slotId) {
        setSlotDraft({
          ...slotDraft,
          exerciseId: ex.id,
          targetUnit: ex.defaultUnit,
        });
      }
      showToast(`Sustituido por ${ex.name}`);
      return;
    }

    if (pickerState.mode === 'add-alternative') {
      const targetSlot = activeWeek.days
        .find((d) => d.id === pickerState.dayId)
        ?.slots.find((s) => s.id === pickerState.slotId);
      if (!targetSlot) return;
      if (
        ex.id === targetSlot.exerciseId ||
        targetSlot.alternatives.includes(ex.id)
      ) {
        return;
      }
      const nextAlts = [...targetSlot.alternatives, ex.id];
      await updateWeek(activeWeek.weekNumber, (w) => ({
        ...w,
        days: w.days.map((d) =>
          d.id === pickerState.dayId
            ? {
                ...d,
                slots: d.slots.map((s) =>
                  s.id === pickerState.slotId
                    ? { ...s, alternatives: nextAlts }
                    : s
                ),
              }
            : d
        ),
      }));
      if (slotDraft && editingSlotKey?.slotId === pickerState.slotId) {
        setSlotDraft({ ...slotDraft, alternatives: nextAlts });
      }
      showToast(`Alternativa añadida: ${ex.name}`);
    }
  };

  return (
    <div className="space-y-3">
      {/* Program header card */}
      <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            {editMode ? (
              <BlurTextInput
                value={program.name}
                onCommit={async (nextName) => {
                  await onUpdateProgram({ ...program, name: nextName });
                  showToast('Nombre del programa actualizado');
                }}
                placeholder="Nombre del programa"
                className="w-full rounded-xl border border-indigo-200 bg-indigo-50/40 px-2.5 py-1.5 text-sm font-bold text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none"
              />
            ) : (
              <h2 className="text-sm font-bold text-slate-900">{program.name}</h2>
            )}
            <p className="mt-1 text-xs text-slate-500">
              {program.weeks.length}{' '}
              {program.weeks.length === 1 ? 'semana' : 'semanas'} · sincronizado con{' '}
              <code className="rounded bg-slate-100 px-1 py-0.5 text-[11px]">
                program.json
              </code>
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              setEditMode((v) => !v);
              setEditingSlotKey(null);
              setSlotDraft(null);
            }}
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
              editMode
                ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                : 'border border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100'
            }`}
          >
            {editMode ? (
              <>
                <Check className="h-3.5 w-3.5" />
                Listo
              </>
            ) : (
              <>
                <Edit3 className="h-3.5 w-3.5" />
                Editar programa
              </>
            )}
          </button>
        </div>

        {/* Week tabs */}
        <div className="mt-3 flex items-center gap-1.5 overflow-x-auto pb-0.5">
          {program.weeks.map((w) => (
            <button
              key={w.weekNumber}
              type="button"
              onClick={() => {
                setSelectedWeek(w.weekNumber);
                setEditingSlotKey(null);
                setSlotDraft(null);
              }}
              className={`shrink-0 rounded-xl px-3 py-1.5 text-xs font-semibold ${
                activeWeek?.weekNumber === w.weekNumber
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {w.isDeload ? `S${w.weekNumber} Deload` : `Semana ${w.weekNumber}`}
            </button>
          ))}
        </div>

        {/* Week edit controls */}
        {editMode && activeWeek && (
          <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-2.5">
            <button
              type="button"
              onClick={handleDuplicateWeek}
              className="inline-flex items-center gap-1 rounded-xl border border-indigo-200 bg-indigo-50 px-2.5 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
            >
              <Copy className="h-3.5 w-3.5" />
              Duplicar semana
            </button>
            <button
              type="button"
              onClick={() =>
                updateWeek(activeWeek.weekNumber, (w) => ({
                  ...w,
                  isDeload: !w.isDeload,
                }))
              }
              className={`rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition ${
                activeWeek.isDeload
                  ? 'border-slate-700 bg-slate-800 text-white'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              {activeWeek.isDeload ? 'Descarga: Sí' : 'Marcar descarga'}
            </button>
            {program.weeks.length > 1 && (
              <button
                type="button"
                onClick={handleDeleteWeek}
                className="inline-flex items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Eliminar semana
              </button>
            )}
          </div>
        )}
      </div>

      {/* Days list */}
      {activeWeek?.days.map((day) => (
        <section
          key={day.id}
          className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs"
        >
          <div className="mb-2.5 flex items-center justify-between gap-2">
            {editMode ? (
              <BlurTextInput
                value={day.name}
                onCommit={async (nextName) => {
                  await updateWeek(activeWeek.weekNumber, (w) => ({
                    ...w,
                    days: w.days.map((d) =>
                      d.id === day.id ? { ...d, name: nextName } : d
                    ),
                  }));
                  showToast('Nombre del día actualizado');
                }}
                placeholder="Nombre del día"
                className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1 text-sm font-bold text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none"
              />
            ) : (
              <h3 className="text-sm font-bold text-slate-900">{day.name}</h3>
            )}

            {editMode && activeWeek.days.length > 1 && (
              <button
                type="button"
                title="Eliminar día"
                onClick={() => handleDeleteDay(day)}
                className="rounded-lg p-1.5 text-rose-500 hover:bg-rose-50"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            )}
          </div>

          <div className="space-y-2">
            {day.slots.map((slot, idx) => {
              const mainName =
                exMap.get(slot.exerciseId)?.name ?? slot.exerciseId;
              const altNames = slot.alternatives
                .map((id) => exMap.get(id)?.name ?? id)
                .join(' · ');
              const isEditingThis =
                editingSlotKey?.dayId === day.id &&
                editingSlotKey?.slotId === slot.id &&
                slotDraft !== null;

              return (
                <div
                  key={slot.id}
                  className={`rounded-xl border px-3 py-2 ${
                    isEditingThis
                      ? 'border-indigo-300 bg-indigo-50/35'
                      : 'border-slate-100 bg-slate-50'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {slot.superset && (
                          <span className="rounded bg-indigo-100 px-1.5 py-0.5 text-[10px] font-bold text-indigo-800">
                            SS {slot.superset}
                          </span>
                        )}
                        <span className="text-xs font-semibold text-slate-800">
                          {idx + 1}. {mainName}
                        </span>
                      </div>
                    </div>
                    <span className="tabular-nums shrink-0 text-[11px] font-medium text-indigo-700">
                      {formatSlotTarget(slot)}
                      {slot.restSeconds ? ` · ${slot.restSeconds}s` : ''}
                    </span>
                  </div>

                  {altNames && (
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      Alt: {altNames}
                    </p>
                  )}
                  {slot.note && (
                    <p className="mt-1 text-[11px] text-blue-800">{slot.note}</p>
                  )}

                  {editMode && (
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-1.5 border-t border-slate-200/70 pt-2">
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          title="Subir"
                          disabled={idx === 0}
                          onClick={() => moveSlot(day.id, idx, -1)}
                          className="rounded-lg border border-slate-200 bg-white p-1 text-slate-500 hover:bg-slate-100 disabled:opacity-30"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          title="Bajar"
                          disabled={idx === day.slots.length - 1}
                          onClick={() => moveSlot(day.id, idx, 1)}
                          className="rounded-lg border border-slate-200 bg-white p-1 text-slate-500 hover:bg-slate-100 disabled:opacity-30"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setPickerState({
                              mode: 'replace-slot',
                              dayId: day.id,
                              slotId: slot.id,
                              currentExId: slot.exerciseId,
                            })
                          }
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                        >
                          <ArrowLeftRight className="h-3 w-3 text-indigo-600" />
                          Cambiar
                        </button>
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openSlotEditor(day.id, slot)}
                          className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold ${
                            isEditingThis
                              ? 'border-indigo-600 bg-indigo-600 text-white'
                              : 'border-indigo-200 bg-white text-indigo-700 hover:bg-indigo-50'
                          }`}
                        >
                          <SlidersHorizontal className="h-3 w-3" />
                          Ajustar
                        </button>
                        <button
                          type="button"
                          title="Quitar ejercicio"
                          onClick={() => deleteSlot(day.id, slot)}
                          className="rounded-lg border border-rose-200 bg-white p-1 text-rose-600 hover:bg-rose-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Inline slot detail editor */}
                  {isEditingThis && slotDraft && (
                    <div className="mt-2.5 space-y-2.5 rounded-xl border border-indigo-200 bg-white p-3">
                      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                        <div>
                          <label className="mb-1 block text-[10px] font-semibold uppercase text-slate-500">
                            Series
                          </label>
                          <NumericInput
                            ariaLabel="Series objetivo"
                            value={slotDraft.targetSets}
                            onChangeValue={(v) =>
                              setSlotDraft({ ...slotDraft, targetSets: v })
                            }
                            className="tabular-nums h-9 w-full rounded-lg border border-slate-200 px-2 text-center text-xs font-bold text-slate-900 focus:border-indigo-500 focus:outline-none"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-[10px] font-semibold uppercase text-slate-500">
                            Reps / Tiempo
                          </label>
                          <input
                            type="text"
                            value={slotDraft.targetReps ?? ''}
                            onChange={(e) =>
                              setSlotDraft({
                                ...slotDraft,
                                targetReps: e.target.value,
                              })
                            }
                            placeholder="Ej. 8-10 o 30s"
                            className="h-9 w-full rounded-lg border border-slate-200 px-2 text-center text-xs font-semibold text-slate-900 focus:border-indigo-500 focus:outline-none"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-[10px] font-semibold uppercase text-slate-500">
                            Peso ({slotDraft.targetUnit ?? 'kg'})
                          </label>
                          <NumericInput
                            allowDecimal
                            allowNegative
                            ariaLabel="Peso objetivo"
                            value={slotDraft.targetWeight ?? 0}
                            onChangeValue={(v) =>
                              setSlotDraft({
                                ...slotDraft,
                                targetWeight: v !== 0 ? v : undefined,
                              })
                            }
                            className="tabular-nums h-9 w-full rounded-lg border border-slate-200 px-2 text-center text-xs font-bold text-slate-900 focus:border-indigo-500 focus:outline-none"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-[10px] font-semibold uppercase text-slate-500">
                            Descanso (s)
                          </label>
                          <NumericInput
                            ariaLabel="Descanso en segundos"
                            value={slotDraft.restSeconds ?? 0}
                            onChangeValue={(v) =>
                              setSlotDraft({
                                ...slotDraft,
                                restSeconds: v > 0 ? v : undefined,
                              })
                            }
                            className="tabular-nums h-9 w-full rounded-lg border border-slate-200 px-2 text-center text-xs font-bold text-slate-900 focus:border-indigo-500 focus:outline-none"
                          />
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-1">
                          <span className="text-[11px] font-semibold text-slate-500">
                            Unidad:
                          </span>
                          {(['kg', 'lb'] as WeightUnit[]).map((u) => (
                            <button
                              key={u}
                              type="button"
                              onClick={() =>
                                setSlotDraft({ ...slotDraft, targetUnit: u })
                              }
                              className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold ${
                                (slotDraft.targetUnit ?? 'kg') === u
                                  ? 'border-indigo-600 bg-indigo-50 text-indigo-700'
                                  : 'border-slate-200 bg-white text-slate-600'
                              }`}
                            >
                              {u}
                            </button>
                          ))}
                        </div>

                        <div className="flex items-center gap-1">
                          <span className="text-[11px] font-semibold text-slate-500">
                            Superserie:
                          </span>
                          {SUPERSET_CHIPS.map((ss) => {
                            const active = (slotDraft.superset ?? '') === ss;
                            return (
                              <button
                                key={ss || 'none'}
                                type="button"
                                onClick={() =>
                                  setSlotDraft({
                                    ...slotDraft,
                                    superset: ss || undefined,
                                  })
                                }
                                className={`rounded-md border px-2 py-0.5 text-[11px] font-bold ${
                                  active
                                    ? 'border-indigo-600 bg-indigo-600 text-white'
                                    : 'border-slate-200 bg-white text-slate-600'
                                }`}
                              >
                                {ss || '—'}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1">
                        <span className="text-[11px] font-semibold text-slate-500">
                          RPE obj:
                        </span>
                        {RPE_CHIPS.map((r) => {
                          const active = (slotDraft.targetRpe ?? '') === r;
                          return (
                            <button
                              key={r || 'none'}
                              type="button"
                              onClick={() =>
                                setSlotDraft({
                                  ...slotDraft,
                                  targetRpe: r || undefined,
                                })
                              }
                              className={`tabular-nums rounded-md border px-2 py-0.5 text-[11px] font-semibold ${
                                active
                                  ? 'border-indigo-600 bg-indigo-600 text-white'
                                  : 'border-slate-200 bg-white text-slate-600'
                              }`}
                            >
                              {r ? `@${r}` : '—'}
                            </button>
                          );
                        })}
                      </div>

                      <div>
                        <label className="mb-1 block text-[10px] font-semibold uppercase text-slate-500">
                          Nota fija del ejercicio en este día
                        </label>
                        <textarea
                          rows={2}
                          value={slotDraft.note ?? ''}
                          onChange={(e) =>
                            setSlotDraft({
                              ...slotDraft,
                              note: e.target.value,
                            })
                          }
                          placeholder="Indicaciones técnicas, tempo, agarre..."
                          className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none"
                        />
                      </div>

                      <div>
                        <div className="mb-1 flex items-center justify-between gap-2">
                          <span className="text-[10px] font-semibold uppercase text-slate-500">
                            Alternativas
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setPickerState({
                                mode: 'add-alternative',
                                dayId: day.id,
                                slotId: slot.id,
                              })
                            }
                            className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-indigo-700 hover:underline"
                          >
                            <Plus className="h-3 w-3" />
                            Añadir alternativa
                          </button>
                        </div>
                        {slotDraft.alternatives.length > 0 ? (
                          <div className="flex flex-wrap gap-1.5">
                            {slotDraft.alternatives.map((altId) => (
                              <span
                                key={altId}
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-700"
                              >
                                {exMap.get(altId)?.name ?? altId}
                                <button
                                  type="button"
                                  onClick={() =>
                                    setSlotDraft({
                                      ...slotDraft,
                                      alternatives: slotDraft.alternatives.filter(
                                        (id) => id !== altId
                                      ),
                                    })
                                  }
                                  className="text-slate-400 hover:text-rose-600"
                                >
                                  <X className="h-3 w-3" />
                                </button>
                              </span>
                            ))}
                          </div>
                        ) : (
                          <p className="text-[11px] text-slate-400">
                            Sin alternativas definidas.
                          </p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2">
                        <button
                          type="button"
                          onClick={replicateMetaAcrossWeeks}
                          className="text-[11px] font-semibold text-slate-600 hover:text-indigo-700 hover:underline"
                        >
                          Replicar nota/alt/SS a otras semanas
                        </button>
                        <div className="flex gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingSlotKey(null);
                              setSlotDraft(null);
                            }}
                            className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600"
                          >
                            Cancelar
                          </button>
                          <button
                            type="button"
                            onClick={saveSlotDraft}
                            className="rounded-lg bg-indigo-600 px-3 py-1 text-xs font-semibold text-white hover:bg-indigo-700"
                          >
                            Guardar slot
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {editMode && (
            <button
              type="button"
              onClick={() =>
                setPickerState({ mode: 'add-slot', dayId: day.id })
              }
              className="mt-2.5 flex w-full items-center justify-center gap-1 rounded-xl border border-dashed border-indigo-300 bg-indigo-50/40 py-2 text-xs font-semibold text-indigo-700 hover:bg-indigo-50"
            >
              <Plus className="h-3.5 w-3.5" />
              Añadir ejercicio a {day.name}
            </button>
          )}
        </section>
      ))}

      {editMode && activeWeek && (
        <button
          type="button"
          onClick={handleAddDay}
          className="flex w-full items-center justify-center gap-1.5 rounded-2xl border border-dashed border-slate-300 bg-white py-3 text-xs font-semibold text-slate-700 hover:border-indigo-300 hover:bg-indigo-50/30 hover:text-indigo-700"
        >
          <Plus className="h-4 w-4" />
          Añadir día a {activeWeek.name}
        </button>
      )}

      {pickerState && (
        <ExercisePickerModal
          title={
            pickerState.mode === 'add-slot'
              ? 'Añadir ejercicio al día'
              : pickerState.mode === 'replace-slot'
              ? 'Cambiar ejercicio del slot'
              : 'Añadir alternativa'
          }
          exercises={exercises}
          selectedId={
            pickerState.mode === 'replace-slot'
              ? pickerState.currentExId
              : undefined
          }
          onSelect={handlePickerSelect}
          onCreateExercise={onCreateExercise}
          onClose={() => setPickerState(null)}
        />
      )}
    </div>
  );
};
