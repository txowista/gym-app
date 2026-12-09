import React, { useState } from 'react';
import type { Exercise } from '../types';
import {
  getExerciseImageSrc,
  getMuscleIconSrc,
  inferMuscleGroup,
} from '../utils/exerciseVisuals';

export interface StripItem {
  id: string;
  exercise?: Exercise;
  fallbackId: string;
  fallbackName: string;
  badgeText: string;
  superset?: string;
}

interface ExerciseThumbnailStripProps {
  items: StripItem[];
  activeId?: string;
  onSelect: (id: string) => void;
}

const SUPERSET_BAR_COLOR: Record<string, string> = {
  A: 'bg-indigo-400',
  B: 'bg-teal-400',
  C: 'bg-amber-400',
};

export const ExerciseThumbnailStrip: React.FC<ExerciseThumbnailStripProps> = ({
  items,
  activeId,
  onSelect,
}) => {
  if (items.length === 0) return null;

  return (
    <div className="flex gap-2 overflow-x-auto pb-1">
      {items.map((item) => {
        const isActive = item.id === activeId;
        const barColor = item.superset
          ? SUPERSET_BAR_COLOR[item.superset] ?? 'bg-slate-300'
          : null;

        return (
          <div key={item.id} className="flex shrink-0 flex-col items-center gap-1">
            <StripTile
              item={item}
              isActive={isActive}
              onClick={() => onSelect(item.id)}
            />
            <div className="h-1 w-full px-1">
              {barColor && <div className={`h-full w-full rounded-full ${barColor}`} />}
            </div>
          </div>
        );
      })}
    </div>
  );
};

const StripTile: React.FC<{
  item: StripItem;
  isActive: boolean;
  onClick: () => void;
}> = ({ item, isActive, onClick }) => {
  const [imgError, setImgError] = useState(false);

  const target = item.exercise ?? {
    id: item.fallbackId,
    name: item.fallbackName,
  };
  const hasCustom = Boolean(item.exercise?.imageUrl?.trim()) && !imgError;
  const isFdbPhoto =
    Boolean(item.exercise?.imageUrl?.trim().startsWith('exercise-images/fdb/')) &&
    !imgError;
  const src = hasCustom
    ? getExerciseImageSrc(target)
    : getMuscleIconSrc(inferMuscleGroup(target));

  return (
    <button
      type="button"
      title={target.name}
      onClick={onClick}
      className={`relative h-16 w-16 overflow-hidden rounded-2xl border-2 bg-white transition ${
        isActive
          ? 'border-indigo-600 ring-2 ring-indigo-100'
          : 'border-slate-200 hover:border-slate-300'
      }`}
    >
      <img
        src={src}
        alt={target.name}
        onError={() => {
          if (hasCustom) setImgError(true);
        }}
        className={`h-full w-full ${
          isFdbPhoto
            ? 'object-cover'
            : hasCustom
            ? 'object-contain p-0.5'
            : 'object-contain p-2'
        }`}
      />
      <span className="tabular-nums absolute bottom-0.5 right-0.5 rounded-md border border-slate-200/80 bg-white/95 px-1.5 py-0.5 text-[10px] font-bold leading-none text-slate-800 shadow-xs">
        {item.badgeText}
      </span>
    </button>
  );
};
