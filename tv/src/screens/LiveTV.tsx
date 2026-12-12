import { useEffect, useMemo, useState } from 'react';
import { FlatList, StyleSheet, Text, View } from 'react-native';
import { useApp } from '../AppContext';
import { ChannelLogo, Focusable } from '../components/ui';
import { liveRequest } from '../playback';
import { shortEpg, type Channel, type EpgEntry } from '../shared';
import { loadRecentLive, saveRecentLive } from '../store';
import { C, PAD } from '../theme';

const FAV = '__fav';
const ALL = '__all';
const hhmm = (t: number) => {
  const d = new Date(t);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

export default function LiveTV() {
  const { index, account, favorites, toggleFavorite, settings, play } = useApp();
  const hasFav = Array.from(favorites).some((f) => f.startsWith('live:'));
  const [cat, setCat] = useState<string>(hasFav ? FAV : ALL);
  const [focused, setFocused] = useState<Channel | null>(null);
  const [epg, setEpg] = useState<EpgEntry[]>([]);

  const cats = useMemo(() => {
    if (!index) return [];
    return [
      { id: FAV, name: 'Favoriler', count: Array.from(favorites).filter((f) => f.startsWith('live:')).length },
      { id: ALL, name: 'Tümü', count: index.cats.live.reduce((n, c) => n + (index.liveByCat.get(c.id)?.length ?? 0), 0) },
      ...index.cats.live.map((c) => ({ id: c.id, name: c.name, count: index.liveByCat.get(c.id)?.length ?? 0 })),
    ];
  }, [index, favorites]);

  const channels = useMemo(() => {
    if (!index) return [] as Channel[];
    if (cat === FAV) return Array.from(favorites).filter((f) => f.startsWith('live:')).map((f) => index.liveById.get(f.slice(5))).filter((c): c is Channel => !!c);
    if (cat === ALL) return index.cats.live.flatMap((c) => index.liveByCat.get(c.id) ?? []);
    return index.liveByCat.get(cat) ?? [];
  }, [index, cat, favorites]);

  // Odaklanan kanalın yayın akışı (biraz bekleyip çek, hızlı gezinirken istek yağmasın)
  useEffect(() => {
    setEpg([]);
    if (!focused || !account || account.type !== 'xtream') return;
    let off = false;
    const t = setTimeout(() => {
      shortEpg(account, focused.id, 5).then((e) => !off && setEpg(e)).catch(() => undefined);
    }, 500);
    return () => {
      off = true;
      clearTimeout(t);
    };
  }, [focused, account]);

  if (!index || !account) return null;
  const now = Date.now();

  const open = (i: number) => {
    const c = channels[i];
    loadRecentLive().then((r) => saveRecentLive([c.id, ...r.filter((x) => x !== c.id)]));
    play(liveRequest(account, channels, i, settings.liveFormat));
  };

  return (
    <View style={st.wrap}>
      <FlatList
        style={st.cats}
        data={cats}
        keyExtractor={(c) => c.id}
        renderItem={({ item, index: i }) => (
          <Focusable onPress={() => setCat(item.id)} onFocus={() => setCat(item.id)} preferred={i === 0} style={[st.cat, cat === item.id && st.catActive]} focusStyle={st.catFocus} scale={1.02}>
            {(f) => (
              <>
                <Text style={[st.catText, (cat === item.id || f) && { color: f ? C.bg : '#fff', fontWeight: '700' }]} numberOfLines={1}>
                  {item.name}
                </Text>
                <Text style={[st.count, f && { color: C.bg }]}>{item.count}</Text>
              </>
            )}
          </Focusable>
        )}
      />
      <FlatList
        style={st.list}
        data={channels}
        keyExtractor={(c) => c.id}
        initialNumToRender={14}
        windowSize={7}
        removeClippedSubviews
        ListEmptyComponent={<Text style={[st.muted, { padding: 12 }]}>{cat === FAV ? 'Favori kanal yok. Bir kanalın üzerinde sağ yöne basıp ★ ile ekleyebilirsin.' : 'Kanal yok.'}</Text>}
        renderItem={({ item: c, index: i }) => {
          const fav = favorites.has(`live:${c.id}`);
          return (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Focusable onPress={() => open(i)} onFocus={() => setFocused(c)} style={st.ch} focusStyle={st.chFocus} scale={1.02}>
                <Text style={st.num}>{c.num || ''}</Text>
                <ChannelLogo ch={c} size={34} />
                <Text style={st.chName} numberOfLines={1}>
                  {c.name}
                </Text>
              </Focusable>
              <Focusable onPress={() => toggleFavorite(`live:${c.id}`)} style={st.star} focusStyle={st.starFocus}>
                <Text style={{ color: fav ? C.accent : C.muted, fontSize: 18 }}>{fav ? '★' : '☆'}</Text>
              </Focusable>
            </View>
          );
        }}
      />
      <View style={st.side}>
        {focused ? (
          <>
            <ChannelLogo ch={focused} size={64} />
            <Text style={st.sideTitle}>{focused.name}</Text>
            {epg.length === 0 ? <Text style={st.muted}>Yayın akışı bilgisi yok.</Text> : null}
            {epg.map((e) => {
              const live = e.start <= now && e.end > now;
              return (
                <View key={e.start} style={[st.epg, live && st.epgNow]}>
                  <Text style={[st.epgTime, live && { color: C.accent }]}>{hhmm(e.start)}</Text>
                  <Text style={[st.epgTitle, live && { fontWeight: '700', color: '#fff' }]} numberOfLines={1}>
                    {e.title}
                  </Text>
                </View>
              );
            })}
            <Text style={[st.muted, { marginTop: 10 }]}>OK: izle · Oynatırken yukarı/aşağı: kanal değiştir</Text>
          </>
        ) : (
          <Text style={st.muted}>Bir kanal seç.</Text>
        )}
      </View>
    </View>
  );
}

const st = StyleSheet.create({
  wrap: { flex: 1, flexDirection: 'row', paddingHorizontal: PAD, paddingTop: 8, gap: 16 },
  cats: { width: 190, flexGrow: 0 },
  cat: { height: 36, borderRadius: 8, paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 2 },
  catActive: { backgroundColor: C.surface2 },
  catFocus: { backgroundColor: '#fff' },
  catText: { color: C.muted, fontSize: 13, flex: 1 },
  count: { color: C.muted, fontSize: 11, marginLeft: 6 },
  list: { width: 330, flexGrow: 0 },
  ch: { flex: 1, height: 48, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 8, borderRadius: 10, borderWidth: 2, borderColor: 'transparent', marginBottom: 4, backgroundColor: C.surface },
  chFocus: { borderColor: C.accent, backgroundColor: C.surface2 },
  num: { color: C.muted, fontSize: 11, width: 24 },
  chName: { color: C.text, fontWeight: '600', fontSize: 13, flex: 1 },
  star: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: 'transparent' },
  starFocus: { borderColor: C.accent },
  side: { flex: 1, backgroundColor: C.surface, borderRadius: 16, padding: 18, gap: 8, marginBottom: 20 },
  sideTitle: { color: '#fff', fontSize: 20, fontWeight: '800' },
  muted: { color: C.muted, fontSize: 12 },
  epg: { flexDirection: 'row', gap: 12, paddingVertical: 6, paddingHorizontal: 8, borderRadius: 8 },
  epgNow: { backgroundColor: C.surface2 },
  epgTime: { color: C.muted, width: 44, fontSize: 13 },
  epgTitle: { color: C.text2, fontSize: 13, flex: 1 },
});
