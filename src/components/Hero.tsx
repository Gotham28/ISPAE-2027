import { useEffect, useRef, useState } from 'react';
import { ArrowRight, CalendarDays, MapPin, Pause, Play } from 'lucide-react';
import { EVENT_2027 } from '../data/conference';
import type { PageView } from './Header';

export function Hero({ onNavigate }: { onNavigate: (view: PageView) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    const player = video.current;
    if (!player) return;
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const syncMotion = () => {
      if (motion.matches) player.pause();
      else void player.play().catch(() => setPlaying(false));
    };
    syncMotion();
    motion.addEventListener('change', syncMotion);
    return () => motion.removeEventListener('change', syncMotion);
  }, []);

  return (
    <section className="tana-hero" aria-labelledby="meeting-title">
      <video
        ref={video}
        src={EVENT_2027.heroVideoPath}
        poster={EVENT_2027.heroPosterPath}
        muted loop playsInline
        autoPlay={!window.matchMedia('(prefers-reduced-motion: reduce)').matches}
        onPlaying={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        aria-hidden="true"
      />
      <div className="tana-shell">
        <p className="welcome">Welcome to Keralam</p>
        <h1 id="meeting-title">10th ISPAE <span>Biennial Meeting 2027</span></h1>
        <p className="society">{EVENT_2027.societyFull}</p>
        <div className="meeting-facts">
          <span><CalendarDays />{EVENT_2027.mainDates}</span>
          <span><MapPin />{EVENT_2027.mainVenue}</span>
        </div>
        <div className="hero-actions">
          <button className="gold-button" onClick={() => onNavigate('contact')}>
            Register now <ArrowRight size={18} />
          </button>
          <button className="glass-button" onClick={() => onNavigate('programme')}>View programme</button>
        </div>
        <p className="hosts">{EVENT_2027.hosts}</p>
      </div>
      <button
        className="video-control"
        aria-label={playing ? 'Pause beach video' : 'Play beach video'}
        onClick={() => {
          const player = video.current;
          if (player?.paused) void player.play().catch(() => setPlaying(false));
          else player?.pause();
        }}
      >
        {playing ? <Pause size={18} /> : <Play size={18} />}
      </button>
    </section>
  );
}
