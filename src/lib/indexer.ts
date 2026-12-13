// Kütüphaneden ekranların kullandığı dizinleri üretir (masaüstü ve Android TV ortak).
import { GENRES, daySortIndex, genresIn, platformOf, tileKind, titleKey, versionScore, type Platform } from './catalog';
import type { Category, Channel, Kind, Library, Movie, Series } from './types';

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

export function buildIndex(lib: Library, hidden: string[]): Index {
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

