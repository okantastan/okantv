import { memo, useEffect, useRef, useState, type ReactNode } from 'react';
import { colorFor, shortName } from '../lib/clean';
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
  const meta = [item.year, item.rating ? `★ ${item.rating.toFixed(1)}` : '', item.kind === 'series' ? 'Dizi' : '']
    .filter(Boolean)
    .join(' · ');
  return (
    <button className="poster-card" onClick={onOpen} title={item.name}>
      <Artwork src={item.poster} title={item.name} className="poster">
        {badge && <span className="badge">{badge}</span>}
      </Artwork>
      <div className="card-title">{item.name}</div>
      <div className="card-meta">{meta || ' '}</div>
    </button>
  );
});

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
