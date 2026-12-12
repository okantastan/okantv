import { useEffect, useRef, useState } from 'react';
import { proxied } from '../lib/native';

type Mode = 'hls' | 'mpegts' | 'native';

interface Props {
  url: string;
  live: boolean;
  /** Canlı yayında önce hangi format denensin */
  liveFormat: 'm3u8' | 'ts';
  startAt?: number;
  autoPlay?: boolean;
  onTime?: (position: number, duration: number) => void;
  onEnded?: () => void;
  onFail?: (message: string) => void;
  onNoAudio?: () => void;
  className?: string;
}

function extOf(url: string) {
  const m = url.split('?')[0].match(/\.(\w{2,4})$/);
  return m ? m[1].toLowerCase() : '';
}

/** Denenecek oynatma yolları sırası */
function attemptsFor(url: string, live: boolean, liveFormat: 'm3u8' | 'ts'): { mode: Mode; url: string }[] {
  const ext = extOf(url);
  if (live) {
    const asM3u8 = ext === 'ts' ? url.replace(/\.ts(\?|$)/, '.m3u8$1') : url;
    const asTs = ext === 'm3u8' ? url.replace(/\.m3u8(\?|$)/, '.ts$1') : url;
    if (ext !== 'm3u8' && ext !== 'ts') {
      // M3U listesinden gelen uzantısız link: önce HLS, sonra MPEG-TS dene
      return [
        { mode: 'hls', url },
        { mode: 'mpegts', url },
      ];
    }
    const hls = { mode: 'hls' as Mode, url: asM3u8 };
    const ts = { mode: 'mpegts' as Mode, url: asTs };
    return liveFormat === 'ts' ? [ts, hls] : [hls, ts];
  }
  if (ext === 'm3u8') return [{ mode: 'hls', url }];
  return [{ mode: 'native', url }];
}

export default function VideoSurface({
  url,
  live,
  liveFormat,
  startAt,
  autoPlay = true,
  onTime,
  onEnded,
  onFail,
  onNoAudio,
  className,
}: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [status, setStatus] = useState<'loading' | 'playing' | 'failed'>('loading');
  const cbs = useRef({ onTime, onEnded, onFail, onNoAudio });
  cbs.current = { onTime, onEnded, onFail, onNoAudio };

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    let disposed = false;
    let cleanup: (() => void) | null = null;
    let audioTimer: number | undefined;
    const attempts = attemptsFor(url, live, liveFormat);
    let attemptIndex = 0;
    setStatus('loading');

    const fail = (msg: string) => {
      if (disposed) return;
      cleanup?.();
      cleanup = null;
      attemptIndex++;
      if (attemptIndex < attempts.length) {
        start();
      } else {
        setStatus('failed');
        cbs.current.onFail?.(msg);
      }
    };

    const start = async () => {
      const a = attempts[attemptIndex];
      try {
        if (a.mode === 'native') {
          video.src = a.url;
          const onErr = () => {
            const code = video.error?.code;
            fail(
              code === 4
                ? 'Bu dosyanın görüntü/ses formatı uygulama içinde desteklenmiyor.'
                : 'Video açılamadı (bağlantı ya da format sorunu).',
            );
          };
          video.addEventListener('error', onErr, { once: true });
          cleanup = () => {
            video.removeEventListener('error', onErr);
            video.removeAttribute('src');
            video.load();
          };
        } else if (a.mode === 'hls') {
          const { default: Hls } = await import('hls.js');
          if (disposed) return;
          const src = await proxied(a.url);
          if (!Hls.isSupported()) {
            video.src = src;
            cleanup = () => video.removeAttribute('src');
            return;
          }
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
          hls.loadSource(src);
          hls.attachMedia(video);
          cleanup = () => hls.destroy();
        } else {
          const { default: mpegts } = await import('mpegts.js');
          if (disposed) return;
          const src = await proxied(a.url);
          if (!mpegts.isSupported()) return fail('Bu sistem MPEG-TS oynatmayı desteklemiyor.');
          const p = mpegts.createPlayer(
            { type: 'mpegts', isLive: true, url: src },
            { enableWorker: true, liveBufferLatencyChasing: true, lazyLoad: false, autoCleanupSourceBuffer: true },
          );
          p.on(mpegts.Events.ERROR, () => fail('Yayın açılamadı (MPEG-TS).'));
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
      if (startAt && startAt > 5 && isFinite(video.duration) && startAt < video.duration - 15) {
        video.currentTime = startAt;
      }
    };
    const onPlaying = () => {
      setStatus('playing');
      window.clearTimeout(audioTimer);
      audioTimer = window.setTimeout(() => {
        const decoded = (video as HTMLVideoElement & { webkitAudioDecodedByteCount?: number }).webkitAudioDecodedByteCount;
        if (!video.paused && !video.muted && decoded === 0) cbs.current.onNoAudio?.();
      }, 7000);
    };
    let lastReport = 0;
    const onTimeUpdate = () => {
      const now = Date.now();
      if (now - lastReport > 5000) {
        lastReport = now;
        cbs.current.onTime?.(video.currentTime, video.duration);
      }
    };
    const onEnd = () => cbs.current.onEnded?.();

    video.addEventListener('loadedmetadata', onMeta);
    video.addEventListener('playing', onPlaying);
    video.addEventListener('timeupdate', onTimeUpdate);
    video.addEventListener('ended', onEnd);
    start();

    return () => {
      disposed = true;
      window.clearTimeout(audioTimer);
      if (!live && video.currentTime > 0) cbs.current.onTime?.(video.currentTime, video.duration);
      video.removeEventListener('loadedmetadata', onMeta);
      video.removeEventListener('playing', onPlaying);
      video.removeEventListener('timeupdate', onTimeUpdate);
      video.removeEventListener('ended', onEnd);
      cleanup?.();
    };
    // startAt sadece ilk açılışta kullanılır
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url, live, liveFormat, autoPlay]);

  return (
    <div className={`video-surface ${className ?? ''}`}>
      <video ref={videoRef} controls playsInline />
      {status === 'loading' && <div className="video-spinner" aria-label="Yükleniyor" />}
    </div>
  );
}
