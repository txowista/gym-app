import React, { useEffect, useState } from 'react';
import type { Exercise } from '../types';
import {
  getExerciseImageSrc,
  getMuscleIconSrc,
  inferMuscleGroup,
} from '../utils/exerciseVisuals';

interface ExerciseThumbnailProps {
  exercise?: Pick<Exercise, 'id' | 'name' | 'muscleGroup' | 'targetMuscles' | 'imageUrl'>;
  fallbackName?: string;
  fallbackId?: string;
  size?: 'sm' | 'md' | 'lg';
  onClick?: () => void;
}

const SIZE_CLASSES = {
  sm: 'h-10 w-10 rounded-xl',
  md: 'h-14 w-14 rounded-2xl',
  lg: 'h-24 w-24 rounded-2xl',
};

export const ExerciseThumbnail: React.FC<ExerciseThumbnailProps> = ({
  exercise,
  fallbackName = 'Ejercicio',
  fallbackId = '',
  size = 'md',
  onClick,
}) => {
  const [imgError, setImgError] = useState(false);

  const target: Pick<Exercise, 'id' | 'name' | 'muscleGroup' | 'targetMuscles' | 'imageUrl'> =
    exercise ?? {
      id: fallbackId,
      name: fallbackName,
    };

  useEffect(() => {
    setImgError(false);
  }, [target.imageUrl]);

  const rawUrl = target.imageUrl?.trim() ?? '';
  const hasCustomPhoto = Boolean(rawUrl) && !imgError;
  const isFdbPhoto =
    (rawUrl.startsWith('exercise-images/fdb/') ||
      rawUrl.startsWith('https://raw.githubusercontent.com/yuhonas/free-exercise-db/')) &&
    !imgError;
  const src = hasCustomPhoto
    ? getExerciseImageSrc(target)
    : getMuscleIconSrc(inferMuscleGroup(target));

  const content = (
    <img
      src={src}
      alt={target.name}
      onError={() => {
        if (hasCustomPhoto) setImgError(true);
      }}
      className={`h-full w-full ${
        isFdbPhoto
          ? 'object-cover'
          : hasCustomPhoto
          ? 'bg-white object-contain p-0.5'
          : 'object-contain p-1.5'
      }`}
    />
  );

  const baseClass = `${SIZE_CLASSES[size]} shrink-0 overflow-hidden border border-slate-200/90 bg-slate-50 flex items-center justify-center`;

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        title="Ver detalle / foto del ejercicio"
        className={`${baseClass} transition hover:border-indigo-300 hover:ring-2 hover:ring-indigo-100`}
      >
        {content}
      </button>
    );
  }

  return <div className={baseClass}>{content}</div>;
};
