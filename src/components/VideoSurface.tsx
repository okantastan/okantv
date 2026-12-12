import { useCallback, useEffect, useRef, useState } from 'react';
import { probeStream, transcodeUrl, type ProbeResult } from '../lib/native';

type Mode = 'hls' | 'mpegts' | 'native' | 'ffmpeg';
interface Attempt {
  mode: Mode;
  url: string;
}

interface Props {
  url: string;
  live: boolean;
  /** Canlı yayında doğrudan oynatırken önce hangi format denensin */
  liveFormat: 'm3u8' | 'ts';
  /** Tercih edilen ses dili (tur, eng...) */
  audioLang?: string;
  startAt?: number;
  autoPlay?: boolean;
  /** Klavye kısayolları (boşluk, oklar, F, M) */
  keyboard?: boolean;
  onTime?: (position: number, duration: number) => void;
  onEnded?: () => void;
  onFail?: (message: string) => void;
  className?: string;
}

const BROWSER_AUDIO = ['aac', 'mp3', 'opus', 'vorbis', 'flac'];
const BROWSER_VIDEO = ['h264', 'hevc', 'av1', 'vp9', 'vp8'];

function extOf(url: string) {
  const m = url.split('?')[0].match(/\.(\w{2,4})$/);
  return m ? m[1].toLowerCase() : '';
}

const LANG_NAMES: Record<string, string> = {
  tur: 'Türkçe', tr: 'Türkçe', eng: 'İngilizce', en: 'İngilizce', ger: 'Almanca', deu: 'Almanca', fre: 'Fransızca', fra: 'Fransızca',
  spa: 'İspanyolca', ita: 'İtalyanca', rus: 'Rusça', ara: 'Arapça', jpn: 'Japonca', kor: 'Korece', und: 'Bilinmiyor',
};

function trackLabel(t: ProbeResult['audio'][number], i: number) {
  const lang = LANG_NAMES[t.lang] ?? (t.lang ? t.lang.toUpperCase() : `Ses ${i + 1}`);
  return [lang, t.codec.toUpperCase(), t.channels].filter(Boolean).join(' · ');
}

function pickAudio(probe: ProbeResult | null, lang: string): number {
  if (!probe || probe.audio.length === 0) return 0;
  const want = lang === 'tur' ? ['tur', 'tr'] : [lang];
  const byLang = probe.audio.find((a) => want.includes(a.lang));
  if (byLang) return byLang.index;
  const def = probe.audio.find((a) => a.isDefault);
  return def ? def.index : 0;
}

/** Yayının tarayıcıda doğrudan mı, yoksa FFmpeg üzerinden mi oynatılacağına karar verir. */
function needsFfmpeg(p: ProbeResult, live: boolean, url: string): boolean {
  if (p.audio.length > 1) return true; // ses dili seçilebilsin
  const a = p.audio[0];
  if (a && !BROWSER_AUDIO.includes(a.codec)) return true; // AC3, E-AC3, MP2, DTS...
  if (p.video && !BROWSER_VIDEO.includes(p.video.codec)) return true; // MPEG-2 vb. (VLC gerekebilir)
  if (!live) {
    const f = p.format.toLowerCase();
    const ext = extOf(url);
    if (ext === 'm3u8') return false;
    if (!(f.includes('mp4') || f.includes('mov'))) return true; // MKV, AVI...
  }
  return false;
}

function directAttempts(url: string, live: boolean, liveFormat: 'm3u8' | 'ts'): Attempt[] {
  const ext = extOf(url);
  if (live) {
    const asM3u8 = ext === 'ts' ? url.replace(/\.ts(\?|$)/, '.m3u8$1') : url;
    const asTs = ext === 'm3u8' ? url.replace(/\.m3u8(\?|$)/, '.ts$1') : url;
    if (ext !== 'm3u8' && ext !== 'ts') return [{ mode: 'hls', url }, { mode: 'mpegts', url }];
    const hls: Attempt = { mode: 'hls', url: asM3u8 };
    const ts: Attempt = { mode: 'mpegts', url: asTs };
    return liveFormat === 'ts' ? [ts, hls] : [hls, ts];
  }
  if (ext === 'm3u8') return [{ mode: 'hls', url }];
  return [{ mode: 'native', url }];
}

const fmt = (s: number) => {
  if (!isFinite(s) || s < 0) s = 0;
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = Math.floor(s % 60);
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}` : `${m}:${String(sec).padStart(2, '0')}`;
};

function loadVolume() {
  const v = Number(localStorage.getItem('okantv.volume'));
  return isFinite(v) && v >= 0 && v <= 1 && localStorage.getItem('okantv.volume') !== null ? v : 1;
}

export default function VideoSurface({
  url,
  live,
  liveFormat,
  audioLang = 'tur',
  startAt,
  autoPlay = true,
  keyboard,
  onTime,
  onEnded,
  onFail,
  className,
}: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const cbs = useRef({ onTime, onEnded, onFail });
  cbs.current = { onTime, onEnded, onFail };

  const [probe, setProbe] = useState<ProbeResult | null>(null);
  const [plan, setPlan] = useState<{ attempts: Attempt[]; index: number } | null>(null);
  const [audioIndex, setAudioIndex] = useState(0);
  const [offset, setOffset] = useState(0); // FFmpeg modunda başlangıç saniyesi
  const [status, setStatus] = useState<'loading' | 'playing' | 'failed'>('loading');
  const [buffering, setBuffering] = useState(true);
  const [paused, setPaused] = useState(!autoPlay);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(loadVolume);
  const [muted, setMuted] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [chrome, setChrome] = useState(true);
  const [menu, setMenu] = useState(false);
  const [seekPreview, setSeekPreview] = useState<number | null>(null);
  const hideTimer = useRef<number | undefined>(undefined);
  const resumeAt = useRef<number | undefined>(startAt);
  const endedFired = useRef(false);
  // FFmpeg akışında oynatmanın gerçekten başladığı an (önceki anahtar kareden dolayı 0 olmayabilir)
  const ffBase = useRef<number | null>(null);

  const mode = plan ? plan.attempts[plan.index]?.mode : undefined;
  const isFfmpeg = mode === 'ffmpeg';

  /* -------- 1) Analiz ve oynatma planı -------- */
  useEffect(() => {
    let off = false;
    setProbe(null);
    setPlan(null);
    setStatus('loading');
    setBuffering(true);
    setTime(0);
    setDuration(0);
    resumeAt.current = startAt;
    (async () => {
      const p = await probeStream(url, live);
      if (off) return;
      const direct = directAttempts(url, live, liveFormat);
      const ffmpeg: Attempt = { mode: 'ffmpeg', url };
      if (!p) {
        // Tarayıcı sürümü: sadece doğrudan oynatma
        setPlan({ attempts: direct, index: 0 });
        return;
      }
      if (p.error) {
        setPlan({ attempts: [...direct, ffmpeg], index: 0 });
        return;
      }
      setProbe(p);
      const a = pickAudio(p, audioLang);
      setAudioIndex(a);
      if (p.duration) setDuration(p.duration);
      if (needsFfmpeg(p, live, url)) {
        const start = !live && startAt && startAt > 5 && (!p.duration || startAt < p.duration - 15) ? Math.floor(startAt) : 0;
        setOffset(start);
        resumeAt.current = undefined;
        setPlan({ attempts: [ffmpeg, ...direct], index: 0 });
      } else {
        setOffset(0);
        setPlan({ attempts: [...direct, ffmpeg], index: 0 });
      }
    })();
    return () => {
      off = true;
    };
    // startAt sadece ilk açılışta kullanılır
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url, live, liveFormat]);

  const nextAttempt = useCallback((msg: string) => {
    setPlan((p) => {
      if (!p) return p;
      if (p.index + 1 < p.attempts.length) return { ...p, index: p.index + 1 };
      setStatus('failed');
      cbs.current.onFail?.(msg);
      return p;
    });
  }, []);

  /* -------- 2) Seçilen yolla oynatma -------- */
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !plan) return;
    const attempt = plan.attempts[plan.index];
    if (!attempt) return;
    let disposed = false;
    let cleanup: (() => void) | null = null;
    let audioTimer: number | undefined;
    setBuffering(true);
    endedFired.current = false;
    ffBase.current = null;

    const fail = (msg: string) => {
      if (disposed) return;
      disposed = true;
      cleanup?.();
      cleanup = null;
      nextAttempt(msg);
    };

    const start = async () => {
      try {
        if (attempt.mode === 'native') {
          video.src = attempt.url;
          const onErr = () =>
            fail(video.error?.code === 4 ? 'Bu dosyanın formatı uygulama içinde desteklenmiyor.' : 'Video açılamadı (bağlantı ya da format sorunu).');
          video.addEventListener('error', onErr, { once: true });
          cleanup = () => {
            video.removeEventListener('error', onErr);
            video.removeAttribute('src');
            video.load();
          };
        } else if (attempt.mode === 'hls') {
          const { default: Hls } = await import('hls.js');
          if (disposed) return;
          if (!Hls.isSupported()) return fail('HLS desteklenmiyor.');
          const hls = new Hls({ enableWorker: true, maxBufferLength: 30, backBufferLength: 30 });
          let recovered = false;
          hls.on(Hls.Events.ERROR, (_e, data) => {
            if (!data.fatal) return;
            if (data.type === Hls.ErrorTypes.MEDIA_ERROR && !recovered) {
              recovered = true;
              hls.recoverMediaError();
              return;
            }
            fail('Yayın açılamadı (HLS).');
          });
          hls.loadSource(attempt.url);
          hls.attachMedia(video);
          cleanup = () => hls.destroy();
        } else {
          // mpegts: doğrudan TS yayını ya da FFmpeg'in ses çevrilmiş akışı
          const { default: mpegts } = await import('mpegts.js');
          if (disposed) return;
          if (!mpegts.isSupported()) return fail('MPEG-TS desteklenmiyor.');
          mpegts.LoggingControl.enableAll = false;
          const src = attempt.mode === 'ffmpeg' ? await transcodeUrl(attempt.url, { audio: audioIndex, start: offset, live }) : attempt.url;
          if (disposed) return;
          const p = mpegts.createPlayer(
            { type: 'mpegts', isLive: true, url: src },
            {
              enableWorker: true,
              lazyLoad: false,
              autoCleanupSourceBuffer: true,
              liveBufferLatencyChasing: live,
              enableStashBuffer: !live,
              stashInitialSize: live ? undefined : 1024 * 1024,
            },
          );
          p.on(mpegts.Events.ERROR, () => fail(attempt.mode === 'ffmpeg' ? 'Yayın dönüştürülemedi.' : 'Yayın açılamadı (MPEG-TS).'));
          p.attachMediaElement(video);
          p.load();
          cleanup = () => {
            try {
              p.pause();
              p.unload();
              p.detachMediaElement();
              p.destroy();
            } catch {
              /* yok say */
            }
          };
        }
        if (autoPlay) video.play().catch(() => undefined);
      } catch (e) {
        fail(e instanceof Error ? e.message : String(e));
      }
    };

    const onMeta = () => {
      const at = resumeAt.current;
      if (attempt.mode !== 'ffmpeg' && at && at > 5 && isFinite(video.duration) && at < video.duration - 15) video.currentTime = at;
      resumeAt.current = undefined;
    };
    const onPlaying = () => {
      if (attempt.mode === 'ffmpeg' && ffBase.current === null) ffBase.current = video.currentTime;
      setStatus('playing');
      setBuffering(false);
      // Doğrudan oynatmada ses çözülemiyorsa otomatik olarak FFmpeg'e geç
      window.clearTimeout(audioTimer);
      if (attempt.mode !== 'ffmpeg') {
        audioTimer = window.setTimeout(() => {
          const decoded = (video as HTMLVideoElement & { webkitAudioDecodedByteCount?: number }).webkitAudioDecodedByteCount;
          if (!disposed && !video.paused && decoded === 0) fail('Ses çözülemedi');
        }, 5000);
      }
    };
    const onWaiting = () => setBuffering(true);
    const onEnd = () => {
      if (endedFired.current) return;
      endedFired.current = true;
      cbs.current.onEnded?.();
    };

    video.addEventListener('loadedmetadata', onMeta);
    video.addEventListener('playing', onPlaying);
    video.addEventListener('waiting', onWaiting);
    video.addEventListener('ended', onEnd);
    start();

    return () => {
      disposed = true;
      window.clearTimeout(audioTimer);
      video.removeEventListener('loadedmetadata', onMeta);
      video.removeEventListener('playing', onPlaying);
      video.removeEventListener('waiting', onWaiting);
      video.removeEventListener('ended', onEnd);
      cleanup?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plan, audioIndex, offset]);

  /* -------- 3) Zaman, ses, tam ekran -------- */
  const position = useCallback(() => {
    const v = videoRef.current;
    if (!v) return 0;
    if (!isFfmpeg) return v.currentTime;
    return ffBase.current === null ? offset : offset + Math.max(0, v.currentTime - ffBase.current);
  }, [isFfmpeg, offset]);

  const totalDuration = useCallback(() => {
    const v = videoRef.current;
    if (probe?.duration) return probe.duration;
    return v && isFinite(v.duration) ? v.duration : 0;
  }, [probe]);

  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    let lastReport = 0;
    const onTimeUpdate = () => {
      const pos = position();
      const dur = totalDuration();
      setTime(pos);
      if (dur) setDuration(dur);
      const now = Date.now();
      if (!live && now - lastReport > 5000) {
        lastReport = now;
        cbs.current.onTime?.(pos, dur);
      }
      // FFmpeg akışında "ended" gelmeyebilir; sona yaklaşınca biz bitiririz
      if (isFfmpeg && dur && pos >= dur - 1.5 && !endedFired.current) {
        endedFired.current = true;
        cbs.current.onEnded?.();
      }
    };
    const onPlay = () => setPaused(false);
    const onPause = () => setPaused(true);
    v.addEventListener('timeupdate', onTimeUpdate);
    v.addEventListener('play', onPlay);
    v.addEventListener('pause', onPause);
    return () => {
      if (!live && v.currentTime > 0) cbs.current.onTime?.(position(), totalDuration());
      v.removeEventListener('timeupdate', onTimeUpdate);
      v.removeEventListener('play', onPlay);
      v.removeEventListener('pause', onPause);
    };
  }, [position, totalDuration, live, isFfmpeg]);

  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    v.volume = volume;
    v.muted = muted;
    localStorage.setItem('okantv.volume', String(volume));
  }, [volume, muted]);

  useEffect(() => {
    const onFs = () => setFullscreen(document.fullscreenElement === wrapRef.current);
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  const togglePlay = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) v.play().catch(() => undefined);
    else v.pause();
  }, []);

  const toggleFullscreen = useCallback(() => {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => undefined);
    else wrapRef.current?.requestFullscreen().catch(() => undefined);
  }, []);

  const seekTo = useCallback(
    (t: number) => {
      const v = videoRef.current;
      const dur = totalDuration();
      if (!v || live) return;
      const target = Math.max(0, dur ? Math.min(t, dur - 2) : t);
      if (isFfmpeg) {
        setBuffering(true);
        setTime(Math.floor(target));
        setOffset(Math.floor(target));
      } else {
        v.currentTime = target;
      }
    },
    [isFfmpeg, live, totalDuration],
  );

  const wake = useCallback(() => {
    setChrome(true);
    window.clearTimeout(hideTimer.current);
    hideTimer.current = window.setTimeout(() => {
      if (!videoRef.current?.paused) {
        setChrome(false);
        setMenu(false);
      }
    }, 3000);
  }, []);

  useEffect(() => {
    if (!keyboard) return;
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      const k = e.key.toLowerCase();
      if (k === ' ' || k === 'k') {
        e.preventDefault();
        togglePlay();
      } else if (k === 'arrowright') seekTo(position() + 10);
      else if (k === 'arrowleft') seekTo(position() - 10);
      else if (k === 'arrowup') setVolume((x) => Math.min(1, x + 0.1));
      else if (k === 'arrowdown') setVolume((x) => Math.max(0, x - 0.1));
      else if (k === 'f') toggleFullscreen();
      else if (k === 'm') setMuted((x) => !x);
      else return;
      wake();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [keyboard, togglePlay, seekTo, position, toggleFullscreen, wake]);

  const tracks = probe?.audio ?? [];
  const showSpinner = status !== 'failed' && (status === 'loading' || buffering);
  const shownTime = seekPreview ?? time;
  const canSeek = !live && duration > 0;

  return (
    <div
      ref={wrapRef}
      className={`video-surface ${chrome || paused ? 'chrome' : 'hide-cursor'} ${className ?? ''}`}
      onMouseMove={wake}
      onMouseLeave={() => !paused && setChrome(false)}
    >
      <video ref={videoRef} playsInline onClick={togglePlay} onDoubleClick={toggleFullscreen} />
      {showSpinner && <div className="video-spinner" aria-label="Yükleniyor" />}

      <div className={`vc ${chrome || paused ? 'show' : ''}`} onClick={(e) => e.stopPropagation()}>
        {canSeek && (
          <div className="vc-seek">
            <input
              type="range"
              min={0}
              max={duration}
              step={1}
              value={Math.min(shownTime, duration)}
              aria-label="Konum"
              onChange={(e) => setSeekPreview(Number(e.target.value))}
              onMouseUp={(e) => {
                seekTo(Number((e.target as HTMLInputElement).value));
                setSeekPreview(null);
              }}
              onKeyUp={(e) => {
                seekTo(Number((e.target as HTMLInputElement).value));
                setSeekPreview(null);
              }}
              style={{ ['--p' as string]: `${(Math.min(shownTime, duration) / duration) * 100}%` }}
            />
          </div>
        )}
        <div className="vc-row">
          <button className="vc-btn" onClick={togglePlay} aria-label={paused ? 'Oynat' : 'Duraklat'}>
            {paused ? (
              <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <path d="M7 4.5v15l13-7.5z" />
              </svg>
            ) : (
              <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <rect x="6" y="4" width="4" height="16" rx="1" />
                <rect x="14" y="4" width="4" height="16" rx="1" />
              </svg>
            )}
          </button>
          {canSeek && (
            <>
              <button className="vc-btn" onClick={() => seekTo(position() - 10)} aria-label="10 saniye geri">
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                  <path d="M4 12a8 8 0 1 0 2.3-5.7M4 4v5h5" />
                  <text x="12" y="15.5" fontSize="7" textAnchor="middle" fill="currentColor" stroke="none">10</text>
                </svg>
              </button>
              <button className="vc-btn" onClick={() => seekTo(position() + 10)} aria-label="10 saniye ileri">
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                  <path d="M20 12a8 8 0 1 1-2.3-5.7M20 4v5h-5" />
                  <text x="12" y="15.5" fontSize="7" textAnchor="middle" fill="currentColor" stroke="none">10</text>
                </svg>
              </button>
            </>
          )}
          <div className="vc-volume">
            <button className="vc-btn" onClick={() => setMuted((m) => !m)} aria-label={muted ? 'Sesi aç' : 'Sesi kapat'}>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M4 9h4l5-4v14l-5-4H4z" />
                {muted || volume === 0 ? <path d="M17 9l4 6M21 9l-4 6" /> : <path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12" />}
              </svg>
            </button>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={muted ? 0 : volume}
              aria-label="Ses düzeyi"
              onChange={(e) => {
                setVolume(Number(e.target.value));
                setMuted(false);
              }}
              style={{ ['--p' as string]: `${(muted ? 0 : volume) * 100}%` }}
            />
          </div>
          {live ? (
            <span className="vc-live">CANLI</span>
          ) : (
            <span className="vc-time">
              {fmt(shownTime)} {duration > 0 && <span className="muted">/ {fmt(duration)}</span>}
            </span>
          )}
          <span className="grow" />
          {tracks.length > 1 && (
            <div className="vc-menu-wrap">
              <button className="vc-btn vc-text" onClick={() => setMenu((m) => !m)} aria-haspopup="menu" aria-expanded={menu}>
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                  <path d="M4 10v4M8 7v10M12 4v16M16 8v8M20 11v2" />
                </svg>
                {LANG_NAMES[tracks[audioIndex]?.lang] ?? `Ses ${audioIndex + 1}`}
              </button>
              {menu && (
                <div className="vc-menu" role="menu">
                  <div className="vc-menu-title">Ses dili</div>
                  {tracks.map((t, i) => (
                    <button
                      key={i}
                      role="menuitemradio"
                      aria-checked={i === audioIndex}
                      className={i === audioIndex ? 'active' : ''}
                      onClick={() => {
                        setMenu(false);
                        if (i === audioIndex) return;
                        // Ses değişince FFmpeg aynı noktadan yeniden başlar
                        if (!isFfmpeg && plan) {
                          const ff = plan.attempts.findIndex((a) => a.mode === 'ffmpeg');
                          if (ff >= 0) setPlan({ ...plan, index: ff });
                        }
                        if (!live) setOffset(Math.floor(position()));
                        setAudioIndex(i);
                      }}
                    >
                      {trackLabel(t, i)}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
          <button className="vc-btn" onClick={toggleFullscreen} aria-label={fullscreen ? 'Tam ekrandan çık' : 'Tam ekran'}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              {fullscreen ? <path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" /> : <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />}
            </svg>
          </button>
        </div>
      </div>
    </div>
  );
}
