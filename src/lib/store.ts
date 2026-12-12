// Yerel saklama: hesap ve ayarlar localStorage'da, büyük kütüphane IndexedDB'de.
import { del, get, set } from 'idb-keyval';
import type { Account, Library, Progress } from './types';

const LS = {
  account: 'okantv.account',
  settings: 'okantv.settings',
  favorites: 'okantv.favorites',
  progress: 'okantv.progress',
  recentLive: 'okantv.recentLive',
};

function readJson<T>(key: string, fallback: T): T {
  try {
    const v = localStorage.getItem(key);
    return v ? (JSON.parse(v) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* depolama dolu olabilir; sessizce geç */
  }
}

export const loadAccount = () => readJson<Account | null>(LS.account, null);
export const saveAccount = (a: Account | null) => (a ? writeJson(LS.account, a) : localStorage.removeItem(LS.account));

export interface Settings {
  liveFormat: 'm3u8' | 'ts';
  externalPlayer: string;
  hiddenCategories: string[];
  /** Kütüphane kaç saatte bir yenilensin */
  refreshHours: number;
  /** İsteğe bağlı TMDB API anahtarı (platform logoları için) */
  tmdbKey: string;
  /** Tercih edilen ses dili (ISO 639-2: tur, eng...) */
  audioLang: string;
}

const defaultSettings: Settings = { liveFormat: 'm3u8', externalPlayer: '', hiddenCategories: [], refreshHours: 12, tmdbKey: '', audioLang: 'tur' };

export const loadSettings = (): Settings => ({ ...defaultSettings, ...readJson<Partial<Settings>>(LS.settings, {}) });
export const saveSettings = (s: Settings) => writeJson(LS.settings, s);

export async function loadLibraryCache(): Promise<Library | null> {
  try {
    return ((await get('library')) as Library | undefined) ?? null;
  } catch {
    return null;
  }
}
export async function saveLibraryCache(lib: Library | null) {
  try {
    if (lib) await set('library', lib);
    else await del('library');
  } catch {
    /* yok say */
  }
}

/** Favoriler "movie:123", "series:5", "live:99" gibi anahtarlarla tutulur. */
export const loadFavorites = () => new Set(readJson<string[]>(LS.favorites, []));
export const saveFavorites = (s: Set<string>) => writeJson(LS.favorites, Array.from(s));

export const loadProgress = () => readJson<Record<string, Progress>>(LS.progress, {});
export const saveProgress = (p: Record<string, Progress>) => {
  // En fazla 200 kayıt tut
  const entries = Object.values(p).sort((a, b) => b.updated - a.updated).slice(0, 200);
  writeJson(LS.progress, Object.fromEntries(entries.map((e) => [e.key, e])));
};

export const loadRecentLive = () => readJson<string[]>(LS.recentLive, []);
export const saveRecentLive = (ids: string[]) => writeJson(LS.recentLive, ids.slice(0, 20));

export function clearAll() {
  Object.values(LS).forEach((k) => localStorage.removeItem(k));
  return saveLibraryCache(null);
}
