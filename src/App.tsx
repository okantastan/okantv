import { useEffect } from 'react';
import { AppProvider, useApp } from './app/AppContext';
import Header from './components/Header';
import PlayerOverlay from './components/PlayerOverlay';
import Browse from './pages/Browse';
import CategoryGrid from './pages/CategoryGrid';
import Home from './pages/Home';
import LiveTV from './pages/LiveTV';
import Login from './pages/Login';
import MovieDetail from './pages/MovieDetail';
import MyList from './pages/MyList';
import Search from './pages/Search';
import Settings from './pages/Settings';
import ShowDetail from './pages/ShowDetail';

function Screen() {
  const { account, library, loading, error, route, player, refresh, back, canGoBack, logout } = useApp();

  // Fare geri tuşu / Alt+Sol ile geri git
  useEffect(() => {
    const onMouse = (e: MouseEvent) => {
      if (e.button === 3 && canGoBack) back();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey && e.key === 'ArrowLeft' && canGoBack) back();
    };
    window.addEventListener('mouseup', onMouse);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mouseup', onMouse);
      window.removeEventListener('keydown', onKey);
    };
  }, [back, canGoBack]);

  if (!account || (!library && !loading && error)) {
    if (account && error) {
      return (
        <div className="login">
          <div className="login-card">
            <div className="logo big">
              okan<span>tv</span>
            </div>
            <div className="inline-error">{error}</div>
            <button className="btn btn-primary btn-lg full" onClick={refresh}>
              Tekrar dene
            </button>
            <button className="btn btn-ghost full" onClick={logout}>
              Farklı hesapla giriş yap
            </button>
          </div>
        </div>
      );
    }
    return <Login />;
  }

  if (!library) {
    return (
      <div className="splash">
        <div className="logo big">
          okan<span>tv</span>
        </div>
        <div className="video-spinner static" />
        <p className="muted">{loading}</p>
        <p className="muted small">Büyük listelerde ilk yükleme biraz sürebilir, sonraki açılışlar anında olur.</p>
      </div>
    );
  }

  let page;
  switch (route.name) {
    case 'home':
      page = <Home />;
      break;
    case 'movies':
      page = <Browse kind="movie" />;
      break;
    case 'series':
      page = <Browse kind="series" />;
      break;
    case 'live':
      page = <LiveTV initialCat={route.catId} />;
      break;
    case 'list':
      page = <MyList />;
      break;
    case 'search':
      page = <Search q={route.q} />;
      break;
    case 'movie':
      page = <MovieDetail key={route.id} id={route.id} />;
      break;
    case 'show':
      page = <ShowDetail key={route.id} id={route.id} />;
      break;
    case 'category':
      page = <CategoryGrid key={route.kind + route.catId} kind={route.kind} catId={route.catId} />;
      break;
    case 'genre':
      page = <CategoryGrid key={'g' + route.kind + route.genre} kind={route.kind} genre={route.genre} />;
      break;
    case 'settings':
      page = <Settings />;
      break;
  }

  return (
    <div className="shell">
      <Header />
      {loading && <div className="top-progress" title={loading} />}
      <main>{page}</main>
      {player && <PlayerOverlay req={player} />}
    </div>
  );
}

export default function App() {
  return (
    <AppProvider>
      <Screen />
    </AppProvider>
  );
}
