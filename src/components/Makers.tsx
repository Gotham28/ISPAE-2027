import { useRef } from 'react';
import { Globe, Mail, RotateCcw } from 'lucide-react';
import { useMotionPaused } from './MotionToggle';

/** Where the film settles: from here to the end, Unni and Mochi only breathe and blink, and the two ends match. */
const REST = 164 / 30;

/** Mochi flies in for a high five and stays beside Unni. With motion off, the picture of the two together. */
function HighFive() {
  const film = useRef<HTMLVideoElement>(null);
  const paused = useMotionPaused();
  const play = (from: number) => {
    if (!film.current) return;
    film.current.currentTime = from;
    // Browsers may refuse to start by themselves. The first picture stays, with the button.
    film.current.play().catch(() => {});
  };
  if (paused) return <img src="/video/unni-mochi-still.webp" width="960" height="540" alt="Unnikkuttan and Mochi, a green owl, side by side on a jetty in the Keralam backwaters" />;
  return <>
    <video ref={film} src="/video/unni-mochi.mp4" poster="/video/unni-mochi-start.webp" width="960" height="540" autoPlay muted playsInline preload="auto"
      role="img" aria-label="Mochi, a green owl, flies down to Unnikkuttan for a high five and lands beside him on a jetty in the Keralam backwaters"
      onEnded={() => play(REST)} />
    <button type="button" onClick={() => play(0)}><RotateCcw aria-hidden="true" /> High five again</button>
  </>;
}

/** Who made this website. The company facts are the ones in the site's footer; add no others. */
export function Makers() {
  return <div className="unni-makers">
    <p className="makers-bubble">
      This is my friend Mochi, the green owl of Gothos Labs. Mochi can fly. I have an umbrella. We manage very well.
    </p>
    <div className="makers-film"><HighFive /></div>
    <div className="makers-card">
      <img src="/images/logos/gothos-labs-logo.webp" width="396" height="372" alt="" />
      <div>
        <p>This website was designed and built by Gothos Labs.</p>
        <a href="https://www.gothoslabs.com" target="_blank" rel="noreferrer"><Globe aria-hidden="true" /> Visit www.gothoslabs.com</a>
        <a href="mailto:gothoslabs@gmail.com"><Mail aria-hidden="true" /> Email gothoslabs@gmail.com</a>
      </div>
    </div>
  </div>;
}
