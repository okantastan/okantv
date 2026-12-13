import { useMemo } from 'react';
import { useApp } from '../app/AppContext';
import { LazyMount, PosterCard } from '../components/Cards';
import Hero from '../components/Hero';
import Row from '../components/Row';
import { genresIn } from '../lib/catalog';
import type { Movie, Series } from '../lib/types';

/** Filmler ve Diziler sekmeleri: türler ve kategoriler ayrı satırlar. */
export default function Browse({ kind }: { kind: 'movie' | 'series' }) {
  const { index, go } = useApp();

  const featured = useMemo(() => {
    if (!index) return [] as (Movie | Series)[];
    const list = (kind === 'movie' ? index.latestMovies : index.latestSeries) as (Movie | Series)[];
    return list.filter((x) => x.poster).slice(0, 5);
  }, [index, kind]);

  if (!index) return null;
  const cats = index.cats[kind];
  const latest = (kind === 'movie' ? index.latestMovies : index.latestSeries) as (Movie | Series)[];
  const byCat = (kind === 'movie' ? index.movieByCat : index.seriesByCat) as Map<string, (Movie | Series)[]>;
  const genreRows = index.genres[kind];
  // Türe girmeyen kategoriler (Yerli, Netflix, Pazartesi...) ayrı satırlar olarak
  const otherCats = cats.filter((c) => genresIn(c.raw).length === 0);
  const open = (it: Movie | Series) => go(it.kind === 'movie' ? { name: 'movie', id: it.id } : { name: 'show', id: it.id });
  const noun = kind === 'movie' ? 'Filmleri' : 'Dizileri';

  if (cats.length === 0) {
    return (
      <div className="page empty">
        <p>Bu hesapta {kind === 'movie' ? 'film' : 'dizi'} bulunamadı.</p>
      </div>
    );
  }

  return (
    <div className="page">
      <Hero items={featured} label={kind === 'movie' ? 'YENİ FİLM' : 'YENİ DİZİ'} />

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

      {genreRows.map((g) => (
        <LazyMount key={`g${g.key}`} height={360}>
          <Row title={`${g.label} ${noun}`} action="Tümünü gör" onAction={() => go({ name: 'genre', kind, genre: g.key })}>
            {g.items.slice(0, 30).map((it) => (
              <PosterCard key={it.id} item={it} onOpen={() => open(it)} />
            ))}
          </Row>
        </LazyMount>
      ))}

      {otherCats.map((cat) => (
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
