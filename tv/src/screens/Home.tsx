import { useMemo } from 'react';
import { useApp } from '../AppContext';
import { ChannelChip, Hero, PosterCard, Row, Sections, TileCard, WideCard, type Section } from '../components/ui';
import { liveRequest, movieRequest } from '../playback';
import { GENRES, type Channel, type Movie, type Series } from '../shared';

const ROW = 24;
const WEEK = 7 * 24 * 3600;

export default function Home() {
  const { index, progress, go, play, account, settings, favorites } = useApp();

  const featured = useMemo(() => {
    if (!index) return [] as (Movie | Series)[];
    return ([...index.latestMovies.filter((m) => m.poster).slice(0, 10), ...index.latestSeries.filter((s) => s.poster).slice(0, 10)] as (Movie | Series)[])
      .sort((a, b) => b.added - a.added)
      .slice(0, 5);
  }, [index]);

  const continueList = useMemo(() => Object.values(progress).sort((a, b) => b.updated - a.updated).slice(0, 20), [progress]);

  const liveNow = useMemo(() => {
    if (!index) return [] as Channel[];
    const fav = Array.from(favorites).filter((k) => k.startsWith('live:')).map((k) => index.liveById.get(k.slice(5))).filter((c): c is Channel => !!c);
    const first = index.cats.live[0];
    return [...fav, ...(first ? index.liveByCat.get(first.id) ?? [] : [])].slice(0, 16);
  }, [index, favorites]);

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
  const now = Date.now() / 1000;
  const isNew = (it: Movie | Series) => (it.added && now - it.added < WEEK ? 'YENİ' : undefined);
  const open = (it: Movie | Series) => go(it.kind === 'movie' ? { name: 'movie', id: it.id } : { name: 'show', id: it.id });

  const resume = (key: string) => {
    const p = progress[key];
    if (!p) return;
    if (p.kind === 'movie' && p.movieId) {
      const m = index.movieById.get(p.movieId);
      if (m) play(movieRequest(account, m, progress));
    } else if (p.seriesId) go({ name: 'show', id: p.seriesId });
  };

  // Satırlar dikey bir listede: sadece ekrana yakın olanlar çizilir (zayıf TV'de hafıza için).
  const sections: Section[] = [
    {
      key: 'hero',
      render: () => <Hero items={featured} label="YENİ EKLENDİ" preferred onOpen={open} onPlay={(it) => it.kind === 'movie' && play(movieRequest(account, it, progress))} />,
    },
    {
      key: 'continue',
      render: () => (
        <Row
          title="İzlemeye Devam Et"
          data={continueList}
          keyOf={(p) => p.key}
          render={(p) => (
            <WideCard
              title={p.title}
              subtitle={`${p.subtitle ? p.subtitle + ' · ' : ''}${Math.max(1, Math.round((p.duration - p.position) / 60))} dk kaldı`}
              image={p.poster}
              progress={p.duration ? p.position / p.duration : 0}
              onPress={() => resume(p.key)}
            />
          )}
        />
      ),
    },
    {
      key: 'newMovies',
      render: () => (
        <Row title="Yeni Eklenen Filmler" data={index.latestMovies.slice(0, ROW)} keyOf={(m) => m.id} render={(m) => <PosterCard item={m} badge={isNew(m)} onPress={() => open(m)} />} action="Tümü" onAction={() => go({ name: 'movies' })} />
      ),
    },
    {
      key: 'newSeries',
      render: () => (
        <Row title="Yeni Eklenen Diziler" data={index.latestSeries.slice(0, ROW)} keyOf={(m) => m.id} render={(m) => <PosterCard item={m} badge={isNew(m)} onPress={() => open(m)} />} action="Tümü" onAction={() => go({ name: 'series' })} />
      ),
    },
    {
      key: 'tiles',
      render: () => (
        <Row
          title="Kategoriler"
          data={index.tiles}
          keyOf={(t) => `${t.kind}${t.cat.id}`}
          render={(t) => <TileCard tile={t} onPress={() => go({ name: 'grid', kind: t.kind, catId: t.cat.id, title: t.cat.name })} />}
        />
      ),
    },
    {
      key: 'live',
      render: () => (
        <Row title="Canlı Kanallar" data={liveNow} keyOf={(c) => c.id} render={(c, i) => <ChannelChip ch={c} onPress={() => play(liveRequest(account, liveNow, i, settings.liveFormat))} />} action="Canlı TV" onAction={() => go({ name: 'live' })} />
      ),
    },
    ...genreRows.map((r) => ({
      key: `${r.kind}${r.key}`,
      render: () => (
        <Row
          title={r.title}
          data={r.items.slice(0, ROW)}
          keyOf={(it) => `${it.kind}${it.id}`}
          render={(it) => <PosterCard item={it} onPress={() => open(it)} />}
          action="Tümü"
          onAction={() => go({ name: 'grid', kind: r.kind, genre: r.key, title: r.title })}
        />
      ),
    })),
  ];

  return <Sections sections={sections} />;
}
