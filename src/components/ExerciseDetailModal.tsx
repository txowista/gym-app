import React, { useState } from 'react';
import { Camera, FileText, Link as LinkIcon, Trash2, X } from 'lucide-react';
import type { Exercise } from '../types';
import { useApp } from '../store/AppContext';
import {
  compressImageFile,
  getExerciseImageSrc,
  getMuscleGroupLabel,
  getMuscleIconSrc,
  inferMuscleGroup,
} from '../utils/exerciseVisuals';
import {
  formatDateShort,
  formatSetsCompact,
  getLastPerformanceForExercise,
} from '../store/selectors';

interface ExerciseDetailModalProps {
  exercise: Exercise;
  slotNote?: string;
  onClose: () => void;
}

export const ExerciseDetailModal: React.FC<ExerciseDetailModalProps> = ({
  exercise,
  slotNote,
  onClose,
}) => {
  const { sessions, upsertExercise, showToast } = useApp();
  const [urlInput, setUrlInput] = useState(
    exercise.imageUrl && !exercise.imageUrl.startsWith('data:')
      ? exercise.imageUrl
      : ''
  );
  const [showUrlForm, setShowUrlForm] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);

  const muscleGroup = inferMuscleGroup(exercise);
  const lastPerf = getLastPerformanceForExercise(sessions, exercise.id);
  const hasCustomImage = Boolean(exercise.imageUrl && exercise.imageUrl.trim()) && !imgFailed;
  const imgSrc = hasCustomImage
    ? getExerciseImageSrc(exercise)
    : getMuscleIconSrc(muscleGroup);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const compressed = await compressImageFile(file);
      await upsertExercise({ ...exercise, imageUrl: compressed });
      setImgFailed(false);
      showToast('Foto guardada');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Error al procesar imagen');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleSaveUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = urlInput.trim();
    await upsertExercise({
      ...exercise,
      imageUrl: clean || undefined,
    });
    setImgFailed(false);
    setShowUrlForm(false);
    showToast(clean ? 'Imagen enlazada' : 'Imagen eliminada');
  };

  const handleRemoveImage = async () => {
    await upsertExercise({ ...exercise, imageUrl: undefined });
    setUrlInput('');
    setImgFailed(false);
    showToast('Foto eliminada (icono muscular restaurado)');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/45 sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-t-2xl bg-white p-4 shadow-xl sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-start justify-between gap-2">
          <div>
            <span className="inline-block rounded-lg bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-700">
              {getMuscleGroupLabel(muscleGroup)}
            </span>
            <h2 className="mt-1 text-lg font-bold text-slate-900">{exercise.name}</h2>
            <p className="text-xs text-slate-500">
              {exercise.defaultUnit} ·{' '}
              {exercise.trackingType === 'time' ? 'Tiempo (s)' : 'Repeticiones'}
              {exercise.unilateral ? ' · Unilateral' : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Visual preview */}
        <div className="flex items-center justify-center overflow-hidden rounded-2xl border border-slate-200 bg-slate-50 p-3">
          <img
            src={imgSrc}
            alt={exercise.name}
            onError={() => {
              if (hasCustomImage) setImgFailed(true);
            }}
            className={
              hasCustomImage
                ? 'max-h-60 w-full rounded-xl object-contain'
                : 'h-36 w-36 object-contain'
            }
          />
        </div>

        {/* Photo controls */}
        <div className="mt-3 flex flex-wrap gap-2">
          <label className="inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50">
            <Camera className="h-4 w-4 text-indigo-600" />
            {uploading ? 'Procesando...' : 'Subir / hacer foto'}
            <input
              type="file"
              accept="image/*"
              onChange={handleFileChange}
              className="hidden"
            />
          </label>
          <button
            type="button"
            onClick={() => setShowUrlForm(!showUrlForm)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <LinkIcon className="h-3.5 w-3.5 text-slate-500" />
            URL
          </button>
          {exercise.imageUrl && (
            <button
              type="button"
              onClick={handleRemoveImage}
              title="Volver al icono anatómico"
              className="inline-flex items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {showUrlForm && (
          <form onSubmit={handleSaveUrl} className="mt-2.5 flex gap-2">
            <input
              type="url"
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              placeholder="https://.../imagen.jpg"
              className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none"
            />
            <button
              type="submit"
              className="rounded-xl bg-indigo-600 px-3 py-2 text-xs font-semibold text-white"
            >
              Guardar
            </button>
          </form>
        )}

        {/* Target muscles */}
        {exercise.targetMuscles && exercise.targetMuscles.length > 0 && (
          <div className="mt-3">
            <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
              Músculos principales
            </p>
            <div className="flex flex-wrap gap-1.5">
              {exercise.targetMuscles.map((m) => (
                <span
                  key={m}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-700"
                >
                  {m}
                </span>
              ))}
            </div>
          </div>
        )}

        {slotNote && (
          <div className="mt-3 flex items-start gap-2 rounded-xl border border-blue-200 bg-blue-50/80 px-3 py-2 text-xs text-blue-900">
            <FileText className="mt-0.5 h-3.5 w-3.5 shrink-0 text-blue-600" />
            <p>{slotNote}</p>
          </div>
        )}

        {lastPerf && (
          <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5">
            <p className="text-[11px] font-semibold text-slate-500">
              Última vez ({formatDateShort(lastPerf.date)} · {lastPerf.dayName})
            </p>
            <p className="tabular-nums mt-0.5 text-xs font-bold text-slate-900">
              {formatSetsCompact(lastPerf.exercise)}
            </p>
            {lastPerf.exercise.note && (
              <p className="mt-1.5 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-xs text-amber-900">
                {lastPerf.exercise.note}
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
