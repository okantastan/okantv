import { useEffect, useMemo, useState } from 'react';
import { useApp } from '../app/AppContext';
import { Artwork, PlatformBadge, PosterCard } from '../components/Cards';
import { versionLabel } from '../lib/catalog';
import { watchProviders, type WatchProvider } from '../lib/tmdb';
import { IconCheck, IconExternal, IconPlay, IconPlus, IconTrailer } from '../components/Icons';
import Row from '../components/Row';
import { formatDuration, hmsLabel } from '../lib/clean';
import { openExternal, openUrl } from '../lib/native';
import { movieRequest } from '../lib/playback';
import type { MovieInfo } from '../lib/types';
import { movieInfo, movieUrl } from '../lib/xtream';

/** Aynı etiketi taşıyan sürümleri dosya türü ya da sıra numarasıyla ayırır. */
function uniqueLabels(labels: string[], exts: string[]) {
  const withExt = labels.map((l, i) => (labels.filter((x) => x === l).length > 1 ? `${l} · ${exts[i].toUpperCase()}` : l));
  return withExt.map((l, i) => (withExt.filter((x) => x === l).length > 1 ? `${l} #${withExt.slice(0, i + 1).filter((x) => x === l).length}` : l));
}

export default function MovieDetail({ id }: { id: string }) {
  const { index, library, account, play, progress, favorites, toggleFavorite, go, settings } = useApp();
  // Aynı filmin sürümleri (Türkçe, altyazılı, 4K...); varsayılan en iyi (Türkçe öncelikli) sürüm
  const versions = useMemo(() => index?.movieVersions(id) ?? [], [index, id]);
  const [selectedId, setSelectedId] = useState(() => (versions.length > 1 ? versions[0].id : id));
  const movie = index?.movieById.get(selectedId) ?? index?.movieById.get(id);
  const [info, setInfo] = useState<MovieInfo | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [providers, setProviders] = useState<WatchProvider[]>([]);

  useEffect(() => {
    setProviders([]);
    if (!info?.tmdbId || !settings.tmdbKey) return;
    let off = false;
    watchProviders('movie', info.tmdbId, settings.tmdbKey).then((p) => !off && setProviders(p));
    return () => {
      off = true;
    };
  }, [info?.tmdbId, settings.tmdbKey]);

  useEffect(() => {
    setInfo(null);
    if (!account || account.type !== 'xtream' || !movie) return;
    let off = false;
    movieInfo(account, movie.id)
      .then((i) => !off && setInfo(i))
      .catch(() => undefined);
    return () => {
      off = true;
    };
  }, [account, movie]);

  const similar = useMemo(() => {
    if (!movie || !index) return [];
    const own = new Set(versions.map((v) => v.id));
    return (index.movieByCat.get(movie.categoryId) ?? []).filter((m) => m.id !== movie.id && !own.has(m.id)).slice(0, 30);
  }, [movie, index, versions]);

  if (!movie || !account) return <div className="page empty">Film bulunamadı.</div>;

  const cat = library?.movie.cats.find((c) => c.id === movie.categoryId);
  const platform = index?.platformFor(movie) ?? null;
  const catName = (m: { categoryId: string }) => library?.movie.cats.find((c) => c.id === m.categoryId)?.name ?? '';
  const favKey = `movie:${movie.id}`;
  const isFav = favorites.has(favKey);
  const saved = progress[favKey];
  const backdrop = info?.backdrop || '';
  const poster = info?.poster || movie.poster;
  const rating = info?.rating || movie.rating;
  const trailer = info?.trailer
    ? info.trailer.startsWith('http')
      ? info.trailer
      : `https://www.youtube.com/watch?v=${info.trailer}`
    : '';

  const external = async () => {
    try {
      await openExternal(movieUrl(account, movie), settings.externalPlayer);
    } catch (e) {
      setMsg(e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <div className="page">
      <section className="detail-hero">
        <div
          className={`hero-bg ${backdrop ? '' : 'blurred'}`}
          style={{ backgroundImage: backdrop || poster ? `url("${backdrop || poster}")` : undefined }}
        />
        <div className="hero-shade" />
        <div className="detail-content">
          <Artwork src={poster} title={movie.name} className="detail-poster" />
          <div className="detail-text">
            <div className="hero-tags">
              {platform && <PlatformBadge platform={platform} />}
              <span className="badge">{movie.ext.toUpperCase()}</span>
              {cat && <span>{cat.name}</span>}
            </div>
            <h1>{movie.name}</h1>
            {providers.length > 0 && (
              <div className="providers">
                <span className="muted small">İzlenebildiği platformlar (TMDB):</span>
                {providers.map((p) => (
                  <img key={p.name} src={p.logo} alt={p.name} title={p.name} />
                ))}
              </div>
            )}
            {versions.length > 1 && (
              <div className="versions" role="group" aria-label="Sürüm">
                <span className="muted small">Sürüm:</span>
                {uniqueLabels(versions.map((v) => versionLabel(v.raw || v.name, catName(v))), versions.map((v) => v.ext)).map((label, i) => (
                  <button
                    key={versions[i].id}
                    className={`chip ${versions[i].id === movie.id ? 'active' : ''}`}
                    onClick={() => setSelectedId(versions[i].id)}
                    title={versions[i].raw}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}
            <div className="hero-meta">
              {rating > 0 && <span className="accent">★ {rating.toFixed(1)}</span>}
              {(info?.releaseDate || movie.year) && <span>{(info?.releaseDate || movie.year).slice(0, 4)}</span>}
              {info?.duration && <span>{hmsLabel(info.duration)}</span>}
              {info?.genre && <span>{info.genre}</span>}
              {info?.country && <span>{info.country}</span>}
            </div>
            {info?.plot && <p className="detail-plot">{info.plot}</p>}
            {(info?.director || info?.cast) && (
              <dl className="credits">
                {info?.director && (
                  <>
                    <dt>Yönetmen</dt>
                    <dd>{info.director}</dd>
                  </>
                )}
                {info?.cast && (
                  <>
                    <dt>Oyuncular</dt>
                    <dd>{info.cast}</dd>
                  </>
                )}
              </dl>
            )}
            {saved && (
              <div className="resume-line">
                <span className="progress-track inline">
                  <span className="progress-fill" style={{ width: `${(saved.position / saved.duration) * 100}%` }} />
                </span>
                {formatDuration(saved.duration - saved.position)} kaldı
              </div>
            )}
            <div className="row-actions">
              <button className="btn btn-primary btn-lg" onClick={() => play(movieRequest(account, movie, progress, poster))}>
                <IconPlay /> {saved ? 'Devam et' : 'Oynat'}
              </button>
              {saved && (
                <button className="btn btn-glass btn-lg" onClick={() => play({ ...movieRequest(account, movie, progress, poster), startAt: 0 })}>
                  Baştan başlat
                </button>
              )}
              {trailer && (
                <button className="btn btn-glass btn-lg" onClick={() => openUrl(trailer)}>
                  <IconTrailer /> Fragman
                </button>
              )}
              <button className="btn btn-outline btn-lg" onClick={() => toggleFavorite(favKey)}>
                {isFav ? <IconCheck /> : <IconPlus />} Listem
              </button>
              <button className="btn btn-outline btn-lg muted-btn" onClick={external}>
                <IconExternal /> VLC'de aç
              </button>
            </div>
            {msg && <div className="inline-error">{msg}</div>}
          </div>
        </div>
      </section>

      {similar.length > 0 && (
        <Row title="Benzer Filmler">
          {similar.map((m) => (
            <PosterCard key={m.id} item={m} onOpen={() => go({ name: 'movie', id: m.id })} />
          ))}
        </Row>
      )}
    </div>
  );
}
