export type HapticKind = 'selection' | 'light' | 'medium' | 'success' | 'warning';

const HAPTICS_STORAGE_KEY = 'gym_app_v1_haptics_enabled';

const PATTERNS: Record<HapticKind, number | number[]> = {
  selection: 8,
  light: 12,
  medium: 20,
  success: [14, 35, 22],
  warning: [25, 45, 25],
};

export function isHapticsEnabled(): boolean {
  try {
    return localStorage.getItem(HAPTICS_STORAGE_KEY) !== '0';
  } catch {
    return true;
  }
}

export function setHapticsEnabled(enabled: boolean): void {
  try {
    localStorage.setItem(HAPTICS_STORAGE_KEY, enabled ? '1' : '0');
  } catch {
    // Ignore storage errors
  }
}

export function triggerHaptic(kind: HapticKind): void {
  try {
    if (!isHapticsEnabled()) return;
    if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') {
      return;
    }
    navigator.vibrate(PATTERNS[kind]);
  } catch {
    // Ignore vibration errors on unsupported browsers
  }
}
