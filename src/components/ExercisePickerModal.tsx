import React, { useMemo, useState } from 'react';
import { Plus, Search, X, Check } from 'lucide-react';
import type { Exercise, MuscleGroup, TrackingType, WeightUnit } from '../types';
import { slugify } from '../store/selectors';
import { ExerciseThumbnail } from './ExerciseThumbnail';
import { MUSCLE_GROUPS } from '../utils/exerciseVisuals';

interface ExercisePickerModalProps {
  title: string;
  exercises: Exercise[];
  suggestedIds?: string[];
  selectedId?: string;
  onSelect: (exercise: Exercise) => void;
  onCreateExercise: (exercise: Exercise) => Promise<void> | void;
  onClose: () => void;
}

export const ExercisePickerModal: React.FC<ExercisePickerModalProps> = ({
  title,
  exercises,
  suggestedIds = [],
  selectedId,
  onSelect,
  onCreateExercise,
  onClose,
}) => {
  const [query, setQuery] = useState('');
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState('');
  const [newUnit, setNewUnit] = useState<WeightUnit>('kg');
  const [newTracking, setNewTracking] = useState<TrackingType>('reps');
  const [newUni, setNewUni] = useState(false);
  const [newMuscleGroup, setNewMuscleGroup] = useState<MuscleGroup>('back');

  const exMap = useMemo(() => new Map(exercises.map((e) => [e.id, e])), [exercises]);

  const suggested = useMemo(
    () =>
      suggestedIds
        .map((id) => exMap.get(id))
        .filter((e): e is Exercise => Boolean(e)),
    [suggestedIds, exMap]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const suggestedSet = new Set(suggestedIds);
    return exercises.filter((ex) => {
      if (!q && suggestedSet.has(ex.id)) return false;
      return !q || ex.name.toLowerCase().includes(q);
    });
  }, [exercises, query, suggestedIds]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = newName.trim();
    if (!cleanName) return;
    let id = slugify(cleanName);
    if (exMap.has(id)) {
      id = `${id}-${Date.now().toString(36)}`;
    }
    const created: Exercise = {
      id,
      name: cleanName,
      defaultUnit: newUnit,
      trackingType: newTracking,
      unilateral: newUni,
      muscleGroup: newMuscleGroup,
    };
    await onCreateExercise(created);
    onSelect(created);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="flex max-h-[88vh] w-full max-w-lg flex-col rounded-t-2xl bg-white shadow-xl sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
          <h3 className="text-base font-semibold text-slate-900">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {creating ? (
          <form onSubmit={handleCreate} className="space-y-4 p-4">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                Nombre del ejercicio
              </label>
              <input
                type="text"
                autoFocus
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Ej. Remo en polea baja"
                className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div>
                <span className="mb-1 block text-xs font-medium text-slate-600">
                  Unidad
                </span>
                <div className="grid grid-cols-2 rounded-xl border border-slate-200 bg-slate-50 p-1">
                  {(['kg', 'lb'] as WeightUnit[]).map((u) => (
                    <button
                      key={u}
                      type="button"
                      onClick={() => setNewUnit(u)}
                      className={`rounded-lg py-1.5 text-xs font-semibold ${
                        newUnit === u
                          ? 'bg-white text-indigo-700 shadow-sm'
                          : 'text-slate-600'
                      }`}
                    >
                      {u}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <span className="mb-1 block text-xs font-medium text-slate-600">
                  Tipo
                </span>
                <div className="grid grid-cols-2 rounded-xl border border-slate-200 bg-slate-50 p-1">
                  <button
                    type="button"
                    onClick={() => setNewTracking('reps')}
                    className={`rounded-lg py-1.5 text-xs font-semibold ${
                      newTracking === 'reps'
                        ? 'bg-white text-indigo-700 shadow-sm'
                        : 'text-slate-600'
                    }`}
                  >
                    Reps
                  </button>
                  <button
                    type="button"
                    onClick={() => setNewTracking('time')}
                    className={`rounded-lg py-1.5 text-xs font-semibold ${
                      newTracking === 'time'
                        ? 'bg-white text-indigo-700 shadow-sm'
                        : 'text-slate-600'
                    }`}
                  >
                    Seg
                  </button>
                </div>
              </div>

              <div>
                <span className="mb-1 block text-xs font-medium text-slate-600">
                  Lados
                </span>
                <div className="grid grid-cols-2 rounded-xl border border-slate-200 bg-slate-50 p-1">
                  <button
                    type="button"
                    onClick={() => setNewUni(false)}
                    className={`rounded-lg py-1.5 text-xs font-semibold ${
                      !newUni
                        ? 'bg-white text-indigo-700 shadow-sm'
                        : 'text-slate-600'
                    }`}
                  >
                    2
                  </button>
                  <button
                    type="button"
                    onClick={() => setNewUni(true)}
                    className={`rounded-lg py-1.5 text-xs font-semibold ${
                      newUni
                        ? 'bg-white text-indigo-700 shadow-sm'
                        : 'text-slate-600'
                    }`}
                  >
                    I|D
                  </button>
                </div>
              </div>
            </div>

            <div>
              <span className="mb-1 block text-xs font-medium text-slate-600">
                Grupo muscular
              </span>
              <select
                value={newMuscleGroup}
                onChange={(e) => setNewMuscleGroup(e.target.value as MuscleGroup)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
              >
                {MUSCLE_GROUPS.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setCreating(false)}
                className="flex-1 rounded-xl border border-slate-200 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Volver
              </button>
              <button
                type="submit"
                className="flex-1 rounded-xl bg-indigo-600 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700"
              >
                Crear y usar
              </button>
            </div>
          </form>
        ) : (
          <>
            <div className="border-b border-slate-100 p-3">
              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Buscar ejercicio..."
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-9 pr-3 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setNewName(query);
                    setCreating(true);
                  }}
                  className="inline-flex min-h-[42px] items-center gap-1 rounded-xl bg-indigo-50 px-3 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
                >
                  <Plus className="h-4 w-4" />
                  Nuevo
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-3">
              {suggested.length > 0 && !query.trim() && (
                <div className="mb-4">
                  <p className="mb-1.5 px-1 text-xs font-semibold uppercase tracking-wide text-indigo-600">
                    Alternativas del programa
                  </p>
                  <div className="space-y-1.5">
                    {suggested.map((ex) => (
                      <ExerciseRow
                        key={ex.id}
                        exercise={ex}
                        active={ex.id === selectedId}
                        highlight
                        onSelect={() => {
                          onSelect(ex);
                          onClose();
                        }}
                      />
                    ))}
                  </div>
                </div>
              )}

              <p className="mb-1.5 px-1 text-xs font-semibold uppercase tracking-wide text-slate-400">
                Catálogo ({filtered.length})
              </p>
              <div className="space-y-1">
                {filtered.map((ex) => (
                  <ExerciseRow
                    key={ex.id}
                    exercise={ex}
                    active={ex.id === selectedId}
                    onSelect={() => {
                      onSelect(ex);
                      onClose();
                    }}
                  />
                ))}
                {filtered.length === 0 && (
                  <p className="py-8 text-center text-sm text-slate-500">
                    Sin resultados. Pulsa &ldquo;Nuevo&rdquo; para crearlo.
                  </p>
                )}
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
};

const ExerciseRow: React.FC<{
  exercise: Exercise;
  active: boolean;
  highlight?: boolean;
  onSelect: () => void;
}> = ({ exercise, active, highlight, onSelect }) => (
  <button
    type="button"
    onClick={onSelect}
    className={`flex w-full items-center justify-between gap-2.5 rounded-xl border px-3 py-2 text-left transition ${
      active
        ? 'border-indigo-500 bg-indigo-50/70'
        : highlight
        ? 'border-indigo-200 bg-indigo-50/30 hover:bg-indigo-50'
        : 'border-slate-200 bg-white hover:bg-slate-50'
    }`}
  >
    <div className="flex min-w-0 flex-1 items-center gap-2.5">
      <ExerciseThumbnail exercise={exercise} size="sm" />
      <div className="min-w-0">
        <p className="truncate text-sm font-medium text-slate-900">{exercise.name}</p>
        <p className="text-xs text-slate-500">
          {exercise.defaultUnit} · {exercise.trackingType === 'time' ? 'Tiempo (s)' : 'Reps'}
          {exercise.unilateral ? ' · Unilateral' : ''}
        </p>
      </div>
    </div>
    {active && <Check className="h-4 w-4 shrink-0 text-indigo-600" />}
  </button>
);
