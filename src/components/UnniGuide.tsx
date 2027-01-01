import { VoiceChat } from './VoiceChat';
import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft, ArrowRight, BedDouble, BookOpen, CalendarDays, Compass, Download, FileText,
  GraduationCap, Heart, MapPin, MessageCircle, Microscope, Palmtree, RotateCcw, Sailboat, Ticket, Waves, X,
} from 'lucide-react';
import type { PageView } from './Header';
import { Unni } from './Unni';
import { TripPlanner, openTrip } from './TripPlanner';
import { useMotionPaused } from './MotionToggle';
import { BestFit } from './BestFit';
import { Makers } from './Makers';
import { SUGGESTIONS } from '../data/bestFit';
import { EVENT_FACTS, EVENT_GATES } from '../config/event';
import '../styles/unni.css';

const choices = [
  { id: 'trip', title: 'Plan my Keralam trip', note: 'A day-by-day plan around the meeting', icon: Palmtree },
  { id: 'fit', title: 'Find my best fit', note: 'Three quick taps, and I will suggest', icon: Compass },
  { id: 'makers', title: 'Who made this?', note: 'Meet the team, and my friend Mochi', icon: Heart },
  { id: 'chat', title: 'Chat with Unnikkuttan', note: 'Ask me anything about the meeting', icon: MessageCircle },
] as const;
type Choice = typeof choices[number]['id'];

const titles = {
  start: 'Namaskaram!',
  fit: 'Find my best fit',
  makers: 'The team behind this website',
  chat: 'Chat with Unnikkuttan',
  links: 'Quick links',
  passport: 'Passport',
};
type Screen = keyof typeof titles;

/**
 * Sent with `unni-open`, all optional. `screen` is where the guide opens; without it, on the four choices.
 * `guest` hides the guide's own Unni while Unni is already on the page.
 * `unni-highlight` with a choice's id as its detail lifts that card; null puts it back.
 */
export interface UnniOpenDetail { screen?: Screen; guest?: boolean }

const shortcuts = [
  { label: 'Scientific programme', view: 'programme', icon: CalendarDays },
  { label: 'Venue maps', view: 'venue', icon: MapPin },
  { label: 'Nearby stays', view: 'venue', filter: 'stays', icon: BedDouble },
  { label: EVENT_GATES.abstractPortalOpen && EVENT_GATES.abstractSubmissionsOpen ? 'Submit an abstract' : 'Abstract guidelines', view: 'abstracts', icon: FileText },
  { label: 'Registration', view: 'contact', icon: Ticket },
] as const;
const hints: Record<PageView, string> = {
  home: 'Where would you like to go?',
  venue: 'Tap a postcard to explore a place. Save your favourites to My plan.',
  faculty: 'Meet the committees preparing the meeting for you.',
  about: 'Find out who is hosting the meeting, or explore the programme.',
  programme: 'Choose a day to save it or add it to Google Calendar.',
  abstracts: 'Check the guidelines before preparing your abstract.',
  presenter: 'Enter your own registration details on the form. Keep them out of chat.',
  contact: 'Keep your registration reference handy for your next visit.',
  secretariat: 'Find the right number for registration, abstracts or any other question.',
  pet: `PET School is on ${EVENT_FACTS.petDates} at ${EVENT_FACTS.petVenue}.`,
  workshops: 'Workshop details will be announced shortly.',
  terms: 'Find the meeting details and registration information here.',
};

const stamps = [
  { id: 'welcome', title: 'Keralam', icon: Palmtree, hint: 'Visit the home page' },
  { id: 'kovalam', title: 'Kovalam', icon: Waves, hint: 'View the Kovalam map' },
  { id: 'poovar', title: 'Poovar', icon: Sailboat, hint: 'View the Poovar map' },
  { id: 'science', title: 'Science', icon: Microscope, hint: 'Explore the scientific programme' },
  { id: 'learning', title: 'Learning', icon: BookOpen, hint: 'Visit PET or Workshops' },
  { id: 'delegate', title: 'Delegate', icon: GraduationCap, hint: 'Complete your registration' },
] as const;
type Stamp = typeof stamps[number]['id'];
const storageKey = 'ispae-keralam-passport';
function loadStamps(): Stamp[] {
  try {
    const data: unknown = JSON.parse(localStorage.getItem(storageKey) || '[]');
    if (Array.isArray(data)) return stamps.map(s => s.id).filter(id => data.includes(id));
  } catch { /* Local storage is optional. */ }
  return [];
}

export function earnStamp(id: Stamp) {
  window.dispatchEvent(new CustomEvent('unni-stamp', { detail: id }));
}

function Passport({ earned, temporary }: { earned: Stamp[]; temporary: boolean }) {
  const card = useRef<SVGSVGElement>(null);
  const download = async () => {
    if (!card.current) return;
    const copy = card.current.cloneNode(true) as SVGSVGElement;
    // The saved card opens outside the website, so it carries the font. Without it the words show in Arial.
    const font = await fetch('/fonts/arima.woff2').then(answer => answer.ok ? answer.blob() : null).then(blob => blob && new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result).split(',')[1]);
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    })).catch(() => null);
    if (font) {
      const style = document.createElementNS('http://www.w3.org/2000/svg', 'style');
      style.textContent = `@font-face{font-family:Arima;src:url(data:font/woff2;base64,${font}) format('woff2');font-weight:500 700}`;
      copy.prepend(style);
    }
    const xml = new XMLSerializer().serializeToString(copy);
    const url = URL.createObjectURL(new Blob([xml], { type: 'image/svg+xml' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'ISPAE-2027-Keralam-passport.svg';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 3000);
  };
  return <div className="unni-passport">
    <svg ref={card} viewBox="0 0 360 285" width="360" height="285" fontFamily="Arima, Arial, sans-serif" textAnchor="middle"
      role="img" aria-label={`Keralam passport with ${earned.length} of 6 stamps`}>
      <rect width="360" height="285" rx="20" fill="#fff4da" />
      <rect x="7" y="7" width="346" height="271" rx="15" fill="none" stroke="#c39140" />
      <text x="180" y="40" fontSize="22" fill="#113c2f">My Keralam passport</text>
      <text x="180" y="60" fontSize="11" letterSpacing="2" fill="#932d22">ISPAE 2027 · KOVALAM</text>
      {stamps.map(({ id, title, icon: Icon }, i) => {
        const active = earned.includes(id);
        const ink = active ? ['#175241', '#962f20', '#98640d'][i % 3] : '#908978';
        return <g key={id} transform={`translate(${74 + i % 3 * 106} ${114 + Math.floor(i/3) * 98})`}>
          <g className={active ? 'seal' : ''} stroke={ink} fill="none">
            <circle r="32" strokeWidth="2" strokeDasharray={active ? undefined : '3 4'} />
            {active && <><circle r="27" /><Icon x="-16" y="-16" size={32} color={ink} strokeWidth={1.6} /></>}
          </g>
          <text y="48" fontSize="14" fill={ink}>{title}</text>
        </g>;
      })}
    </svg>
    <p>{earned.length} of 6 stamps · {temporary ? 'This tab only' : 'Saved in this browser'}</p>
    <details><summary>How to collect stamps</summary>
      <ul>{stamps.map(s => <li key={s.id}>{earned.includes(s.id) ? '✓ ' : ''}{s.hint}</li>)}</ul>
    </details>
    <button type="button" className="gold-button" onClick={() => void download()}><Download size={17} /> Save souvenir</button>
    <small>For fun only. This souvenir cannot be used for admission.</small>
  </div>;
}

interface GuideProps {
  view: PageView;
  navigate: (view: PageView, filter?: string) => void;
  showPlan: () => void;
}

export function UnniGuide({ view, navigate }: GuideProps) {
  const panel = useRef<HTMLDialogElement>(null);
  const launcher = useRef<HTMLButtonElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const rolling = useRef<Animation | null>(null);
  const left = useRef<Screen>('start');
  const [screen, setScreen] = useState<Screen>('start');
  /** Counts openings, so chat and questions start afresh even when the guide reopens before it has finished closing. */
  const [visit, setVisit] = useState(0);
  const [guest, setGuest] = useState(false);
  const [lifted, setLifted] = useState<Choice | null>(null);
  async function dismiss() {
    const node = panel.current;
    if (!node?.open || node.hasAttribute('data-rolling')) return;
    node.dispatchEvent(new Event('unni-dismiss'));
    node.setAttribute('data-rolling', '');
    // No exit animation when motion is paused. A new visit cancels the old close.
    const exit = node.getAnimations().find(a => 'animationName' in a && a.animationName === 'scroll-away');
    if (exit) {
      rolling.current = exit;
      // Changing motion preferences mid-roll also finishes dismissal.
      await exit.finished.catch(() => undefined);
      if (rolling.current !== exit) return;
      rolling.current = null;
    }
    node.close();
    node.removeAttribute('data-rolling');
  }
  function show(next: Screen) {
    left.current = screen;
    setLifted(null);
    setScreen(next);
  }
  function leaveTo(action: () => void) {
    panel.current?.close();
    action();
  }
  function replayDemo() {
    panel.current?.close();
    try {
      sessionStorage.removeItem('ispae-unni-film-seen');
      sessionStorage.removeItem('ispae-unni-show-seen');
    } catch { /* storage blocked: navigating home still replays the demo */ }
    if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
    window.scrollTo(0, 0);
    window.location.assign('/');
  }
  const [earned, setEarned] = useState(loadStamps);
  const [temporary, setTemporary] = useState(false);
  const [saved, setSaved] = useState(false);
  const paused = useMotionPaused();

  useEffect(() => {
    const collect = (event: Event) => {
      const id: Stamp = (event as CustomEvent).detail;
      if (!stamps.some(s => s.id === id)) return;
      setEarned(prev => prev.includes(id) ? prev : [...prev, id]);
    };
    const sync = (event: StorageEvent) => {
      if (event.key === storageKey && event.newValue) {
        const incoming = loadStamps();
        setEarned(prev => incoming.every(id => prev.includes(id)) ? prev : [...new Set([...prev, ...incoming])]);
      }
    };
    window.addEventListener('storage', sync);
    const open = (event: Event) => {
      const node = panel.current;
      if (!node) return;
      const detail = (event as CustomEvent<UnniOpenDetail | null>).detail;
      rolling.current = null;
      node.removeAttribute('data-rolling');
      left.current = 'start';
      setVisit(count => count + 1);
      setGuest(detail?.guest === true);
      setLifted(null);
      setScreen(detail?.screen && Object.hasOwn(titles, detail.screen) ? detail.screen : 'start');
      if (!node.open) node.showModal();
    };
    const highlight = (event: Event) => {
      const id: unknown = (event as CustomEvent).detail;
      setLifted(choices.find(choice => choice.id === id)?.id ?? null);
    };
    window.addEventListener('unni-highlight', highlight);
    window.addEventListener('unni-stamp', collect);
    window.addEventListener('unni-open', open);
    return () => {
      window.removeEventListener('storage', sync);
      window.removeEventListener('unni-stamp', collect);
      window.removeEventListener('unni-open', open);
      window.removeEventListener('unni-highlight', highlight);
    };
  }, []);
  // A new screen starts at the top, on its title, or back on the button that led there.
  useEffect(() => {
    if (!panel.current?.open) return;
    content.current?.scrollTo({ top: 0, behavior: 'instant' });
    const button = screen === 'start' ? panel.current.querySelector<HTMLElement>(`[data-choice="${left.current}"]`) : null;
    (button ?? title.current)?.focus();
  }, [screen, visit]);
  useEffect(() => {
    const footer = document.querySelector('.footer-guide');
    const button = launcher.current;
    if (!footer || !button) return;
    const observer = new IntersectionObserver(([entry]) => {
      button.classList.toggle('at-footer', entry.isIntersecting);
    });
    observer.observe(footer);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    if (earned.length) {
      try { localStorage.setItem(storageKey, JSON.stringify(earned)); }
      catch { setTemporary(true); }
    }
  }, [earned]);
  useEffect(() => {
    if (view === 'home') earnStamp('welcome');
    if (view === 'programme') earnStamp('science');
    if (view === 'pet' || view === 'workshops') earnStamp('learning');
    if (view === 'venue') earnStamp('kovalam');
  }, [view]);
  useEffect(() => {
    if (paused) return;
    let reset = 0;
    const cheer = () => {
      setSaved(true);
      clearTimeout(reset);
      reset = window.setTimeout(() => setSaved(false), 1350);
    };
    window.addEventListener('unni-cheer', cheer);
    return () => {
      clearTimeout(reset);
      window.removeEventListener('unni-cheer', cheer);
    };
  }, [paused]);
  return <>
    <button ref={launcher} className="unni-launch" type="button" aria-label="Ask Unnikkuttan, conference guide" aria-haspopup="dialog"
      onClick={() => window.dispatchEvent(new Event('unni-open'))}>
      <img src="/images/mascot/unni-face.webp" alt="" width="256" height="256" />
      <span>{saved && !paused ? 'Saved!' : 'Ask Unnikkuttan'}</span>
    </button>
    <dialog ref={panel} onCancel={event => { event.preventDefault(); dismiss(); }}
      onClose={() => {
        // The event arrives late: the guide may be open again by now.
        if (panel.current?.open) return;
        setScreen('start');
        setGuest(false);
        setLifted(null);
      }}
      className="trip-dialog unni-panel" aria-labelledby="unni-title" data-lenis-prevent="" data-screen={screen} data-guest={guest || undefined}>
      <div className="scroll-paper" aria-hidden="true" />
      <div className="scroll-roller" aria-hidden="true" />
      <div className="scroll-stars" aria-hidden="true">{Array.from({length: 12}, (_, i) => <i key={i} style={{left: (i * 8 + 4) + '%', top: (47 + 33 * Math.sin(i * .55)) + '%', animationDelay: (11-i)*38+'ms'}} />)}</div>
      <div className="scroll-friend"><Unni mood="happy" /></div>
      <button className="plan-close" type="button" aria-label="Close guide" onClick={dismiss}><X /></button>
      <div className="scroll-content" ref={content}>
      {screen !== 'start' && <button type="button" className="unni-back" onClick={() => show('start')}>
        <ArrowLeft aria-hidden="true" /> Back to all choices
      </button>}
      <div className="unni-welcome">
        <h2 id="unni-title" ref={title} tabIndex={-1}>{titles[screen]}</h2>
        {screen === 'start' && <p>What can I do for you today?</p>}
        {screen === 'chat' && <p>I'm Unnikkuttan, your AI guide to ISPAE 2027.</p>}
        {screen === 'links' && <p>{hints[view]}</p>}
      </div>
      {screen === 'start' && <>
        <div className="unni-choices">
          {choices.map(({ id, title: name, note, icon: Icon }) => <button type="button" key={id} data-choice={id} data-lifted={lifted === id || undefined}
            onClick={() => id === 'trip' ? leaveTo(openTrip) : show(id)}>
            <i aria-hidden="true"><Icon /></i>
            <strong>{name}</strong>
            <small>{note}</small>
          </button>)}
        </div>
        {!paused && <div className="unni-more" role="group" aria-label="Replay demo">
          <button type="button" onClick={replayDemo}><RotateCcw aria-hidden="true" /> Demo again</button>
        </div>}
      </>}
      {screen === 'fit' && <BestFit key={visit} onOpen={id => {
        const { view: page, filter } = SUGGESTIONS[id];
        leaveTo(page ? () => navigate(page, filter) : openTrip);
      }} />}
      {screen === 'makers' && <Makers />}
      {screen === 'chat' && <VoiceChat key={visit} />}
      {screen === 'passport' && <Passport earned={earned} temporary={temporary} />}
      {screen === 'links' && <div className="unni-links">
        {shortcuts.map(item => <button type="button" key={item.label}
          onClick={() => leaveTo(() => navigate(item.view, 'filter' in item ? item.filter : ''))}>
          <item.icon />{item.label}<ArrowRight />
        </button>)}
      </div>}
      </div>
    </dialog>
    <TripPlanner />
  </>;
}
