// Kumandayla gezilebilen temel bileşenler.
import { LinearGradient } from 'expo-linear-gradient';
import { memo, useEffect, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, FlatList, Image, Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { useIndex } from '../AppContext';
import { colorFor, shortName, type CategoryTile, type Channel, type Movie, type Platform, type Series } from '../shared';
import { C, PAD, POSTER_H, POSTER_W, WIDE_H, WIDE_W } from '../theme';

/** Odaklanınca büyüyen ve çerçevelenen buton. */
export function Focusable({
  onPress,
  onFocus,
  style,
  focusStyle,
  children,
  preferred,
  scale = 1.06,
  disabled,
}: {
  onPress?: () => void;
  onFocus?: () => void;
  style?: StyleProp<ViewStyle>;
  focusStyle?: StyleProp<ViewStyle>;
  children: ReactNode | ((focused: boolean) => ReactNode);
  preferred?: boolean;
  scale?: number;
  disabled?: boolean;
}) {
  const [focused, setFocused] = useState(false);
  return (
    <Pressable
      onPress={onPress}
      onFocus={() => {
        setFocused(true);
        onFocus?.();
      }}
      onBlur={() => setFocused(false)}
      hasTVPreferredFocus={preferred}
      disabled={disabled}
      style={[style, focused && { transform: [{ scale }] }, focused && focusStyle]}
    >
      {typeof children === 'function' ? children(focused) : children}
    </Pressable>
  );
}

export function Btn({
  label,
  onPress,
  primary,
  preferred,
  icon,
  small,
}: {
  label: string;
  onPress: () => void;
  primary?: boolean;
  preferred?: boolean;
  icon?: string;
  small?: boolean;
}) {
  return (
    <Focusable
      onPress={onPress}
      preferred={preferred}
      style={[s.btn, small && s.btnSmall, primary ? s.btnPrimary : s.btnGhost]}
      focusStyle={primary ? s.btnPrimaryFocus : s.btnGhostFocus}
    >
      {(f) => (
        <Text style={[s.btnText, small && { fontSize: 12 }, primary || f ? { color: primary ? C.accentInk : C.bg } : null]}>
          {icon ? `${icon}  ` : ''}
          {label}
        </Text>
      )}
    </Focusable>
  );
}

export function Chip({ label, active, onPress, preferred }: { label: string; active?: boolean; onPress: () => void; preferred?: boolean }) {
  return (
    <Focusable onPress={onPress} preferred={preferred} style={[s.chip, active && s.chipActive]} focusStyle={s.chipFocus} scale={1.04}>
      {(f) => <Text style={[s.chipText, (active || f) && { color: f ? C.bg : C.accentInk, fontWeight: '700' }]}>{label}</Text>}
    </Focusable>
  );
}

/** Görsel yüklenemezse isimden renkli kutu. */
export function Artwork({ uri, title, style, children }: { uri: string; title: string; style: StyleProp<ViewStyle>; children?: ReactNode }) {
  const [broken, setBroken] = useState(!uri);
  useEffect(() => setBroken(!uri), [uri]);
  return (
    <View style={[style, { backgroundColor: colorFor(title), overflow: 'hidden' }]}>
      {!broken ? (
        <Image source={{ uri }} style={StyleSheet.absoluteFill} resizeMode="cover" resizeMethod="resize" fadeDuration={0} onError={() => setBroken(true)} />
      ) : (
        <Text style={s.artFallback} numberOfLines={4}>
          {title}
        </Text>
      )}
      {children}
    </View>
  );
}

/**
 * Bulanık arka plan, ucuz yoldan: resim çok küçük boyutta çözülür ve büyütülür.
 * (blurRadius büyük resimde zayıf TV işlemcisini ve hafızayı yoruyor.)
 */
export function SoftBackdrop({ uri, style, factor = 14 }: { uri: string; style?: StyleProp<ViewStyle>; factor?: number }) {
  const [box, setBox] = useState<{ w: number; h: number } | null>(null);
  const w = box ? Math.max(8, Math.ceil(box.w / factor)) : 0;
  const h = box ? Math.max(8, Math.ceil(box.h / factor)) : 0;
  return (
    <View
      pointerEvents="none"
      style={[style, { overflow: 'hidden' }]}
      onLayout={(e) => {
        const { width, height } = e.nativeEvent.layout;
        if (!box || Math.abs(box.w - width) > 1 || Math.abs(box.h - height) > 1) setBox({ w: width, h: height });
      }}
    >
      {box ? (
        <Image
          source={{ uri }}
          resizeMode="cover"
          resizeMethod="resize"
          fadeDuration={0}
          blurRadius={1}
          style={{ position: 'absolute', width: w, height: h, left: (box.w - w) / 2, top: (box.h - h) / 2, transform: [{ scale: factor * 1.08 }] }}
        />
      ) : null}
    </View>
  );
}

export function PlatformBadge({ platform, corner }: { platform: Platform; corner?: boolean }) {
  return (
    <View style={[s.platform, corner && s.platformCorner, { backgroundColor: platform.color }]}>
      <Text style={s.platformText}>{platform.label}</Text>
    </View>
  );
}

export const PosterCard = memo(function PosterCard({
  item,
  onPress,
  badge,
  preferred,
}: {
  item: Movie | Series;
  onPress: () => void;
  badge?: string;
  preferred?: boolean;
}) {
  const index = useIndex();
  const platform = index?.platformFor(item) ?? null;
  const meta = [item.year, item.rating ? `★ ${item.rating.toFixed(1)}` : ''].filter(Boolean).join(' · ');
  return (
    <Focusable onPress={onPress} preferred={preferred} style={s.posterWrap} scale={1.08}>
      {(f) => (
        <>
          <Artwork uri={item.poster} title={item.name} style={[s.poster, f && s.posterFocus]}>
            {badge ? (
              <View style={s.badge}>
                <Text style={s.badgeText}>{badge}</Text>
              </View>
            ) : null}
            {platform ? <PlatformBadge platform={platform} corner /> : null}
          </Artwork>
          <Text style={[s.cardTitle, f && { color: '#fff' }]} numberOfLines={1}>
            {item.name}
          </Text>
          <Text style={s.cardMeta} numberOfLines={1}>
            {meta || ' '}
          </Text>
        </>
      )}
    </Focusable>
  );
});

export function WideCard({ title, subtitle, image, progress, onPress }: { title: string; subtitle: string; image: string; progress: number; onPress: () => void }) {
  return (
    <Focusable onPress={onPress} style={{ width: WIDE_W, marginRight: 14 }} scale={1.06}>
      {(f) => (
        <>
          <Artwork uri={image} title={title} style={[s.wide, f && s.posterFocus]}>
            <View style={s.progressTrack}>
              <View style={[s.progressFill, { width: `${Math.min(100, Math.max(3, progress * 100))}%` }]} />
            </View>
          </Artwork>
          <Text style={[s.cardTitle, f && { color: '#fff' }]} numberOfLines={1}>
            {title}
          </Text>
          <Text style={s.cardMeta} numberOfLines={1}>
            {subtitle}
          </Text>
        </>
      )}
    </Focusable>
  );
}

const TILE_COLORS: Record<string, string> = { day: '#2D3F66', new: '#5A4420', platform: '#4B1D3F', local: '#5C2A2A', foreign: '#1F4D45', kids: '#3B2F5C', other: '#2A2D35' };
const TILE_ICONS: Record<string, string> = { platform: '▶', new: '✦', kids: '☺', local: '⚑', foreign: '◎', other: '▤' };

export function TileCard({ tile, onPress }: { tile: CategoryTile; onPress: () => void }) {
  const k = tile.tile.kind;
  return (
    <Focusable onPress={onPress} style={[s.tile, { backgroundColor: TILE_COLORS[k] ?? TILE_COLORS.other }]} focusStyle={s.tileFocus}>
      <Text style={s.tileIcon}>{k === 'day' ? tile.tile.short : TILE_ICONS[k] ?? TILE_ICONS.other}</Text>
      <Text style={s.tileName} numberOfLines={2}>
        {tile.cat.name}
      </Text>
      <Text style={s.tileCount}>
        {tile.count} {tile.kind === 'series' ? 'dizi' : 'film'}
      </Text>
    </Focusable>
  );
}

export function ChannelLogo({ ch, size = 40 }: { ch: Channel; size?: number }) {
  const [broken, setBroken] = useState(!ch.logo);
  return (
    <View style={[s.chLogo, { width: size, height: size, backgroundColor: broken ? colorFor(ch.name) : C.surface2 }]}>
      {!broken ? (
        <Image source={{ uri: ch.logo }} style={{ width: size * 0.82, height: size * 0.82 }} resizeMode="contain" resizeMethod="resize" fadeDuration={0} onError={() => setBroken(true)} />
      ) : (
        <Text style={s.chLogoText}>{shortName(ch.name)}</Text>
      )}
    </View>
  );
}

export function ChannelChip({ ch, onPress }: { ch: Channel; onPress: () => void }) {
  return (
    <Focusable onPress={onPress} style={s.liveChip} focusStyle={s.liveChipFocus}>
      <ChannelLogo ch={ch} size={40} />
      <View style={s.liveDot} />
      <Text style={s.liveChipText} numberOfLines={1}>
        {ch.name}
      </Text>
    </Focusable>
  );
}

/** Yatay kayan satır. */
export function Row<T>({
  title,
  data,
  keyOf,
  render,
  action,
  onAction,
}: {
  title: string;
  data: T[];
  keyOf: (it: T) => string;
  render: (it: T, index: number) => ReactNode;
  action?: string;
  onAction?: () => void;
}) {
  if (data.length === 0) return null;
  return (
    <View style={s.row}>
      <View style={s.rowHead}>
        <Text style={s.rowTitle}>{title}</Text>
      </View>
      <FlatList
        horizontal
        data={data}
        keyExtractor={keyOf}
        renderItem={({ item, index }) => <>{render(item, index)}</>}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: PAD, paddingVertical: 10 }}
        initialNumToRender={6}
        maxToRenderPerBatch={4}
        windowSize={3}
        removeClippedSubviews
        ListFooterComponent={
          action && onAction ? (
            <Focusable onPress={onAction} style={s.moreCard} focusStyle={s.tileFocus}>
              <Text style={s.moreText}>{action} →</Text>
            </Focusable>
          ) : undefined
        }
      />
    </View>
  );
}

export interface Section {
  key: string;
  render: () => ReactNode;
}

/** Sayfa satırları için dikey, sanallaştırılmış liste. */
export function Sections({ sections }: { sections: Section[] }) {
  return (
    <FlatList
      data={sections}
      keyExtractor={(x) => x.key}
      renderItem={({ item }) => <>{item.render()}</>}
      initialNumToRender={4}
      maxToRenderPerBatch={2}
      windowSize={5}
      showsVerticalScrollIndicator={false}
      contentContainerStyle={{ paddingBottom: 40 }}
    />
  );
}

const SPLASH_ART = require('../../assets/splash-icon.png');

/** Açılış ekranının devamı: aynı görsel, altında durum yazısı. */
export function Loading({ label }: { label?: string | null }) {
  return (
    <View style={[s.center, { backgroundColor: C.bg }]}>
      <Image source={SPLASH_ART} style={{ width: 200, height: 200 }} fadeDuration={0} />
      <ActivityIndicator size="small" color={C.accent} style={{ marginTop: -18 }} />
      <Text style={[s.muted, { marginTop: 10, minHeight: 18 }]}>{label ?? ''}</Text>
    </View>
  );
}

export function Spinner({ label }: { label?: string | null }) {
  return (
    <View style={s.center}>
      <ActivityIndicator size="large" color={C.accent} />
      {label ? <Text style={[s.muted, { marginTop: 12 }]}>{label}</Text> : null}
    </View>
  );
}

/** Üstteki büyük alan: son eklenenler arasında kendi kendine kayar. */
export function Hero({
  items,
  label,
  onPlay,
  onOpen,
  preferred,
}: {
  items: (Movie | Series)[];
  label: string;
  onPlay: (it: Movie | Series) => void;
  onOpen: (it: Movie | Series) => void;
  preferred?: boolean;
}) {
  const [i, setI] = useState(0);
  const focusedRef = useRef(false);
  useEffect(() => {
    if (items.length < 2) return;
    const t = setInterval(() => {
      if (!focusedRef.current) setI((x) => (x + 1) % items.length);
    }, 8000);
    return () => clearInterval(t);
  }, [items.length]);
  if (items.length === 0) return null;
  const it = items[Math.min(i, items.length - 1)];
  return (
    <View style={s.hero}>
      {it.poster ? <SoftBackdrop uri={it.poster} style={s.heroBg} /> : null}
      <LinearGradient colors={[C.bg, 'rgba(13,14,17,0.85)', 'rgba(13,14,17,0)']} locations={[0, 0.45, 0.8]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={StyleSheet.absoluteFill} />
      <LinearGradient colors={['rgba(13,14,17,0)', C.bg]} style={[StyleSheet.absoluteFill, { top: '60%' }]} />
      {it.poster ? <Image source={{ uri: it.poster }} style={s.heroCard} resizeMode="cover" resizeMethod="resize" fadeDuration={0} /> : null}
      <View style={s.heroContent}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <View style={[s.badge, { position: 'relative', top: 0, left: 0, backgroundColor: C.accent }]}>
            <Text style={[s.badgeText, { color: C.accentInk }]}>{label}</Text>
          </View>
          <Text style={s.muted}>{it.kind === 'movie' ? 'Film' : 'Dizi'}</Text>
        </View>
        <Text style={s.heroTitle} numberOfLines={2}>
          {it.name}
        </Text>
        <Text style={s.heroMeta}>{[it.year, it.rating ? `★ ${it.rating.toFixed(1)}` : ''].filter(Boolean).join('   ')}</Text>
        {it.kind === 'series' && it.plot ? (
          <Text style={s.heroPlot} numberOfLines={3}>
            {it.plot}
          </Text>
        ) : null}
        <View style={{ flexDirection: 'row', gap: 12, marginTop: 14 }}>
          <View onFocus={() => (focusedRef.current = true)} onBlur={() => (focusedRef.current = false)}>
            <Btn label={it.kind === 'movie' ? 'Oynat' : 'Bölümler'} icon="▶" primary preferred={preferred} onPress={() => (it.kind === 'movie' ? onPlay(it) : onOpen(it))} />
          </View>
          <Btn label="Detaylar" onPress={() => onOpen(it)} />
        </View>
      </View>
      {items.length > 1 ? (
        <View style={s.dots}>
          {items.map((x, k) => (
            <View key={`${x.kind}${x.id}`} style={[s.dot, k === i && s.dotActive]} />
          ))}
        </View>
      ) : null}
    </View>
  );
}

export const s = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: C.bg },
  muted: { color: C.muted, fontSize: 13 },
  btn: { height: 40, paddingHorizontal: 20, borderRadius: 10, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: 'transparent' },
  btnSmall: { height: 32, paddingHorizontal: 14 },
  btnPrimary: { backgroundColor: C.accent },
  btnPrimaryFocus: { borderColor: '#fff' },
  btnGhost: { backgroundColor: 'rgba(255,255,255,0.12)' },
  btnGhostFocus: { backgroundColor: '#fff' },
  btnText: { color: '#fff', fontWeight: '700', fontSize: 14 },
  chip: { height: 32, paddingHorizontal: 14, borderRadius: 16, backgroundColor: C.surface, borderWidth: 1, borderColor: C.line, justifyContent: 'center', marginRight: 8 },
  chipActive: { backgroundColor: C.accent, borderColor: C.accent },
  chipFocus: { backgroundColor: '#fff', borderColor: '#fff' },
  chipText: { color: C.text2, fontSize: 13 },
  artFallback: { position: 'absolute', left: 10, right: 10, bottom: 10, color: '#fff', fontWeight: '700', fontSize: 15 },
  posterWrap: { width: POSTER_W, marginRight: 14 },
  poster: { width: POSTER_W, height: POSTER_H, borderRadius: 10, borderWidth: 2, borderColor: 'transparent' },
  posterFocus: { borderColor: C.accent },
  cardTitle: { color: C.text2, fontSize: 12, fontWeight: '600', marginTop: 6 },
  cardMeta: { color: C.muted, fontSize: 11, marginTop: 1 },
  badge: { position: 'absolute', top: 6, left: 6, backgroundColor: C.bg, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4 },
  badgeText: { color: C.accent, fontSize: 9, fontWeight: '800' },
  platform: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4, alignSelf: 'flex-start' },
  platformCorner: { position: 'absolute', top: 6, right: 6 },
  platformText: { color: '#fff', fontSize: 9, fontWeight: '800' },
  wide: { width: WIDE_W, height: WIDE_H, borderRadius: 10, borderWidth: 2, borderColor: 'transparent' },
  progressTrack: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 4, backgroundColor: 'rgba(255,255,255,0.25)' },
  progressFill: { height: 4, backgroundColor: C.accent },
  tile: { width: 132, height: 96, borderRadius: 12, padding: 10, marginRight: 12, borderWidth: 2, borderColor: 'transparent' },
  tileFocus: { borderColor: C.accent },
  tileIcon: { color: '#fff', fontSize: 20, fontWeight: '800', height: 28 },
  tileName: { color: '#fff', fontSize: 12, fontWeight: '700' },
  tileCount: { color: 'rgba(255,255,255,0.7)', fontSize: 10, marginTop: 'auto' },
  chLogo: { borderRadius: 8, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  chLogoText: { color: '#fff', fontWeight: '800', fontSize: 11 },
  liveChip: { width: 190, height: 60, flexDirection: 'row', alignItems: 'center', gap: 8, padding: 10, borderRadius: 12, backgroundColor: C.surface, borderWidth: 2, borderColor: C.surface, marginRight: 12 },
  liveChipFocus: { borderColor: C.accent },
  liveDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: C.live },
  liveChipText: { color: C.text, fontWeight: '600', fontSize: 13, flex: 1 },
  row: { marginBottom: 6 },
  rowHead: { paddingHorizontal: PAD, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  rowTitle: { color: C.text, fontSize: 17, fontWeight: '700' },
  moreCard: { width: 104, height: POSTER_H, borderRadius: 10, backgroundColor: C.surface, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: 'transparent' },
  moreText: { color: C.accent, fontWeight: '700', fontSize: 13 },
  hero: { height: 300, marginBottom: 6 },
  heroBg: { position: 'absolute', right: 0, top: 0, bottom: 0, width: '70%', opacity: 0.55 },
  heroCard: { position: 'absolute', right: PAD + 30, top: 24, width: 160, height: 240, borderRadius: 12 },
  heroContent: { position: 'absolute', left: PAD, top: 40, width: '52%', gap: 6 },
  heroTitle: { color: '#fff', fontSize: 38, fontWeight: '800', letterSpacing: -1 },
  heroMeta: { color: C.text2, fontSize: 13 },
  heroPlot: { color: C.text2, fontSize: 13, lineHeight: 19 },
  dots: { position: 'absolute', right: PAD, bottom: 22, flexDirection: 'row', gap: 6 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.35)' },
  dotActive: { width: 22, backgroundColor: C.accent },
});
