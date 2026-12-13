import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useMemo, useState } from 'react';
import { FlatList, Image, StyleSheet, Text, View } from 'react-native';
import { useApp } from '../AppContext';
import { SoftBackdrop, Artwork, Btn, Chip, Focusable, PlatformBadge, Spinner } from '../components/ui';
import { episodeLabel, episodeRequest } from '../playback';
import { hmsLabel, seriesInfo, versionLabel, type Episode, type SeriesInfo } from '../shared';
import { C, PAD } from '../theme';
import { st } from './MovieDetail';

export default function ShowDetail({ id }: { id: string }) {
  const { index, library, account, play, progress, favorites, toggleFavorite, go } = useApp();
  const show = index?.seriesById.get(id);
  const versions = useMemo(() => index?.seriesVersions(id) ?? [], [index, id]);
  const [info, setInfo] = useState<SeriesInfo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [season, setSeason] = useState<number | null>(null);

  useEffect(() => {
    setInfo(null);
    if (!show || !account) return;
    if (show.episodes) {
      const seasons = Array.from(new Set(show.episodes.map((e) => e.season))).sort((a, b) => a - b);
      setInfo({ plot: show.plot, cast: show.cast, director: '', genre: show.genre, backdrop: show.backdrop, poster: show.poster, trailer: '', rating: show.rating, seasons, episodes: show.episodes, tmdbId: '' });
      return;
    }
    let off = false;
    seriesInfo(account, show.id)
      .then((i) => !off && setInfo(i))
      .catch((e) => !off && setError(e instanceof Error ? e.message : String(e)));
    return () => {
      off = true;
    };
  }, [show, account]);

  const saved = show ? progress[`series:${show.id}`] : undefined;
  useEffect(() => {
    if (!info) return;
    const ep = saved && info.episodes.find((e) => e.id === saved.episodeId);
    setSeason(ep ? ep.season : info.seasons[0] ?? 1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [info]);

  const episodes = useMemo(() => (info ? info.episodes.filter((e) => e.season === season) : []), [info, season]);
  if (!show || !account) return null;

  const all = info?.episodes ?? [];
  const resumeEp = saved ? all.find((e) => e.id === saved.episodeId) : undefined;
  const firstEp = all[0];
  const playEp = (e: Episode) => play(episodeRequest(account, show, all, e, progress));
  const platform = index?.platformFor(show) ?? null;
  const catName = (catId: string) => library?.series.cats.find((c) => c.id === catId)?.name ?? '';
  const favKey = `series:${show.id}`;
  const poster = info?.poster || show.poster;
  const bg = info?.backdrop || show.backdrop || poster;

  const header = (
    <View>
      <View style={st.hero}>
        {bg ? (info?.backdrop || show.backdrop ? <Image source={{ uri: bg }} style={st.bg} resizeMode="cover" resizeMethod="resize" fadeDuration={0} /> : <SoftBackdrop uri={bg} style={st.bg} />) : null}
        <LinearGradient colors={[C.bg, 'rgba(13,14,17,0.92)', 'rgba(13,14,17,0.2)']} locations={[0, 0.45, 1]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={StyleSheet.absoluteFill} />
        <View style={st.content}>
          <Artwork uri={poster} title={show.name} style={st.poster} />
          <View style={{ flex: 1, gap: 8 }}>
            <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
              {platform ? <PlatformBadge platform={platform} /> : null}
              <Text style={st.muted}>DİZİ · {catName(show.categoryId)}</Text>
            </View>
            <Text style={st.title} numberOfLines={2}>
              {show.name}
            </Text>
            <Text style={st.meta}>
              {[(info?.rating || show.rating) ? `★ ${(info?.rating || show.rating).toFixed(1)}` : '', show.year, info ? `${info.seasons.length} sezon` : '', info?.genre || show.genre].filter(Boolean).join('   ·   ')}
            </Text>
            {(info?.plot || show.plot) ? (
              <Text style={st.plot} numberOfLines={3}>
                {info?.plot || show.plot}
              </Text>
            ) : null}
            {versions.length > 1 ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap' }}>
                <Text style={[st.muted, { marginRight: 8 }]}>Sürüm:</Text>
                {versions.map((v, i) => (
                  <Chip key={v.id} label={`${versionLabel(v.raw || v.name, catName(v.categoryId))} #${i + 1}`} active={v.id === show.id} onPress={() => v.id !== show.id && go({ name: 'show', id: v.id })} />
                ))}
              </View>
            ) : null}
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 6 }}>
              {resumeEp || firstEp ? (
                <Btn label={resumeEp ? `Devam et · ${episodeLabel(resumeEp)}` : 'İlk bölümü oynat'} icon="▶" primary preferred onPress={() => playEp((resumeEp || firstEp)!)} />
              ) : null}
              <Btn label={favorites.has(favKey) ? '✓ Listemde' : '+ Listem'} onPress={() => toggleFavorite(favKey)} />
            </View>
          </View>
        </View>
      </View>
      {error ? <Text style={[ss.err, { marginHorizontal: PAD }]}>{error}</Text> : null}
      {!info && !error ? <View style={{ height: 80 }}><Spinner /></View> : null}
      {info && info.seasons.length > 0 ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: PAD, marginBottom: 10 }}>
          {info.seasons.map((x) => (
            <Chip key={x} label={`${x}. Sezon`} active={x === season} onPress={() => setSeason(x)} />
          ))}
        </View>
      ) : null}
    </View>
  );

  return (
    <FlatList
      data={episodes}
      keyExtractor={(e) => e.id}
      ListHeaderComponent={header}
      contentContainerStyle={{ paddingBottom: 40 }}
      renderItem={({ item: e }) => {
        const current = saved?.episodeId === e.id;
        return (
          <Focusable onPress={() => playEp(e)} style={[ss.ep, current && ss.epCurrent]} focusStyle={ss.epFocus} scale={1.02}>
            <Artwork uri={e.image} title={`${e.num}. Bölüm`} style={ss.thumb}>
              {current && saved ? (
                <View style={ss.track}>
                  <View style={[ss.fill, { width: `${(saved.position / saved.duration) * 100}%` }]} />
                </View>
              ) : null}
            </Artwork>
            <View style={{ flex: 1, gap: 3 }}>
              <Text style={ss.epTitle} numberOfLines={1}>
                {e.num}. {e.title && !e.title.includes(show.name) && !/^b[öo]l[üu]m\s*\d+$/i.test(e.title.trim()) ? e.title : 'Bölüm'}
              </Text>
              {e.duration ? <Text style={st.muted}>{hmsLabel(e.duration)}</Text> : null}
              {e.plot ? (
                <Text style={ss.epPlot} numberOfLines={2}>
                  {e.plot}
                </Text>
              ) : null}
            </View>
          </Focusable>
        );
      }}
    />
  );
}

const ss = StyleSheet.create({
  err: { color: '#ffc9c4', fontSize: 13 },
  ep: { flexDirection: 'row', gap: 16, alignItems: 'center', marginHorizontal: PAD, padding: 8, borderRadius: 12, borderWidth: 2, borderColor: 'transparent', marginBottom: 6, maxWidth: 820 },
  epCurrent: { backgroundColor: C.surface },
  epFocus: { borderColor: C.accent, backgroundColor: C.surface2 },
  thumb: { width: 168, height: 94, borderRadius: 8 },
  track: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 4, backgroundColor: 'rgba(255,255,255,0.25)' },
  fill: { height: 4, backgroundColor: C.accent },
  epTitle: { color: C.text, fontSize: 14, fontWeight: '700' },
  epPlot: { color: C.text2, fontSize: 12 },
});
