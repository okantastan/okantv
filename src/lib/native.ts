// Masaüstü (Electron) ile tarayıcı arasındaki küçük köprü.

export interface ProbeResult {
  duration: number | null;
  format: string;
  audio: { index: number; codec: string; lang: string; channels: string; isDefault: boolean }[];
  video: { codec: string; width: number; height: number } | null;
  subtitles: number;
  error: string | null;
}

interface DesktopBridge {
  openExternal: (url: string, player?: string) => Promise<string>;
  openUrl: (url: string) => Promise<void>;
  probe: (url: string, live: boolean) => Promise<ProbeResult>;
  transcodePort: () => Promise<number>;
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

/** Yayının ses/görüntü bilgisini FFmpeg ile okur (sadece masaüstünde). */
export async function probeStream(url: string, live: boolean): Promise<ProbeResult | null> {
  if (!window.okantv?.probe) return null;
  try {
    return await window.okantv.probe(url, live);
  } catch (e) {
    return { duration: null, format: '', audio: [], video: null, subtitles: 0, error: e instanceof Error ? e.message : String(e) };
  }
}

let transcodePortPromise: Promise<number> | null = null;

/** Sesi AAC'ye çeviren yerel akışın adresi. */
export async function transcodeUrl(url: string, o: { audio: number; start: number; live: boolean }): Promise<string> {
  if (!window.okantv?.transcodePort) return url;
  transcodePortPromise ??= window.okantv.transcodePort();
  const port = await transcodePortPromise;
  const q = new URLSearchParams({ u: url, a: String(o.audio), ss: String(Math.floor(o.start)), live: o.live ? '1' : '0' });
  return `http://127.0.0.1:${port}/t?${q.toString()}`;
}
