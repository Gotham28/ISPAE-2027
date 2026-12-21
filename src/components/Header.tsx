import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Menu, TreePalm, X } from 'lucide-react';
import { EVENT_FACTS } from '../config/event';
import { abbreviated, withoutYear } from '../data/conference';
import { REGISTER_CTA_LABEL } from '../data/landing';

export type PageView = 'home' | 'programme' | 'workshops' | 'faculty' | 'venue' | 'about' | 'abstracts' | 'contact' | 'terms';

interface HeaderProps {
  currentView: PageView;
  onNavigate: (view: PageView) => void;
}

const NAV_ITEMS: { view: PageView; label: string }[] = [
  { view: 'home', label: 'Home' },
  { view: 'about', label: 'About' },
  { view: 'programme', label: 'Programme' },
  { view: 'workshops', label: 'PET & Workshops' },
  { view: 'faculty', label: 'Faculty' },
  { view: 'abstracts', label: 'Abstracts' },
  { view: 'venue', label: 'Venue & Travel' },
];

export function Header({ currentView, onNavigate }: HeaderProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [scrolledPastHero, setScrolledPastHero] = useState(false);
  const drawer = useRef<HTMLDialogElement>(null);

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
    const closeDrawer = () => drawer.current?.close();
    window.addEventListener('popstate', closeDrawer);
    return () => window.removeEventListener('popstate', closeDrawer);
  }, []);

  const go = (view: PageView) => {
    drawer.current?.close();
    onNavigate(view);
  };

  const isHeroOverlay = currentView === 'home';

  return (
    <>
      <header
        className={`tana-header ${isHeroOverlay ? (scrolledPastHero ? 'is-scrolled' : 'is-overlay') : 'is-solid'}`}
      >
        <div className="tana-header-inner">
          <button className="brand" onClick={() => go('home')} aria-label="ISPAE 2027 home">
            <TreePalm size={38} strokeWidth={1.4} />
            <span>ISPAE 2027<small>10th Biennial Meeting</small></span>
          </button>
          <nav className="tana-nav" aria-label="Primary navigation">
            {NAV_ITEMS.map((item) => (
              <button
                key={item.view}
                type="button"
                className={`tana-nav-link ${currentView === item.view ? 'is-active' : ''}`}
                aria-current={currentView === item.view ? 'page' : undefined}
                onClick={() => go(item.view)}
              >
                {item.label}
              </button>
            ))}
          </nav>

          <button className="gold-button" onClick={() => go('contact')}>
            {REGISTER_CTA_LABEL} <ArrowRight size={16} />
          </button>
          <div className="tana-mobile-bar">
            <button
              type="button"
              className="tana-mobile-menu-btn"
              aria-label="Open navigation menu"
              aria-expanded={mobileOpen}
              onClick={() => {
                drawer.current?.showModal();
                setMobileOpen(true);
              }}
            >
              <Menu size={20} />
            </button>
          </div>
        </div>
      </header>

      <dialog
        ref={drawer}
        className="drawer-backdrop"
        aria-label="Mobile navigation"
        onClose={() => setMobileOpen(false)}
        onClick={() => drawer.current?.close()}
      >
        <div className="drawer-panel" onClick={(e) => e.stopPropagation()}>
          <div className="drawer-top">
            <span style={{ fontFamily: 'var(--font-display)', fontSize: '26px', color: 'var(--coral)' }}>
              ISPAE 2027
            </span>
            <button
              type="button"
              className="drawer-close"
              aria-label="Close navigation menu"
              onClick={() => drawer.current?.close()}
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
            <li><button type="button" onClick={() => go('contact')}>Registration &amp; contact</button></li>
          </ul>

          <p className="drawer-footer-meta">
            {abbreviated(EVENT_FACTS.meetingDates)} · Kovalam · PET {abbreviated(withoutYear(EVENT_FACTS.petDates))} at Poovar · Hosted by {EVENT_FACTS.hosts}
          </p>
        </div>
      </dialog>
    </>
  );
}
