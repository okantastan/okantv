import { useKeepAwake } from 'expo-keep-awake';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, BackHandler, StyleSheet, Text, View, useTVEventHandler } from 'react-native';
import Video, { SelectedTrackType, type OnLoadData, type VideoRef } from 'react-native-video';
import { useApp, type PlayRequest } from '../AppContext';
import { Btn, Focusable } from '../components/ui';
import { USER_AGENT, liveUrl } from '../shared';
import { C, PAD } from '../theme';

type Track = OnLoadData['audioTracks'][number];

const LANGS: Record<string, string> = {
  tr: 'Türkçe', tur: 'Türkçe', en: 'İngilizce', eng: 'İngilizce', de: 'Almanca', ger: 'Almanca', deu: 'Almanca', fr: 'Fransızca', fre: 'Fransızca',
  es: 'İspanyolca', spa: 'İspanyolca', it: 'İtalyanca', ru: 'Rusça', ar: 'Arapça', ja: 'Japonca', ko: 'Korece', und: 'Bilinmiyor',
};
const trackName = (t: Track, i: number) => LANGS[(t.language || '').toLowerCase()] ?? t.title ?? (t.language ? t.language.toUpperCase() : `Ses ${i + 1}`);

const fmt = (s: number) => {
  if (!isFinite(s) || s < 0) s = 0;
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = Math.floor(s % 60);
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}` : `${m}:${String(sec).padStart(2, '0')}`;
};

function pickTrack(tracks: Track[], lang: string): number {
  if (tracks.length === 0) return -1;
  const want = lang === 'tur' ? ['tr', 'tur'] : lang === 'eng' ? ['en', 'eng'] : [];
  const byLang = tracks.findIndex((t) => want.includes((t.language || '').toLowerCase()));
  if (byLang >= 0) return byLang;
  const sel = tracks.findIndex((t) => t.selected);
  return sel >= 0 ? sel : 0;
}

export default function Player({ req }: { req: PlayRequest }) {
  useKeepAwake();
  const { closePlayer, play, settings, saveProgressEntry, account } = useApp();
  const video = useRef<VideoRef>(null);

  // Canlı yayında kanal değiştirme
  const [chIndex, setChIndex] = useState(req.channelIndex ?? 0);
  const [format, setFormat] = useState<'m3u8' | 'ts'>(settings.liveFormat);
  const channel = req.live && req.channels ? req.channels[chIndex] : undefined;
  const url = channel && account ? liveUrl(account, channel, format) : req.url;
  const title = channel ? channel.name : req.title;

  const [paused, setPaused] = useState(false);
  const [buffering, setBuffering] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pos, setPos] = useState(0);
  const [dur, setDur] = useState(0);
  const [tracks, setTracks] = useState<Track[]>([]);
  const [trackIdx, setTrackIdx] = useState(-1);
  const [overlay, setOverlay] = useState(true);
  const [menu, setMenu] = useState(false);
  const [seekTarget, setSeekTarget] = useState<number | null>(null);
  const [retry, setRetry] = useState(0);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const lastSave = useRef(0);
  const ended = useRef(false);

  useEffect(() => {
    setBuffering(true);
    setError(null);
    setPos(0);
    setDur(0);
    setTracks([]);
    setTrackIdx(-1);
    ended.current = false;
  }, [url]);

  const showOverlay = useCallback(() => {
    setOverlay(true);
    if (hideTimer.current) clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => setOverlay(false), 4000);
  }, []);

  useEffect(() => {
    showOverlay();
    return () => hideTimer.current && clearTimeout(hideTimer.current);
  }, [showOverlay, url]);

  // Menü açıkken Geri tuşu menüyü kapatsın (son eklenen dinleyici önce çalışır)
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (menu) {
        setMenu(false);
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [menu]);

  // İleri/geri sarmayı biriktir: art arda basınca tek seferde atla
  const seekTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const seekBy = useCallback(
    (delta: number) => {
      if (req.live || !dur) return;
      setSeekTarget((cur) => {
        const base = cur ?? pos;
        const t = Math.max(0, Math.min(dur - 2, base + delta));
        if (seekTimer.current) clearTimeout(seekTimer.current);
        seekTimer.current = setTimeout(() => {
          video.current?.seek(t);
          setSeekTarget(null);
        }, 600);
        return t;
      });
      showOverlay();
    },
    [req.live, dur, pos, showOverlay],
  );

  const zap = useCallback(
    (d: number) => {
      if (!req.channels || req.channels.length === 0) return;
      setChIndex((i) => (i + d + req.channels!.length) % req.channels!.length);
      showOverlay();
    },
    [req.channels, showOverlay],
  );

  useTVEventHandler((evt) => {
    if (!evt || menu || error) return;
    const action = Number(evt.eventKeyAction);
    if (!isNaN(action) && action !== 0) return; // Android: 0 = basış, 1 = bırakış
    switch (evt.eventType) {
      case 'select':
      case 'playPause':
        if (!req.live) setPaused((p) => !p);
        showOverlay();
        break;
      case 'left':
        seekBy(-10);
        break;
      case 'right':
        seekBy(10);
        break;
      case 'rewind':
        seekBy(-30);
        break;
      case 'fastForward':
        seekBy(30);
        break;
      case 'up':
        if (req.live) zap(-1);
        else if (tracks.length > 1) setMenu(true);
        else showOverlay();
        break;
      case 'down':
        if (req.live) zap(1);
        else if (overlay) setOverlay(false);
        break;
    }
  });

  const onLoad = (d: OnLoadData) => {
    setDur(req.live ? 0 : d.duration);
    setBuffering(false);
    setTracks(d.audioTracks ?? []);
    setTrackIdx(pickTrack(d.audioTracks ?? [], settings.audioLang));
    const at = req.startAt;
    if (!req.live && at && at > 5 && d.duration && at < d.duration - 15) video.current?.seek(at);
  };

  const onEnd = () => {
    if (ended.current) return;
    ended.current = true;
    const next = req.next?.();
    if (next) play(next);
    else if (!req.live) closePlayer();
  };

  const shown = seekTarget ?? pos;
  const isHls = /\.m3u8(\?|$)/i.test(url);

  return (
    <View style={st.wrap}>
      <Video
        key={`${url}#${retry}`}
        ref={video}
        source={{
          uri: url,
          headers: { 'User-Agent': USER_AGENT },
          type: isHls ? 'm3u8' : undefined,
          bufferConfig: req.live ? { minBufferMs: 8000, maxBufferMs: 30000, bufferForPlaybackMs: 2000, bufferForPlaybackAfterRebufferMs: 4000 } : undefined,
        }}
        style={StyleSheet.absoluteFill}
        resizeMode="contain"
        paused={paused}
        focusable={false}
        selectedAudioTrack={trackIdx >= 0 ? { type: SelectedTrackType.INDEX, value: trackIdx } : undefined}
        progressUpdateInterval={1000}
        onLoad={onLoad}
        onBuffer={({ isBuffering }) => setBuffering(isBuffering)}
        onProgress={({ currentTime }) => {
          setPos(currentTime);
          const now = Date.now();
          if (!req.live && req.progress && dur > 60 && now - lastSave.current > 5000) {
            lastSave.current = now;
            saveProgressEntry({ ...req.progress, position: currentTime, duration: dur, updated: now });
          }
          if (!req.live && dur && currentTime >= dur - 1) onEnd();
        }}
        onEnd={onEnd}
        onError={(e) => {
          setBuffering(false);
          const msg = (e as { error?: { errorString?: string; localizedDescription?: string } }).error;
          setError(msg?.errorString || msg?.localizedDescription || 'Yayın açılamadı.');
        }}
      />

      {buffering && !error ? (
        <View style={st.center} pointerEvents="none">
          <ActivityIndicator size="large" color={C.accent} />
        </View>
      ) : null}

      {overlay || paused || seekTarget !== null ? (
        <>
          <View style={st.top} pointerEvents="none">
            <Text style={st.title} numberOfLines={1}>
              {title}
            </Text>
            {req.live ? (
              <Text style={st.sub}>{req.channels ? `CANLI · ${chIndex + 1}/${req.channels.length} · ↑↓ kanal değiştir` : 'CANLI'}</Text>
            ) : req.subtitle ? (
              <Text style={st.sub}>{req.subtitle}</Text>
            ) : null}
          </View>
          <View style={st.bottom} pointerEvents="none">
            {!req.live && dur > 0 ? (
              <>
                <View style={st.track}>
                  <View style={[st.fill, { width: `${Math.min(100, (shown / dur) * 100)}%` }]} />
                </View>
                <View style={st.row}>
                  <Text style={st.time}>
                    {paused ? '❚❚  ' : ''}
                    {fmt(shown)} / {fmt(dur)}
                  </Text>
                  <Text style={st.hint}>
                    ←→ 10 sn  ·  OK durdur{tracks.length > 1 ? `  ·  ↑ ses: ${trackName(tracks[trackIdx] ?? tracks[0], trackIdx)}` : ''}
                  </Text>
                </View>
              </>
            ) : (
              <Text style={st.hint}>{req.live ? 'OK: bilgi  ·  Geri: kanal listesi' : ''}</Text>
            )}
          </View>
        </>
      ) : null}

      {menu ? (
        <View style={st.menu}>
          <Text style={st.menuTitle}>Ses dili</Text>
          {tracks.map((t, i) => (
            <Focusable
              key={i}
              preferred={i === trackIdx}
              onPress={() => {
                setTrackIdx(i);
                setMenu(false);
              }}
              style={st.menuItem}
              focusStyle={st.menuFocus}
              scale={1.02}
            >
              {(f) => (
                <Text style={[st.menuText, i === trackIdx && { color: C.accent, fontWeight: '700' }, f && { color: C.bg }]}>
                  {trackName(t, i)}
                  {t.title && !LANGS[(t.language || '').toLowerCase()] ? '' : t.title ? `  ·  ${t.title}` : ''}
                </Text>
              )}
            </Focusable>
          ))}
        </View>
      ) : null}

      {error ? (
        <View style={st.errorBox}>
          <Text style={st.errorTitle}>Bu yayın açılamadı</Text>
          <Text style={st.errorText}>{error}</Text>
          <View style={{ flexDirection: 'row', gap: 10, marginTop: 10 }}>
            <Btn
              label="Tekrar dene"
              primary
              preferred
              onPress={() => {
                setError(null);
                setBuffering(true);
                setRetry((r) => r + 1); // aynı kaynağı yeniden yükle
              }}
            />
            {req.live ? <Btn label={format === 'm3u8' ? 'TS formatını dene' : 'HLS formatını dene'} onPress={() => setFormat((f) => (f === 'm3u8' ? 'ts' : 'm3u8'))} /> : null}
            <Btn label="Kapat" onPress={closePlayer} />
          </View>
        </View>
      ) : null}
    </View>
  );
}

const st = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: '#000' },
  center: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
  top: { position: 'absolute', top: 0, left: 0, right: 0, paddingHorizontal: PAD, paddingTop: 22, paddingBottom: 30, backgroundColor: 'rgba(0,0,0,0.55)' },
  title: { color: '#fff', fontSize: 22, fontWeight: '800' },
  sub: { color: C.text2, fontSize: 13, marginTop: 2 },
  bottom: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: PAD, paddingTop: 20, paddingBottom: 22, backgroundColor: 'rgba(0,0,0,0.6)', gap: 10 },
  track: { height: 5, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.25)', overflow: 'hidden' },
  fill: { height: 5, backgroundColor: C.accent },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  time: { color: '#fff', fontSize: 14, fontWeight: '700' },
  hint: { color: C.text2, fontSize: 12 },
  menu: { position: 'absolute', right: PAD, bottom: 80, width: 280, backgroundColor: 'rgba(23,25,31,0.97)', borderRadius: 14, padding: 10, gap: 4 },
  menuTitle: { color: C.muted, fontSize: 12, paddingHorizontal: 8, paddingVertical: 4 },
  menuItem: { paddingHorizontal: 10, paddingVertical: 10, borderRadius: 8 },
  menuFocus: { backgroundColor: '#fff' },
  menuText: { color: C.text, fontSize: 14 },
  errorBox: { position: 'absolute', alignSelf: 'center', top: '30%', width: 520, backgroundColor: C.surface, borderRadius: 16, padding: 22, gap: 6 },
  errorTitle: { color: '#fff', fontSize: 18, fontWeight: '800' },
  errorText: { color: C.text2, fontSize: 13 },
});
