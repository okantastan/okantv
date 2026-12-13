import { useDeferredValue, useMemo, useState } from 'react';
import { FlatList, StyleSheet, Text, TextInput, View } from 'react-native';
import { useApp } from '../AppContext';
import { ChannelChip, PosterCard } from '../components/ui';
import { liveRequest } from '../playback';
import { normalizeSearch, type Channel, type Movie, type Series } from '../shared';
import { C, PAD } from '../theme';

const LIMIT = 42;

function find<T extends { id: string; name: string }>(items: T[], q: string, versions?: (id: string) => T[]): T[] {
  const starts: T[] = [];
  const rest: T[] = [];
  const seen = new Set<string>();
  for (const it of items) {
    if (seen.has(it.id)) continue;
    const i = normalizeSearch(it.name).indexOf(q);
    if (i < 0) continue;
    seen.add(it.id);
    for (const v of versions?.(it.id) ?? []) seen.add(v.id);
    (i === 0 ? starts : rest).push(it);
    if (starts.length >= LIMIT) break;
  }
  return [...starts, ...rest].slice(0, LIMIT);
}

export default function Search() {
  const { library, index, go, play, account, settings } = useApp();
  const [q, setQ] = useState('');
  const query = useDeferredValue(normalizeSearch(q.trim()));
  const res = useMemo(() => {
    if (!library || query.length < 2) return [] as (Movie | Series | Channel)[];
    return [...find(library.movie.items, query, index?.movieVersions), ...find(library.series.items, query, index?.seriesVersions), ...find(library.live.items, query)];
  }, [library, index, query]);
  if (!account) return null;
  const channels = res.filter((x): x is Channel => x.kind === 'live');

  return (
    <View style={{ flex: 1, paddingHorizontal: PAD }}>
      <TextInput value={q} onChangeText={setQ} placeholder="Film, dizi, kanal ara" placeholderTextColor={C.muted} autoFocus style={st.input} autoCorrect={false} />
      <Text style={st.muted}>{query.length < 2 ? 'En az 2 harf yaz.' : `${res.length} sonuç`}</Text>
      <FlatList
        data={res}
        numColumns={7}
        initialNumToRender={14}
        maxToRenderPerBatch={7}
        windowSize={3}
        keyExtractor={(x) => `${x.kind}${x.id}`}
        contentContainerStyle={{ paddingVertical: 12, paddingBottom: 40 }}
        renderItem={({ item }) =>
          item.kind === 'live' ? (
            <View style={{ marginBottom: 14 }}>
              <ChannelChip ch={item} onPress={() => play(liveRequest(account, channels, channels.indexOf(item), settings.liveFormat))} />
            </View>
          ) : (
            <View style={{ marginBottom: 14 }}>
              <PosterCard item={item} onPress={() => go(item.kind === 'movie' ? { name: 'movie', id: item.id } : { name: 'show', id: item.id })} />
            </View>
          )
        }
      />
    </View>
  );
}

const st = StyleSheet.create({
  input: { height: 44, borderRadius: 12, borderWidth: 2, borderColor: C.accent, backgroundColor: C.surface, color: C.text, paddingHorizontal: 14, fontSize: 16, marginTop: 8, marginBottom: 6 },
  muted: { color: C.muted, fontSize: 12 },
});
