import { useEffect, useRef, useState } from 'react';
import { useApp, type PlayRequest } from '../app/AppContext';
import { openExternal } from '../lib/native';
import { IconBack, IconExternal, IconNext } from './Icons';
import VideoSurface from './VideoSurface';

/** Tam ekran oynatıcı (film, dizi bölümü ve canlı kanal için). */
export default function PlayerOverlay({ req }: { req: PlayRequest }) {
  const { closePlayer, play, settings, saveProgressEntry } = useApp();
  const [problem, setProblem] = useState<string | null>(null);
  const [chrome, setChrome] = useState(true);
  const hideTimer = useRef<number | undefined>(undefined);

  useEffect(() => {
    setProblem(null);
  }, [req.url]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !document.fullscreenElement) closePlayer();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [closePlayer]);

  const wake = () => {
    setChrome(true);
    window.clearTimeout(hideTimer.current);
    hideTimer.current = window.setTimeout(() => setChrome(false), 3000);
  };

  const external = async () => {
    try {
      await openExternal(req.url, settings.externalPlayer);
    } catch (e) {
      setProblem(e instanceof Error ? e.message : String(e));
    }
  };

  const next = req.next?.() ?? null;

  return (
    <div className="player-overlay" onMouseMove={wake}>
      <div className={`player-top ${chrome || problem ? 'show' : ''}`}>
        <button className="icon-btn" onClick={closePlayer} aria-label="Kapat">
          <IconBack size={22} />
        </button>
        <div className="player-title">
          <div>{req.title}</div>
          {req.subtitle && <span>{req.subtitle}</span>}
        </div>
        {next && (
          <button className="btn btn-ghost" onClick={() => play(next)}>
            <IconNext /> Sonraki bölüm
          </button>
        )}
        <button className="btn btn-ghost" onClick={external}>
          <IconExternal /> VLC'de aç
        </button>
      </div>

      <VideoSurface
        className="player-video"
        url={req.url}
        live={req.live}
        liveFormat={settings.liveFormat}
        audioLang={settings.audioLang}
        startAt={req.startAt}
        keyboard
        onTime={(position, duration) => {
          if (req.progress && isFinite(duration) && duration > 60) {
            saveProgressEntry({ ...req.progress, position, duration, updated: Date.now() });
          }
        }}
        onEnded={() => {
          if (next) play(next);
        }}
        onFail={(m) => setProblem(m)}
      />

      {problem && (
        <div className="player-problem">
          <h3>Bu yayın uygulama içinde açılamadı</h3>
          <p>{problem}</p>
          <p className="muted">Yayın sunucuya bağlanamamış ya da desteklenmeyen bir görüntü formatında olabilir. VLC ile deneyebilirsin.</p>
          <div className="row-actions">
            <button className="btn btn-primary" onClick={external}>
              <IconExternal /> VLC'de aç
            </button>
            <button className="btn btn-ghost" onClick={closePlayer}>
              Kapat
            </button>
          </div>
        </div>
      )}

    </div>
  );
}
