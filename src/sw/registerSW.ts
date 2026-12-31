import { Workbox } from 'workbox-window';

let wb: Workbox | null = null;
const listeners = new Set<() => void>();
let updateReady = false;

export function registerSW(): void {
  if (!('serviceWorker' in navigator)) return;

  wb = new Workbox(`${import.meta.env.BASE_URL}sw.js`, { scope: import.meta.env.BASE_URL });

  wb.addEventListener('waiting', () => {
    updateReady = true;
    listeners.forEach((fn) => fn());
  });

  wb.addEventListener('controlling', () => {
    // новый SW активирован — перезагружаем, чтобы применить
    location.reload();
  });

  wb.register().catch((err) => {
    console.warn('[sw] register failed', err);
  });

  // Авто-проверка обновлений при запуске (раз в 6 часов)
  const check = () => wb?.update().catch(() => {});
  check();
  setInterval(check, 6 * 60 * 60 * 1000);

  window.addEventListener('online', check);
}

export function subscribeUpdate(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function isUpdateReady(): boolean {
  return updateReady;
}

export async function checkForUpdates(): Promise<'updated' | 'none' | 'error'> {
  if (!wb) return 'error';
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    if (!reg) return 'error';
    await reg.update();
    // даём SW время на переход в waiting
    await new Promise((r) => setTimeout(r, 600));
    return reg.waiting ? 'updated' : 'none';
  } catch {
    return 'error';
  }
}

export function applyUpdate(): void {
  wb?.messageSkipWaiting();
}