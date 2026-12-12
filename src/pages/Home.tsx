import { useMemo } from 'react';
import { useApp } from '../app/AppContext';
import { ChannelLogo, LazyMount, PosterCard, WideCard } from '../components/Cards';
import Hero from '../components/Hero';
import Row from '../components/Row';
import { movieRequest } from '../lib/playback';
import { liveUrl } from '../lib/xtream';
import { loadRecentLive } from '../lib/store';
import type { Channel, Movie, Series } from '../lib/types';

const ROW = 30;
const WEEK = 7 * 24 * 3600;

export default function Home() {
  const { index, progress, go, play, account, settings, favorites } = useApp();

  const featured = useMemo(() => {
    if (!index) return null;
    const pool = index.latestMovies.filter((m) => m.poster).slice(0, 12);
    if (pool.length === 0) return index.latestSeries[0] ?? index.latestMovies[0] ?? null;
    // Gün içinde sabit kalsın, her açılışta değişmesin
    return pool[new Date().getDate() % pool.length];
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
      {featured && <Hero item={featured} label="YENİ EKLENDİ" />}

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

      {index.cats.movie.slice(0, 8).map((cat) => (
        <LazyMount key={cat.id} height={360}>
          <Row title={cat.name} action="Tümünü gör" onAction={() => go({ name: 'category', kind: 'movie', catId: cat.id })}>
            {(index.movieByCat.get(cat.id) ?? []).slice(0, ROW).map((m) => (
              <PosterCard key={m.id} item={m} onOpen={() => openItem(m)} />
            ))}
          </Row>
        </LazyMount>
      ))}
    </div>
  );
}
