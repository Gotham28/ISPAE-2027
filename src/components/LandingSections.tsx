import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Bus, Plane, TrainFront, Car, Play } from 'lucide-react';
import { EVENT_2027 } from '../data/conference';
import { ABOUT_CITY, MEETING_START_ISO, REGISTER_CTA_LABEL, STATS, WELCOME_2027 } from '../data/landing';
import { MascotReveal, useAfterFilm } from './MascotSwing';
import { useMotionPaused } from './MotionToggle';
import type { PageView } from './Header';

function remaining(target: number, now: number) {
  const ms = Math.max(0, target - now);
  return {
    done: ms === 0,
    parts: [
      { label: 'Days', value: Math.floor(ms / 86_400_000) },
      { label: 'Hours', value: Math.floor(ms / 3_600_000) % 24 },
      { label: 'Minutes', value: Math.floor(ms / 60_000) % 60 },
      { label: 'Seconds', value: Math.floor(ms / 1000) % 60 },
    ],
  };
}

export function Countdown({ onNavigate }: { onNavigate: (view: PageView) => void }) {
  const target = Date.parse(MEETING_START_ISO);
  const [now, setNow] = useState(() => Date.now());
  const still = useMotionPaused();
  const [film, setFilm] = useState(false);
  const unni = useRef<HTMLImageElement>(null);
  const lively = useAfterFilm(unni) && !still; // until then, his small still picture

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const { done, parts } = remaining(target, now);

  return (
    <section className="countdown tana-shell" aria-labelledby="countdown-title">
      <div className="countdown-mascot">
        <img ref={unni} className="countdown-unni" src={lively ? '/images/mascot/unni-excited-loop.webp' : '/images/mascot/unni-excited-still.webp'} alt="Unni, the official mascot of ISPAE 2027" width="520" height="510" />
        {!still && (
          <button type="button" className="countdown-film" onClick={() => setFilm(true)}>
            <Play size={14} aria-hidden="true" /> Meet Unni
          </button>
        )}
      </div>
      {film && !still && <MascotReveal onDone={() => setFilm(false)} />}
      <div className="countdown-body">
        <h2 id="countdown-title">{done ? 'The meeting is under way' : 'Kovalam opens in'}</h2>
        {!done && (
          <dl className="countdown-clock" aria-label="Time until the meeting opens">
            {parts.map((part) => (
              <div key={part.label}>
                <dt>{part.label}</dt>
                <dd>{String(part.value).padStart(2, '0')}</dd>
              </div>
            ))}
          </dl>
        )}
        <p className="countdown-where"><span>{EVENT_2027.mainDates} ·</span> <span>{EVENT_2027.mainVenue}</span></p>
        <button className="gold-button countdown-cta" onClick={() => onNavigate('contact')}>
          {REGISTER_CTA_LABEL} <ArrowRight size={18} />
        </button>
      </div>
    </section>
  );
}

export function WelcomeMessage() {
  return (
    <section className="welcome-letter tana-section tana-shell" data-reveal="welcome" aria-labelledby="welcome-title">
      <div className="welcome-letter-head">
        <p className="welcome-letter-kicker">Welcome message</p>
        <h2 id="welcome-title">{WELCOME_2027.heading}</h2>
      </div>
      <div className="welcome-letter-body">
        {WELCOME_2027.paragraphs.map((text) => <p key={text}>{text}</p>)}
        <p className="welcome-letter-sign">{WELCOME_2027.signOff}</p>
        {WELCOME_2027.signatories.length > 0 && (
          <ul className="welcome-signatories">
            {WELCOME_2027.signatories.map((person) => (
              <li key={person.name}>
                {person.image && <img src={person.image} alt="" />}
                <strong>{person.name}</strong>
                <span>{person.role}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

export function StatsBand() {
  const shown = STATS.filter((stat) => stat.confirmed && stat.value);
  if (!shown.length) return null;
  return (
    <section className="stats-band" data-reveal="stats" aria-label="The meeting in numbers">
      <ul className="tana-shell">
        {shown.map((stat) => (
          <li key={stat.label}>
            <strong>{stat.value}</strong>
            <span>{stat.label}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

const travelIcons = [Plane, TrainFront, Car, Bus];

export function AboutCity({ onNavigate }: { onNavigate: (view: PageView) => void }) {
  return (
    <section className="about-city tana-section tana-shell" data-reveal="city" aria-labelledby="about-city-title">
      <header className="about-city-head">
        <h2 id="about-city-title">About {ABOUT_CITY.name}</h2>
        <p className="about-city-tagline">{ABOUT_CITY.tagline}</p>
        <p>{ABOUT_CITY.intro}</p>
      </header>

      <ul className="about-city-places">
        {ABOUT_CITY.places.map((place) => (
          <li key={place.name}>
            <img src={place.image} alt={place.name} loading="lazy" />
            <h3>{place.name}</h3>
            <p>{place.note}</p>
          </li>
        ))}
      </ul>

      <div className="about-city-columns">
        <div>
          <h3>Culture and heritage</h3>
          <dl>
            {ABOUT_CITY.culture.map((item) => (
              <div key={item.label}><dt>{item.label}</dt><dd>{item.text}</dd></div>
            ))}
          </dl>
        </div>
        <div>
          <h3>Flavours of Keralam</h3>
          <dl>
            {ABOUT_CITY.food.map((item) => (
              <div key={item.label}><dt>{item.label}</dt><dd>{item.text}</dd></div>
            ))}
          </dl>
        </div>
        <div>
          <h3>Getting around</h3>
          <dl>
            {ABOUT_CITY.gettingAround.map((item, index) => {
              const Icon = travelIcons[index] ?? Car;
              return (
                <div key={item.label}>
                  <dt><Icon size={16} aria-hidden="true" />{item.label}</dt>
                  <dd>{item.text}</dd>
                </div>
              );
            })}
          </dl>
        </div>
      </div>

      <button className="btn-outline about-city-cta" onClick={() => onNavigate('venue')}>
        Venue and travel guide <ArrowRight size={16} />
      </button>
    </section>
  );
}
