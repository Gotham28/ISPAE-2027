import { useState } from 'react';
import { EVENT_VENUES, HOTEL_HALLS, inWords } from '../../data/hotel';

/** Gold studs of one nettipattam pendant: x, y, radius. */
const STUDS = [
  [20, 32, 9], [50, 32, 9], [80, 32, 9], [120, 32, 9], [150, 32, 9], [180, 32, 9],
  [46, 56, 8], [74, 58, 11], [100, 62, 14], [126, 58, 11], [154, 56, 8],
  [84, 84, 7], [116, 84, 7], [100, 98, 9],
] as const;

/** The gold forehead ornament of a festival elephant, hung as a border. */
function Nettipattam() {
  return (
    <svg className="hp-netti" viewBox="0 0 1600 166" preserveAspectRatio="xMidYMin slice" aria-hidden="true">
      <defs>
        <radialGradient id="hp-gold" cx=".36" cy=".32">
          <stop stopColor="#fff0b0" /><stop offset=".45" stopColor="#f2b92c" /><stop offset="1" stopColor="#b57b12" />
        </radialGradient>
        <g id="hp-pendant">
          <rect width="200" height="16" fill="#e0a81f" />
          <rect y="4" width="200" height="3" fill="#8f1322" /><rect y="10" width="200" height="2" fill="#8f1322" />
          <path d="M0 16H200V44Q150 78 100 124Q50 78 0 44Z" fill="#a5162a" stroke="#e0a81f" strokeWidth="4" />
          {STUDS.map(([x, y, r]) => (
            <g key={`${x} ${y}`} transform={`translate(${x} ${y})`}>
              <circle r={r} fill="#b57b12" /><circle r={r * .9} fill="url(#hp-gold)" />
              <circle r={r * .4} cx={r * -.25} cy={r * -.28} fill="#fff0b0" opacity=".55" />
            </g>
          ))}
          <path d="M0 44V66M100 124V144" stroke="#e0a81f" strokeWidth="2" />
          <path d="M-7 64h14l3 20h-20zM93 142h14l3 20h-20zM193 64h14l3 20h-20z" fill="#ffd65c" />
        </g>
      </defs>
      {Array.from({ length: 8 }, (_, i) => <use key={i} href="#hp-pendant" x={i * 200} />)}
    </svg>
  );
}

/** One hall lit at a time. */
export function Halls() {
  const [open, setOpen] = useState(0);
  return (
    <section className="hp-halls" aria-labelledby="hp-halls-title">
      <Nettipattam />
      <header>
        <h2 id="hp-halls-title">Where the meeting happens</h2>
        <img src="/images/mascot/mascot-present.png" alt="Unnikkuttan pointing at a presentation board" width="678" height="544" loading="lazy" />
        <p>{inWords(EVENT_VENUES)} indoor and outdoor event spaces. Choose a hall to switch on its lights. The organisers will announce which sessions go where.</p>
      </header>
      <div className="hp-doors">
        {HOTEL_HALLS.map((hall, n) => (
          <button key={hall.name} type="button" className="hp-door" aria-expanded={n === open} onClick={() => setOpen(n)} onFocus={() => setOpen(n)}
            onPointerEnter={event => { if (event.pointerType === 'mouse') setOpen(n); }}>
            <img src={hall.image} alt="" loading="lazy" />
            <span><b>{hall.name}</b><i>{hall.text}</i></span>
          </button>
        ))}
      </div>
    </section>
  );
}
