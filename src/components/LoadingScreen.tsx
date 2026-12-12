import { useEffect, useState } from 'react';
import { KERALA_DESTINATIONS } from '../data/conference';
import { INTERNATIONAL_FACULTY, PATRONS_AND_LEADERSHIP } from '../data/faculty';

interface LoadingScreenProps {
  onComplete: () => void;
}

const STATIC_PRELOAD_ASSETS = [
  '/images/hero-kovalam.jpg',
  '/images/footer-bg.jpg',
  '/images/hotel-udayasamudra.jpg',
  '/images/generated/banner-search.jpg',
  '/images/generated/testimonial-portrait.jpg',
  '/images/mascot/mascot-wave.png',
  '/images/mascot/mascot-namaste.png',
  '/images/mascot/mascot-explore.png',
  '/images/mascot/mascot-search.png',
  '/images/mascot/mascot-laptop.png',
  '/images/mascot/mascot-present.png',
  '/images/mascot/mascot-doctor.png',
  '/images/mascot/mascot-scroll.png',
];

export function LoadingScreen({ onComplete }: LoadingScreenProps) {
  const [progress, setProgress] = useState(10);
  const [fading, setFading] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let finished = false;
    const MIN_DISPLAY_MS = 1800;
    const startedAt = performance.now();

    const finish = () => {
      if (cancelled || finished) return;
      finished = true;
      setProgress(100);
      window.setTimeout(() => {
        if (cancelled) return;
        setFading(true);
        onComplete();
      }, 280);
    };

    const guestImgs = [...PATRONS_AND_LEADERSHIP, ...INTERNATIONAL_FACULTY]
      .map((p) => p.image)
      .filter((src): src is string => Boolean(src));
    const destinationImgs = KERALA_DESTINATIONS.map((d) => d.image);
    const urls = Array.from(new Set([...STATIC_PRELOAD_ASSETS, ...guestImgs, ...destinationImgs]));

    let loaded = 0;
    const total = urls.length + 1;
    let assetsDone = false;

    const bump = () => {
      loaded += 1;
    };

    const tick = () => {
      if (cancelled || finished) return;
      const elapsed = performance.now() - startedAt;
      const timeRatio = Math.min(1, elapsed / MIN_DISPLAY_MS);
      const assetRatio = loaded / total;
      const displayRatio = assetsDone ? timeRatio : Math.min(timeRatio, 0.25 + assetRatio * 0.75);
      setProgress(Math.max(8, Math.min(99, Math.round(displayRatio * 100))));

      if (assetsDone && elapsed >= MIN_DISPLAY_MS) {
        finish();
      } else {
        window.requestAnimationFrame(tick);
      }
    };

    const rafId = window.requestAnimationFrame(tick);

    const fontPromise =
      document.fonts?.ready?.then(bump).catch(bump) ?? Promise.resolve().then(bump);

    const imgPromises = urls.map(
      (src) =>
        new Promise<void>((resolve) => {
          const img = new Image();
          img.onload = () => {
            if (typeof img.decode === 'function') {
              img.decode().catch(() => undefined).finally(() => {
                bump();
                resolve();
              });
            } else {
              bump();
              resolve();
            }
          };
          img.onerror = () => {
            bump();
            resolve();
          };
          img.src = src;
        }),
    );

    const safetyTimer = window.setTimeout(() => {
      assetsDone = true;
      finish();
    }, 3400);

    Promise.all([fontPromise, ...imgPromises]).then(() => {
      window.clearTimeout(safetyTimer);
      assetsDone = true;
    });

    return () => {
      cancelled = true;
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(safetyTimer);
    };
  }, [onComplete]);

  return (
    <div
      className={`tana-loader ${fading ? 'is-fading' : ''}`}
      role="status"
      aria-live="polite"
      aria-label="Loading ISPAE 2027 Keralam"
    >
      <div className="tana-loader-inner">
        <img
          src="/images/mascot/mascot-namaste.png"
          alt="ISPAE 2027 Keralam mascot welcoming delegates"
          className="tana-loader-mascot"
        />
        <div className="tana-loader-title">
          <span>ISPAE 2027</span>
          <span className="tana-loader-sub">KERALAM</span>
        </div>
        <div className="tana-loader-bar-wrap" aria-hidden="true">
          <span className="tana-loader-bar-fill" style={{ width: `${progress}%` }} />
        </div>
        <span className="tana-loader-pct tabular">{progress}%</span>
      </div>
    </div>
  );
}
