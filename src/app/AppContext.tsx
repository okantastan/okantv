import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { loadM3uLibrary } from '../lib/m3u';
import {
  loadAccount,
  loadFavorites,
  loadLibraryCache,
  loadProgress,
  loadSettings,
  saveAccount,
  saveFavorites,
  saveLibraryCache,
  saveProgress,
  saveSettings,
  clearAll,
  type Settings,
} from '../lib/store';
import type { Account, Category, Channel, Kind, Library, Movie, Progress, Series } from '../lib/types';
import { loadLibrary as loadXtream } from '../lib/xtream';

export type Route =
  | { name: 'home' }
  | { name: 'movies' }
  | { name: 'series' }
  | { name: 'live'; catId?: string }
  | { name: 'list' }
  | { name: 'search'; q: string }
  | { name: 'movie'; id: string }
  | { name: 'show'; id: string }
  | { name: 'category'; kind: 'movie' | 'series'; catId: string }
  | { name: 'settings' };

export interface PlayRequest {
  url: string;
  title: string;
  subtitle?: string;
  live: boolean;
  startAt?: number;
  /** İzleme ilerlemesini kaydetmek için */
  progress?: Omit<Progress, 'position' | 'duration' | 'updated'>;
  /** Dizide sonraki bölüm */
  next?: () => PlayRequest | null;
}

export interface Index {
  movieByCat: Map<string, Movie[]>;
  seriesByCat: Map<string, Series[]>;
  liveByCat: Map<string, Channel[]>;
  movieById: Map<string, Movie>;
  seriesById: Map<string, Series>;
  liveById: Map<string, Channel>;
  latestMovies: Movie[];
  latestSeries: Series[];
  /** Gizlenmemiş ve içi dolu kategoriler */
  cats: Record<Kind, Category[]>;
}

interface Ctx {
  account: Account | null;
  library: Library | null;
  index: Index | null;
  loading: string | null;
  error: string | null;
  settings: Settings;
  route: Route;
  canGoBack: boolean;
  player: PlayRequest | null;
  favorites: Set<string>;
  progress: Record<string, Progress>;
  login: (acc: Account) => Promise<void>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
  updateSettings: (patch: Partial<Settings>) => void;
  go: (r: Route) => void;
  back: () => void;
  play: (p: PlayRequest) => void;
  closePlayer: () => void;
  toggleFavorite: (key: string) => void;
  saveProgressEntry: (p: Progress) => void;
  removeProgress: (key: string) => void;
}

const AppCtx = createContext<Ctx | null>(null);

export function useApp() {
  const c = useContext(AppCtx);
  if (!c) throw new Error('AppProvider eksik');
  return c;
}

function groupBy<T extends { categoryId: string }>(items: T[]) {
  const m = new Map<string, T[]>();
  for (const it of items) {
    let arr = m.get(it.categoryId);
    if (!arr) m.set(it.categoryId, (arr = []));
    arr.push(it);
  }
  return m;
}

function buildIndex(lib: Library, hidden: string[]): Index {
  const hiddenSet = new Set(hidden);
  const movieByCat = groupBy(lib.movie.items);
  const seriesByCat = groupBy(lib.series.items);
  const liveByCat = groupBy(lib.live.items);
  for (const arr of movieByCat.values()) arr.sort((a, b) => b.added - a.added);
  for (const arr of seriesByCat.values()) arr.sort((a, b) => b.added - a.added);
  for (const arr of liveByCat.values()) arr.sort((a, b) => a.num - b.num);

  const visible = (kind: Kind, cats: Category[], map: Map<string, unknown[]>) =>
    cats.filter((c) => !hiddenSet.has(`${kind}:${c.id}`) && (map.get(c.id)?.length ?? 0) > 0);

  const notHidden = <T extends { categoryId: string }>(kind: Kind, arr: T[]) =>
    arr.filter((x) => !hiddenSet.has(`${kind}:${x.categoryId}`));

  return {
    movieByCat,
    seriesByCat,
    liveByCat,
    movieById: new Map(lib.movie.items.map((m) => [m.id, m])),
    seriesById: new Map(lib.series.items.map((s) => [s.id, s])),
    liveById: new Map(lib.live.items.map((c) => [c.id, c])),
    latestMovies: notHidden('movie', [...lib.movie.items].sort((a, b) => b.added - a.added).slice(0, 300)),
    latestSeries: notHidden('series', [...lib.series.items].sort((a, b) => b.added - a.added).slice(0, 300)),
    cats: {
      movie: visible('movie', lib.movie.cats, movieByCat),
      series: visible('series', lib.series.cats, seriesByCat),
      live: visible('live', lib.live.cats, liveByCat),
    },
  };
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [account, setAccount] = useState<Account | null>(() => loadAccount());
  const [library, setLibrary] = useState<Library | null>(null);
  const [loading, setLoading] = useState<string | null>(account ? 'Liste yükleniyor…' : null);
  const [error, setError] = useState<string | null>(null);
  const [settings, setSettings] = useState<Settings>(() => loadSettings());
  const [history, setHistory] = useState<Route[]>([{ name: 'home' }]);
  const [player, setPlayer] = useState<PlayRequest | null>(null);
  const [favorites, setFavorites] = useState<Set<string>>(() => loadFavorites());
  const [progress, setProgress] = useState<Record<string, Progress>>(() => loadProgress());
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
      await saveLibraryCache(lib);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      busy.current = false;
      setLoading(null);
    }
  }, []);

  // Açılışta önce önbellekten yükle, eskiyse arkada yenile
  useEffect(() => {
    if (!account) return;
    let cancelled = false;
    (async () => {
      const cached = await loadLibraryCache();
      if (cancelled) return;
      if (cached) {
        setLibrary(cached);
        setLoading(null);
        const ageH = (Date.now() - cached.loadedAt) / 3_600_000;
        if (ageH > settings.refreshHours) fetchLibrary(account, true);
      } else {
        fetchLibrary(account, false);
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const index = useMemo(
    () => (library ? buildIndex(library, settings.hiddenCategories) : null),
    [library, settings.hiddenCategories],
  );

  const login = useCallback(
    async (acc: Account) => {
      saveAccount(acc);
      setAccount(acc);
      setHistory([{ name: 'home' }]);
      await fetchLibrary(acc, false);
    },
    [fetchLibrary],
  );

  const logout = useCallback(async () => {
    await clearAll();
    setAccount(null);
    setLibrary(null);
    setFavorites(new Set());
    setProgress({});
    setSettings(loadSettings());
    setHistory([{ name: 'home' }]);
  }, []);

  const refresh = useCallback(async () => {
    if (account) await fetchLibrary(account, false);
  }, [account, fetchLibrary]);

  const updateSettings = useCallback((patch: Partial<Settings>) => {
    setSettings((s) => {
      const n = { ...s, ...patch };
      saveSettings(n);
      return n;
    });
  }, []);

  const go = useCallback((r: Route) => {
    setHistory((h) => {
      const top = h[h.length - 1];
      // Ana sekmelere geçerken geçmişi sıfırla
      if (['home', 'movies', 'series', 'live', 'list', 'settings'].includes(r.name)) return [r];
      if (top.name === 'search' && r.name === 'search') return [...h.slice(0, -1), r];
      return [...h, r];
    });
    document.querySelector('main')?.scrollTo({ top: 0 });
  }, []);

  const back = useCallback(() => setHistory((h) => (h.length > 1 ? h.slice(0, -1) : h)), []);

  const toggleFavorite = useCallback((key: string) => {
    setFavorites((f) => {
      const n = new Set(f);
      if (n.has(key)) n.delete(key);
      else n.add(key);
      saveFavorites(n);
      return n;
    });
  }, []);

  const saveProgressEntry = useCallback((p: Progress) => {
    setProgress((cur) => {
      const n = { ...cur, [p.key]: p };
      // %95'ten fazlası izlendiyse "devam et" listesinden çıkar
      if (p.duration > 0 && p.position / p.duration > 0.95) delete n[p.key];
      saveProgress(n);
      return n;
    });
  }, []);

  const removeProgress = useCallback((key: string) => {
    setProgress((cur) => {
      const n = { ...cur };
      delete n[key];
      saveProgress(n);
      return n;
    });
  }, []);

  const value: Ctx = {
    account,
    library,
    index,
    loading,
    error,
    settings,
    route: history[history.length - 1],
    canGoBack: history.length > 1,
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
    removeProgress,
  };

  return <AppCtx.Provider value={value}>{children}</AppCtx.Provider>;
}
