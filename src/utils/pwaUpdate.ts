import { registerSW } from 'virtual:pwa-register';

type UpdateListener = (needRefresh: boolean) => void;

let needRefreshFlag = false;
let updateSWFn: ((reloadPage?: boolean) => Promise<void>) | null = null;
let swRegistration: ServiceWorkerRegistration | null = null;
let initialized = false;
const listeners = new Set<UpdateListener>();

function notifyListeners(flag: boolean) {
  needRefreshFlag = flag;
  listeners.forEach((fn) => fn(flag));
}

export function initPwaUpdater(): void {
  if (initialized || typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return;
  }
  initialized = true;

  updateSWFn = registerSW({
    immediate: true,
    onNeedRefresh() {
      notifyListeners(true);
    },
    onRegisteredSW(_swUrl, registration) {
      if (!registration) return;
      swRegistration = registration;
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible' && navigator.onLine) {
          void registration.update().catch(() => {});
        }
      });
    },
  });
}

export function subscribePwaUpdate(listener: UpdateListener): () => void {
  listeners.add(listener);
  listener(needRefreshFlag);
  return () => {
    listeners.delete(listener);
  };
}

export function applyPwaUpdate(): void {
  if (updateSWFn) {
    void updateSWFn(true);
  } else {
    window.location.reload();
  }
}

export async function checkForPwaUpdate(): Promise<
  'update-ready' | 'up-to-date' | 'unsupported'
> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return 'unsupported';
  }
  const reg =
    swRegistration ?? (await navigator.serviceWorker.getRegistration()) ?? null;
  if (!reg) return 'unsupported';
  swRegistration = reg;

  if (needRefreshFlag || reg.waiting) {
    notifyListeners(true);
    return 'update-ready';
  }

  await reg.update();

  if (needRefreshFlag || reg.waiting) {
    notifyListeners(true);
    return 'update-ready';
  }

  if (reg.installing) {
    const installing = reg.installing;
    await new Promise<void>((resolve) => {
      const timer = window.setTimeout(() => {
        installing.removeEventListener('statechange', onStateChange);
        resolve();
      }, 8000);

      const onStateChange = () => {
        if (installing.state === 'installed' || installing.state === 'redundant') {
          window.clearTimeout(timer);
          installing.removeEventListener('statechange', onStateChange);
          resolve();
        }
      };

      if (installing.state === 'installed' || installing.state === 'redundant') {
        window.clearTimeout(timer);
        resolve();
        return;
      }
      installing.addEventListener('statechange', onStateChange);
    });

    if (
      needRefreshFlag ||
      reg.waiting ||
      (installing.state === 'installed' && Boolean(navigator.serviceWorker.controller))
    ) {
      notifyListeners(true);
      return 'update-ready';
    }
  }

  return 'up-to-date';
}
