import type { PlayRequest } from '../app/AppContext';
import type { Account, Episode, Movie, Progress, Series } from './types';
import { episodeUrl, movieUrl } from './xtream';

export function movieRequest(acc: Account, m: Movie, progress: Record<string, Progress>, poster?: string): PlayRequest {
  const key = `movie:${m.id}`;
  return {
    url: movieUrl(acc, m),
    title: m.name,
    subtitle: m.year,
    live: false,
    startAt: progress[key]?.position,
    progress: { key, kind: 'movie', title: m.name, subtitle: m.year, poster: poster || m.poster, movieId: m.id },
  };
}

export function episodeLabel(e: Episode) {
  return `S${e.season} · B${e.num}`;
}

export function episodeRequest(
  acc: Account,
  s: Series,
  episodes: Episode[],
  e: Episode,
  progress: Record<string, Progress>,
): PlayRequest {
  const key = `series:${s.id}`;
  const saved = progress[key];
  const startAt = saved && saved.episodeId === e.id ? saved.position : undefined;
  const idx = episodes.findIndex((x) => x.id === e.id);
  const nextEp = idx >= 0 ? episodes[idx + 1] : undefined;
  return {
    url: episodeUrl(acc, e),
    title: s.name,
    subtitle: `${episodeLabel(e)}${e.title && !e.title.includes(s.name) ? ' · ' + e.title : ''}`,
    live: false,
    startAt,
    progress: {
      key,
      kind: 'episode',
      title: s.name,
      subtitle: episodeLabel(e),
      poster: e.image || s.poster,
      seriesId: s.id,
      episodeId: e.id,
    },
    next: nextEp ? () => episodeRequest(acc, s, episodes, nextEp, {}) : undefined,
  };
}
