import { useMemo } from 'react';
import { useApp } from '../app/AppContext';
import { CategoryTileCard, ChannelLogo, LazyMount, PosterCard, WideCard } from '../components/Cards';
import Hero from '../components/Hero';
import Row from '../components/Row';
import { GENRES } from '../lib/catalog';
import { movieRequest } from '../lib/playback';
import { liveUrl } from '../lib/xtream';
import { loadRecentLive } from '../lib/store';
import type { Channel, Movie, Series } from '../lib/types';

const ROW = 30;
const WEEK = 7 * 24 * 3600;

export default function Home() {
  const { index, progress, go, play, account, settings, favorites } = useApp();

  // Slider: en son eklenen 5 film/dizi (afişi olanlar)
  const featured = useMemo(() => {
    if (!index) return [] as (Movie | Series)[];
    const pool = [
      ...index.latestMovies.filter((m) => m.poster).slice(0, 10),
      ...index.latestSeries.filter((s) => s.poster).slice(0, 10),
    ] as (Movie | Series)[];
    return pool.sort((a, b) => b.added - a.added).slice(0, 5);
  }, [index]);

  const continueList = useMemo(
    () => Object.values(progress).sort((a, b) => b.updated - a.updated).slice(0, 20),
    [progress],
  );

  const liveNow = useMemo(() => {
    if (!index) return [] as Channel[];
    const ids = [
      ...loadRecentLive(),
      ...Array.from(favorites).filter((k) => k.startsWith('live:')).map((k) => k.slice(5)),
    ];
    const list = Array.from(new Set(ids))
      .map((id) => index.liveById.get(id))
      .filter((c): c is Channel => !!c);
    if (list.length >= 6) return list.slice(0, 16);
    const first = index.cats.live[0];
    return [...list, ...(first ? index.liveByCat.get(first.id) ?? [] : [])].slice(0, 16);
  }, [index, favorites]);

  // Tür satırları: her tür için önce filmler, sonra diziler
  const genreRows = useMemo(() => {
    if (!index) return [];
    const rows: { kind: 'movie' | 'series'; key: string; title: string; items: (Movie | Series)[] }[] = [];
    for (const g of GENRES) {
      const m = index.genres.movie.find((r) => r.key === g.key);
      const s = index.genres.series.find((r) => r.key === g.key);
      if (m) rows.push({ kind: 'movie', key: g.key, title: `${g.label} Filmleri`, items: m.items });
      if (s) rows.push({ kind: 'series', key: g.key, title: `${g.label} Dizileri`, items: s.items });
    }
    return rows;
  }, [index]);

  if (!index || !account) return null;

  const openItem = (it: Movie | Series) =>
    go(it.kind === 'movie' ? { name: 'movie', id: it.id } : { name: 'show', id: it.id });
  const now = Date.now() / 1000;
  const isNew = (it: Movie | Series) => (it.added && now - it.added < WEEK ? 'YENİ' : undefined);

  const resume = (key: string) => {
    const p = progress[key];
    if (!p) return;
    if (p.kind === 'movie' && p.movieId) {
      const m = index.movieById.get(p.movieId);
      if (m) play(movieRequest(account, m, progress));
    } else if (p.seriesId) {
      go({ name: 'show', id: p.seriesId });
    }
  };

  return (
    <div className="page">
      <Hero items={featured} label="YENİ EKLENDİ" />

      {continueList.length > 0 && (
        <Row title="İzlemeye Devam Et">
          {continueList.map((p) => (
            <WideCard
              key={p.key}
              title={p.title}
              subtitle={`${p.subtitle ? p.subtitle + ' · ' : ''}${Math.max(1, Math.round((p.duration - p.position) / 60))} dk kaldı`}
              image={p.poster}
              progress={p.duration ? p.position / p.duration : 0}
              onOpen={() => resume(p.key)}
            />
          ))}
        </Row>
      )}

      {index.latestMovies.length > 0 && (
        <Row title="Yeni Eklenen Filmler" action="Tümünü gör" onAction={() => go({ name: 'movies' })}>
          {index.latestMovies.slice(0, ROW).map((m) => (
            <PosterCard key={m.id} item={m} badge={isNew(m)} onOpen={() => openItem(m)} />
          ))}
        </Row>
      )}

      {index.latestSeries.length > 0 && (
        <Row title="Yeni Eklenen Diziler" action="Tümünü gör" onAction={() => go({ name: 'series' })}>
          {index.latestSeries.slice(0, ROW).map((s) => (
            <PosterCard key={s.id} item={s} badge={isNew(s)} onOpen={() => openItem(s)} />
          ))}
        </Row>
      )}

      {index.tiles.length > 0 && (
        <Row title="Kategoriler">
          {index.tiles.map((t) => (
            <CategoryTileCard
              key={`${t.kind}${t.cat.id}`}
              tile={t}
              onOpen={() => go({ name: 'category', kind: t.kind, catId: t.cat.id })}
            />
          ))}
        </Row>
      )}

      {liveNow.length > 0 && (
        <Row title="Canlı Kanallar" action="Canlı TV'ye git" onAction={() => go({ name: 'live' })}>
          {liveNow.map((c) => (
            <button
              key={c.id}
              className="live-chip"
              onClick={() => play({ url: liveUrl(account, c, settings.liveFormat), title: c.name, subtitle: 'Canlı', live: true })}
            >
              <ChannelLogo ch={c} size={52} />
              <span className="live-chip-text">
                <span className="live-dot" />
                {c.name}
              </span>
            </button>
          ))}
        </Row>
      )}

      {genreRows.map((r) => (
        <LazyMount key={`${r.kind}${r.key}`} height={360}>
          <Row title={r.title} action="Tümünü gör" onAction={() => go({ name: 'genre', kind: r.kind, genre: r.key })}>
            {r.items.slice(0, ROW).map((it) => (
              <PosterCard key={`${it.kind}${it.id}`} item={it} onOpen={() => openItem(it)} />
            ))}
          </Row>
        </LazyMount>
      ))}
    </div>
  );
}
