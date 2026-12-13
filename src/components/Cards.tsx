import { memo, useEffect, useRef, useState, type ReactNode } from 'react';
import { useApp, type CategoryTile } from '../app/AppContext';
import { colorFor, shortName } from '../lib/clean';
import type { Platform } from '../lib/catalog';
import type { Channel, Movie, Series } from '../lib/types';
import { IconPlay } from './Icons';

/** Görsel yüklenemezse isimden renkli bir kutu gösterir. */
export function Artwork({ src, title, className, children }: { src: string; title: string; className?: string; children?: ReactNode }) {
  const [broken, setBroken] = useState(!src);
  useEffect(() => setBroken(!src), [src]);
  return (
    <div className={`art ${className ?? ''}`} style={{ background: colorFor(title) }}>
      {!broken && <img src={src} alt="" loading="lazy" decoding="async" onError={() => setBroken(true)} />}
      {broken && <div className="art-fallback">{title}</div>}
      {children}
    </div>
  );
}

export const PosterCard = memo(function PosterCard({
  item,
  onOpen,
  badge,
}: {
  item: Movie | Series;
  onOpen: () => void;
  badge?: string;
}) {
  const { index } = useApp();
  const platform = index?.platformFor(item) ?? null;
  const meta = [item.year, item.rating ? `★ ${item.rating.toFixed(1)}` : '', item.kind === 'series' ? 'Dizi' : '']
    .filter(Boolean)
    .join(' · ');
  return (
    <button className="poster-card" onClick={onOpen} title={item.name}>
      <Artwork src={item.poster} title={item.name} className="poster">
        {badge && <span className="badge">{badge}</span>}
        {platform && <PlatformBadge platform={platform} corner />}
      </Artwork>
      <div className="card-title">{item.name}</div>
      <div className="card-meta">{meta || ' '}</div>
    </button>
  );
});

/** Platform adı rozeti (resmi logolar kullanılmıyor, sadece isim). */
export function PlatformBadge({ platform, corner }: { platform: Platform; corner?: boolean }) {
  return (
    <span className={`platform-badge ${corner ? 'corner' : ''}`} style={{ background: platform.color }}>
      {platform.label}
    </span>
  );
}

const TILE_COLORS: Record<string, string> = {
  day: '#2D3F66',
  new: '#5A4420',
  platform: '#4B1D3F',
  local: '#5C2A2A',
  foreign: '#1F4D45',
  kids: '#3B2F5C',
  other: '#2A2D35',
};

function TileIcon({ kind }: { kind: string }) {
  const common = { width: 30, height: 30, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true };
  switch (kind) {
    case 'platform':
      return (
        <svg {...common}>
          <rect x="3" y="5" width="18" height="12" rx="2" />
          <path d="M8 21h8M12 17v4M10.5 9v4l3.5-2z" />
        </svg>
      );
    case 'new':
      return (
        <svg {...common}>
          <path d="M12 3l1.8 4.6L18.5 9l-4.7 1.4L12 15l-1.8-4.6L5.5 9l4.7-1.4zM18 15l.8 2.2L21 18l-2.2.8L18 21l-.8-2.2L15 18l2.2-.8z" />
        </svg>
      );
    case 'kids':
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="9" />
          <path d="M8.5 14.5c1.8 2 5.2 2 7 0M9 9.5h.01M15 9.5h.01" />
        </svg>
      );
    case 'local':
      return (
        <svg {...common}>
          <path d="M5 21V4M5 4h11l-2 4 2 4H5" />
        </svg>
      );
    case 'foreign':
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="9" />
          <path d="M3 12h18M12 3c3 3.5 3 14.5 0 18M12 3c-3 3.5-3 14.5 0 18" />
        </svg>
      );
    default:
      return (
        <svg {...common}>
          <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
        </svg>
      );
  }
}

/** Ana sayfadaki simgeli kategori kutusu (Pazartesi Dizileri, Netflix, Yerli Filmler...). */
export function CategoryTileCard({ tile, onOpen }: { tile: CategoryTile; onOpen: () => void }) {
  const kind = tile.tile.kind;
  return (
    <button className="cat-tile" style={{ background: TILE_COLORS[kind] ?? TILE_COLORS.other }} onClick={onOpen} title={tile.cat.name}>
      <span className="cat-tile-icon">{kind === 'day' ? <span className="cat-tile-day">{tile.tile.short}</span> : <TileIcon kind={kind} />}</span>
      <span className="cat-tile-name">{tile.cat.name}</span>
      <span className="cat-tile-count">
        {tile.count} {tile.kind === 'series' ? 'dizi' : 'film'}
      </span>
    </button>
  );
}

export function WideCard({
  title,
  subtitle,
  image,
  progress,
  onOpen,
}: {
  title: string;
  subtitle: string;
  image: string;
  progress: number;
  onOpen: () => void;
}) {
  return (
    <button className="wide-card" onClick={onOpen} title={title}>
      <Artwork src={image} title={title} className="wide">
        <span className="wide-play">
          <IconPlay />
        </span>
        <span className="progress-track">
          <span className="progress-fill" style={{ width: `${Math.min(100, Math.max(2, progress * 100))}%` }} />
        </span>
      </Artwork>
      <div className="card-title">{title}</div>
      <div className="card-meta">{subtitle}</div>
    </button>
  );
}

export function ChannelLogo({ ch, size = 48 }: { ch: Channel; size?: number }) {
  const [broken, setBroken] = useState(!ch.logo);
  return (
    <span className="ch-logo" style={{ width: size, height: size, background: broken ? colorFor(ch.name) : '#1F2128' }}>
      {!broken ? <img src={ch.logo} alt="" loading="lazy" onError={() => setBroken(true)} /> : shortName(ch.name)}
    </span>
  );
}

/** Ekrana yaklaşınca içeriği çizer (uzun listelerde uygulamayı hafif tutar). */
export function LazyMount({ children, height }: { children: ReactNode; height: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || visible) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisible(true);
          io.disconnect();
        }
      },
      { rootMargin: '600px 0px' },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [visible]);
  return (
    <div ref={ref} style={visible ? undefined : { minHeight: height }}>
      {visible ? children : null}
    </div>
  );
}

/** Sayfa sonuna gelindikçe daha fazla öğe gösterir. */
export function useIncremental<T>(items: T[], step = 120) {
  const [count, setCount] = useState(step);
  const sentinel = useRef<HTMLDivElement>(null);
  useEffect(() => setCount(step), [items, step]);
  useEffect(() => {
    const el = sentinel.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) setCount((c) => Math.min(items.length, c + step));
      },
      { rootMargin: '800px 0px' },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [items.length, step]);
  return { visible: items.slice(0, count), sentinel, hasMore: count < items.length };
}
