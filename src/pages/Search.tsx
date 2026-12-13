import { useDeferredValue, useMemo } from 'react';
import { useApp } from '../app/AppContext';
import { ChannelLogo, PosterCard } from '../components/Cards';
import { normalizeSearch } from '../lib/clean';
import type { Channel, Movie, Series } from '../lib/types';
import { liveUrl } from '../lib/xtream';

const LIMIT = 60;

function find<T extends { id: string; name: string; year?: string }>(items: T[], q: string, versions?: (id: string) => T[]): T[] {
  const out: T[] = [];
  const starts: T[] = [];
  const seen = new Set<string>();
  for (const it of items) {
    // Aynı filmin farklı sürümlerini bir kez göster
    if (seen.has(it.id)) continue;
    const n = normalizeSearch(it.name);
    if (n.includes(q)) {
      seen.add(it.id);
      for (const v of versions?.(it.id) ?? []) seen.add(v.id);
    }
    const i = n.indexOf(q);
    if (i === 0) starts.push(it);
    else if (i > 0) out.push(it);
    if (starts.length >= LIMIT) break;
  }
  return [...starts, ...out].slice(0, LIMIT);
}

export default function Search({ q }: { q: string }) {
  const { library, index, go, play, account, settings } = useApp();
  const query = useDeferredValue(normalizeSearch(q.trim()));

  const res = useMemo(() => {
    if (!library || query.length < 2) return { movies: [] as Movie[], series: [] as Series[], live: [] as Channel[] };
    return {
      movies: find(library.movie.items, query, index?.movieVersions),
      series: find(library.series.items, query, index?.seriesVersions),
      live: find(library.live.items, query),
    };
  }, [library, index, query]);

  if (!account) return null;
  const total = res.movies.length + res.series.length + res.live.length;

  return (
    <div className="page padded">
      <div className="page-head">
        <div>
          <div className="eyebrow">Arama</div>
          <h1>“{q}”</h1>
          <div className="muted">{total === 0 ? 'Sonuç bulunamadı' : `${total} sonuç`}</div>
        </div>
      </div>

      {res.movies.length > 0 && (
        <>
          <h2 className="section-title">Filmler</h2>
          <div className="poster-grid">
            {res.movies.map((m) => (
              <PosterCard key={m.id} item={m} onOpen={() => go({ name: 'movie', id: m.id })} />
            ))}
          </div>
        </>
      )}
      {res.series.length > 0 && (
        <>
          <h2 className="section-title">Diziler</h2>
          <div className="poster-grid">
            {res.series.map((s) => (
              <PosterCard key={s.id} item={s} onOpen={() => go({ name: 'show', id: s.id })} />
            ))}
          </div>
        </>
      )}
      {res.live.length > 0 && (
        <>
          <h2 className="section-title">Canlı Kanallar</h2>
          <div className="live-grid">
            {res.live.map((c) => (
              <button
                key={c.id}
                className="live-chip"
                onClick={() => play({ url: liveUrl(account, c, settings.liveFormat), title: c.name, subtitle: 'Canlı', live: true })}
              >
                <ChannelLogo ch={c} size={48} />
                <span className="live-chip-text">{c.name}</span>
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
