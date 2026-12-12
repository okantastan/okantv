import { useRef, type ReactNode } from 'react';
import { IconBack, IconChevron } from './Icons';

/** Netflix tarzı yatay kayan satır. */
export default function Row({
  title,
  action,
  onAction,
  children,
}: {
  title: string;
  action?: string;
  onAction?: () => void;
  children: ReactNode;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const scroll = (dir: number) => {
    const el = scroller.current;
    if (el) el.scrollBy({ left: dir * el.clientWidth * 0.85, behavior: 'smooth' });
  };
  return (
    <section className="row-section">
      <div className="row-head">
        <h2>{title}</h2>
        {action && (
          <button className="link-btn" onClick={onAction}>
            {action}
          </button>
        )}
      </div>
      <div className="row-wrap">
        <button className="row-arrow left" aria-label="Sola kaydır" onClick={() => scroll(-1)}>
          <IconBack size={22} />
        </button>
        <div className="row-scroll" ref={scroller}>
          {children}
        </div>
        <button className="row-arrow right" aria-label="Sağa kaydır" onClick={() => scroll(1)}>
          <IconChevron size={22} />
        </button>
      </div>
    </section>
  );
}
