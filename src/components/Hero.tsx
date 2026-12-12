import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useApp } from '../app/AppContext';
import { movieRequest } from '../lib/playback';
import type { Movie, Series } from '../lib/types';
import { movieInfo, seriesInfo } from '../lib/xtream';
import { IconBack, IconCheck, IconChevron, IconInfo, IconPlay, IconPlus } from './Icons';

/** Ana sayfa ve sekmelerin üstündeki büyük öne çıkan içerik. */
function HeroSlide({ item, label, children }: { item: Movie | Series; label: string; children?: ReactNode }) {
  const { account, go, play, progress, favorites, toggleFavorite } = useApp();
  const [extra, setExtra] = useState<{ backdrop: string; plot: string; genre: string }>({
    backdrop: item.kind === 'series' ? item.backdrop : '',
    plot: item.kind === 'series' ? item.plot : '',
    genre: item.kind === 'series' ? item.genre : '',
  });

  useEffect(() => {
    let off = false;
    setExtra({
      backdrop: item.kind === 'series' ? item.backdrop : '',
      plot: item.kind === 'series' ? item.plot : '',
      genre: item.kind === 'series' ? item.genre : '',
    });
    if (!account || account.type !== 'xtream') return;
    const p = item.kind === 'movie' ? movieInfo(account, item.id) : seriesInfo(account, item.id);
    p.then((i) => {
      if (!off) setExtra((e) => ({ backdrop: i.backdrop || e.backdrop, plot: i.plot || e.plot, genre: i.genre || e.genre }));
    }).catch(() => undefined);
    return () => {
      off = true;
    };
  }, [account, item]);

  const favKey = `${item.kind}:${item.id}`;
  const isFav = favorites.has(favKey);
  const open = () => go(item.kind === 'movie' ? { name: 'movie', id: item.id } : { name: 'show', id: item.id });
  const bg = extra.backdrop || item.poster;

  return (
    <section className="hero">
      {bg && <div className={`hero-bg ${extra.backdrop ? '' : 'blurred'}`} style={{ backgroundImage: `url("${bg}")` }} />}
      {!extra.backdrop && item.poster && <img className="hero-poster" src={item.poster} alt="" />}
      <div className="hero-shade" />
      <div className="hero-content">
        <div className="hero-tags">
          <span className="badge badge-solid">{label}</span>
          <span>{[item.kind === 'movie' ? 'Film' : 'Dizi', extra.genre].filter(Boolean).join(' · ')}</span>
        </div>
        <h1>{item.name}</h1>
        <div className="hero-meta">
          {item.year && <span>{item.year}</span>}
          {item.rating > 0 && <span>★ {item.rating.toFixed(1)}</span>}
        </div>
        {extra.plot && <p className="hero-plot">{extra.plot}</p>}
        <div className="row-actions">
          {item.kind === 'movie' ? (
            <button className="btn btn-primary btn-lg" onClick={() => account && play(movieRequest(account, item, progress))}>
              <IconPlay /> Oynat
            </button>
          ) : (
            <button className="btn btn-primary btn-lg" onClick={open}>
              <IconPlay /> Bölümler
            </button>
          )}
          <button className="btn btn-glass btn-lg" onClick={open}>
            <IconInfo /> Detaylar
          </button>
          <button className="icon-btn icon-btn-lg" aria-label={isFav ? 'Listemden çıkar' : 'Listeme ekle'} onClick={() => toggleFavorite(favKey)}>
            {isFav ? <IconCheck size={20} /> : <IconPlus size={20} />}
          </button>
        </div>
      </div>
      {children}
    </section>
  );
}

/** Üstteki büyük alan: birden fazla öğe verilirse kendi kendine kayan slider olur. */
export default function Hero({ items, label }: { items: (Movie | Series)[]; label: string }) {
  const [index, setIndex] = useState(0);
  const paused = useRef(false);
  const count = items.length;

  useEffect(() => {
    setIndex(0);
  }, [items]);

  useEffect(() => {
    if (count < 2) return;
    const t = window.setInterval(() => {
      if (!paused.current) setIndex((i) => (i + 1) % count);
    }, 8000);
    return () => window.clearInterval(t);
  }, [count]);

  if (count === 0) return null;
  const item = items[Math.min(index, count - 1)];
  const go = (d: number) => setIndex((i) => (i + d + count) % count);

  return (
    <div onMouseEnter={() => (paused.current = true)} onMouseLeave={() => (paused.current = false)}>
      <HeroSlide key={`${item.kind}${item.id}`} item={item} label={label}>
        {count > 1 && (
          <>
            <button className="hero-arrow left" aria-label="Önceki" onClick={() => go(-1)}>
              <IconBack size={24} />
            </button>
            <button className="hero-arrow right" aria-label="Sonraki" onClick={() => go(1)}>
              <IconChevron size={24} />
            </button>
            <div className="hero-dots" role="tablist" aria-label="Öne çıkanlar">
              {items.map((it, i) => (
                <button
                  key={`${it.kind}${it.id}`}
                  role="tab"
                  aria-selected={i === index}
                  aria-label={it.name}
                  className={i === index ? 'active' : ''}
                  onClick={() => setIndex(i)}
                />
              ))}
            </div>
          </>
        )}
      </HeroSlide>
    </div>
  );
}
