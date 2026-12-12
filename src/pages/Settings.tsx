import { useEffect, useState } from 'react';
import { useApp } from '../app/AppContext';
import type { AccountInfo, Kind } from '../lib/types';
import { accountInfo } from '../lib/xtream';

const KIND_LABEL: Record<Kind, string> = { live: 'Canlı TV', movie: 'Filmler', series: 'Diziler' };

export default function Settings() {
  const { account, library, settings, updateSettings, logout, refresh, loading } = useApp();
  const [info, setInfo] = useState<AccountInfo | null>(null);
  const [tab, setTab] = useState<Kind>('movie');
  const [player, setPlayer] = useState(settings.externalPlayer);
  const [tmdb, setTmdb] = useState(settings.tmdbKey);

  useEffect(() => {
    if (!account || account.type !== 'xtream') return;
    accountInfo(account).then(setInfo).catch(() => undefined);
  }, [account]);

  if (!account) return null;
  const hidden = new Set(settings.hiddenCategories);
  const toggleCat = (key: string) => {
    const n = new Set(hidden);
    if (n.has(key)) n.delete(key);
    else n.add(key);
    updateSettings({ hiddenCategories: Array.from(n) });
  };
  const cats = library?.[tab].cats ?? [];

  return (
    <div className="page padded settings">
      <div className="page-head">
        <div>
          <div className="eyebrow">Ayarlar</div>
          <h1>Hesap ve tercihler</h1>
        </div>
      </div>

      <div className="settings-grid">
        <section className="panel">
          <h2>Hesap</h2>
          <dl className="credits">
            <dt>Tür</dt>
            <dd>{account.type === 'xtream' ? 'Xtream Codes' : 'M3U listesi'}</dd>
            {account.type === 'xtream' ? (
              <>
                <dt>Sunucu</dt>
                <dd>{account.server}</dd>
                <dt>Kullanıcı</dt>
                <dd>{account.username}</dd>
              </>
            ) : (
              <>
                <dt>Liste</dt>
                <dd className="break">{account.m3uUrl.replace(/(password=)[^&]+/i, '$1••••')}</dd>
              </>
            )}
            {info?.status && (
              <>
                <dt>Durum</dt>
                <dd>{info.status}</dd>
              </>
            )}
            {info && (
              <>
                <dt>Bitiş tarihi</dt>
                <dd>{info.expDate ? new Date(info.expDate).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' }) : 'Süresiz'}</dd>
                <dt>Bağlantı</dt>
                <dd>
                  {info.activeConnections || 0} / {info.maxConnections || '?'}
                </dd>
              </>
            )}
            {library && (
              <>
                <dt>İçerik</dt>
                <dd>
                  {library.live.items.length} kanal · {library.movie.items.length} film · {library.series.items.length} dizi
                </dd>
                <dt>Son yenileme</dt>
                <dd>{new Date(library.loadedAt).toLocaleString('tr-TR')}</dd>
              </>
            )}
          </dl>
          <div className="row-actions">
            <button className="btn btn-primary" onClick={refresh} disabled={!!loading}>
              {loading ? 'Yenileniyor…' : 'Listeyi şimdi yenile'}
            </button>
            <button className="btn btn-outline" onClick={() => confirm('Çıkış yapılsın mı? Favoriler ve izleme geçmişi de silinir.') && logout()}>
              Çıkış yap
            </button>
          </div>
        </section>

        <section className="panel">
          <h2>Oynatma</h2>
          <div className="field">
            <span className="field-label">Canlı yayın formatı</span>
            <div className="segmented" role="group">
              <button className={settings.liveFormat === 'm3u8' ? 'active' : ''} onClick={() => updateSettings({ liveFormat: 'm3u8' })}>
                HLS (m3u8)
              </button>
              <button className={settings.liveFormat === 'ts' ? 'active' : ''} onClick={() => updateSettings({ liveFormat: 'ts' })}>
                MPEG-TS (ts)
              </button>
            </div>
            <span className="muted small">Biri açılmazsa uygulama diğerini otomatik dener.</span>
            {info?.formats && info.formats.length > 0 && <span className="muted small">Sağlayıcının desteklediği: {info.formats.join(', ')}</span>}
          </div>
          <label className="field">
            <span className="field-label">Tercih edilen ses dili</span>
            <select className="input" value={settings.audioLang} onChange={(e) => updateSettings({ audioLang: e.target.value })}>
              <option value="tur">Türkçe</option>
              <option value="eng">İngilizce</option>
              <option value="orig">Orijinal (varsayılan)</option>
            </select>
            <span className="muted small">Filmde birden fazla ses varsa bu dil seçili açılır. Oynatırken alt çubuktan değiştirebilirsin.</span>
          </label>
          <label className="field">
            <span className="field-label">TMDB API anahtarı (isteğe bağlı)</span>
            <input
              className="input"
              value={tmdb}
              placeholder="Platform logolarını göstermek için"
              onChange={(e) => setTmdb(e.target.value)}
              onBlur={() => updateSettings({ tmdbKey: tmdb.trim() })}
            />
            <span className="muted small">themoviedb.org'dan ücretsiz alınır. Girilirse detay sayfasında içeriğin Türkiye'de hangi platformda olduğu logolarıyla görünür.</span>
          </label>
          <label className="field">
            <span className="field-label">Harici oynatıcı yolu (boş bırakırsan VLC otomatik bulunur)</span>
            <input
              className="input"
              value={player}
              placeholder="C:\Program Files\VideoLAN\VLC\vlc.exe"
              onChange={(e) => setPlayer(e.target.value)}
              onBlur={() => updateSettings({ externalPlayer: player.trim() })}
            />
          </label>
          <label className="field">
            <span className="field-label">Liste kaç saatte bir otomatik yenilensin</span>
            <select className="input" value={settings.refreshHours} onChange={(e) => updateSettings({ refreshHours: Number(e.target.value) })}>
              {[6, 12, 24, 48, 168].map((h) => (
                <option key={h} value={h}>
                  {h < 168 ? `${h} saat` : '1 hafta'}
                </option>
              ))}
            </select>
          </label>
        </section>
      </div>

      <section className="panel">
        <h2>Kategorileri gizle</h2>
        <p className="muted small">İşaretini kaldırdığın kategoriler ana sayfada, sekmelerde ve “yeni eklenenler”de görünmez.</p>
        <div className="segmented" role="group">
          {(['movie', 'series', 'live'] as Kind[]).map((k) => (
            <button key={k} className={tab === k ? 'active' : ''} onClick={() => setTab(k)}>
              {KIND_LABEL[k]}
            </button>
          ))}
        </div>
        <div className="cat-toggle-grid">
          {cats.map((c) => {
            const key = `${tab}:${c.id}`;
            return (
              <label key={key} className="cat-toggle">
                <input type="checkbox" checked={!hidden.has(key)} onChange={() => toggleCat(key)} />
                <span>{c.name}</span>
                {c.raw !== c.name && <span className="muted small">{c.raw}</span>}
              </label>
            );
          })}
        </div>
      </section>
    </div>
  );
}
