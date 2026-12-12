import { useMemo, useState } from 'react';
import { useApp } from '../app/AppContext';
import { PosterCard, useIncremental } from '../components/Cards';
import type { Movie, Series } from '../lib/types';

type Sort = 'new' | 'az' | 'rating';

export default function CategoryGrid({ kind, catId }: { kind: 'movie' | 'series'; catId: string }) {
  const { index, library, go } = useApp();
  const [sort, setSort] = useState<Sort>('new');

  const cat = library?.[kind].cats.find((c) => c.id === catId);
  const items = useMemo(() => {
    if (!index) return [] as (Movie | Series)[];
    const base = ((kind === 'movie' ? index.movieByCat : index.seriesByCat).get(catId) ?? []) as (Movie | Series)[];
    const arr = [...base];
    if (sort === 'az') arr.sort((a, b) => a.name.localeCompare(b.name, 'tr'));
    else if (sort === 'rating') arr.sort((a, b) => b.rating - a.rating);
    return arr;
  }, [index, kind, catId, sort]);

  const { visible, sentinel } = useIncremental(items);

  return (
    <div className="page padded">
      <div className="page-head">
        <div>
          <div className="eyebrow">{kind === 'movie' ? 'Filmler' : 'Diziler'}</div>
          <h1>{cat?.name ?? 'Kategori'}</h1>
          <div className="muted">{items.length} içerik</div>
        </div>
        <div className="segmented" role="group" aria-label="Sıralama">
          {(
            [
              ['new', 'Yeni eklenen'],
              ['az', 'A–Z'],
              ['rating', 'Puan'],
            ] as [Sort, string][]
          ).map(([k, label]) => (
            <button key={k} className={sort === k ? 'active' : ''} onClick={() => setSort(k)}>
              {label}
            </button>
          ))}
        </div>
      </div>
      <div className="poster-grid">
        {visible.map((it) => (
          <PosterCard
            key={it.id}
            item={it}
            onOpen={() => go(it.kind === 'movie' ? { name: 'movie', id: it.id } : { name: 'show', id: it.id })}
          />
        ))}
      </div>
      <div ref={sentinel} style={{ height: 1 }} />
    </div>
  );
}
