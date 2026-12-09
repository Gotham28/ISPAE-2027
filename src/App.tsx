import { useCallback, useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { Header, type PageView } from './components/Header';
import { Footer } from './components/Footer';
import { LoadingScreen } from './components/LoadingScreen';
import { HomePage } from './pages/HomePage';
import { ProgrammePage } from './pages/ProgrammePage';
import { WorkshopsPage } from './pages/WorkshopsPage';
import { FacultyPage } from './pages/FacultyPage';
import { VenuePage } from './pages/VenuePage';
import { AboutPage } from './pages/AboutPage';
import { ContactPage } from './pages/ContactPage';
import { EVENT_2027, type LeadershipMessage } from './data/conference';
import { useSectionReveal } from './hooks/useSectionReveal';

const PATH_TO_VIEW: Record<string, PageView> = {
  '/': 'home',
  '/programme': 'programme',
  '/workshops': 'workshops',
  '/faculty': 'faculty',
  '/venue': 'venue',
  '/about': 'about',
  '/contact': 'contact',
};

const VIEW_TO_PATH: Record<PageView, string> = {
  home: '/',
  programme: '/programme',
  workshops: '/workshops',
  faculty: '/faculty',
  venue: '/venue',
  about: '/about',
  contact: '/contact',
};

function getInitialView(): PageView {
  const path = window.location.pathname.replace(/\/+$/, '') || '/';
  return PATH_TO_VIEW[path] ?? 'home';
}

export function App() {
  const [view, setView] = useState<PageView>(getInitialView);
  const [routeFilter, setRouteFilter] = useState<string>('');
  const [posterModalOpen, setPosterModalOpen] = useState(false);
  const [activeMessage, setActiveMessage] = useState<LeadershipMessage | null>(null);
  const [assetsLoaded, setAssetsLoaded] = useState(false);
  const [showLoader, setShowLoader] = useState(true);
  const [heroReady, setHeroReady] = useState<boolean>(false);

  useSectionReveal(view);

  const handleLoaderComplete = useCallback(() => {
    setAssetsLoaded(true);
    window.setTimeout(() => setShowLoader(false), 480);
  }, []);

  useEffect(() => {
    if (!assetsLoaded || heroReady) return;
    const reduceMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduceMotion) {
      setHeroReady(true);
      return;
    }
    let raf1 = 0;
    let raf2 = 0;
    raf1 = window.requestAnimationFrame(() => {
      raf2 = window.requestAnimationFrame(() => {
        setHeroReady(true);
      });
    });
    return () => {
      if (raf1) window.cancelAnimationFrame(raf1);
      if (raf2) window.cancelAnimationFrame(raf2);
    };
  }, [assetsLoaded, heroReady]);

  useEffect(() => {
    const onPopState = () => setView(getInitialView());
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    if (!posterModalOpen && !activeMessage) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPosterModalOpen(false);
        setActiveMessage(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [posterModalOpen, activeMessage]);

  const navigate = (nextView: PageView, filterQuery = '') => {
    setView(nextView);
    setRouteFilter(filterQuery);
    const nextPath = VIEW_TO_PATH[nextView];
    if (window.location.pathname !== nextPath) {
      window.history.pushState(null, '', nextPath);
    }
    window.scrollTo(0, 0);
  };

  return (
    <div>
      {showLoader && <LoadingScreen onComplete={handleLoaderComplete} />}
      <Header currentView={view} onNavigate={navigate} heroReady={heroReady} />

      <main key={view} className={view === 'home' ? undefined : 'view-enter'}>
        {view === 'home' && (
          <HomePage
            heroReady={heroReady}
            onNavigate={navigate}
            onOpenPoster={() => setPosterModalOpen(true)}
            onOpenMessage={(msg) => setActiveMessage(msg)}
          />
        )}
        {view === 'programme' && (
          <ProgrammePage onNavigate={navigate} initialQuery={routeFilter} />
        )}
        {view === 'workshops' && <WorkshopsPage initialTrackId={routeFilter} />}
        {view === 'faculty' && <FacultyPage initialQuery={routeFilter} />}
        {view === 'venue' && <VenuePage />}
        {view === 'about' && <AboutPage onOpenPoster={() => setPosterModalOpen(true)} />}
        {view === 'contact' && <ContactPage />}
      </main>

      <Footer onNavigate={navigate} onOpenPoster={() => setPosterModalOpen(true)} />

      {posterModalOpen && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Official 2027 Conference Poster"
          onClick={() => setPosterModalOpen(false)}
        >
          <div className="modal-card" style={{ maxWidth: '640px' }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h3>{EVENT_2027.title} — Official Flyer</h3>
              <button
                type="button"
                className="drawer-close"
                aria-label="Close poster modal"
                onClick={() => setPosterModalOpen(false)}
              >
                <X size={20} />
              </button>
            </div>
            <img
              src={EVENT_2027.posterPath}
              alt="10th ISPAE Biennial Meeting 2027 Official Flyer"
              style={{ width: '100%', borderRadius: '0px' }}
            />
          </div>
        </div>
      )}

      {activeMessage && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={`Welcome message from ${activeMessage.name}`}
          onClick={() => setActiveMessage(null)}
        >
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <div>
                <h3>{activeMessage.name}</h3>
                <p style={{ fontSize: '13px', color: 'var(--muted)', marginTop: '4px' }}>
                  {activeMessage.role} · {activeMessage.editionBadge}
                </p>
              </div>
              <button
                type="button"
                className="drawer-close"
                aria-label="Close welcome letter"
                onClick={() => setActiveMessage(null)}
              >
                <X size={20} />
              </button>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', fontSize: '15px', lineHeight: 1.65 }}>
              {activeMessage.paragraphs.map((para, i) => (
                <p key={i}>{para}</p>
              ))}
              <p style={{ fontWeight: 600, marginTop: '6px' }}>{activeMessage.signOff}</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
export default App;
