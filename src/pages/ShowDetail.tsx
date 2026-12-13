import { useEffect, useMemo, useState } from 'react';
import { useApp } from '../app/AppContext';
import { Artwork, PlatformBadge } from '../components/Cards';
import { versionLabel } from '../lib/catalog';
import { watchProviders, type WatchProvider } from '../lib/tmdb';
import { IconCheck, IconExternal, IconPlay, IconPlus, IconTrailer } from '../components/Icons';
import { hmsLabel } from '../lib/clean';
import { openExternal, openUrl } from '../lib/native';
import { episodeLabel, episodeRequest } from '../lib/playback';
import type { Episode, SeriesInfo } from '../lib/types';
import { episodeUrl, seriesInfo } from '../lib/xtream';

export default function ShowDetail({ id }: { id: string }) {
  const { index, library, account, play, progress, favorites, toggleFavorite, settings, go } = useApp();
  const show = index?.seriesById.get(id);
  const versions = useMemo(() => index?.seriesVersions(id) ?? [], [index, id]);
  const [providers, setProviders] = useState<WatchProvider[]>([]);
  const [info, setInfo] = useState<SeriesInfo | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [season, setSeason] = useState<number | null>(null);

  useEffect(() => {
    setInfo(null);
    setError(null);
    if (!show || !account) return;
    if (show.episodes) {
      const seasons = Array.from(new Set(show.episodes.map((e) => e.season))).sort((a, b) => a - b);
      setInfo({ plot: show.plot, cast: show.cast, director: '', genre: show.genre, backdrop: show.backdrop, poster: show.poster, trailer: '', rating: show.rating, seasons, episodes: show.episodes, tmdbId: '' });
      return;
    }
    let off = false;
    setLoading(true);
    seriesInfo(account, show.id)
      .then((i) => !off && setInfo(i))
      .catch((e) => !off && setError(e instanceof Error ? e.message : String(e)))
      .finally(() => !off && setLoading(false));
    return () => {
      off = true;
    };
  }, [show, account]);

  const saved = show ? progress[`series:${show.id}`] : undefined;

  useEffect(() => {
    setProviders([]);
    if (!info?.tmdbId || !settings.tmdbKey) return;
    let off = false;
    watchProviders('tv', info.tmdbId, settings.tmdbKey).then((p) => !off && setProviders(p));
    return () => {
      off = true;
    };
  }, [info?.tmdbId, settings.tmdbKey]);

  // Kaldığın bölümün sezonunu aç
  useEffect(() => {
    if (!info) return;
    const savedEp = saved && info.episodes.find((e) => e.id === saved.episodeId);
    setSeason(savedEp ? savedEp.season : info.seasons[0] ?? 1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [info]);

  const episodes = useMemo(() => (info ? info.episodes.filter((e) => e.season === season) : []), [info, season]);

  if (!show || !account) return <div className="page empty">Dizi bulunamadı.</div>;

  const cat = library?.series.cats.find((c) => c.id === show.categoryId);
  const platform = index?.platformFor(show) ?? null;
  const catName = (catId: string) => library?.series.cats.find((c) => c.id === catId)?.name ?? '';
  const favKey = `series:${show.id}`;
  const isFav = favorites.has(favKey);
  const backdrop = info?.backdrop || show.backdrop;
  const poster = info?.poster || show.poster;
  const all = info?.episodes ?? [];
  const resumeEp = saved ? all.find((e) => e.id === saved.episodeId) : undefined;
  const firstEp = all[0];
  const trailer = info?.trailer ? (info.trailer.startsWith('http') ? info.trailer : `https://www.youtube.com/watch?v=${info.trailer}`) : '';

  const playEp = (e: Episode) => play(episodeRequest(account, show, all, e, progress));

  return (
    <div className="page">
      <section className="detail-hero">
        <div className={`hero-bg ${backdrop ? '' : 'blurred'}`} style={{ backgroundImage: backdrop || poster ? `url("${backdrop || poster}")` : undefined }} />
        <div className="hero-shade" />
        <div className="detail-content">
          <Artwork src={poster} title={show.name} className="detail-poster" />
          <div className="detail-text">
            <div className="hero-tags">
              {platform && <PlatformBadge platform={platform} />}
              <span className="badge">DİZİ</span>
              {cat && <span>{cat.name}</span>}
            </div>
            <h1>{show.name}</h1>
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
                {versions.map((v, i) => (
                  <button key={v.id} className={`chip ${v.id === show.id ? 'active' : ''}`} onClick={() => v.id !== show.id && go({ name: 'show', id: v.id })} title={v.raw}>
                    {versionLabel(v.raw || v.name, catName(v.categoryId))}
                    {versions.filter((x) => versionLabel(x.raw || x.name, catName(x.categoryId)) === versionLabel(v.raw || v.name, catName(v.categoryId))).length > 1 ? ` #${i + 1}` : ''}
                  </button>
                ))}
              </div>
            )}
            <div className="hero-meta">
              {(info?.rating || show.rating) > 0 && <span className="accent">★ {(info?.rating || show.rating).toFixed(1)}</span>}
              {show.year && <span>{show.year}</span>}
              {info && <span>{info.seasons.length} sezon</span>}
              {(info?.genre || show.genre) && <span>{info?.genre || show.genre}</span>}
            </div>
            {(info?.plot || show.plot) && <p className="detail-plot">{info?.plot || show.plot}</p>}
            {(info?.cast || show.cast) && (
              <dl className="credits">
                <dt>Oyuncular</dt>
                <dd>{info?.cast || show.cast}</dd>
              </dl>
            )}
            <div className="row-actions">
              {(resumeEp || firstEp) && (
                <button className="btn btn-primary btn-lg" onClick={() => playEp(resumeEp || firstEp!)}>
                  <IconPlay /> {resumeEp ? `Devam et · ${episodeLabel(resumeEp)}` : 'İlk bölümü oynat'}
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
            </div>
          </div>
        </div>
      </section>

      <section className="episodes">
        {loading && <div className="muted">Bölümler yükleniyor…</div>}
        {error && <div className="inline-error">{error}</div>}
        {info && info.seasons.length > 0 && (
          <>
            <div className="season-tabs" role="tablist">
              {info.seasons.map((s) => (
                <button key={s} role="tab" aria-selected={s === season} className={`chip ${s === season ? 'active' : ''}`} onClick={() => setSeason(s)}>
                  {s}. Sezon
                </button>
              ))}
            </div>
            <div className="episode-list">
              {episodes.map((e) => {
                const isCurrent = saved?.episodeId === e.id;
                return (
                  <div key={e.id} className={`episode ${isCurrent ? 'current' : ''}`}>
                    <button className="episode-main" onClick={() => playEp(e)}>
                      <Artwork src={e.image} title={`${e.num}. Bölüm`} className="episode-thumb">
                        <span className="wide-play">
                          <IconPlay />
                        </span>
                        {isCurrent && saved && (
                          <span className="progress-track">
                            <span className="progress-fill" style={{ width: `${(saved.position / saved.duration) * 100}%` }} />
                          </span>
                        )}
                      </Artwork>
                      <span className="episode-text">
                        <span className="episode-title">
                          {e.num}. {e.title && !e.title.includes(show.name) && !/^b[öo]l[üu]m\s*\d+$/i.test(e.title.trim()) ? e.title : 'Bölüm'}
                        </span>
                        {e.duration && <span className="muted small">{hmsLabel(e.duration)}</span>}
                        {e.plot && <span className="episode-plot">{e.plot}</span>}
                      </span>
                    </button>
                    <button
                      className="icon-btn"
                      aria-label="VLC'de aç"
                      title="VLC'de aç"
                      onClick={() => openExternal(episodeUrl(account, e), settings.externalPlayer).catch(() => undefined)}
                    >
                      <IconExternal />
                    </button>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </section>
    </div>
  );
}
