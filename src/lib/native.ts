// Masaüstü (Electron) ile tarayıcı arasındaki küçük köprü.

interface DesktopBridge {
  openExternal: (url: string, player?: string) => Promise<string>;
  openUrl: (url: string) => Promise<void>;
  platform: string;
}

declare global {
  interface Window {
    okantv?: DesktopBridge;
  }
}

/** Electron penceresinde mi çalışıyoruz, yoksa düz tarayıcıda mı (npm run dev)? */
export const isDesktop = typeof window !== 'undefined' && !!window.okantv;

/**
 * IPTV sunucusuna GET isteği. Electron, ana süreçte CORS engelini kaldırdığı için
 * doğrudan fetch yeterli. Düz tarayıcıda sunucunun CORS izni vermesi gerekir.
 */
export async function httpGet(url: string): Promise<string> {
  let r: Response;
  try {
    r = await fetch(url, { cache: 'no-store' });
  } catch {
    throw new Error('Sunucuya bağlanılamadı. Adresi ve internet bağlantını kontrol et.');
  }
  if (!r.ok) throw new Error(`Sunucu ${r.status} hatası döndürdü`);
  return r.text();
}

/** Electron'da ara katmana gerek yok; link olduğu gibi oynatılır. */
export async function proxied(url: string): Promise<string> {
  return url;
}

/** Yayını VLC'de (yoksa mpv) açar. */
export async function openExternal(url: string, player?: string): Promise<string> {
  if (!window.okantv) {
    await navigator.clipboard?.writeText(url).catch(() => undefined);
    throw new Error('Tarayıcı sürümünde harici oynatıcı açılamaz, link panoya kopyalandı.');
  }
  return window.okantv.openExternal(url, player || undefined);
}

export async function openUrl(url: string): Promise<void> {
  if (window.okantv) await window.okantv.openUrl(url);
  else window.open(url, '_blank');
}
