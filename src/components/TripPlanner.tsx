import { useEffect, useRef, useState } from 'react';
import {
  ArrowRight, ArrowUpRight, Baby, CalendarRange, Check, CloudRain, GraduationCap, Heart, Navigation, Palmtree, Pencil, Plus, Presentation, Printer, Repeat2, Share2, Trash2,
  User, Users, X, type LucideIcon,
} from 'lucide-react';
import {
  DAY_REMINDER, DEFAULT_ANSWERS, LIKES, MAX_EXTRA, PARTIES, PURPOSES, dayLabel, emptyText, howTo, makePlan, mapLink, placeOf,
  planText, rainPlan, readTrip, removePlace, swapOptions, swapPlace, timeOfDay, travelBase, travelTo, tripDays,
  type Answers, type SavedTrip,
} from '../data/tripPlan';
import { useMotionPaused } from './MotionToggle';
import '../styles/trip.css';

const storageKey = 'ispae-kerala-trip-2027';
function load() {
  try { return readTrip(localStorage.getItem(storageKey)); } catch { return null; }
}

export const openTrip = () => { window.dispatchEvent(new Event('trip-open')); };

export function TripInvite() {
  return <section className="trip-invite tana-shell" aria-labelledby="trip-invite-title">
    <div className="trip-invite-cards" aria-hidden="true">
      {['poovar-estuary', 'kovalam-beach', 'ponmudi-hills'].map(id => <img key={id} src={placeOf(id).image} alt="" loading="lazy" />)}
    </div>
    <div>
      <h2 className="section-h2" id="trip-invite-title">Stay a little longer</h2>
      <p>Answer four quick questions and get a day-by-day Keralam plan around the meeting. No sign-up needed.</p>
      <button type="button" className="gold-button" onClick={openTrip}>Plan my trip <ArrowRight size={17} /></button>
    </div>
  </section>;
}

const icons: Record<string, LucideIcon> = {
  meeting: Presentation, pet: GraduationCap, both: CalendarRange, kerala: Palmtree, alone: User, partner: Heart, children: Baby, parents: Users,
};

/** unni-boat-sprite.webp starts with 27 frames of one rowing stroke, seven to a row and seven rows. */
function RowingUnni() {
  const boat = useRef<HTMLDivElement>(null);
  const paused = useMotionPaused();
  useEffect(() => {
    if (paused) return;
    let frame = 0;
    const timer = setInterval(() => {
      frame = (frame + 1) % 27;
      if (boat.current) boat.current.style.backgroundPosition = `${frame % 7 * 100 / 6}% ${Math.floor(frame / 7) * 100 / 6}%`;
    }, 70);
    return () => clearInterval(timer);
  }, [paused]);
  return <div className="trip-boat"><div ref={boat} /></div>;
}

/** The lagoon painted down both sides of a wide window. It stays put while the paper scrolls. */
function Lagoon() {
  const paused = useMotionPaused();
  return <div className="trip-sides" aria-hidden="true">
    {['/video/trip-left.mp4', '/video/trip-right.mp4'].map(film => <div key={film}>
      {!paused && <video autoPlay loop muted playsInline>
        <source src={film} type="video/mp4" media="(min-width: 1180px)" />
      </video>}
    </div>)}
  </div>;
}

/** The days so far, as lily pads on the water. */
function LilyDays({ answers }: { answers: Answers }) {
  const days = tripDays(answers);
  return <div className="trip-lilies">
    <ol aria-hidden="true">
      {days.map(({ date, kind }) => <li key={date} data-kind={kind}>
        <small>{dayLabel(date).slice(0, 3)}</small>{Number(date.slice(-2))}
      </li>)}
    </ol>
    <p role="status">{days.length} days: {dayLabel(days[0].date)} to {dayLabel(days[days.length - 1].date)}</p>
  </div>;
}

function Choices<T extends string>({ legend, name, options, value, onPick }: {
  legend: string; name: string; value: T; onPick: (id: T) => void;
  options: readonly { id: T; label: string; detail?: string }[];
}) {
  return <fieldset>
    <legend>{legend}</legend>
    <div className="trip-pills">
      {options.map(option => {
        const Icon = icons[option.id];
        return <label key={option.id}>
        <input type="radio" name={name} checked={value === option.id} onChange={() => onPick(option.id)} />
        <span>{Icon && <Icon aria-hidden="true" />}<b>{option.label}{option.detail && <small> {option.detail}</small>}</b></span>
      </label>;
      })}
    </div>
  </fieldset>;
}

const extras = Array.from({ length: MAX_EXTRA + 1 }, (_, n) => ({ id: String(n), label: String(n) }));

function Questions({ initial, onDone, onKeep }: { initial: Answers; onDone: (answers: Answers) => void; onKeep?: () => void }) {
  const [answers, setAnswers] = useState(initial);
  const set = (change: Partial<Answers>) => setAnswers(prev => ({ ...prev, ...change }));
  return <form className="trip-questions" onSubmit={event => { event.preventDefault(); onDone(answers); }}>
    <Choices legend="What brings you here?" name="trip-purpose" options={PURPOSES} value={answers.purpose} onPick={purpose => set({ purpose })} />
    <div className="trip-extras" role="group" aria-labelledby="trip-extras-title">
      <h3 id="trip-extras-title">How many extra days?</h3>
      <Choices legend="Before" name="trip-before" options={extras} value={String(answers.before)} onPick={n => set({ before: Number(n) })} />
      <Choices legend="After" name="trip-after" options={extras} value={String(answers.after)} onPick={n => set({ after: Number(n) })} />
      <LilyDays answers={answers} />
    </div>
    <Choices legend="Who is coming with you?" name="trip-party" options={PARTIES} value={answers.party} onPick={party => set({ party })} />
    <fieldset>
      <legend>What do you enjoy? <small>Pick any</small></legend>
      <div className="trip-photos">
        {LIKES.map(({ id, label }) => <label key={id}>
          <input type="checkbox" checked={answers.likes.includes(id)} onChange={event => set({
            likes: event.target.checked ? [...answers.likes, id] : answers.likes.filter(like => like !== id),
          })} />
          <span><img src={`/images/trip/${id}.webp`} width="360" height="270" alt="" /><b>{label}</b><Check aria-hidden="true" /></span>
        </label>)}
      </div>
    </fieldset>
    {onKeep && <p>A new plan replaces the one you have, with any places you swapped or removed.</p>}
    <div className="trip-submit">
      <button type="submit" className="gold-button">Make {onKeep ? 'a new' : 'my'} plan <ArrowRight size={17} /></button>
      {onKeep && <button type="button" onClick={onKeep}>Keep my plan</button>}
    </div>
  </form>;
}

/** The plan on paper. It sits beside the page, not inside the window, so it can print on its own. */
function PrintedTrip({ answers, plan }: SavedTrip) {
  return <section className="plan-print trip-print">
    <h1>My Keralam trip</h1>
    <p>ISPAE 2027 · {travelBase(answers)}</p>
    {tripDays(answers).map((day, i) => {
      const rain = rainPlan(answers, plan, i);
      return <article key={day.date}>
        <h3>{dayLabel(day.date)} · {day.title}</h3>
        {!plan[i].length && <p>{emptyText(day)}</p>}
        {plan[i].map((id, k) => <div key={id}>
          <p><b>{timeOfDay(id, day, k)}: {placeOf(id).name}</b> · {travelTo(id, day)}. {howTo(id, day)}</p>
          {placeOf(id).notes.map(note => <p key={note}>{note}</p>)}
          <p className="trip-print-link">{placeOf(id).url}</p>
        </div>)}
        {rain && <p>If it rains: {rain.text}</p>}
        <p>{DAY_REMINDER}</p>
      </article>;
    })}
  </section>;
}

export function TripPlanner() {
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const [trip, setTrip] = useState(load);
  const [editing, setEditing] = useState(false);
  const [temporary, setTemporary] = useState(false);
  const [choosing, setChoosing] = useState('');
  const [message, setMessage] = useState('');
  const [copyText, setCopyText] = useState('');
  // Where keyboard focus goes after the plan changes, because the button that was pressed may be gone.
  const focusNext = useRef('');

  useEffect(() => {
    const show = () => {
      setOpen(true);
      setMessage('');
      setCopyText('');
      if (!dialog.current?.open) dialog.current?.showModal();
    };
    // The same plan in every open tab.
    const sync = (event: StorageEvent) => {
      if (event.key !== storageKey && event.key !== null) return;
      setTrip(load());
      setChoosing('');
    };
    window.addEventListener('trip-open', show);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener('trip-open', show);
      window.removeEventListener('storage', sync);
    };
  }, []);
  useEffect(() => {
    if (!focusNext.current) return;
    dialog.current?.querySelector<HTMLElement>(`[data-trip-focus="${focusNext.current}"]`)?.focus();
    focusNext.current = '';
  });

  // The note floats over the plan, so it goes away after a moment.
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(''), 5000);
    return () => clearTimeout(timer);
  }, [message]);

  const save = (next: SavedTrip) => {
    setTrip(next);
    setChoosing('');
    setCopyText('');
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
      setTemporary(false);
    } catch { setTemporary(true); }
  };
  const finish = (answers: Answers) => {
    save({ answers, plan: makePlan(answers) });
    setEditing(false);
    setMessage('Your plan is ready.');
    focusNext.current = 'title';
    dialog.current?.scrollTo(0, 0);
  };
  const share = async (text: string) => {
    if (navigator.share) {
      try { await navigator.share({ title: 'My Keralam trip', text }); return; }
      catch (error) { if ((error as DOMException).name === 'AbortError') return; }
    }
    try {
      await navigator.clipboard.writeText(text);
      setMessage('Copied. Paste it into any message.');
    } catch {
      setCopyText(text);
      setMessage('Copy the text below to share it.');
    }
  };

  const asking = !trip || editing;
  const days = trip ? tripDays(trip.answers) : [];

  function options(index: number, current: string) {
    if (!trip) return null;
    const list = swapOptions(trip.answers, trip.plan, index, current);
    return <div className="trip-options" id={`trip-options-${index}-${current}`}>
      {!list.length && <p>No other place fits this day.</p>}
      {list.map(({ id, from }) => <button type="button" key={id} onClick={() => {
        save({ ...trip, plan: swapPlace(trip.plan, index, current, id) });
        setMessage(`${placeOf(id).name} is now on ${dayLabel(days[index].date)}.`);
        focusNext.current = `swap-${id}`;
      }}>{placeOf(id).name}{from >= 0 && <small>trade with {dayLabel(days[from].date)}</small>}</button>)}
    </div>;
  }

  return <>
    <dialog ref={dialog} className="trip-dialog kerala-trip" aria-labelledby="kerala-trip-title" data-lenis-prevent=""
      onClose={() => { setOpen(false); setEditing(false); setChoosing(''); }}>
      <button type="button" className="plan-close" aria-label="Close trip planner" onClick={() => dialog.current?.close()}><X /></button>
      {open && <Lagoon />}
      <header className="trip-scene" data-plan={!asking || undefined}>
        {open && <div className="trip-view" aria-hidden="true"><RowingUnni /></div>}
        <h2 id="kerala-trip-title" tabIndex={-1} data-trip-focus="title">{asking ? 'Plan my' : 'My'} <span>Keralam trip</span></h2>
        <p>{asking ? 'Four quick questions, and I will plan your days in Keralam.' : 'Your days in Keralam, from one stop to the next.'}</p>
      </header>
      <div className="trip-body">
      {/* The window stays mounted while closed; its contents do not. */}
      {open && asking && <Questions initial={trip?.answers ?? DEFAULT_ANSWERS} onDone={finish}
        onKeep={trip ? () => { setEditing(false); focusNext.current = 'title'; dialog.current?.scrollTo(0, 0); } : undefined} />}
      {open && !asking && <>
        <p className="trip-base">{travelBase(trip.answers)} {temporary ? 'Saved for this tab only.' : 'Saved in this browser only.'}</p>
        <div className="trip-tools">
          <button type="button" onClick={() => { setEditing(true); setMessage(''); focusNext.current = 'title'; }}><Pencil size={16} /> Change answers</button>
          <button type="button" onClick={() => window.print()}><Printer size={16} /> Print or save PDF</button>
          <button type="button" onClick={() => void share(planText(trip.answers, trip.plan))}><Share2 size={16} /> Share as text</button>
        </div>
        {copyText && <textarea className="trip-copy" aria-label="Your trip as text" readOnly value={copyText} rows={7} onFocus={event => event.target.select()} />}
        <ol className="trip-days">
          {days.map((day, i) => {
            const rain = rainPlan(trip.answers, trip.plan, i);
            const adding = choosing === `${i}-`;
            return <li key={day.date} data-kind={day.kind}>
              <span className="trip-pad" aria-hidden="true">{Number(day.date.slice(-2))}</span>
              <h3 tabIndex={-1} data-trip-focus={`day-${i}`}>{dayLabel(day.date)} <span>{day.title}</span></h3>
              {trip.plan[i].map((id, k) => {
                const place = placeOf(id);
                const swapping = choosing === `${i}-${id}`;
                return <article key={id}>
                  <img src={place.image} alt="" loading="lazy" />
                  <div>
                    <span className="trip-time">{timeOfDay(id, day, k)}</span>
                    <h4>{place.name}</h4>
                    <p><b>{travelTo(id, day)}.</b> {howTo(id, day)}</p>
                    {place.notes.map(note => <p key={note}>{note}</p>)}
                    <div className="trip-actions">
                      <a href={mapLink(id)} target="_blank" rel="noopener noreferrer" aria-label={`Map for ${place.name}`}>Map <Navigation size={15} /></a>
                      <a href={place.url} target="_blank" rel="noopener noreferrer" aria-label={`Official page for ${place.name}`}>Official page <ArrowUpRight size={15} /></a>
                      <button type="button" data-trip-focus={`swap-${id}`} aria-expanded={swapping} aria-controls={swapping ? `trip-options-${i}-${id}` : undefined}
                        aria-label={`Swap ${place.name}`} onClick={() => setChoosing(swapping ? '' : `${i}-${id}`)}><Repeat2 size={15} /> Swap</button>
                      <button type="button" aria-label={`Remove ${place.name}`} onClick={() => {
                        save({ ...trip, plan: removePlace(trip.plan, i, id) });
                        setMessage(`${place.name} removed.`);
                        focusNext.current = `day-${i}`;
                      }}><Trash2 size={15} /> Remove</button>
                    </div>
                    {swapping && options(i, id)}
                  </div>
                </article>;
              })}
              {!trip.plan[i].length && <div className="trip-empty">
                <p>{emptyText(day)}</p>
                {!!swapOptions(trip.answers, trip.plan, i).length && <button type="button" aria-expanded={adding}
                  aria-controls={adding ? `trip-options-${i}-` : undefined} aria-label={`Add a place on ${dayLabel(day.date)}`}
                  onClick={() => setChoosing(adding ? '' : `${i}-`)}><Plus size={15} /> Add a place</button>}
                {adding && options(i, '')}
              </div>}
              {rain && <p className="trip-rain"><CloudRain size={17} aria-hidden="true" /> If it rains: {rain.text}</p>}
              <p className="trip-check">{DAY_REMINDER}</p>
            </li>;
          })}
        </ol>
      </>}
      </div>
      <p className="trip-status" role="status">{message}</p>
    </dialog>
    {open && !asking && <PrintedTrip {...trip} />}
  </>;
}
