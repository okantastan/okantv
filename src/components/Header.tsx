import { useEffect, useState } from 'react';
import { useApp, type Route } from '../app/AppContext';
import { IconBack, IconRefresh, IconSearch, IconSettings } from './Icons';

const TABS: { label: string; route: Route; match: Route['name'][] }[] = [
  { label: 'Ana Sayfa', route: { name: 'home' }, match: ['home'] },
  { label: 'Filmler', route: { name: 'movies' }, match: ['movies', 'movie'] },
  { label: 'Diziler', route: { name: 'series' }, match: ['series', 'show'] },
  { label: 'Canlı TV', route: { name: 'live' }, match: ['live'] },
  { label: 'Listem', route: { name: 'list' }, match: ['list'] },
];

export default function Header() {
  const { route, go, back, canGoBack, refresh, loading } = useApp();
  const [q, setQ] = useState(route.name === 'search' ? route.q : '');

  useEffect(() => {
    if (route.name !== 'search') setQ('');
  }, [route.name]);

  const onSearch = (value: string) => {
    setQ(value);
    if (value.trim().length >= 2) go({ name: 'search', q: value });
    else if (route.name === 'search' && !value.trim()) back();
  };

  return (
    <header className="app-header">
      {canGoBack && (
        <button className="icon-btn" aria-label="Geri" onClick={back}>
          <IconBack size={20} />
        </button>
      )}
      <button className="logo" onClick={() => go({ name: 'home' })} aria-label="Ana sayfa">
        okan<span>tv</span>
      </button>
      <nav className="tabs">
        {TABS.map((t) => (
          <button
            key={t.label}
            className={`tab ${t.match.includes(route.name) ? 'active' : ''}`}
            onClick={() => go(t.route)}
          >
            {t.label}
          </button>
        ))}
      </nav>
      <div className="header-right">
        <label className="search">
          <IconSearch />
          <span className="sr-only">Ara</span>
          <input
            type="search"
            placeholder="Film, dizi, kanal ara"
            value={q}
            onChange={(e) => onSearch(e.target.value)}
          />
        </label>
        <button className="icon-btn" aria-label="Listeyi yenile" onClick={refresh} disabled={!!loading} title="Listeyi yenile">
          <IconRefresh />
        </button>
        <button className="icon-btn" aria-label="Ayarlar" onClick={() => go({ name: 'settings' })}>
          <IconSettings />
        </button>
      </div>
    </header>
  );
}
