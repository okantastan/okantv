// Düz M3U listelerini (Xtream olmayan sağlayıcılar) kütüphaneye çevirir.
import { cleanCategory, cleanTitle } from './clean';
import { httpGet } from './native';
import type { Category, Channel, Episode, Kind, Library, Movie, Series } from './types';
import { LIBRARY_SCHEMA } from './types';

interface Entry {
  name: string;
  group: string;
  logo: string;
  tvgId: string;
  url: string;
}

export function parseM3u(text: string): Entry[] {
  const lines = text.split(/\r?\n/);
  const out: Entry[] = [];
  let cur: Omit<Entry, 'url'> | null = null;
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    if (line.startsWith('#EXTINF')) {
      const attrs: Record<string, string> = {};
      for (const m of line.matchAll(/([\w-]+)="([^"]*)"/g)) attrs[m[1].toLowerCase()] = m[2];
      const comma = line.lastIndexOf(',');
      const name = comma >= 0 ? line.slice(comma + 1).trim() : attrs['tvg-name'] || '';
      cur = {
        name: name || attrs['tvg-name'] || 'Adsız',
        group: attrs['group-title'] || 'Diğer',
        logo: attrs['tvg-logo'] || '',
        tvgId: attrs['tvg-id'] || '',
      };
    } else if (line.startsWith('#EXTGRP:') && cur) {
      cur.group = line.slice(8).trim() || cur.group;
    } else if (!line.startsWith('#') && cur) {
      out.push({ ...cur, url: line });
      cur = null;
    }
  }
  return out;
}

function kindOf(e: Entry): Kind {
  const u = e.url.toLowerCase().split('?')[0];
  if (u.includes('/series/')) return 'series';
  if (u.includes('/movie/') || /\.(mp4|mkv|avi|mov|webm)$/.test(u)) return 'movie';
  if (/\bS\d{1,2}\s*E\d{1,3}\b/i.test(e.name)) return 'series';
  return 'live';
}

function ext(url: string) {
  const m = url.split('?')[0].match(/\.(\w{2,4})$/);
  return m ? m[1] : 'mp4';
}

export async function loadM3uLibrary(url: string, onStep?: (msg: string) => void): Promise<Library> {
  onStep?.('Liste indiriliyor…');
  const text = await httpGet(url);
  if (!text.includes('#EXTINF')) throw new Error('Bu link geçerli bir M3U listesi döndürmedi.');
  onStep?.('Liste hazırlanıyor…');
  const entries = parseM3u(text);

  const catMaps: Record<Kind, Map<string, Category>> = { live: new Map(), movie: new Map(), series: new Map() };
  const catFor = (kind: Kind, group: string) => {
    const map = catMaps[kind];
    let c = map.get(group);
    if (!c) {
      c = { id: `${kind}-${map.size + 1}`, raw: group, name: cleanCategory(group), kind };
      map.set(group, c);
    }
    return c.id;
  };

  const channels: Channel[] = [];
  const movies: Movie[] = [];
  const seriesMap = new Map<string, Series>();
  // Listede sıra olarak sonra gelen = daha yeni varsayıyoruz
  const total = entries.length;

  entries.forEach((e, i) => {
    const kind = kindOf(e);
    const categoryId = catFor(kind, e.group);
    const added = total - i;
    if (kind === 'live') {
      channels.push({ kind, id: `l${i}`, name: e.name, logo: e.logo, categoryId, num: channels.length + 1, epgId: e.tvgId, url: e.url });
    } else if (kind === 'movie') {
      const t = cleanTitle(e.name);
      movies.push({ kind, id: `m${i}`, name: t.title, year: t.year, poster: e.logo, rating: 0, added, categoryId, ext: ext(e.url), url: e.url, raw: e.name });
    } else {
      const m = e.name.match(/^(.*?)[\s._-]*S(\d{1,2})\s*E(\d{1,3})/i);
      const showName = cleanTitle(m ? m[1] : e.name).title;
      const season = m ? Number(m[2]) : 1;
      const epNum = m ? Number(m[3]) : 1;
      let s = seriesMap.get(showName);
      if (!s) {
        s = {
          kind: 'series', id: `s${seriesMap.size + 1}`, name: showName, year: '', poster: e.logo, backdrop: '',
          rating: 0, added, categoryId, plot: '', genre: '', cast: '', episodes: [],
        };
        seriesMap.set(showName, s);
      }
      const ep: Episode = { id: `e${i}`, season, num: epNum, title: e.name, ext: ext(e.url), plot: '', image: e.logo, duration: '', url: e.url };
      s.episodes!.push(ep);
    }
  });

  const shows = Array.from(seriesMap.values());
  shows.forEach((s) => s.episodes!.sort((a, b) => a.season - b.season || a.num - b.num));

  return {
    live: { cats: Array.from(catMaps.live.values()), items: channels },
    movie: { cats: Array.from(catMaps.movie.values()), items: movies },
    series: { cats: Array.from(catMaps.series.values()), items: shows },
    loadedAt: Date.now(),
    schema: LIBRARY_SCHEMA,
  };
}
