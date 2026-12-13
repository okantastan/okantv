import { useApp } from '../app/AppContext';
import { ChannelLogo, PosterCard } from '../components/Cards';
import type { Channel, Movie, Series } from '../lib/types';
import { liveUrl } from '../lib/xtream';

export default function MyList() {
  const { index, favorites, go, play, account, settings } = useApp();
  if (!index || !account) return null;

  const keys = Array.from(favorites).reverse();
  const items = keys
    .map((k) => {
      const [kind, id] = [k.slice(0, k.indexOf(':')), k.slice(k.indexOf(':') + 1)];
      if (kind === 'movie') return index.movieById.get(id);
      if (kind === 'series') return index.seriesById.get(id);
      return undefined;
    })
    .filter((x): x is Movie | Series => !!x);
  const channels = keys
    .filter((k) => k.startsWith('live:'))
    .map((k) => index.liveById.get(k.slice(5)))
    .filter((c): c is Channel => !!c);

  return (
    <div className="page padded">
      <div className="page-head">
        <div>
          <div className="eyebrow">Listem</div>
          <h1>Kaydettiklerin</h1>
        </div>
      </div>
      {items.length === 0 && channels.length === 0 && (
        <p className="muted">Listen boş. Film ve dizilerdeki “Listem” butonuyla, kanallarda yıldızla ekleyebilirsin.</p>
      )}
      {items.length > 0 && (
        <div className="poster-grid">
          {items.map((it) => (
            <PosterCard
              key={`${it.kind}${it.id}`}
              item={it}
              onOpen={() => go(it.kind === 'movie' ? { name: 'movie', id: it.id } : { name: 'show', id: it.id })}
            />
          ))}
        </div>
      )}
      {channels.length > 0 && (
        <>
          <h2 className="section-title">Favori Kanallar</h2>
          <div className="live-grid">
            {channels.map((c) => (
              <button
                key={c.id}
                className="live-chip"
                onClick={() => play({ url: liveUrl(account, c, settings.liveFormat), title: c.name, subtitle: 'Canlı', live: true })}
              >
                <ChannelLogo ch={c} size={48} />
                <span className="live-chip-text">{c.name}</span>
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
