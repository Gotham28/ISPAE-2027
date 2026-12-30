import { type RefObject, useEffect, useImperativeHandle, useRef, useState, useSyncExternalStore } from 'react';
import { Bookmark, CalendarPlus, ChevronDown, Printer, X } from 'lucide-react';
import { calendarLink, catalogue, meetingDays, talks, type PlanItem } from '../data/itinerary';

const key = 'ispae-plan-2027';
const listeners = new Set<() => void>();
function load() {
  try {
    const ids: unknown = JSON.parse(localStorage.getItem(key) || '[]');
    if (Array.isArray(ids)) return catalogue.filter(item => ids.includes(item.id));
  } catch { /* Private browsing or unusable saved data. */ }
  return [];
}
let saved = load();
let temporary = false;
function subscribe(notify: () => void) {
  listeners.add(notify);
  return () => { listeners.delete(notify); };
}
const snapshot = () => saved;
function toggle(id: string) {
  const entry = catalogue.find(item => item.id === id);
  if (!entry) return;
  if (!saved.includes(entry)) window.dispatchEvent(new Event('unni-cheer'));
  saved = saved.includes(entry) ? saved.filter(item => item !== entry) : [...saved, entry];
  try {
    localStorage.setItem(key, JSON.stringify(saved.map(item => item.id)));
    temporary = false;
  } catch { temporary = true; }
  listeners.forEach(notify => notify());
}

export function SaveButton({ id }: { id: string }) {
  const items = useSyncExternalStore(subscribe, snapshot, snapshot);
  const item = catalogue.find(entry => entry.id === id);
  if (!item) return null;
  const active = items.includes(item);
  return <button type="button" className="plan-save" aria-pressed={active}
    aria-label={`Save ${item.name} to my plan`} onClick={() => toggle(id)}>
    <Bookmark size={16} fill={active ? 'currentColor' : 'none'} />{active ? 'Saved' : 'Save'}
  </button>;
}

function Calendar({ item }: { item: PlanItem }) {
  return <a className="plan-save" href={calendarLink(item)} target="_blank" rel="noopener noreferrer">
    <CalendarPlus size={16} /> Google Calendar
  </a>;
}

function dateLabel(item: PlanItem) {
  if (!item.date) return '';
  const day = new Date(item.date).toLocaleDateString('en-IN', { dateStyle: 'medium', timeZone: 'Asia/Kolkata' });
  return day + (item.start ? ' · ' + item.start + '–' + item.end + ' IST' : '');
}

export function Schedule() {
  const [index, setIndex] = useState(0);
  const [now, setNow] = useState(Date.now);
  const day = meetingDays[index];
  const sessions = talks.filter(t => t.date === day.date).sort(byTime);
  useEffect(() => {
    if (!talks.length) return;
    const timer = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);
  return <section className="tana-section schedule" aria-label="Meeting schedule">
    <h2 className="section-h2">Plan your meeting</h2>
    <div role="group" aria-label="Meeting day" className="travel-options">
      {meetingDays.map((entry, i) => <button key={entry.id} type="button" aria-pressed={index === i}
        onClick={() => setIndex(i)}>{entry.date?.slice(-2)} Oct</button>)}
    </div>
    <div key={day.id} className="day-line">
      {[day, ...sessions].map(item => {
        const at = (time: string) => Date.parse(item.date + 'T' + time + ':00+05:30');
        const live = item.start && item.end && at(item.start) <= now && at(item.end) > now;
        return <details key={item.id} open={item === day}>
          <summary><span>{dateLabel(item)} {live && <strong> · In progress</strong>}</span>
            <b>{item.name}</b><ChevronDown size={20} /></summary>
          <div>
            <p>{item.detail} · {item.location || day.location}</p>
            {item.speakers?.length ? <p>{item.speakers.join(', ')}</p> : null}
            {item === day && !sessions.length && <p>Save the date now. Session times and speakers will appear here once confirmed.</p>}
            <div className="travel-actions"><SaveButton id={item.id} /><Calendar item={item} /></div>
          </div>
        </details>;
      })}
    </div>
  </section>;
}

function itemDescription(item: PlanItem) {
  return [dateLabel(item), item.detail, item.location, item.speakers?.join(', ')].filter(Boolean).join(' · ');
}

function byTime(a: PlanItem, b: PlanItem) {
  return ((a.date || 'z') + (a.start || '')).localeCompare((b.date || 'z') + (b.start || ''));
}

export function Planner({ controls }: { controls: RefObject<(() => void) | null> }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const items = useSyncExternalStore(subscribe, snapshot, snapshot);

  const [open, setOpen] = useState(false);
  const openPlan = () => {
    setOpen(true);
    dialog.current?.showModal();
  };
  useImperativeHandle(controls, () => openPlan);
  useEffect(() => {
    const sync = (event: StorageEvent) => {
      if (event.key !== key && event.key !== null) return;
      saved = load();
      listeners.forEach(notify => notify());
    };
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, []);
  return <>
    {!!items.length && <button type="button" className="plan-launch" onClick={openPlan}><Bookmark size={16} /> My plan ({items.length})</button>}
    <dialog className="trip-dialog plan-dialog" ref={dialog} onClose={() => setOpen(false)} aria-label="My conference plan" data-lenis-prevent="">
      <button type="button" className="plan-close" aria-label="Close plan" onClick={() => dialog.current?.close()}><X /></button>
      <h2>My ISPAE 2027 plan</h2>
      <p>{temporary ? 'Saved for this tab only.' : 'Saved in this browser only.'} Saving a date does not register you.</p>
      {!items.length && <p>Use Save on a meeting day, person or destination to add it here.</p>}
      {items.slice().sort(byTime).map(item => <article key={item.id}>
        <h3>{item.name}</h3>
        <p>{itemDescription(item)}</p>
        <div className="travel-actions">
          {item.date && <Calendar item={item} />}
          <button type="button" onClick={() => toggle(item.id)}>Remove</button>
        </div>
      </article>)}
      {open && !!items.length && <button type="button" className="gold-button" onClick={() => window.print()}>
        <Printer size={17}/> Print or save PDF
      </button>}
    </dialog>
    {open && <section className="plan-print">
      <h1>My ISPAE 2027 plan</h1>
      {items.slice().sort(byTime).map(item => <article key={item.id}>
        <h3>{item.name}</h3>
        <p>{itemDescription(item)}</p>
      </article>)}
    </section>}
  </>;
}
