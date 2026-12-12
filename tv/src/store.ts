// Yerel saklama: küçük veriler AsyncStorage'da, büyük kütüphane dosyada.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { File, Paths } from 'expo-file-system';
import type { Account, Library, Progress } from './shared';

const K = {
  account: 'okantv.account',
  settings: 'okantv.settings',
  favorites: 'okantv.favorites',
  progress: 'okantv.progress',
  recentLive: 'okantv.recentLive',
};

async function readJson<T>(key: string, fallback: T): Promise<T> {
  try {
    const v = await AsyncStorage.getItem(key);
    return v ? (JSON.parse(v) as T) : fallback;
  } catch {
    return fallback;
  }
}
function writeJson(key: string, value: unknown) {
  AsyncStorage.setItem(key, JSON.stringify(value)).catch(() => undefined);
}

export interface Settings {
  liveFormat: 'm3u8' | 'ts';
  audioLang: string;
  hiddenCategories: string[];
  refreshHours: number;
}
export const defaultSettings: Settings = { liveFormat: 'm3u8', audioLang: 'tur', hiddenCategories: [], refreshHours: 12 };

export const loadAccount = () => readJson<Account | null>(K.account, null);
export const saveAccount = (a: Account | null) => (a ? writeJson(K.account, a) : AsyncStorage.removeItem(K.account));
export const loadSettings = async (): Promise<Settings> => ({ ...defaultSettings, ...(await readJson<Partial<Settings>>(K.settings, {})) });
export const saveSettings = (s: Settings) => writeJson(K.settings, s);
export const loadFavorites = async () => new Set(await readJson<string[]>(K.favorites, []));
export const saveFavorites = (s: Set<string>) => writeJson(K.favorites, Array.from(s));
export const loadProgress = () => readJson<Record<string, Progress>>(K.progress, {});
export const saveProgress = (p: Record<string, Progress>) => {
  const entries = Object.values(p).sort((a, b) => b.updated - a.updated).slice(0, 200);
  writeJson(K.progress, Object.fromEntries(entries.map((e) => [e.key, e])));
};
export const loadRecentLive = () => readJson<string[]>(K.recentLive, []);
export const saveRecentLive = (ids: string[]) => writeJson(K.recentLive, ids.slice(0, 20));

const libraryFile = () => new File(Paths.document, 'library.json');

export async function loadLibraryCache(): Promise<Library | null> {
  try {
    const f = libraryFile();
    if (!f.exists) return null;
    return JSON.parse(await f.text()) as Library;
  } catch {
    return null;
  }
}
export async function saveLibraryCache(lib: Library | null) {
  try {
    const f = libraryFile();
    if (!lib) {
      if (f.exists) f.delete();
      return;
    }
    if (!f.exists) f.create();
    f.write(JSON.stringify(lib));
  } catch {
    /* yok say */
  }
}

export async function clearAll() {
  await AsyncStorage.multiRemove(Object.values(K)).catch(() => undefined);
  await saveLibraryCache(null);
}
