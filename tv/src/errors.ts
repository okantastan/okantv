// Beklenmeyen JS hataları: uygulama sessizce kapanmasın, ekranda gösterilsin.
type Listener = (e: Error) => void;
const listeners = new Set<Listener>();
let last: Error | null = null;

export function reportError(e: unknown) {
  const err = e instanceof Error ? e : new Error(String(e));
  last = err;
  console.error('[OkanTV] Hata:', err.message, err.stack);
  listeners.forEach((l) => l(err));
}

export function onError(l: Listener) {
  listeners.add(l);
  if (last) l(last);
  return () => listeners.delete(l);
}

export function clearError() {
  last = null;
}

type Handler = (e: unknown, isFatal?: boolean) => void;
const EU = (globalThis as unknown as { ErrorUtils?: { getGlobalHandler(): Handler; setGlobalHandler(h: Handler): void } }).ErrorUtils;
if (EU) {
  const prev = EU.getGlobalHandler();
  EU.setGlobalHandler((e, isFatal) => {
    reportError(e);
    if (!isFatal) prev(e, isFatal);
  });
}
