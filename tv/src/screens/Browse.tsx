import { useMemo } from 'react';
import { FlatList, Text, View } from 'react-native';
import { useApp } from '../AppContext';
import { Chip, Hero, PosterCard, Row, Sections, type Section } from '../components/ui';
import { movieRequest } from '../playback';
import { genresIn, type Movie, type Series } from '../shared';
import { C, PAD } from '../theme';

/** Filmler / Diziler: türler ve kategoriler ayrı satırlar. */
export default function Browse({ kind }: { kind: 'movie' | 'series' }) {
  const { index, go, play, account, progress } = useApp();
  const featured = useMemo(() => {
    if (!index) return [] as (Movie | Series)[];
    return ((kind === 'movie' ? index.latestMovies : index.latestSeries) as (Movie | Series)[]).filter((x) => x.poster).slice(0, 5);
  }, [index, kind]);
  if (!index || !account) return null;
  const cats = index.cats[kind];
  const byCat = (kind === 'movie' ? index.movieByCat : index.seriesByCat) as Map<string, (Movie | Series)[]>;
  const latest = (kind === 'movie' ? index.latestMovies : index.latestSeries) as (Movie | Series)[];
  const noun = kind === 'movie' ? 'Filmleri' : 'Dizileri';
  const open = (it: Movie | Series) => go(it.kind === 'movie' ? { name: 'movie', id: it.id } : { name: 'show', id: it.id });

  if (cats.length === 0)
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ color: C.muted }}>Bu hesapta {kind === 'movie' ? 'film' : 'dizi'} bulunamadı.</Text>
      </View>
    );

  const sections: Section[] = [
    {
      key: 'hero',
      render: () => <Hero items={featured} label={kind === 'movie' ? 'YENİ FİLM' : 'YENİ DİZİ'} preferred onOpen={open} onPlay={(it) => it.kind === 'movie' && play(movieRequest(account, it, progress))} />,
    },
    {
      key: 'chips',
      render: () => (
        <FlatList
          horizontal
          data={cats}
          keyExtractor={(c) => c.id}
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ paddingHorizontal: PAD, paddingVertical: 8 }}
          initialNumToRender={8}
          windowSize={3}
          renderItem={({ item: c }) => <Chip label={`${c.name}  ${byCat.get(c.id)?.length ?? 0}`} onPress={() => go({ name: 'grid', kind, catId: c.id, title: c.name })} />}
        />
      ),
    },
    {
      key: 'latest',
      render: () => (
        <Row title={kind === 'movie' ? 'Yeni Eklenen Filmler' : 'Yeni Eklenen Diziler'} data={latest.slice(0, 24)} keyOf={(x) => x.id} render={(x) => <PosterCard item={x} onPress={() => open(x)} />} />
      ),
    },
    ...index.genres[kind].map((g) => ({
      key: `g${g.key}`,
      render: () => (
        <Row
          title={`${g.label} ${noun}`}
          data={g.items.slice(0, 24)}
          keyOf={(x) => x.id}
          render={(x) => <PosterCard item={x} onPress={() => open(x)} />}
          action="Tümü"
          onAction={() => go({ name: 'grid', kind, genre: g.key, title: `${g.label} ${noun}` })}
        />
      ),
    })),
    ...cats
      .filter((c) => genresIn(c.raw).length === 0)
      .map((c) => ({
        key: `c${c.id}`,
        render: () => (
          <Row
            title={c.name}
            data={(byCat.get(c.id) ?? []).slice(0, 24)}
            keyOf={(x) => x.id}
            render={(x) => <PosterCard item={x} onPress={() => open(x)} />}
            action="Tümü"
            onAction={() => go({ name: 'grid', kind, catId: c.id, title: c.name })}
          />
        ),
      })),
  ];

  return <Sections sections={sections} />;
}
