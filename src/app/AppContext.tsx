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
import { LIBRARY_SCHEMA } from '../lib/types';
import { loadLibrary as loadXtream } from '../lib/xtream';
import { GENRES, daySortIndex, genresIn, platformOf, tileKind, titleKey, versionScore, type Platform } from '../lib/catalog';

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
  | { name: 'genre'; kind: 'movie' | 'series'; genre: string }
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

export interface CategoryTile {
  kind: 'movie' | 'series';
  cat: Category;
  count: number;
  tile: ReturnType<typeof tileKind>;
}

export interface GenreRow {
  key: string;
  label: string;
  items: (Movie | Series)[];
}

export interface Index {
  /** Kategori başına içerik (aynı filmin sürümleri tekilleştirilmiş) */
  movieByCat: Map<string, Movie[]>;
  seriesByCat: Map<string, Series[]>;
  liveByCat: Map<string, Channel[]>;
  movieById: Map<string, Movie>;
  seriesById: Map<string, Series>;
  liveById: Map<string, Channel>;
  latestMovies: Movie[];
  latestSeries: Series[];
  /** Aynı filmin tüm sürümleri (TR, altyazılı, 4K...) */
  movieVersions: (id: string) => Movie[];
  seriesVersions: (id: string) => Series[];
  genres: { movie: GenreRow[]; series: GenreRow[] };
  tiles: CategoryTile[];
  /** Kategori/başlıktan tahmin edilen yayın platformu (Netflix, Disney+...) */
  platformFor: (it: Movie | Series) => Platform | null;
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

/** Aynı başlığı (ve yılı) taşıyan öğeleri tek grupta toplar. */
function makeGroups<T extends { id: string; name: string; year: string; added: number; raw?: string }>(items: T[]) {
  const yearsByTitle = new Map<string, Set<string>>();
  for (const it of items) {
    const t = titleKey(it.name);
    if (!yearsByTitle.has(t)) yearsByTitle.set(t, new Set());
    if (it.year) yearsByTitle.get(t)!.add(it.year);
  }
  const keyOf = (it: T) => {
    const t = titleKey(it.name);
    const years = yearsByTitle.get(t)!;
    // Yılı olmayan sürüm, tek bir yıl varsa onunla birleşsin
    const y = it.year || (years.size === 1 ? Array.from(years)[0] : '');
    return `${t}|${y}`;
  };
  const groups = new Map<string, T[]>();
  const groupOf = new Map<string, string>();
  for (const it of items) {
    const k = keyOf(it);
    let g = groups.get(k);
    if (!g) groups.set(k, (g = []));
    g.push(it);
    groupOf.set(it.id, k);
  }
  for (const g of groups.values()) g.sort((a, b) => versionScore(b.raw || '') - versionScore(a.raw || '') || b.added - a.added);
  const dedupe = (list: T[]) => {
    const seen = new Set<string>();
    const out: T[] = [];
    for (const it of list) {
      const k = groupOf.get(it.id) ?? it.id;
      if (seen.has(k)) continue;
      seen.add(k);
      out.push(it);
    }
    return out;
  };
  const versions = (id: string) => {
    const k = groupOf.get(id);
    return k ? groups.get(k) ?? [] : [];
  };
  return { dedupe, versions };
}

function buildIndex(lib: Library, hidden: string[]): Index {
  const hiddenSet = new Set(hidden);
  const mg = makeGroups(lib.movie.items);
  const sg = makeGroups(lib.series.items);

  const movieByCat = groupBy(lib.movie.items);
  const seriesByCat = groupBy(lib.series.items);
  const liveByCat = groupBy(lib.live.items);
  for (const [k, arr] of movieByCat) movieByCat.set(k, mg.dedupe(arr.sort((a, b) => b.added - a.added)));
  for (const [k, arr] of seriesByCat) seriesByCat.set(k, sg.dedupe(arr.sort((a, b) => b.added - a.added)));
  for (const arr of liveByCat.values()) arr.sort((a, b) => a.num - b.num);

  const visible = (kind: Kind, cats: Category[], map: Map<string, unknown[]>) =>
    cats.filter((c) => !hiddenSet.has(`${kind}:${c.id}`) && (map.get(c.id)?.length ?? 0) > 0);
  const notHidden = <T extends { categoryId: string }>(kind: Kind, arr: T[]) =>
    arr.filter((x) => !hiddenSet.has(`${kind}:${x.categoryId}`));

  const cats = {
    movie: visible('movie', lib.movie.cats, movieByCat),
    series: visible('series', lib.series.cats, seriesByCat),
    live: visible('live', lib.live.cats, liveByCat),
  };

  // Türlere göre satırlar (Korku, Aksiyon...): kategori adından ve dizilerin tür alanından
  const buildGenres = <T extends Movie | Series>(
    kind: 'movie' | 'series',
    byCat: Map<string, T[]>,
    extra?: (it: T) => string,
    all?: T[],
  ): GenreRow[] => {
    const buckets = new Map<string, T[]>();
    const add = (g: string, list: T[]) => {
      if (!buckets.has(g)) buckets.set(g, []);
      buckets.get(g)!.push(...list);
    };
    for (const c of cats[kind]) for (const g of genresIn(c.raw)) add(g, byCat.get(c.id) ?? []);
    if (extra && all) for (const it of all) for (const g of genresIn(extra(it))) add(g, [it]);
    const dd = (kind === 'movie' ? mg.dedupe : sg.dedupe) as unknown as (l: T[]) => T[];
    return GENRES.map((g) => ({
      key: g.key,
      label: g.label,
      items: dd(notHidden(kind, buckets.get(g.key) ?? []).sort((a, b) => b.added - a.added)),
    })).filter((r) => r.items.length >= 4);
  };

  // Türe girmeyen kategoriler ana sayfada simgeli kutu olarak gösterilir
  const tiles: CategoryTile[] = [];
  for (const kind of ['series', 'movie'] as const) {
    const map = kind === 'movie' ? movieByCat : seriesByCat;
    for (const c of cats[kind]) {
      if (genresIn(c.raw).length) continue;
      tiles.push({ kind, cat: c, count: map.get(c.id)?.length ?? 0, tile: tileKind(c.raw) });
    }
  }
  const tileOrder: Record<string, number> = { day: 0, new: 1, platform: 2, local: 3, foreign: 4, kids: 5, other: 6 };
  tiles.sort(
    (a, b) =>
      tileOrder[a.tile.kind] - tileOrder[b.tile.kind] ||
      (a.tile.kind === 'day' ? daySortIndex(a.cat.raw) - daySortIndex(b.cat.raw) : 0) ||
      b.count - a.count,
  );

  const movieCatRaw = new Map(lib.movie.cats.map((c) => [c.id, c.raw]));
  const seriesCatRaw = new Map(lib.series.cats.map((c) => [c.id, c.raw]));

  return {
    movieByCat,
    seriesByCat,
    liveByCat,
    movieById: new Map(lib.movie.items.map((m) => [m.id, m])),
    seriesById: new Map(lib.series.items.map((s) => [s.id, s])),
    liveById: new Map(lib.live.items.map((c) => [c.id, c])),
    latestMovies: mg.dedupe(notHidden('movie', [...lib.movie.items].sort((a, b) => b.added - a.added))).slice(0, 300),
    latestSeries: sg.dedupe(notHidden('series', [...lib.series.items].sort((a, b) => b.added - a.added))).slice(0, 300),
    movieVersions: mg.versions,
    seriesVersions: sg.versions,
    genres: {
      movie: buildGenres('movie', movieByCat),
      series: buildGenres('series', seriesByCat, (s) => s.genre, lib.series.items),
    },
    tiles,
    platformFor: (it) => {
      const cat = (it.kind === 'movie' ? movieCatRaw : seriesCatRaw).get(it.categoryId);
      return platformOf(cat, it.raw);
    },
    cats,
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
      if (cached && cached.schema === LIBRARY_SCHEMA) {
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
