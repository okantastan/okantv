import { StatusBar } from 'expo-status-bar';
import { StyleSheet, Text, View } from 'react-native';
import { AppProvider, useApp, type Route } from './src/AppContext';
import { Btn, Focusable, Spinner } from './src/components/ui';
import Browse from './src/screens/Browse';
import Grid from './src/screens/Grid';
import Home from './src/screens/Home';
import LiveTV from './src/screens/LiveTV';
import Login from './src/screens/Login';
import MovieDetail from './src/screens/MovieDetail';
import MyList from './src/screens/MyList';
import Player from './src/screens/Player';
import Search from './src/screens/Search';
import Settings from './src/screens/Settings';
import ShowDetail from './src/screens/ShowDetail';
import { C, PAD } from './src/theme';

const TABS: { label: string; route: Route; match: Route['name'][] }[] = [
  { label: 'Ana Sayfa', route: { name: 'home' }, match: ['home'] },
  { label: 'Filmler', route: { name: 'movies' }, match: ['movies', 'movie'] },
  { label: 'Diziler', route: { name: 'series' }, match: ['series', 'show'] },
  { label: 'Canlı TV', route: { name: 'live' }, match: ['live'] },
  { label: 'Ara', route: { name: 'search' }, match: ['search'] },
  { label: 'Listem', route: { name: 'list' }, match: ['list'] },
  { label: 'Ayarlar', route: { name: 'settings' }, match: ['settings'] },
];

function TopNav() {
  const { route, go } = useApp();
  return (
    <View style={styles.nav}>
      <Text style={styles.logo}>
        okan<Text style={{ color: C.accent }}>tv</Text>
      </Text>
      {TABS.map((t) => {
        const active = t.match.includes(route.name);
        return (
          <Focusable key={t.label} onPress={() => go(t.route)} style={[styles.tab, active && styles.tabActive]} focusStyle={styles.tabFocus} scale={1.04}>
            {(f) => <Text style={[styles.tabText, active && { color: '#fff', fontWeight: '700' }, f && { color: C.bg }]}>{t.label}</Text>}
          </Focusable>
        );
      })}
    </View>
  );
}

function Screen() {
  const { ready, account, library, loading, error, route, player, refresh, logout } = useApp();

  if (!ready) return <Spinner />;
  if (!account) return <Login />;
  if (!library) {
    if (error)
      return (
        <View style={styles.center}>
          <Text style={styles.error}>{error}</Text>
          <View style={{ flexDirection: 'row', gap: 12, marginTop: 16 }}>
            <Btn label="Tekrar dene" primary preferred onPress={refresh} />
            <Btn label="Farklı hesap" onPress={logout} />
          </View>
        </View>
      );
    return <Spinner label={loading ?? 'Yükleniyor…'} />;
  }

  let page;
  switch (route.name) {
    case 'home':
      page = <Home />;
      break;
    case 'movies':
      page = <Browse key="m" kind="movie" />;
      break;
    case 'series':
      page = <Browse key="s" kind="series" />;
      break;
    case 'live':
      page = <LiveTV />;
      break;
    case 'search':
      page = <Search />;
      break;
    case 'list':
      page = <MyList />;
      break;
    case 'settings':
      page = <Settings />;
      break;
    case 'movie':
      page = <MovieDetail key={route.id} id={route.id} />;
      break;
    case 'show':
      page = <ShowDetail key={route.id} id={route.id} />;
      break;
    case 'grid':
      page = <Grid key={`${route.kind}${route.catId}${route.genre}`} {...route} />;
      break;
  }

  return (
    <View style={styles.shell}>
      {player ? (
        <Player req={player} />
      ) : (
        <>
          <TopNav />
          <View style={{ flex: 1 }}>{page}</View>
        </>
      )}
    </View>
  );
}

export default function App() {
  return (
    <AppProvider>
      <StatusBar hidden />
      <Screen />
    </AppProvider>
  );
}

const styles = StyleSheet.create({
  shell: { flex: 1, backgroundColor: C.bg },
  center: { flex: 1, backgroundColor: C.bg, alignItems: 'center', justifyContent: 'center', padding: 40 },
  error: { color: '#ffc9c4', fontSize: 15, textAlign: 'center' },
  nav: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: PAD, paddingTop: 14, paddingBottom: 6, gap: 4 },
  logo: { color: C.text, fontSize: 22, fontWeight: '800', marginRight: 18 },
  tab: { paddingHorizontal: 12, height: 30, borderRadius: 15, justifyContent: 'center' },
  tabActive: { backgroundColor: C.surface2 },
  tabFocus: { backgroundColor: '#fff' },
  tabText: { color: C.muted, fontSize: 13, fontWeight: '500' },
});
