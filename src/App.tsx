import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { Header, type AnyView, type PageView } from './components/Header';
import { scrollWindowTo } from './smoothScroll';
import { Footer } from './components/Footer';
import { AbstractsPage, PresenterConfirmationPage } from './pages/AbstractsPage';
import { HomePage } from './pages/HomePage';
import { ProgrammePage } from './pages/ProgrammePage';
import { WorkshopsPage } from './pages/WorkshopsPage';
import { PetPage } from './pages/PetPage';
import { FacultyPage } from './pages/FacultyPage';
import { VenuePage } from './pages/VenuePage';
import { AboutPage } from './pages/AboutPage';
import { ContactPage } from './pages/ContactPage';
import { SecretariatPage } from './pages/SecretariatPage';
import { TermsPage } from './pages/TermsPage';
import { MyConferencePage } from './pages/MyConferencePage';
import { NotFoundPage } from './pages/NotFoundPage';
import { applyHead } from './config/seo';
import { EVENT_2027 } from './data/conference';
import { HOTEL_PAGE_PUBLISHED, HOTEL_PATH, hotelPageVisible } from './data/hotel';
import { useSectionReveal } from './hooks/useSectionReveal';
import { transitionView } from './transitionView';
import { UnniGuide } from './components/UnniGuide';
import { Planner } from './components/Planner';
import './styles/experience.css';

const PATH_TO_VIEW: Record<string, AnyView> = {
  '/': 'home',
  '/programme': 'programme',
  '/workshops': 'workshops',
  '/pet': 'pet',
  '/faculty': 'faculty',
  '/venue': 'venue',
  '/abstracts': 'abstracts',
  '/abstracts/presenter': 'presenter',
  '/about': 'about',
  '/register': 'contact',
  '/contact': 'secretariat',
  '/terms': 'terms',
  '/my-conference': 'my-conference',
};

const VIEW_TO_PATH: Record<AnyView, string> = {
  home: '/',
  programme: '/programme',
  workshops: '/workshops',
  pet: '/pet',
  faculty: '/faculty',
  venue: '/venue',
  abstracts: '/abstracts',
  presenter: '/abstracts/presenter',
  about: '/about',
  contact: '/register',
  secretariat: '/contact',
  terms: '/terms',
  'my-conference': '/my-conference',
};

// Part of the Venue view: the header, the guide and the passport stamp treat it as Venue & Travel.
const HotelPage = hotelPageVisible(HOTEL_PAGE_PUBLISHED, import.meta.env.DEV) ? lazy(() => import('./pages/HotelPage')) : null;

const currentPath = () => window.location.pathname.replace(/\/+$/, '') || '/';
const isHotelPath = () => currentPath() === HOTEL_PATH;
const viewAt = (path: string): AnyView | undefined =>
  Object.hasOwn(PATH_TO_VIEW, path) ? PATH_TO_VIEW[path] : undefined;
const isMissing = () => !isHotelPath() && !viewAt(currentPath());

function getInitialView(): AnyView {
  const path = currentPath();
  if (path === HOTEL_PATH) {
    if (!HotelPage) window.history.replaceState(window.history.state, '', VIEW_TO_PATH.venue);
    return 'venue';
  }
  // An unknown address shows the not-found page. The guide then says what it says on the terms page.
  return viewAt(path) ?? 'terms';
}

const nothing = () => {};

/** One page as plain HTML, written after the build for search engines and readers without JavaScript. */
export function StaticPage({ path }: { path: string }) {
  const hotel = path === HOTEL_PATH && HotelPage;
  const view = hotel ? 'venue' : viewAt(path);
  return (
    <>
      <Header currentView={view ?? 'terms'} onNavigate={nothing} paths={VIEW_TO_PATH} />
      <main>
        {hotel ? <HotelPage />
          : view ? <PageContent view={view} routeFilter="" navigate={nothing} openPoster={nothing}
            openHotel={HOTEL_PAGE_PUBLISHED ? nothing : undefined} />
            : <NotFoundPage onHome={nothing} />}
      </main>
      <Footer onNavigate={nothing} onOpenPoster={nothing} paths={VIEW_TO_PATH} />
    </>
  );
}

interface PageContentProps {
  view: AnyView;
  routeFilter: string;
  navigate: (view: PageView, filterQuery?: string) => void;
  openPoster: () => void;
  openHotel?: () => void;
}

function PageContent({ view, routeFilter, navigate, openPoster, openHotel }: PageContentProps) {
  switch (view) {
    case 'home': return <HomePage onNavigate={navigate} onOpenPoster={openPoster} onOpenHotel={openHotel} />;
    case 'programme': return <ProgrammePage onNavigate={navigate} initialQuery={routeFilter} />;
    case 'workshops': return <WorkshopsPage initialTrackId={routeFilter} />;
    case 'pet': return <PetPage />;
    case 'faculty': return <FacultyPage initialQuery={routeFilter} />;
    case 'abstracts': return <AbstractsPage onNavigate={navigate} />;
    case 'presenter': return <PresenterConfirmationPage />;
    case 'venue': return <VenuePage section={routeFilter} onOpenHotel={openHotel} />;
    case 'about': return <AboutPage onOpenPoster={openPoster} />;
    case 'contact': return <ContactPage onNavigate={navigate} />;
    case 'secretariat': return <SecretariatPage onNavigate={navigate} />;
    case 'terms': return <TermsPage />;
    case 'my-conference': return <MyConferencePage />;
  }
}

export function App() {
  const [view, setView] = useState<AnyView>(getInitialView);
  const [routeFilter, setRouteFilter] = useState('');
  const [hotelOpen, setHotelOpen] = useState(isHotelPath);
  const [missing, setMissing] = useState(isMissing);
  const plan = useRef<(() => void) | null>(null);
  const poster = useRef<HTMLDialogElement>(null);
  const hotel = HotelPage !== null && view === 'venue' && hotelOpen;
  const page = missing ? 'missing' : hotel ? 'hotel' : view;
  useSectionReveal(page);
  useEffect(() => applyHead(window.location.pathname), [page]);

  useEffect(() => {
    const fine = matchMedia('(hover: hover) and (pointer: fine)');
    const targets = '.gold-button, .btn-lime, .travel-gallery article, .portrait-card';
    const move = (event: PointerEvent) => {
      if (!fine.matches || !(event.target instanceof Element)) return;
      const el = event.target.closest<HTMLElement>(targets);
      if (!el) return;
      const rect = el.getBoundingClientRect();
      el.style.setProperty('--mx', String((event.clientX - rect.left) / rect.width - 0.5));
      el.style.setProperty('--my', String((event.clientY - rect.top) / rect.height - 0.5));
    };
    document.addEventListener('pointermove', move, { passive: true });
    return () => document.removeEventListener('pointermove', move);
  }, []);

  useEffect(() => {
    const onPopState = (event: PopStateEvent) => {
      const nextView = getInitialView();
      document.querySelectorAll<HTMLDialogElement>('dialog[open]').forEach(dialog => dialog.close());
      transitionView(() => {
        setView(nextView);
        setHotelOpen(isHotelPath());
        setMissing(isMissing());
        setRouteFilter(event.state?.filterQuery ?? '');
      });
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = (nextView: PageView, filterQuery = '') => {
    const nextPath = VIEW_TO_PATH[nextView];
    if (nextView === view && filterQuery === routeFilter && window.location.pathname === nextPath) {
      if (filterQuery === 'stays') {
        document.getElementById('stay-title')?.scrollIntoView({ block: 'center' });
        return;
      }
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
      setHotelOpen(false);
      setMissing(false);
      setRouteFilter(filterQuery);
      scrollWindowTo(0, false);
    });
  };

  const openHotel = () => {
    window.history.pushState({ filterQuery: '' }, '', HOTEL_PATH);
    transitionView(() => {
      setView('venue');
      setHotelOpen(true);
      setMissing(false);
      setRouteFilter('');
      scrollWindowTo(0, false);
    });
  };

  const openPoster = () => poster.current?.showModal();

  return (
    <div>
      <UnniGuide view={view === 'my-conference' ? 'contact' : view} navigate={navigate} showPlan={() => plan.current?.()} />
      <Planner controls={plan} />
      <div className="reading-line" aria-hidden="true" />
      <Header currentView={view} onNavigate={navigate} paths={VIEW_TO_PATH} />

      <main key={page} className={page === 'home' || page === 'hotel' ? undefined : 'view-enter'}>
        {missing ? <NotFoundPage onHome={() => navigate('home')} />
          : hotel ? <Suspense fallback={<div style={{ minHeight: '100svh', background: '#1c0306' }} />}><HotelPage /></Suspense>
            : <PageContent view={view} routeFilter={routeFilter} navigate={navigate} openPoster={openPoster}
              openHotel={HotelPage ? openHotel : undefined} />}
      </main>

      <Footer onNavigate={navigate} onOpenPoster={openPoster} paths={VIEW_TO_PATH} />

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
    </div>
  );
}
export default App;
