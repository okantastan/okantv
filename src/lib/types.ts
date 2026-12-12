export type Kind = 'live' | 'movie' | 'series';

export interface Account {
  type: 'xtream' | 'm3u';
  name: string;
  /** Xtream: http://alanadi:port */
  server: string;
  username: string;
  password: string;
  /** M3U listesi linki */
  m3uUrl: string;
}

export interface Category {
  id: string;
  name: string;
  /** Sağlayıcının verdiği ham isim */
  raw: string;
  kind: Kind;
}

export interface Channel {
  kind: 'live';
  id: string;
  name: string;
  logo: string;
  categoryId: string;
  num: number;
  epgId: string;
  /** M3U kaynağında doğrudan yayın linki */
  url?: string;
}

export interface Movie {
  kind: 'movie';
  id: string;
  name: string;
  year: string;
  poster: string;
  rating: number;
  added: number;
  categoryId: string;
  ext: string;
  /** Sağlayıcının verdiği ham isim (sürüm etiketi çıkarmak için) */
  raw?: string;
  url?: string;
}

export interface Episode {
  id: string;
  season: number;
  num: number;
  title: string;
  ext: string;
  plot: string;
  image: string;
  duration: string;
  url?: string;
}

export interface Series {
  kind: 'series';
  id: string;
  name: string;
  year: string;
  poster: string;
  backdrop: string;
  rating: number;
  added: number;
  categoryId: string;
  plot: string;
  genre: string;
  cast: string;
  /** M3U kaynağında bölümler listeyle birlikte gelir */
  episodes?: Episode[];
  raw?: string;
}

export type Item = Channel | Movie | Series;

export interface Library {
  live: { cats: Category[]; items: Channel[] };
  movie: { cats: Category[]; items: Movie[] };
  series: { cats: Category[]; items: Series[] };
  loadedAt: number;
  /** Liste biçimi değiştikçe artar; eski önbellek otomatik yenilenir */
  schema?: number;
}

export const LIBRARY_SCHEMA = 2;

export interface AccountInfo {
  status?: string;
  expDate?: number | null;
  maxConnections?: string;
  activeConnections?: string;
  formats?: string[];
}

export interface MovieInfo {
  plot: string;
  cast: string;
  director: string;
  genre: string;
  duration: string;
  backdrop: string;
  poster: string;
  trailer: string;
  rating: number;
  releaseDate: string;
  country: string;
  tmdbId: string;
}

export interface SeriesInfo {
  plot: string;
  cast: string;
  director: string;
  genre: string;
  backdrop: string;
  poster: string;
  trailer: string;
  rating: number;
  seasons: number[];
  episodes: Episode[];
  tmdbId: string;
}

export interface EpgEntry {
  title: string;
  start: number;
  end: number;
  description: string;
}

export interface Progress {
  key: string;
  kind: 'movie' | 'episode';
  title: string;
  subtitle: string;
  poster: string;
  position: number;
  duration: number;
  updated: number;
  /** Oynatmayı yeniden başlatmak için gereken bilgiler */
  movieId?: string;
  seriesId?: string;
  episodeId?: string;
}
