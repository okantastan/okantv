import { invoke } from '@tauri-apps/api/core';

/** Tauri penceresinde mi çalışıyoruz, yoksa düz tarayıcıda mı (npm run dev)? */
export const isTauri = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;

/** CORS'a takılmadan GET isteği (Tauri'de Rust tarafı yapar). */
export async function httpGet(url: string): Promise<string> {
  if (isTauri) return invoke<string>('http_get', { url });
  const r = await fetch(url);
  if (!r.ok) throw new Error(`Sunucu ${r.status} hatası döndürdü`);
  return r.text();
}

let portPromise: Promise<number> | null = null;

/** Yayın linkini yerel proxy üzerinden geçirir (hls.js / mpegts.js için gerekli). */
export async function proxied(url: string): Promise<string> {
  if (!isTauri) return url;
  portPromise ??= invoke<number>('proxy_port');
  const port = await portPromise;
  return `http://127.0.0.1:${port}/p?u=${encodeURIComponent(url)}`;
}

/** Yayını VLC'de (yoksa mpv) açar. */
export async function openExternal(url: string, player?: string): Promise<string> {
  if (!isTauri) {
    await navigator.clipboard?.writeText(url).catch(() => undefined);
    throw new Error('Tarayıcı sürümünde harici oynatıcı açılamaz, link panoya kopyalandı.');
  }
  return invoke<string>('open_external', { url, player: player || null });
}

export async function openUrl(url: string): Promise<void> {
  if (!isTauri) {
    window.open(url, '_blank');
    return;
  }
  await invoke('open_url', { url });
}
