import { useEffect, useMemo, useState } from 'react';
import { useApp } from '../app/AppContext';
import { ChannelLogo, useIncremental } from '../components/Cards';
import { IconExternal, IconSearch, IconStar } from '../components/Icons';
import VideoSurface from '../components/VideoSurface';
import { normalizeSearch } from '../lib/clean';
import { openExternal } from '../lib/native';
import { loadRecentLive, saveRecentLive } from '../lib/store';
import type { Channel, EpgEntry } from '../lib/types';
import { liveUrl, shortEpg } from '../lib/xtream';

const FAV = '__fav';
const ALL = '__all';

const hhmm = (t: number) => new Date(t).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });

export default function LiveTV({ initialCat }: { initialCat?: string }) {
  const { index, account, favorites, toggleFavorite, settings, play } = useApp();
  const [cat, setCat] = useState<string>(initialCat ?? (Array.from(favorites).some((f) => f.startsWith('live:')) ? FAV : ALL));
  const [q, setQ] = useState('');
  const [current, setCurrent] = useState<Channel | null>(null);
  const [epg, setEpg] = useState<EpgEntry[]>([]);
  const [problem, setProblem] = useState<string | null>(null);

  const channels = useMemo(() => {
    if (!index) return [] as Channel[];
    let list: Channel[];
    if (cat === FAV) {
      list = Array.from(favorites)
        .filter((f) => f.startsWith('live:'))
        .map((f) => index.liveById.get(f.slice(5)))
        .filter((c): c is Channel => !!c);
    } else if (cat === ALL) {
      list = index.cats.live.flatMap((c) => index.liveByCat.get(c.id) ?? []);
    } else {
      list = index.liveByCat.get(cat) ?? [];
    }
    if (q.trim()) {
      const n = normalizeSearch(q.trim());
      list = list.filter((c) => normalizeSearch(c.name).includes(n));
    }
    return list;
  }, [index, cat, q, favorites]);

  const { visible, sentinel } = useIncremental(channels, 80);

  // Son izlenen kanalı aç
  useEffect(() => {
    if (current || !index) return;
    const last = loadRecentLive()[0];
    const ch = last ? index.liveById.get(last) : undefined;
    if (ch) setCurrent(ch);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index]);

  useEffect(() => {
    setEpg([]);
    setProblem(null);
    if (!current || !account || account.type !== 'xtream') return;
    let off = false;
    const load = () =>
      shortEpg(account, current.id, 6)
        .then((e) => !off && setEpg(e))
        .catch(() => undefined);
    load();
    const t = window.setInterval(load, 5 * 60_000);
    return () => {
      off = true;
      window.clearInterval(t);
    };
  }, [current, account]);

  if (!index || !account) return null;

  const select = (c: Channel) => {
    setCurrent(c);
    saveRecentLive([c.id, ...loadRecentLive().filter((x) => x !== c.id)]);
  };

  const now = Date.now();
  const nowShow = epg.find((e) => e.start <= now && e.end > now);
  const url = current ? liveUrl(account, current, settings.liveFormat) : '';
  const favCount = Array.from(favorites).filter((f) => f.startsWith('live:')).length;
  const catName = cat === FAV ? 'Favoriler' : cat === ALL ? 'Tüm kanallarda' : index.cats.live.find((c) => c.id === cat)?.name ?? '';

  const external = async () => {
    try {
      await openExternal(url, settings.externalPlayer);
    } catch (e) {
      setProblem(e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <div className="page live-page">
      <aside className="live-cats">
        <div className="eyebrow">KATEGORİLER</div>
        <button className={`cat-btn ${cat === FAV ? 'active' : ''}`} onClick={() => setCat(FAV)}>
          <span>Favoriler</span>
          <span className="count">{favCount}</span>
        </button>
        <button className={`cat-btn ${cat === ALL ? 'active' : ''}`} onClick={() => setCat(ALL)}>
          <span>Tümü</span>
          <span className="count">{index.cats.live.reduce((n, c) => n + (index.liveByCat.get(c.id)?.length ?? 0), 0)}</span>
        </button>
        {index.cats.live.map((c) => (
          <button key={c.id} className={`cat-btn ${cat === c.id ? 'active' : ''}`} onClick={() => setCat(c.id)}>
            <span>{c.name}</span>
            <span className="count">{index.liveByCat.get(c.id)?.length ?? 0}</span>
          </button>
        ))}
      </aside>

      <section className="live-list">
        <label className="search block">
          <IconSearch />
          <span className="sr-only">Kanal ara</span>
          <input type="search" placeholder={`${catName} ara`} value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
        {channels.length === 0 && <div className="muted pad">{cat === FAV ? 'Henüz favori kanal yok. Yıldıza basarak ekleyebilirsin.' : 'Kanal bulunamadı.'}</div>}
        {visible.map((c) => {
          const fav = favorites.has(`live:${c.id}`);
          return (
            <div key={c.id} className={`channel ${current?.id === c.id ? 'active' : ''}`}>
              <button className="channel-main" onClick={() => select(c)} onDoubleClick={() => play({ url: liveUrl(account, c, settings.liveFormat), title: c.name, subtitle: 'Canlı', live: true })}>
                <span className="ch-num">{c.num || ''}</span>
                <ChannelLogo ch={c} size={44} />
                <span className="ch-name">{c.name}</span>
              </button>
              <button className={`icon-btn star ${fav ? 'on' : ''}`} aria-label={fav ? 'Favorilerden çıkar' : 'Favorilere ekle'} onClick={() => toggleFavorite(`live:${c.id}`)}>
                <IconStar filled={fav} />
              </button>
            </div>
          );
        })}
        <div ref={sentinel} style={{ height: 1 }} />
      </section>

      <section className="live-player">
        {current ? (
          <>
            <div className="live-video">
              <VideoSurface key={url} url={url} live liveFormat={settings.liveFormat} audioLang={settings.audioLang} onFail={(m) => setProblem(m)} />
              <div className="live-badges">
                <span className="badge badge-live">CANLI</span>
                <span className="badge badge-dark">{current.name}</span>
              </div>
            </div>
            <div className="live-bar">
              <div className="grow">
                <div className="strong">{nowShow?.title ?? current.name}</div>
                {nowShow && <div className="muted small">{hhmm(nowShow.start)} – {hhmm(nowShow.end)}</div>}
              </div>
              <button className="btn btn-outline" onClick={() => play({ url, title: current.name, subtitle: nowShow?.title ?? 'Canlı', live: true })}>
                Tam ekran
              </button>
              <button className="btn btn-outline" onClick={external}>
                <IconExternal /> VLC'de aç
              </button>
            </div>
            {problem && (
              <div className="inline-error">
                {problem} Bu kanalı VLC'de açmayı deneyebilirsin.
              </div>
            )}
            {epg.length > 0 && (
              <div className="panel">
                <h2>Yayın Akışı</h2>
                {epg.map((e) => {
                  const live = e.start <= now && e.end > now;
                  return (
                    <div key={e.start} className={`epg-row ${live ? 'now' : ''}`}>
                      <span className="epg-time">{hhmm(e.start)}</span>
                      <span className="grow">{e.title}</span>
                      {live && <span className="accent small strong">ŞU AN</span>}
                    </div>
                  );
                })}
              </div>
            )}
          </>
        ) : (
          <div className="live-empty">
            <p>Soldan bir kanal seç.</p>
            <p className="muted small">Çift tıklarsan tam ekran açılır.</p>
          </div>
        )}
      </section>
    </div>
  );
}
