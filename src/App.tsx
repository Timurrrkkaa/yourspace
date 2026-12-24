import { AuthProvider, useAuth } from './context/AuthContext';
import { BoardsProvider } from './context/BoardsContext';
import { ChatsProvider, useChatsCtx } from './context/ChatsContext';
import { PostsProvider } from './context/PostsContext';
import { NewsProvider } from './context/NewsContext';
import { PrefsProvider } from './context/PrefsContext';
import { ToastProvider } from './context/ToastContext';
import { Icon, type IconName } from './components/Icon';
import { Welcome } from './pages/Welcome';
import { Setup } from './pages/Setup';
import { Today } from './pages/Today';
import { Boards } from './pages/Boards';
import { Feed } from './pages/Feed';
import { Social } from './pages/Social';
import { Profile } from './pages/Profile';
import { Legal } from './pages/Legal';
import { NotifsProvider } from './context/NotifsContext';
import { Bell } from './components/Bell';
import { OfflineBanner } from './components/Skeleton';
import { SearchButton } from './components/Search';
import { Avatar } from './components/Avatar';
import { trackLastSeen } from './lib/lastSeen';
import { useEdgeBack } from './lib/edgeBack';
import { BottomBar } from './components/BottomBar';
import { MoveBookmarks } from './components/MoveBookmarks';
import { Logo } from './components/Logo';
import { Splash } from './components/Splash';
import { VerifyEmail } from './components/VerifyEmail';
import { go, useRoute, type Page } from './lib/router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { t } from './lib/i18n';

const NAV: [Page, string, IconName][] = [
  ['today', 'Today', 'sun'], ['boards', 'Boards', 'grid'], ['feed', 'Feed', 'compass'], ['social', 'Social', 'users'], ['profile', 'Profile', 'user'],
];

function NavButtons({ page }: { page: Page }) {
  const { unreadCount } = useChatsCtx();
  return (
    <>
      {NAV.map(([k, label, icon]) => (
        <button key={k} className="navbtn" aria-current={page === k ? 'page' : undefined} onClick={() => go(k)}>
          <Icon name={icon} size={21} /><span>{t(label)}</span>{k === 'social' && unreadCount > 0 && <i className="nbadge" aria-label={t('{n} unread', { n: unreadCount })}>{unreadCount}</i>}
        </button>
      ))}
    </>
  );
}

function ProfileButton() {
  const { profile } = useAuth();
  if (!profile) return null;
  return <button className="ib" aria-label={t("Open your profile")} onClick={() => go('profile')}><Avatar name={profile.name} hue={profile.hue} photo={profile.photo} size={30} /></button>;
}

function useOnline() {
  const [on, setOn] = useState(() => navigator.onLine);
  useEffect(() => {
    const u = () => setOn(true), d = () => setOn(false);
    window.addEventListener('online', u); window.addEventListener('offline', d);
    return () => { window.removeEventListener('online', u); window.removeEventListener('offline', d); };
  }, []);
  return on;
}

function Shell() {
  const { page, id } = useRoute();
  const online = useOnline();
  const goBack = useCallback(() => go(page), [page]);
  useEdgeBack(!!id && (page === 'boards' || page === 'profile'), goBack);
  // Which way the screens slide: towards the tab you are going to.
  const order = NAV.map(n => n[0]);
  const move = useRef({ page, dir: '' });
  if (move.current.page !== page) move.current = { page, dir: order.indexOf(page) > order.indexOf(move.current.page) ? 'fwd' : 'back' };
  const me = useAuth().profile;
  useEffect(() => (me ? trackLastSeen(me.uid, me.hideLastSeen) : undefined), [me?.uid, me?.hideLastSeen]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <NotifsProvider>
    <BoardsProvider>
      <ChatsProvider>
      <PostsProvider>
      <div className="app">
        <a className="skip" href="#main" onClick={e => { e.preventDefault(); document.getElementById('main')?.focus(); }}>{t("Skip to content")}</a>
        <aside className="side" aria-label={t("Main navigation")}>
          <Logo />
          <div className="bellrow"><SearchButton /><Bell /></div>
          <nav style={{ display: 'grid', gap: 4 }}><NavButtons page={page} /></nav>
          <p className="tag">{t("Discover. Save. Share.")}</p>
        </aside>
        <div>
          <div className="topbar"><Logo /><div className="row" style={{ gap: 4 }}><SearchButton /><Bell /><ProfileButton /></div></div>
          <OfflineBanner online={online} />
          <main className="main" id="main" tabIndex={-1} key={page} data-dir={move.current.dir || undefined}>
            <div className="page">
              {page === 'today' && <Today />}
              {page === 'boards' && <Boards id={id} />}
              {page === 'feed' && <Feed />}
              {page === 'social' && <Social />}
              {page === 'profile' && <Profile />}
            </div>
          </main>
        </div>
      </div>
      <MoveBookmarks />
      <BottomBar pages={order} page={page}><NavButtons page={page} /></BottomBar>
      </PostsProvider>
      </ChatsProvider>
    </BoardsProvider>
    </NotifsProvider>
  );
}

function Gate() {
  const { configured, user, profile, loading } = useAuth();
  const [, bump] = useState(0);
  const [splashDone, setSplashDone] = useState(() => { try { return sessionStorage.getItem('ys.splash') === '1'; } catch { return false; } });
  const [skipped, setSkipped] = useState(() => { try { return sessionStorage.getItem('ys.skipverify') === '1'; } catch { return false; } });
  if (!configured) {
    return (
      <div className="wl-main min-h-screen">
        <div className="wl-in">
          <Logo big />
          <h1 style={{ fontSize: '1.75rem' }}>{t("Firebase is not configured")}</h1>
          <p className="sub" style={{ marginTop: 8 }}>{t("Copy")}{" "}<code>.env.example</code>{" "}{t("to")}{" "}<code>.env</code>{t(", fill in your Firebase web app config, then restart the dev server.")}</p>
        </div>
      </div>
    );
  }
  if (!splashDone) return <Splash ready={!loading} onDone={() => { try { sessionStorage.setItem('ys.splash', '1'); } catch { /* ignore */ } setSplashDone(true); }} />;
  if (loading) return <div className="min-h-screen grid place-items-center"><span className="sub">{t("Loading…")}</span></div>;
  if (!user) return <Welcome />;
  if (!user.emailVerified && !skipped) {
    return <VerifyEmail onDone={() => bump(n => n + 1)} onSkip={() => { try { sessionStorage.setItem('ys.skipverify', '1'); } catch { /* ignore */ } setSkipped(true); }} />;
  }
  if (!profile) return <Setup />;
  return <Shell />;
}

function useLegal() {
  const read = () => { const h = window.location.hash.replace(/^#\/?/, ''); return h === 'terms' || h === 'privacy' || h === 'rules' ? h : null; };
  const [k, setK] = useState<'terms' | 'privacy' | 'rules' | null>(read);
  useEffect(() => {
    const on = () => { setK(read()); window.scrollTo({ top: 0 }); };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return k;
}

export default function App() {
  const legal = useLegal();
  if (legal) return <Legal kind={legal} />;
  return (
    <ToastProvider>
      <PrefsProvider>
        <NewsProvider>
        <AuthProvider>
          <Gate />
        </AuthProvider>
        </NewsProvider>
      </PrefsProvider>
    </ToastProvider>
  );
}
