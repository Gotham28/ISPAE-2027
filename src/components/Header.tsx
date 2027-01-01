import { useEffect, useRef, useState, type AnchorHTMLAttributes } from 'react';
import { ArrowRight, Menu, X } from 'lucide-react';
import { ConferenceLogo } from './ConferenceLogo';
import { EVENT_FACTS } from '../config/event';
import { abbreviated } from '../data/conference';
import { REGISTER_CTA_LABEL } from '../data/landing';

export type PageView = 'home' | 'programme' | 'pet' | 'workshops' | 'faculty' | 'venue' | 'about' | 'abstracts' | 'presenter' | 'contact' | 'secretariat' | 'terms';

/** Every page. My Conference is reached by its links only: the menu and the guide do not lead there. */
export type AnyView = PageView | 'my-conference';

interface HeaderProps {
  currentView: AnyView;
  onNavigate: (view: PageView) => void;
  paths: Record<PageView, string>;
}

/** A real link, so search engines can follow it and it opens in a new tab. A plain click changes page without a reload. */
export function PageLink({ onGo, ...link }: { href: string; onGo: () => void } & Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'onClick'>) {
  return <a {...link} onClick={(event) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    onGo();
  }} />;
}

const NAV_ITEMS: { view: PageView; label: string }[] = [
  { view: 'home', label: 'Home' },
  { view: 'about', label: 'About' },
  { view: 'programme', label: 'Programme' },
  { view: 'pet', label: 'PET' },
  { view: 'workshops', label: 'Workshops' },
  { view: 'faculty', label: 'Faculty' },
  { view: 'abstracts', label: 'Abstracts' },
  { view: 'venue', label: 'Venue & Travel' },
];

export function Header({ currentView, onNavigate, paths }: HeaderProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [scrolledPastHero, setScrolledPastHero] = useState(false);
  const [hidden, setHidden] = useState(false);
  const hovered = useRef(false);
  const hideTimer = useRef(0);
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
    const HIDE_AFTER_MS = 2500;
    const TOP_ZONE = 100;
    let lastY = window.scrollY;
    const clearTimer = () => {
      if (hideTimer.current) {
        window.clearTimeout(hideTimer.current);
        hideTimer.current = 0;
      }
    };
    const scheduleHide = () => {
      clearTimer();
      hideTimer.current = window.setTimeout(() => {
        if (window.scrollY > TOP_ZONE && !hovered.current && !drawer.current?.open) {
          setHidden(true);
        }
      }, HIDE_AFTER_MS);
    };
    const onScroll = () => {
      const y = window.scrollY;
      const delta = y - lastY;
      lastY = y;
      if (y <= TOP_ZONE || drawer.current?.open) {
        clearTimer();
        setHidden(false);
        return;
      }
      if (delta < -6) {
        setHidden(false);
        scheduleHide();
      } else if (delta > 6 && !hovered.current) {
        clearTimer();
        setHidden(true);
      }
    };
    clearTimer();
    setHidden(window.scrollY > TOP_ZONE && !drawer.current?.open);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      clearTimer();
      window.removeEventListener('scroll', onScroll);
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
        className={`tana-header ${isHeroOverlay ? (scrolledPastHero ? 'is-scrolled' : 'is-overlay') : 'is-solid'}${hidden && !mobileOpen ? ' is-hidden' : ''}`}
        onMouseEnter={() => { hovered.current = true; if (hideTimer.current) { window.clearTimeout(hideTimer.current); hideTimer.current = 0; } }}
        onMouseLeave={() => {
          hovered.current = false;
          if (window.scrollY > 100 && !mobileOpen) {
            if (hideTimer.current) window.clearTimeout(hideTimer.current);
            hideTimer.current = window.setTimeout(() => { if (window.scrollY > 100 && !hovered.current && !drawer.current?.open) setHidden(true); }, 2500);
          }
        }}
        onFocus={() => { hovered.current = true; setHidden(false); if (hideTimer.current) { window.clearTimeout(hideTimer.current); hideTimer.current = 0; } }}
        onBlur={(e) => {
          if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
          hovered.current = false;
          if (window.scrollY > 100 && !mobileOpen) {
            if (hideTimer.current) window.clearTimeout(hideTimer.current);
            hideTimer.current = window.setTimeout(() => { if (window.scrollY > 100 && !hovered.current && !drawer.current?.open) setHidden(true); }, 2500);
          }
        }}
      >
        <div className="tana-header-inner">
          <PageLink className="brand" href={paths.home} onGo={() => go('home')} aria-label="ISPAE 2027 home">
            <ConferenceLogo />
          </PageLink>
          <nav className="tana-nav" aria-label="Primary navigation">
            {NAV_ITEMS.map((item) => (
              <PageLink
                key={item.view}
                href={paths[item.view]}
                className={`tana-nav-link ${currentView === item.view ? 'is-active' : ''}`}
                aria-current={currentView === item.view ? 'page' : undefined}
                onGo={() => go(item.view)}
              >
                {item.label}
              </PageLink>
            ))}
          </nav>

          <PageLink className="gold-button" href={paths.contact} onGo={() => go('contact')}>
            {REGISTER_CTA_LABEL} <ArrowRight size={16} />
          </PageLink>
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
            <ConferenceLogo />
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
                <PageLink
                  href={paths[item.view]}
                  className={currentView === item.view ? 'is-active' : ''}
                  onGo={() => go(item.view)}
                >
                  {item.label}
                </PageLink>
              </li>
            ))}
            <li><PageLink href={paths.contact} onGo={() => go('contact')}>{REGISTER_CTA_LABEL}</PageLink></li>
          </ul>

          <p className="drawer-footer-meta">
            {abbreviated(EVENT_FACTS.meetingDates)} · Kovalam · Hosted by {EVENT_FACTS.hosts}
          </p>
        </div>
      </dialog>
    </>
  );
}
