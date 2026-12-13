import { FlatList, Text, View } from 'react-native';
import { useApp } from '../AppContext';
import { ChannelChip, PosterCard } from '../components/ui';
import { liveRequest } from '../playback';
import type { Channel, Movie, Series } from '../shared';
import { C, PAD } from '../theme';

export default function MyList() {
  const { index, favorites, go, play, account, settings } = useApp();
  if (!index || !account) return null;
  const keys = Array.from(favorites).reverse();
  const items = keys
    .map((k) => (k.startsWith('movie:') ? index.movieById.get(k.slice(6)) : k.startsWith('series:') ? index.seriesById.get(k.slice(7)) : undefined))
    .filter((x): x is Movie | Series => !!x);
  const channels = keys.filter((k) => k.startsWith('live:')).map((k) => index.liveById.get(k.slice(5))).filter((c): c is Channel => !!c);
  const all: (Movie | Series | Channel)[] = [...items, ...channels];

  return (
    <FlatList
      data={all}
      numColumns={7}
      initialNumToRender={14}
      maxToRenderPerBatch={7}
      windowSize={3}
      keyExtractor={(x) => `${x.kind}${x.id}`}
      contentContainerStyle={{ paddingHorizontal: PAD, paddingBottom: 40 }}
      ListHeaderComponent={
        <View style={{ paddingVertical: 12 }}>
          <Text style={{ color: C.text, fontSize: 26, fontWeight: '800' }}>Listem</Text>
          {all.length === 0 ? <Text style={{ color: C.muted, marginTop: 6 }}>Listen boş. Detay sayfasında "+ Listem" ile, kanallarda ★ ile ekleyebilirsin.</Text> : null}
        </View>
      }
      renderItem={({ item, index: i }) => (
        <View style={{ marginBottom: 14 }}>
          {item.kind === 'live' ? (
            <ChannelChip ch={item} onPress={() => play(liveRequest(account, channels, channels.indexOf(item), settings.liveFormat))} />
          ) : (
            <PosterCard item={item} preferred={i === 0} onPress={() => go(item.kind === 'movie' ? { name: 'movie', id: item.id } : { name: 'show', id: item.id })} />
          )}
        </View>
      )}
    />
  );
}
