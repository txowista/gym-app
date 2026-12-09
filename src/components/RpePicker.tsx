import React from 'react';
import { X } from 'lucide-react';

const RPE_OPTIONS: { value: number; rir: string }[] = [
  { value: 6, rir: '4 RIR' },
  { value: 6.5, rir: '3-4 RIR' },
  { value: 7, rir: '3 RIR' },
  { value: 7.5, rir: '2-3 RIR' },
  { value: 8, rir: '2 RIR' },
  { value: 8.5, rir: '1-2 RIR' },
  { value: 9, rir: '1 RIR' },
  { value: 9.5, rir: '0-1 RIR' },
  { value: 10, rir: '0 RIR' },
];

interface RpePickerModalProps {
  value?: number;
  onSelect: (rpe: number | undefined) => void;
  onClose: () => void;
}

export const RpePickerModal: React.FC<RpePickerModalProps> = ({
  value,
  onSelect,
  onClose,
}) => {
  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/35 p-3 sm:items-center"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-4 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Seleccionar RPE</h3>
            <p className="text-xs text-slate-500">
              Equivalencia en RIR (repeticiones en reserva)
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

        <div className="grid grid-cols-5 gap-2">
          <button
            type="button"
            onClick={() => {
              onSelect(undefined);
              onClose();
            }}
            className={`min-h-[52px] rounded-xl border text-xs font-medium transition ${
              value === undefined
                ? 'border-indigo-600 bg-indigo-50 text-indigo-700'
                : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
            }`}
          >
            Sin RPE
          </button>
          {RPE_OPTIONS.map((opt) => {
            const active = value === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => {
                  onSelect(opt.value);
                  onClose();
                }}
                className={`tabular-nums flex min-h-[52px] flex-col items-center justify-center rounded-xl border transition ${
                  active
                    ? 'border-indigo-600 bg-indigo-600 text-white shadow-sm'
                    : 'border-slate-200 bg-white text-slate-800 hover:bg-slate-50'
                }`}
              >
                <span className="text-sm font-bold leading-tight">@{opt.value}</span>
                <span
                  className={`text-[10px] font-medium ${
                    active ? 'text-indigo-100' : 'text-slate-400'
                  }`}
                >
                  {opt.rir}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export function rpeBadgeClass(rpe?: number): string {
  if (rpe === undefined) return 'bg-slate-100 text-slate-500 border-slate-200';
  if (rpe >= 9) return 'bg-rose-50 text-rose-700 border-rose-200';
  if (rpe >= 8) return 'bg-amber-50 text-amber-800 border-amber-200';
  return 'bg-emerald-50 text-emerald-700 border-emerald-200';
}
