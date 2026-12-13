import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { BackHandler } from 'react-native';
import {
  LIBRARY_SCHEMA,
  buildIndex,
  loadLibrary as loadXtream,
  loadM3uLibrary,
  type Account,
  type Channel,
  type Index,
  type Library,
  type Progress,
} from './shared';
import * as store from './store';
import type { Settings } from './store';

export type Route =
  | { name: 'home' }
  | { name: 'movies' }
  | { name: 'series' }
  | { name: 'live' }
  | { name: 'list' }
  | { name: 'search' }
  | { name: 'settings' }
  | { name: 'movie'; id: string }
  | { name: 'show'; id: string }
  | { name: 'grid'; kind: 'movie' | 'series'; catId?: string; genre?: string; title: string };

export interface PlayRequest {
  url: string;
  title: string;
  subtitle?: string;
  live: boolean;
  startAt?: number;
  progress?: Omit<Progress, 'position' | 'duration' | 'updated'>;
  next?: () => PlayRequest | null;
  /** Canlı yayında yukarı/aşağı ile kanal değiştirmek için */
  channels?: Channel[];
  channelIndex?: number;
}

interface Ctx {
  ready: boolean;
  account: Account | null;
  library: Library | null;
  index: Index | null;
  loading: string | null;
  error: string | null;
  settings: Settings;
  route: Route;
  player: PlayRequest | null;
  favorites: Set<string>;
  progress: Record<string, Progress>;
  login: (acc: Account) => Promise<void>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
  updateSettings: (patch: Partial<Settings>) => void;
  go: (r: Route) => void;
  back: () => boolean;
  play: (p: PlayRequest) => void;
  closePlayer: () => void;
  toggleFavorite: (key: string) => void;
  saveProgressEntry: (p: Progress) => void;
}

const AppCtx = createContext<Ctx | null>(null);
// Kartlar sadece katalog dizinini dinlesin; sayfa değişiminde yüzlerce kart yeniden çizilmesin.
const IndexCtx = createContext<Index | null>(null);
export const useIndex = () => useContext(IndexCtx);

export function useApp() {
  const c = useContext(AppCtx);
  if (!c) throw new Error('AppProvider eksik');
  return c;
}

const TABS = ['home', 'movies', 'series', 'live', 'list', 'search', 'settings'];

export function AppProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [account, setAccount] = useState<Account | null>(null);
  const [library, setLibrary] = useState<Library | null>(null);
  const [loading, setLoading] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [settings, setSettings] = useState<Settings>(store.defaultSettings);
  const [history, setHistory] = useState<Route[]>([{ name: 'home' }]);
  const [player, setPlayer] = useState<PlayRequest | null>(null);
  const [favorites, setFavorites] = useState<Set<string>>(new Set());
  const [progress, setProgress] = useState<Record<string, Progress>>({});
  const busy = useRef(false);

  const fetchLibrary = useCallback(async (acc: Account, quiet: boolean) => {
    if (busy.current) return;
    busy.current = true;
    if (!quiet) setLoading('Bağlanılıyor…');
    setError(null);
    try {
      const step = (m: string) => !quiet && setLoading(m);
      const lib = acc.type === 'm3u' ? await loadM3uLibrary(acc.m3uUrl, step) : await loadXtream(acc, step);
      setLibrary(lib);
      await store.saveLibraryCache(lib);
    } catch (e) {
      if (!quiet) setError(e instanceof Error ? e.message : String(e));
    } finally {
      busy.current = false;
      setLoading(null);
    }
  }, []);

  // Açılış: kayıtlı hesap, ayarlar ve önbellek
  useEffect(() => {
    (async () => {
      const [acc, st, fav, prog] = await Promise.all([store.loadAccount(), store.loadSettings(), store.loadFavorites(), store.loadProgress()]);
      setSettings(st);
      setFavorites(fav);
      setProgress(prog);
      setAccount(acc);
      if (acc) {
        setLoading('Liste yükleniyor…');
        const cached = await store.loadLibraryCache();
        if (cached && cached.schema === LIBRARY_SCHEMA) {
          setLibrary(cached);
          setLoading(null);
          if ((Date.now() - cached.loadedAt) / 3_600_000 > st.refreshHours) fetchLibrary(acc, true);
        } else {
          setLoading(null);
          fetchLibrary(acc, false);
        }
      }
      setReady(true);
    })();
  }, [fetchLibrary]);

  const index = useMemo(() => (library ? buildIndex(library, settings.hiddenCategories) : null), [library, settings.hiddenCategories]);

  const login = useCallback(
    async (acc: Account) => {
      store.saveAccount(acc);
      setAccount(acc);
      setHistory([{ name: 'home' }]);
      await fetchLibrary(acc, false);
    },
    [fetchLibrary],
  );

  const logout = useCallback(async () => {
    await store.clearAll();
    setAccount(null);
    setLibrary(null);
    setFavorites(new Set());
    setProgress({});
    setSettings(store.defaultSettings);
    setHistory([{ name: 'home' }]);
  }, []);

  const refresh = useCallback(async () => {
    if (account) await fetchLibrary(account, false);
  }, [account, fetchLibrary]);

  const updateSettings = useCallback((patch: Partial<Settings>) => {
    setSettings((s) => {
      const n = { ...s, ...patch };
      store.saveSettings(n);
      return n;
    });
  }, []);

  const go = useCallback((r: Route) => {
    setHistory((h) => (TABS.includes(r.name) ? [r] : [...h, r]));
  }, []);

  const historyRef = useRef(history);
  historyRef.current = history;
  const playerRef = useRef(player);
  playerRef.current = player;

  const back = useCallback(() => {
    if (playerRef.current) {
      setPlayer(null);
      return true;
    }
    const h = historyRef.current;
    if (h.length > 1) {
      setHistory(h.slice(0, -1));
      return true;
    }
    if (h[0].name !== 'home') {
      setHistory([{ name: 'home' }]);
      return true;
    }
    return false; // ana sayfada: uygulamadan çık
  }, []);

  // Kumandanın Geri tuşu
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', back);
    return () => sub.remove();
  }, [back]);

  const toggleFavorite = useCallback((key: string) => {
    setFavorites((f) => {
      const n = new Set(f);
      if (n.has(key)) n.delete(key);
      else n.add(key);
      store.saveFavorites(n);
      return n;
    });
  }, []);

  const saveProgressEntry = useCallback((p: Progress) => {
    setProgress((cur) => {
      const n = { ...cur, [p.key]: p };
      if (p.duration > 0 && p.position / p.duration > 0.95) delete n[p.key];
      store.saveProgress(n);
      return n;
    });
  }, []);

  const value: Ctx = {
    ready,
    account,
    library,
    index,
    loading,
    error,
    settings,
    route: history[history.length - 1],
    player,
    favorites,
    progress,
    login,
    logout,
    refresh,
    updateSettings,
    go,
    back,
    play: setPlayer,
    closePlayer: () => setPlayer(null),
    toggleFavorite,
    saveProgressEntry,
  };

  return (
    <AppCtx.Provider value={value}>
      <IndexCtx.Provider value={index}>{children}</IndexCtx.Provider>
    </AppCtx.Provider>
  );
}
