import React, { useEffect, useState } from 'react';
import { Pause, Play, Timer, X } from 'lucide-react';
import { isHapticsEnabled, triggerHaptic } from '../utils/haptics';

export interface TimerTrigger {
  seconds: number;
  label: string;
  token: number;
}

function playFinishCue() {
  try {
    if (
      isHapticsEnabled() &&
      typeof navigator !== 'undefined' &&
      'vibrate' in navigator
    ) {
      navigator.vibrate([140, 70, 140]);
    }
  } catch {
    // Ignore vibration errors
  }

  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.36);
    setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 500);
  } catch {
    // Ignore audio context restriction errors
  }
}

function formatClock(totalSeconds: number): string {
  const s = Math.max(0, totalSeconds);
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const WorkoutTimerBar: React.FC<{
  externalTrigger?: TimerTrigger | null;
}> = ({ externalTrigger }) => {
  const [total, setTotal] = useState(0);
  const [remaining, setRemaining] = useState(0);
  const [running, setRunning] = useState(false);
  const [finished, setFinished] = useState(false);
  const [label, setLabel] = useState('Descanso');

  const startTimer = (seconds: number, title: string) => {
    const cleanSec = Math.max(5, Math.round(seconds));
    setTotal(cleanSec);
    setRemaining(cleanSec);
    setLabel(title);
    setFinished(false);
    setRunning(true);
  };

  useEffect(() => {
    if (!externalTrigger) return;
    startTimer(externalTrigger.seconds, externalTrigger.label);
  }, [externalTrigger]);

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      setRemaining((prev) => {
        if (prev <= 1) {
          window.clearInterval(id);
          setRunning(false);
          setFinished(true);
          playFinishCue();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [running]);

  useEffect(() => {
    if (!finished) return;
    const t = window.setTimeout(() => {
      setFinished(false);
      setTotal(0);
    }, 5000);
    return () => window.clearTimeout(t);
  }, [finished]);

  const active = total > 0 || finished;

  if (!active) {
    return (
      <div className="flex items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white px-3 py-2 shadow-xs">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-600">
          <Timer className="h-4 w-4 text-indigo-600" />
          <span>Descanso</span>
        </div>
        <div className="flex items-center gap-1.5">
          {[60, 90, 120].map((sec) => (
            <button
              key={sec}
              type="button"
              onClick={() => {
                triggerHaptic('light');
                startTimer(sec, 'Descanso');
              }}
              className="tabular-nums rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700"
            >
              {sec}s
            </button>
          ))}
        </div>
      </div>
    );
  }

  const pct =
    total > 0 ? Math.max(0, Math.min(100, Math.round((remaining / total) * 100))) : 0;

  return (
    <div
      className={`overflow-hidden rounded-2xl border px-3 py-2 shadow-xs transition ${
        finished
          ? 'border-emerald-300 bg-emerald-50'
          : 'border-indigo-200 bg-indigo-50/70'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0 flex-1">
          <p className="truncate text-[11px] font-semibold text-slate-600">
            {finished ? `¡Listo! · ${label}` : label}
          </p>
          <p
            className={`tabular-nums text-lg font-bold leading-tight ${
              finished ? 'text-emerald-700' : 'text-indigo-900'
            }`}
          >
            {finished ? '00:00' : formatClock(remaining)}
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          {!finished && (
            <>
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('selection');
                  setRemaining((r) => Math.max(5, r - 15));
                }}
                className="tabular-nums rounded-lg border border-indigo-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
              >
                -15s
              </button>
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('selection');
                  setTotal((t) => t + 15);
                  setRemaining((r) => r + 15);
                }}
                className="tabular-nums rounded-lg border border-indigo-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
              >
                +15s
              </button>
              <button
                type="button"
                aria-label={running ? 'Pausar' : 'Reanudar'}
                onClick={() => {
                  triggerHaptic('light');
                  setRunning((r) => !r);
                }}
                className="flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-600 text-white hover:bg-indigo-700"
              >
                {running ? (
                  <Pause className="h-3.5 w-3.5" />
                ) : (
                  <Play className="h-3.5 w-3.5 fill-current" />
                )}
              </button>
            </>
          )}
          <button
            type="button"
            aria-label="Cerrar cronómetro"
            onClick={() => {
              setRunning(false);
              setFinished(false);
              setTotal(0);
              setRemaining(0);
            }}
            className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-500 hover:bg-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {!finished && (
        <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-indigo-200/70">
          <div
            className="h-full rounded-full bg-indigo-600 transition-all duration-500"
            style={{ width: `${pct}%` }}
          />
        </div>
      )}
    </div>
  );
};
