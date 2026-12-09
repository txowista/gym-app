import React, { useMemo, useState } from 'react';
import { ArrowLeftRight, Disc, X } from 'lucide-react';
import { convertWeight } from '../store/analytics';
import { computePlatesPerSide } from '../utils/weightTools';
import { NumericInput } from './NumericInput';

interface WeightHelperModalProps {
  onClose: () => void;
}

type HelperTab = 'convert' | 'plates';

const QUICK_LB_REFS = [20, 30, 40, 50, 60, 70, 80, 100];
const BAR_OPTIONS = [
  { label: '20 kg (Olímpica)', value: 20 },
  { label: '15 kg', value: 15 },
  { label: '10 kg (Barra Z)', value: 10 },
  { label: '0 kg (Palancas)', value: 0 },
];

function platePillClass(weight: number): string {
  if (weight === 20) return 'border-blue-300 bg-blue-100 text-blue-900';
  if (weight === 15) return 'border-amber-300 bg-amber-100 text-amber-900';
  if (weight === 10) return 'border-emerald-300 bg-emerald-100 text-emerald-900';
  if (weight === 5) return 'border-slate-300 bg-slate-100 text-slate-800';
  return 'border-slate-200 bg-white text-slate-700';
}

export const WeightHelperModal: React.FC<WeightHelperModalProps> = ({
  onClose,
}) => {
  const [tab, setTab] = useState<HelperTab>('convert');
  const [kgVal, setKgVal] = useState<number>(20);
  const [lbVal, setLbVal] = useState<number>(() => convertWeight(20, 'kg', 'lb'));

  const [barKg, setBarKg] = useState<number>(20);
  const [targetTotalKg, setTargetTotalKg] = useState<number>(60);

  const plateResult = useMemo(
    () => computePlatesPerSide(targetTotalKg, barKg),
    [targetTotalKg, barKg]
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/45 sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-t-2xl bg-white p-4 shadow-xl sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2 pb-3">
          <h2 className="text-base font-bold text-slate-900">
            Calculadora de carga
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-1 rounded-xl border border-slate-200 bg-slate-50 p-1">
          <button
            type="button"
            onClick={() => setTab('convert')}
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-semibold transition ${
              tab === 'convert'
                ? 'bg-white text-indigo-700 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <ArrowLeftRight className="h-3.5 w-3.5" />
            kg ↔ lb
          </button>
          <button
            type="button"
            onClick={() => setTab('plates')}
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-semibold transition ${
              tab === 'plates'
                ? 'bg-white text-indigo-700 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Disc className="h-3.5 w-3.5" />
            Discos (barra)
          </button>
        </div>

        {tab === 'convert' ? (
          <div className="mt-4 space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Kilogramos (kg)
                </label>
                <NumericInput
                  allowDecimal
                  ariaLabel="Kilogramos"
                  value={kgVal}
                  onChangeValue={(nextKg) => {
                    setKgVal(nextKg);
                    setLbVal(convertWeight(nextKg, 'kg', 'lb'));
                  }}
                  className="tabular-nums h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-center text-base font-bold text-slate-900 focus:border-indigo-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Libras (lb)
                </label>
                <NumericInput
                  allowDecimal
                  ariaLabel="Libras"
                  value={lbVal}
                  onChangeValue={(nextLb) => {
                    setLbVal(nextLb);
                    setKgVal(convertWeight(nextLb, 'lb', 'kg'));
                  }}
                  className="tabular-nums h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-center text-base font-bold text-slate-900 focus:border-indigo-500 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                Referencias rápidas de poleas (lb → kg)
              </p>
              <div className="grid grid-cols-4 gap-1.5">
                {QUICK_LB_REFS.map((lb) => (
                  <button
                    key={lb}
                    type="button"
                    onClick={() => {
                      setLbVal(lb);
                      setKgVal(convertWeight(lb, 'lb', 'kg'));
                    }}
                    className="rounded-xl border border-slate-200 bg-slate-50 px-2 py-1.5 text-center transition hover:border-indigo-300 hover:bg-indigo-50"
                  >
                    <p className="tabular-nums text-xs font-bold text-slate-800">
                      {lb} lb
                    </p>
                    <p className="tabular-nums text-[11px] font-medium text-indigo-700">
                      {convertWeight(lb, 'lb', 'kg')} kg
                    </p>
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <div className="mt-4 space-y-3.5">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-600">
                Peso de barra / base
              </label>
              <div className="grid grid-cols-2 gap-1.5">
                {BAR_OPTIONS.map((b) => (
                  <button
                    key={b.value}
                    type="button"
                    onClick={() => setBarKg(b.value)}
                    className={`rounded-xl border px-2.5 py-2 text-xs font-semibold transition ${
                      barKg === b.value
                        ? 'border-indigo-600 bg-indigo-50 text-indigo-700'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {b.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Peso total objetivo (kg)
              </label>
              <div className="flex items-center gap-2">
                <NumericInput
                  allowDecimal
                  ariaLabel="Peso total objetivo kg"
                  value={targetTotalKg}
                  onChangeValue={setTargetTotalKg}
                  className="tabular-nums h-11 flex-1 rounded-xl border border-slate-300 bg-white px-3 text-center text-base font-bold text-slate-900 focus:border-indigo-500 focus:outline-none"
                />
                <div className="flex gap-1">
                  {[40, 60, 80, 100].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setTargetTotalKg(preset)}
                      className={`tabular-nums rounded-xl border px-2.5 py-2.5 text-xs font-semibold ${
                        targetTotalKg === preset
                          ? 'border-indigo-600 bg-indigo-50 text-indigo-700'
                          : 'border-slate-200 bg-slate-50 text-slate-700'
                      }`}
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5">
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-xs font-semibold text-slate-600">
                  Discos en CADA lado:
                </span>
                <span className="tabular-nums text-xs font-bold text-slate-800">
                  Total: {plateResult.achievableTotalKg} kg
                </span>
              </div>

              {plateResult.perSide.length > 0 ? (
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {plateResult.perSide.map((p, idx) => (
                    <span
                      key={`${p}-${idx}`}
                      className={`tabular-nums rounded-xl border px-3 py-1.5 text-xs font-bold shadow-2xs ${platePillClass(
                        p
                      )}`}
                    >
                      {p} kg
                    </span>
                  ))}
                </div>
              ) : (
                <p className="mt-2 text-xs text-slate-500">
                  {targetTotalKg <= barKg
                    ? 'Solo la barra (sin discos adicionales).'
                    : 'No se requieren discos.'}
                </p>
              )}

              {plateResult.remainderKg > 0 && (
                <p className="mt-2 text-[11px] font-medium text-amber-800">
                  Diferencia respecto a discos estándar: {plateResult.remainderKg} kg
                </p>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
