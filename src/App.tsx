import { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { Header, type PageView } from './components/Header';
import { scrollWindowTo } from './smoothScroll';
import { Footer } from './components/Footer';
import { AbstractsPage } from './pages/AbstractsPage';
import { HomePage } from './pages/HomePage';
import { ProgrammePage } from './pages/ProgrammePage';
import { WorkshopsPage } from './pages/WorkshopsPage';
import { FacultyPage } from './pages/FacultyPage';
import { VenuePage } from './pages/VenuePage';
import { AboutPage } from './pages/AboutPage';
import { ContactPage } from './pages/ContactPage';
import { TermsPage } from './pages/TermsPage';
import { EVENT_2027, type LeadershipMessage } from './data/conference';
import { useSectionReveal } from './hooks/useSectionReveal';
import { transitionView } from './transitionView';

const PATH_TO_VIEW: Record<string, PageView> = {
  '/': 'home',
  '/programme': 'programme',
  '/workshops': 'workshops',
  '/faculty': 'faculty',
  '/venue': 'venue',
  '/abstracts': 'abstracts',
  '/about': 'about',
  '/contact': 'contact',
  '/terms': 'terms',
};

const VIEW_TO_PATH: Record<PageView, string> = {
  home: '/',
  programme: '/programme',
  workshops: '/workshops',
  faculty: '/faculty',
  venue: '/venue',
  abstracts: '/abstracts',
  about: '/about',
  contact: '/contact',
  terms: '/terms',
};

function getInitialView(): PageView {
  const path = window.location.pathname.replace(/\/+$/, '') || '/';
  return PATH_TO_VIEW[path] ?? 'home';
}

export function App() {
  const [view, setView] = useState<PageView>(getInitialView);
  const [routeFilter, setRouteFilter] = useState<string>('');
  const poster = useRef<HTMLDialogElement>(null);
  const letter = useRef<HTMLDialogElement>(null);
  const [activeMessage, setActiveMessage] = useState<LeadershipMessage | null>(null);
  useSectionReveal(view);

  useEffect(() => {
    const onPopState = (event: PopStateEvent) => {
      const nextView = getInitialView();
      poster.current?.close();
      letter.current?.close();
      transitionView(() => {
        setView(nextView);
        setRouteFilter(event.state?.filterQuery ?? '');
      });
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = (nextView: PageView, filterQuery = '') => {
    const nextPath = VIEW_TO_PATH[nextView];
    if (nextView === view && filterQuery === routeFilter && window.location.pathname === nextPath) {
      scrollWindowTo(0, !window.matchMedia('(prefers-reduced-motion: reduce)').matches);
      return;
    }
    if (window.location.pathname === nextPath) {
      window.history.replaceState({ filterQuery }, '', nextPath);
    } else {
      window.history.pushState({ filterQuery }, '', nextPath);
    }
    transitionView(() => {
      setView(nextView);
      setRouteFilter(filterQuery);
      scrollWindowTo(0, false);
    });
  };

  const openPoster = () => poster.current?.showModal();

  return (
    <div>
      <Header currentView={view} onNavigate={navigate} />

      <main key={view} className={view === 'home' ? undefined : 'view-enter'}>
        {view === 'home' && (
          <HomePage
            onNavigate={navigate}
            onOpenPoster={openPoster}
            onOpenMessage={(msg) => {
              setActiveMessage(msg);
              letter.current?.showModal();
            }}
          />
        )}
        {view === 'programme' && (
          <ProgrammePage onNavigate={navigate} initialQuery={routeFilter} />
        )}
        {view === 'workshops' && <WorkshopsPage initialTrackId={routeFilter} />}
        {view === 'faculty' && <FacultyPage initialQuery={routeFilter} />}
        {view === 'abstracts' && <AbstractsPage onNavigate={navigate} />}
        {view === 'venue' && <VenuePage />}
        {view === 'about' && <AboutPage onOpenPoster={openPoster} />}
        {view === 'contact' && <ContactPage onNavigate={navigate} />}
        {view === 'terms' && <TermsPage />}
      </main>

      <Footer onNavigate={navigate} onOpenPoster={openPoster} />

      <dialog
        ref={poster}
        className="modal-backdrop"
        aria-label="Official 2027 Conference Poster"
        onClick={() => poster.current?.close()}
      >
        <div className="modal-card" style={{ maxWidth: '640px' }} onClick={(e) => e.stopPropagation()}>
          <div className="modal-head">
            <h3>{EVENT_2027.title} — Official Flyer</h3>
            <button
              type="button"
              className="drawer-close"
              aria-label="Close poster modal"
              onClick={() => poster.current?.close()}
            >
              <X size={20} />
            </button>
          </div>
          <img
            src={EVENT_2027.posterPath}
            loading="lazy"
            width="1066"
            height="1600"
            alt="10th ISPAE Biennial Meeting 2027 Official Flyer"
            style={{ width: '100%', height: 'auto' }}
          />
        </div>
      </dialog>

      <dialog
        ref={letter}
        className="modal-backdrop"
        aria-label={activeMessage ? `Welcome message from ${activeMessage.name}` : 'Welcome letter'}
        onClick={() => letter.current?.close()}
      >
        {activeMessage && (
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
                onClick={() => letter.current?.close()}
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
        )}
      </dialog>
    </div>
  );
}
export default App;
