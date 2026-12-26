import { useEffect, useState } from 'react';
import { BookOpen, Flower2, HeartPulse, Sailboat, Send, Ticket } from 'lucide-react';
import { useMotionPaused } from './MotionToggle';

export function PageMascot({ pose }: { pose: 'present' | 'namaste' | 'explore' | 'search' | 'laptop' | 'scroll' | 'doctor' | 'ticket' }) {
  const [wave, setWave] = useState(false);
  const paused = useMotionPaused();
  useEffect(() => {
    if (!wave) return;
    const timer = setTimeout(() => setWave(false), 1700);
    return () => clearTimeout(timer);
  }, [wave]);
  const Accent = { present: BookOpen, namaste: Flower2, explore: Sailboat, search: BookOpen,
    laptop: Send, scroll: BookOpen, doctor: HeartPulse, ticket: Ticket }[pose];
  return <button type="button" className="unni-guide" aria-label="Say hello to Unnikkuttan and open the guide" aria-haspopup="dialog"
    onClick={() => { setWave(true); window.dispatchEvent(new Event('unni-open')); }}>
    <img className="page-mascot" src={`/images/mascot/mascot-${wave && !paused ? 'wave' : pose === 'ticket' ? 'scroll' : pose}.png`} alt="" data-pose={pose} />
    {!paused && <Accent className="unni-scene" aria-hidden="true" size={25} />}
  </button>;
}
