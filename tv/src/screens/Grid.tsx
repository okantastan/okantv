import { useMemo, useState } from 'react';
import { FlatList, Text, View } from 'react-native';
import { useApp } from '../AppContext';
import { Chip, PosterCard } from '../components/ui';
import type { Movie, Series } from '../shared';
import { C, PAD } from '../theme';

type Sort = 'new' | 'az' | 'rating';

export default function Grid({ kind, catId, genre, title }: { kind: 'movie' | 'series'; catId?: string; genre?: string; title: string }) {
  const { index, go } = useApp();
  const [sort, setSort] = useState<Sort>('new');
  const items = useMemo(() => {
    if (!index) return [] as (Movie | Series)[];
    const base = genre
      ? index.genres[kind].find((g) => g.key === genre)?.items ?? []
      : (((kind === 'movie' ? index.movieByCat : index.seriesByCat).get(catId ?? '') ?? []) as (Movie | Series)[]);
    const arr = [...base];
    if (sort === 'az') arr.sort((a, b) => a.name.localeCompare(b.name, 'tr'));
    else if (sort === 'rating') arr.sort((a, b) => b.rating - a.rating);
    return arr;
  }, [index, kind, catId, genre, sort]);

  return (
    <FlatList
      data={items}
      numColumns={7}
      initialNumToRender={14}
      maxToRenderPerBatch={7}
      windowSize={3}
      keyExtractor={(x) => x.id}
      renderItem={({ item, index: i }) => (
        <View style={{ marginBottom: 16 }}>
          <PosterCard item={item} preferred={i === 0} onPress={() => go(item.kind === 'movie' ? { name: 'movie', id: item.id } : { name: 'show', id: item.id })} />
        </View>
      )}
      contentContainerStyle={{ paddingHorizontal: PAD, paddingBottom: 40 }}
      removeClippedSubviews
      ListHeaderComponent={
        <View style={{ paddingVertical: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <View>
            <Text style={{ color: C.accent, fontSize: 11, fontWeight: '700' }}>{kind === 'movie' ? 'FİLMLER' : 'DİZİLER'}</Text>
            <Text style={{ color: C.text, fontSize: 26, fontWeight: '800' }}>{title}</Text>
            <Text style={{ color: C.muted, fontSize: 12 }}>{items.length} içerik</Text>
          </View>
          <View style={{ flexDirection: 'row' }}>
            <Chip label="Yeni eklenen" active={sort === 'new'} onPress={() => setSort('new')} />
            <Chip label="A–Z" active={sort === 'az'} onPress={() => setSort('az')} />
            <Chip label="Puan" active={sort === 'rating'} onPress={() => setSort('rating')} />
          </View>
        </View>
      }
    />
  );
}
