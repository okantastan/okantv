import { useEffect, useState } from 'react';
import { useApp } from '../app/AppContext';
import { movieRequest } from '../lib/playback';
import type { Movie, Series } from '../lib/types';
import { movieInfo, seriesInfo } from '../lib/xtream';
import { IconCheck, IconInfo, IconPlay, IconPlus } from './Icons';

/** Ana sayfa ve sekmelerin üstündeki büyük öne çıkan içerik. */
export default function Hero({ item, label }: { item: Movie | Series; label: string }) {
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
    </section>
  );
}
