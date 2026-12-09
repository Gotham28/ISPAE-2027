import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { Menu, X } from 'lucide-react';

export type PageView = 'home' | 'programme' | 'workshops' | 'faculty' | 'venue' | 'about' | 'contact';

interface HeaderProps {
  currentView: PageView;
  onNavigate: (view: PageView) => void;
  heroReady?: boolean;
}

const NAV_ITEMS: { view: PageView; label: string }[] = [
  { view: 'home', label: 'HOME' },
  { view: 'programme', label: 'PROGRAMME' },
  { view: 'workshops', label: 'WORKSHOPS' },
  { view: 'faculty', label: 'FACULTY' },
  { view: 'venue', label: 'VENUE' },
  { view: 'about', label: 'ABOUT' },
  { view: 'contact', label: 'REGISTER' },
];

export function Header({ currentView, onNavigate, heroReady = true }: HeaderProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [scrolledPastHero, setScrolledPastHero] = useState(false);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const closeRef = useRef<HTMLButtonElement | null>(null);
  const wasOpenRef = useRef(false);

  useEffect(() => {
    if (currentView !== 'home') {
      setScrolledPastHero(false);
      return;
    }
    let raf = 0;
    const update = () => {
      raf = 0;
      const heroEl = document.querySelector('.tana-hero');
      const heroH = heroEl ? heroEl.clientHeight : window.innerHeight || 800;
      setScrolledPastHero(window.scrollY >= heroH * 0.72);
    };
    const onScroll = () => {
      if (!raf) raf = window.requestAnimationFrame(update);
    };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (raf) window.cancelAnimationFrame(raf);
    };
  }, [currentView]);

  useEffect(() => {
    if (mobileOpen) {
      wasOpenRef.current = true;
      closeRef.current?.focus();
    } else if (wasOpenRef.current) {
      wasOpenRef.current = false;
      triggerRef.current?.focus();
    }
  }, [mobileOpen]);

  useEffect(() => {
    if (!mobileOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [mobileOpen]);

  const go = (view: PageView) => {
    setMobileOpen(false);
    onNavigate(view);
  };

  const isHeroOverlay = currentView === 'home';

  return (
    <>
      <header
        className={`tana-header ${isHeroOverlay ? (scrolledPastHero ? 'is-scrolled' : 'is-overlay') : 'is-solid'}`}
        data-hero-ready={heroReady ? 'true' : 'false'}
      >
        <div className="tana-header-inner">
          <nav className="tana-nav" aria-label="Primary navigation">
            {NAV_ITEMS.map((item, idx) => (
              <button
                key={item.view}
                type="button"
                className={`tana-nav-link ${currentView === item.view ? 'is-active' : ''}`}
                style={{ '--nav-idx': idx } as CSSProperties}
                onClick={() => go(item.view)}
              >
                {item.label}
              </button>
            ))}
          </nav>

          <div className="tana-mobile-bar">
            <button
              type="button"
              className="tana-mobile-brand"
              onClick={() => go('home')}
            >
              ISPAE 2027 · KERALAM
            </button>
            <button
              ref={triggerRef}
              type="button"
              className="tana-mobile-menu-btn"
              aria-label="Open navigation menu"
              aria-expanded={mobileOpen}
              onClick={() => setMobileOpen(true)}
            >
              <Menu size={20} />
            </button>
          </div>
        </div>
      </header>

      {mobileOpen && (
        <div
          className="drawer-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Mobile navigation"
          onClick={() => setMobileOpen(false)}
        >
          <div className="drawer-panel" onClick={(e) => e.stopPropagation()}>
            <div className="drawer-top">
              <span style={{ fontFamily: 'var(--font-display)', fontSize: '26px', color: 'var(--coral)' }}>
                ISPAE 2027
              </span>
              <button
                ref={closeRef}
                type="button"
                className="drawer-close"
                aria-label="Close navigation menu"
                onClick={() => setMobileOpen(false)}
              >
                <X size={20} />
              </button>
            </div>

            <ul className="drawer-list">
              {NAV_ITEMS.map((item) => (
                <li key={item.view}>
                  <button
                    type="button"
                    className={currentView === item.view ? 'is-active' : ''}
                    onClick={() => go(item.view)}
                  >
                    {item.label}
                  </button>
                </li>
              ))}
            </ul>

            <p className="drawer-footer-meta">
              15–17 Oct 2027 · Kovalam · PET 12–15 Oct at Poovar · Hosted by KAPE &amp; IAP TVM
            </p>
          </div>
        </div>
      )}
    </>
  );
}
