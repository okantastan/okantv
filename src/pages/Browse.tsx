import { useMemo } from 'react';
import { useApp } from '../app/AppContext';
import { LazyMount, PosterCard } from '../components/Cards';
import Hero from '../components/Hero';
import Row from '../components/Row';
import type { Movie, Series } from '../lib/types';

/** Filmler ve Diziler sekmeleri: her kategori ayrı bir satır. */
export default function Browse({ kind }: { kind: 'movie' | 'series' }) {
  const { index, go } = useApp();

  const featured = useMemo(() => {
    if (!index) return null;
    const list = (kind === 'movie' ? index.latestMovies : index.latestSeries) as (Movie | Series)[];
    const pool = list.filter((x) => x.poster).slice(0, 10);
    return pool.length ? pool[(new Date().getDate() + 3) % pool.length] : list[0] ?? null;
  }, [index, kind]);

  if (!index) return null;
  const cats = index.cats[kind];
  const latest = (kind === 'movie' ? index.latestMovies : index.latestSeries) as (Movie | Series)[];
  const byCat = (kind === 'movie' ? index.movieByCat : index.seriesByCat) as Map<string, (Movie | Series)[]>;
  const open = (it: Movie | Series) => go(it.kind === 'movie' ? { name: 'movie', id: it.id } : { name: 'show', id: it.id });

  if (cats.length === 0) {
    return (
      <div className="page empty">
        <p>Bu hesapta {kind === 'movie' ? 'film' : 'dizi'} bulunamadı.</p>
      </div>
    );
  }

  return (
    <div className="page">
      {featured && <Hero item={featured} label={kind === 'movie' ? 'ÖNE ÇIKAN FİLM' : 'ÖNE ÇIKAN DİZİ'} />}

      <div className="chip-bar">
        {cats.map((c) => (
          <button key={c.id} className="chip" onClick={() => go({ name: 'category', kind, catId: c.id })}>
            {c.name}
            <span>{byCat.get(c.id)?.length ?? 0}</span>
          </button>
        ))}
      </div>

      <Row title={kind === 'movie' ? 'Yeni Eklenen Filmler' : 'Yeni Eklenen Diziler'}>
        {latest.slice(0, 30).map((it) => (
          <PosterCard key={it.id} item={it} onOpen={() => open(it)} />
        ))}
      </Row>

      {cats.map((cat) => (
        <LazyMount key={cat.id} height={360}>
          <Row title={cat.name} action="Tümünü gör" onAction={() => go({ name: 'category', kind, catId: cat.id })}>
            {(byCat.get(cat.id) ?? []).slice(0, 30).map((it) => (
              <PosterCard key={it.id} item={it} onOpen={() => open(it)} />
            ))}
          </Row>
        </LazyMount>
      ))}
    </div>
  );
}
