import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useMemo, useState } from 'react';
import { Image, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useApp } from '../AppContext';
import { SoftBackdrop, Artwork, Btn, Chip, PlatformBadge, PosterCard, Row } from '../components/ui';
import { movieRequest } from '../playback';
import { formatDuration, hmsLabel, movieInfo, versionLabel, type MovieInfo } from '../shared';
import { C, PAD } from '../theme';

export default function MovieDetail({ id }: { id: string }) {
  const { index, library, account, play, progress, favorites, toggleFavorite, go } = useApp();
  const versions = useMemo(() => index?.movieVersions(id) ?? [], [index, id]);
  const [selectedId, setSelectedId] = useState(() => (versions.length > 1 ? versions[0].id : id));
  const movie = index?.movieById.get(selectedId) ?? index?.movieById.get(id);
  const [info, setInfo] = useState<MovieInfo | null>(null);

  useEffect(() => {
    setInfo(null);
    if (!account || account.type !== 'xtream' || !movie) return;
    let off = false;
    movieInfo(account, movie.id).then((i) => !off && setInfo(i)).catch(() => undefined);
    return () => {
      off = true;
    };
  }, [account, movie]);

  const similar = useMemo(() => {
    if (!movie || !index) return [];
    const own = new Set(versions.map((v) => v.id));
    return (index.movieByCat.get(movie.categoryId) ?? []).filter((m) => m.id !== movie.id && !own.has(m.id)).slice(0, 24);
  }, [movie, index, versions]);

  if (!movie || !account) return null;
  const catName = (m: { categoryId: string }) => library?.movie.cats.find((c) => c.id === m.categoryId)?.name ?? '';
  const platform = index?.platformFor(movie) ?? null;
  const favKey = `movie:${movie.id}`;
  const saved = progress[favKey];
  const poster = info?.poster || movie.poster;
  const bg = info?.backdrop || poster;
  const rating = info?.rating || movie.rating;

  return (
    <ScrollView contentContainerStyle={{ paddingBottom: 40 }}>
      <View style={st.hero}>
        {bg ? (info?.backdrop ? <Image source={{ uri: bg }} style={st.bg} resizeMode="cover" resizeMethod="resize" fadeDuration={0} /> : <SoftBackdrop uri={bg} style={st.bg} />) : null}
        <LinearGradient colors={[C.bg, 'rgba(13,14,17,0.92)', 'rgba(13,14,17,0.2)']} locations={[0, 0.45, 1]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={StyleSheet.absoluteFill} />
        <View style={st.content}>
          <Artwork uri={poster} title={movie.name} style={st.poster} />
          <View style={{ flex: 1, gap: 8 }}>
            <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
              {platform ? <PlatformBadge platform={platform} /> : null}
              <Text style={st.muted}>{catName(movie)}</Text>
            </View>
            <Text style={st.title} numberOfLines={2}>
              {movie.name}
            </Text>
            <Text style={st.meta}>
              {[rating ? `★ ${rating.toFixed(1)}` : '', (info?.releaseDate || movie.year).slice(0, 4), info?.duration ? hmsLabel(info.duration) : '', info?.genre].filter(Boolean).join('   ·   ')}
            </Text>
            {info?.plot ? (
              <Text style={st.plot} numberOfLines={4}>
                {info.plot}
              </Text>
            ) : null}
            {info?.cast ? (
              <Text style={st.muted} numberOfLines={1}>
                Oyuncular: {info.cast}
              </Text>
            ) : null}
            {versions.length > 1 ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap' }}>
                <Text style={[st.muted, { marginRight: 8 }]}>Sürüm:</Text>
                {versions.map((v, i) => (
                  <Chip key={v.id} label={`${versionLabel(v.raw || v.name, catName(v))}${versions.filter((x) => versionLabel(x.raw || x.name, catName(x)) === versionLabel(v.raw || v.name, catName(v))).length > 1 ? ` #${i + 1}` : ''}`} active={v.id === movie.id} onPress={() => setSelectedId(v.id)} />
                ))}
              </View>
            ) : null}
            {saved ? <Text style={st.muted}>{formatDuration(saved.duration - saved.position)} kaldı</Text> : null}
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 6 }}>
              <Btn label={saved ? 'Devam et' : 'Oynat'} icon="▶" primary preferred onPress={() => play(movieRequest(account, movie, progress, poster))} />
              {saved ? <Btn label="Baştan başlat" onPress={() => play({ ...movieRequest(account, movie, progress, poster), startAt: 0 })} /> : null}
              <Btn label={favorites.has(favKey) ? '✓ Listemde' : '+ Listem'} onPress={() => toggleFavorite(favKey)} />
            </View>
          </View>
        </View>
      </View>
      <Row title="Benzer Filmler" data={similar} keyOf={(m) => m.id} render={(m) => <PosterCard item={m} onPress={() => go({ name: 'movie', id: m.id })} />} />
    </ScrollView>
  );
}

export const st = StyleSheet.create({
  hero: { minHeight: 360, marginBottom: 8 },
  bg: { position: 'absolute', right: 0, top: 0, bottom: 0, width: '70%' },
  content: { flexDirection: 'row', gap: 24, paddingHorizontal: PAD, paddingTop: 20, paddingBottom: 16, alignItems: 'flex-start' },
  poster: { width: 150, height: 225, borderRadius: 12 },
  title: { color: '#fff', fontSize: 32, fontWeight: '800', letterSpacing: -0.5 },
  meta: { color: C.text2, fontSize: 13 },
  plot: { color: '#d3d6dc', fontSize: 14, lineHeight: 21, maxWidth: 560 },
  muted: { color: C.muted, fontSize: 12 },
});
