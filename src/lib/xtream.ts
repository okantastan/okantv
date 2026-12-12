import { cleanCategory, cleanTitle } from './clean';
import { isSeriesLikeCategory, parseEpisode, titleKey } from './catalog';
import { httpGet } from './native';
import type {
  Account,
  AccountInfo,
  Category,
  Channel,
  EpgEntry,
  Episode,
  Kind,
  Library,
  Movie,
  MovieInfo,
  Series,
  SeriesInfo,
} from './types';
import { LIBRARY_SCHEMA } from './types';

/* eslint-disable @typescript-eslint/no-explicit-any */
type Json = any;

export function normalizeServer(input: string): string {
  let s = input.trim();
  if (!s) return s;
  if (!/^https?:\/\//i.test(s)) s = 'http://' + s;
  try {
    const u = new URL(s);
    return `${u.protocol}//${u.host}`;
  } catch {
    return s.replace(/\/+$/, '');
  }
}

/**
 * Kullanıcı "get.php?username=...&password=..." şeklinde tam M3U linki yapıştırırsa
 * onu Xtream hesabına çeviririz; böylece afiş, özet, yayın akışı gibi bilgiler de gelir.
 */
export function xtreamFromM3uLink(link: string): Pick<Account, 'server' | 'username' | 'password'> | null {
  try {
    const u = new URL(link.trim());
    if (!/\/(get|player_api)\.php$/i.test(u.pathname)) return null;
    const username = u.searchParams.get('username');
    const password = u.searchParams.get('password');
    if (!username || !password) return null;
    return { server: `${u.protocol}//${u.host}`, username, password };
  } catch {
    return null;
  }
}

function base(acc: Account) {
  return normalizeServer(acc.server);
}

async function api(acc: Account, params: Record<string, string> = {}): Promise<Json> {
  const q = new URLSearchParams({ username: acc.username, password: acc.password, ...params });
  const text = await httpGet(`${base(acc)}/player_api.php?${q.toString()}`);
  try {
    return JSON.parse(text);
  } catch {
    throw new Error('Sunucudan beklenmeyen bir yanıt geldi. Sunucu adresini kontrol edin.');
  }
}

const str = (v: unknown) => (v === null || v === undefined ? '' : String(v));
const num = (v: unknown) => {
  const n = Number(v);
  return isFinite(n) ? n : 0;
};
const firstOf = (v: unknown): string => (Array.isArray(v) ? str(v[0]) : str(v));

export async function login(acc: Account): Promise<AccountInfo> {
  const r = await api(acc);
  const ui = r?.user_info;
  if (!ui || Number(ui.auth) !== 1) throw new Error('Kullanıcı adı veya şifre hatalı.');
  return parseAccountInfo(r);
}

export function parseAccountInfo(r: Json): AccountInfo {
  const ui = r?.user_info ?? {};
  return {
    status: str(ui.status),
    expDate: ui.exp_date ? num(ui.exp_date) * 1000 : null,
    maxConnections: str(ui.max_connections),
    activeConnections: str(ui.active_cons),
    formats: Array.isArray(ui.allowed_output_formats) ? ui.allowed_output_formats.map(str) : [],
  };
}

export async function accountInfo(acc: Account): Promise<AccountInfo> {
  return parseAccountInfo(await api(acc));
}

function mapCats(list: Json, kind: Kind): Category[] {
  if (!Array.isArray(list)) return [];
  return list.map((c: Json) => ({
    id: str(c.category_id),
    raw: str(c.category_name),
    name: cleanCategory(str(c.category_name)),
    kind,
  }));
}

function catId(x: Json): string {
  if (x.category_id !== undefined && x.category_id !== null) return str(x.category_id);
  if (Array.isArray(x.category_ids) && x.category_ids.length) return str(x.category_ids[0]);
  return '';
}

export async function loadLibrary(acc: Account, onStep?: (msg: string) => void): Promise<Library> {
  onStep?.('Kategoriler alınıyor…');
  const [liveCats, vodCats, seriesCats] = await Promise.all([
    api(acc, { action: 'get_live_categories' }),
    api(acc, { action: 'get_vod_categories' }),
    api(acc, { action: 'get_series_categories' }),
  ]);
  onStep?.('Kanallar, filmler ve diziler alınıyor…');
  const [live, vod, series] = await Promise.all([
    api(acc, { action: 'get_live_streams' }),
    api(acc, { action: 'get_vod_streams' }),
    api(acc, { action: 'get_series' }),
  ]);
  onStep?.('Liste hazırlanıyor…');

  const channels: Channel[] = (Array.isArray(live) ? live : []).map((x: Json) => ({
    kind: 'live',
    id: str(x.stream_id),
    name: str(x.name).trim(),
    logo: str(x.stream_icon),
    categoryId: catId(x),
    num: num(x.num),
    epgId: str(x.epg_channel_id),
  }));

  const movies: Movie[] = (Array.isArray(vod) ? vod : []).map((x: Json) => {
    const t = cleanTitle(str(x.name));
    return {
      kind: 'movie',
      id: str(x.stream_id),
      name: t.title,
      year: t.year || str(x.year),
      poster: str(x.stream_icon),
      rating: num(x.rating) || num(x.rating_5based) * 2,
      added: num(x.added),
      categoryId: catId(x),
      ext: str(x.container_extension) || 'mp4',
      raw: str(x.name),
    };
  });

  const shows: Series[] = (Array.isArray(series) ? series : []).map((x: Json) => {
    const t = cleanTitle(str(x.name));
    return {
      kind: 'series',
      id: str(x.series_id),
      name: t.title,
      year: t.year || str(x.releaseDate || x.release_date).slice(0, 4),
      poster: str(x.cover),
      backdrop: firstOf(x.backdrop_path),
      rating: num(x.rating) || num(x.rating_5based) * 2,
      added: num(x.last_modified),
      categoryId: catId(x),
      plot: str(x.plot),
      genre: str(x.genre),
      cast: str(x.cast),
      raw: str(x.name),
    };
  });

  const split = splitSeriesFromMovies(acc, movies, mapCats(vodCats, 'movie'));

  return {
    live: { cats: mapCats(liveCats, 'live'), items: channels },
    movie: { cats: split.movieCats, items: split.movies },
    series: { cats: [...mapCats(seriesCats, 'series'), ...split.seriesCats], items: [...shows, ...split.series] },
    loadedAt: Date.now(),
    schema: LIBRARY_SCHEMA,
  };
}

/**
 * Bazı sağlayıcılar dizi bölümlerini film listesine koyuyor ("Pazartesi Dizileri",
 * "Kızılcık Şerbeti 45. Bölüm" gibi). Bunları ayıklayıp dizilere taşır.
 */
export function splitSeriesFromMovies(acc: Account, movies: Movie[], movieCats: Category[]) {
  const catById = new Map(movieCats.map((c) => [c.id, c]));
  const keep: Movie[] = [];
  const showMap = new Map<string, Series>();
  const usedSeriesCats = new Set<string>();

  for (const m of movies) {
    const cat = catById.get(m.categoryId);
    const ep = parseEpisode(m.raw || m.name);
    const seriesCat = cat ? isSeriesLikeCategory(cat.raw) : false;
    if (!ep && !seriesCat) {
      keep.push(m);
      continue;
    }
    const showName = ep ? ep.show : m.name;
    const catKey = `vs-${m.categoryId}`;
    const key = `${catKey}|${titleKey(showName)}`;
    let s = showMap.get(key);
    if (!s) {
      s = {
        kind: 'series', id: `v${showMap.size + 1}-${m.id}`, name: showName, year: m.year, poster: m.poster, backdrop: '',
        rating: m.rating, added: m.added, categoryId: catKey, plot: '', genre: '', cast: '', episodes: [], raw: m.raw,
      };
      showMap.set(key, s);
    }
    if (!s.poster && m.poster) s.poster = m.poster;
    if (m.added > s.added) s.added = m.added;
    s.episodes!.push({
      id: `m${m.id}`,
      season: ep?.season ?? 1,
      num: ep?.episode ?? s.episodes!.length + 1,
      title: m.raw || m.name,
      ext: m.ext,
      plot: '',
      image: m.poster,
      duration: '',
      url: movieUrl(acc, m),
    });
    usedSeriesCats.add(m.categoryId);
  }

  const series = Array.from(showMap.values());
  series.forEach((s) => s.episodes!.sort((a, b) => a.season - b.season || a.num - b.num));
  const movieCatIds = new Set(keep.map((m) => m.categoryId));
  return {
    movies: keep,
    movieCats: movieCats.filter((c) => movieCatIds.has(c.id) || !usedSeriesCats.has(c.id)),
    series,
    seriesCats: movieCats
      .filter((c) => usedSeriesCats.has(c.id))
      .map((c) => ({ ...c, id: `vs-${c.id}`, kind: 'series' as const })),
  };
}

export async function movieInfo(acc: Account, id: string): Promise<MovieInfo> {
  const r = await api(acc, { action: 'get_vod_info', vod_id: id });
  const i = r?.info ?? {};
  return {
    plot: str(i.plot || i.description),
    cast: str(i.cast || i.actors),
    director: str(i.director),
    genre: str(i.genre),
    duration: str(i.duration),
    backdrop: firstOf(i.backdrop_path),
    poster: str(i.movie_image || i.cover_big),
    trailer: str(i.youtube_trailer),
    rating: num(i.rating),
    releaseDate: str(i.releasedate || i.release_date),
    country: str(i.country),
    tmdbId: str(i.tmdb_id || i.tmdb || r?.movie_data?.tmdb_id),
  };
}

export async function seriesInfo(acc: Account, id: string): Promise<SeriesInfo> {
  const r = await api(acc, { action: 'get_series_info', series_id: id });
  const i = r?.info ?? {};
  const episodes: Episode[] = [];
  const eps = r?.episodes ?? {};
  for (const key of Object.keys(eps)) {
    const list = Array.isArray(eps[key]) ? eps[key] : [];
    for (const e of list) {
      episodes.push({
        id: str(e.id),
        season: num(e.season) || num(key),
        num: num(e.episode_num),
        title: str(e.title),
        ext: str(e.container_extension) || 'mp4',
        plot: str(e.info?.plot),
        image: str(e.info?.movie_image),
        duration: str(e.info?.duration),
      });
    }
  }
  episodes.sort((a, b) => a.season - b.season || a.num - b.num);
  const seasons = Array.from(new Set(episodes.map((e) => e.season))).sort((a, b) => a - b);
  return {
    plot: str(i.plot),
    cast: str(i.cast),
    director: str(i.director),
    genre: str(i.genre),
    backdrop: firstOf(i.backdrop_path),
    poster: str(i.cover),
    trailer: str(i.youtube_trailer),
    rating: num(i.rating),
    seasons,
    episodes,
    tmdbId: str(i.tmdb_id || i.tmdb),
  };
}

function b64(s: string): string {
  try {
    const bin = atob(s);
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    return new TextDecoder().decode(bytes);
  } catch {
    return s;
  }
}

export async function shortEpg(acc: Account, streamId: string, limit = 6): Promise<EpgEntry[]> {
  const r = await api(acc, { action: 'get_short_epg', stream_id: streamId, limit: String(limit) });
  const list = Array.isArray(r?.epg_listings) ? r.epg_listings : [];
  return list.map((e: Json) => ({
    title: b64(str(e.title)),
    description: b64(str(e.description)),
    start: e.start_timestamp ? num(e.start_timestamp) * 1000 : Date.parse(str(e.start).replace(' ', 'T')),
    end: e.stop_timestamp ? num(e.stop_timestamp) * 1000 : Date.parse(str(e.end).replace(' ', 'T')),
  }));
}

const enc = encodeURIComponent;

export function liveUrl(acc: Account, ch: Channel, format: 'm3u8' | 'ts'): string {
  if (ch.url) return ch.url;
  return `${base(acc)}/live/${enc(acc.username)}/${enc(acc.password)}/${ch.id}.${format}`;
}

export function movieUrl(acc: Account, m: Movie): string {
  if (m.url) return m.url;
  return `${base(acc)}/movie/${enc(acc.username)}/${enc(acc.password)}/${m.id}.${m.ext}`;
}

export function episodeUrl(acc: Account, e: Episode): string {
  if (e.url) return e.url;
  return `${base(acc)}/series/${enc(acc.username)}/${enc(acc.password)}/${e.id}.${e.ext}`;
}
