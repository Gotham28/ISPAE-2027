import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { ArrowRight } from 'lucide-react';
import { EVENT_2027 } from '../data/conference';

interface HeroProps {
  heroReady: boolean;
  onRegister: () => void;
}

const WORDMARK_TOKENS: { char: string; idx: number | null }[] = [
  { char: 'I', idx: 0 },
  { char: 'S', idx: 1 },
  { char: 'P', idx: 2 },
  { char: 'A', idx: 3 },
  { char: 'E', idx: 4 },
  { char: ' ', idx: null },
  { char: '2', idx: 5 },
  { char: '0', idx: 6 },
  { char: '2', idx: 7 },
  { char: '7', idx: 8 },
];

export function Hero({ heroReady, onRegister }: HeroProps) {
  const heroRef = useRef<HTMLElement | null>(null);
  const heroVideoRef = useRef<HTMLVideoElement | null>(null);
  const [shouldAutoplay, setShouldAutoplay] = useState(
    () => typeof window === 'undefined' || !window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  );

  useEffect(() => {
    const video = heroVideoRef.current;
    if (!video) return;

    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    const syncPlayback = () => {
      const autoplay = !motionQuery.matches;
      setShouldAutoplay(autoplay);
      video.muted = true;
      if (autoplay) {
        void video.play().catch(() => {});
      } else {
        video.pause();
      }
    };

    syncPlayback();
    motionQuery.addEventListener('change', syncPlayback);
    return () => motionQuery.removeEventListener('change', syncPlayback);
  }, []);

  useEffect(() => {
    const el = heroRef.current;
    if (!el) return;

    const reduceMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let raf = 0;
    const syncScroll = () => {
      raf = 0;
      const h = el.offsetHeight || window.innerHeight || 800;
      const clampY = Math.min(h, Math.max(0, window.scrollY));
      const p = Math.min(1, Math.max(0, window.scrollY / h));
      el.style.setProperty('--hero-scroll', reduceMotion ? '0' : p.toFixed(4));
      const guestsEl = document.getElementById('guests');
      if (guestsEl) {
        guestsEl.style.setProperty('--curtain-y', `${clampY}px`);
        guestsEl.setAttribute(
          'data-guests-visible',
          reduceMotion || window.scrollY > 18 ? 'true' : 'false',
        );
      }
    };

    const onScroll = () => {
      if (!raf) raf = window.requestAnimationFrame(syncScroll);
    };

    syncScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (raf) window.cancelAnimationFrame(raf);
    };
  }, []);

  useEffect(() => {
    const heroEl = heroRef.current;
    if (!heroEl) return;

    const reduceMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let isAutoScrolling = false;
    let autoScrollRaf = 0;
    let touchStartY: number | null = null;
    let prevScrollY = window.scrollY;

    const cancelAutoScroll = () => {
      isAutoScrolling = false;
      if (autoScrollRaf) {
        window.cancelAnimationFrame(autoScrollRaf);
        autoScrollRaf = 0;
      }
    };

    const scrollToGuests = () => {
      const guestsEl = document.getElementById('guests');
      if (!guestsEl || isAutoScrolling) return;

      const targetY = Math.max(0, heroEl.offsetHeight || window.innerHeight || 800);

      if (reduceMotion) {
        window.scrollTo({ top: targetY, behavior: 'auto' });
        return;
      }

      const startY = window.scrollY;
      const distance = targetY - startY;
      if (Math.abs(distance) < 4) return;

      isAutoScrolling = true;
      const duration = 740;
      const startTime = performance.now();
      const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);

      const step = (now: number) => {
        if (!isAutoScrolling) return;
        const elapsed = now - startTime;
        const progress = Math.min(1, elapsed / duration);
        window.scrollTo({
          top: startY + distance * easeOutCubic(progress),
          behavior: 'instant' as ScrollBehavior,
        });
        if (progress < 1) {
          autoScrollRaf = window.requestAnimationFrame(step);
        } else {
          isAutoScrolling = false;
          autoScrollRaf = 0;
        }
      };

      autoScrollRaf = window.requestAnimationFrame(step);
    };

    const getHeroHeight = () => heroEl.offsetHeight || window.innerHeight || 800;

    const onWheel = (e: WheelEvent) => {
      const heroHeight = getHeroHeight();
      if (e.deltaY > 4 && window.scrollY < heroHeight * 0.55) {
        e.preventDefault();
        scrollToGuests();
      } else if (e.deltaY < -4 && isAutoScrolling) {
        cancelAutoScroll();
      }
    };

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length === 1) {
        touchStartY = e.touches[0].clientY;
        if (isAutoScrolling) cancelAutoScroll();
      }
    };

    const onTouchMove = (e: TouchEvent) => {
      if (touchStartY === null || e.touches.length !== 1) return;
      const heroHeight = getHeroHeight();
      const deltaY = touchStartY - e.touches[0].clientY;
      if (deltaY > 24 && window.scrollY < heroHeight * 0.55) {
        e.preventDefault();
        touchStartY = null;
        scrollToGuests();
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const heroHeight = getHeroHeight();
      if (window.scrollY >= heroHeight * 0.35) return;
      const activeTag = document.activeElement?.tagName;
      const isInteractive =
        activeTag === 'INPUT' ||
        activeTag === 'TEXTAREA' ||
        activeTag === 'SELECT' ||
        activeTag === 'BUTTON' ||
        activeTag === 'A';

      if (e.key === 'ArrowDown' || e.key === 'PageDown' || (e.key === ' ' && !isInteractive)) {
        if (activeTag === 'INPUT' || activeTag === 'TEXTAREA' || activeTag === 'SELECT') return;
        e.preventDefault();
        scrollToGuests();
      }
    };

    const onWindowScroll = () => {
      const currentY = window.scrollY;
      const heroHeight = getHeroHeight();
      if (!isAutoScrolling && prevScrollY < 16 && currentY >= 16 && currentY < heroHeight * 0.45) {
        scrollToGuests();
      }
      prevScrollY = currentY;
    };

    window.addEventListener('wheel', onWheel, { passive: false });
    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchmove', onTouchMove, { passive: false });
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('scroll', onWindowScroll, { passive: true });

    return () => {
      cancelAutoScroll();
      window.removeEventListener('wheel', onWheel);
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('scroll', onWindowScroll);
    };
  }, []);

  return (
    <section
      ref={heroRef}
      className="tana-hero"
      data-hero-ready={heroReady ? 'true' : 'false'}
      aria-label="10th ISPAE Biennial Meeting 2027"
    >
      <div className="tana-hero-stage">
        <video
          ref={heroVideoRef}
          autoPlay={shouldAutoplay}
          muted
          loop
          playsInline
          preload="metadata"
          poster={EVENT_2027.heroPosterPath}
          aria-hidden="true"
          className="tana-hero-bg-img"
        >
          <source src={EVENT_2027.heroVideo720Path} type="video/mp4" media="(max-width: 768px)" />
          <source src={EVENT_2027.heroVideo1080Path} type="video/mp4" />
        </video>

        <div className="tana-hero-wordmark-wrap" aria-hidden="true">
          <div className="tana-hero-wordmark">
            {WORDMARK_TOKENS.map((item, i) =>
              item.idx === null ? (
                <span key={i} className="tana-hero-space">
                  {'\u00A0'}
                </span>
              ) : (
                <span
                  key={i}
                  className="tana-hero-char"
                  style={{ '--char-idx': item.idx } as CSSProperties}
                >
                  {item.char}
                </span>
              ),
            )}
          </div>
        </div>

        <div className="tana-hero-overlays">
          <div className="tana-hero-bottom-left">
            <h1>
              <span className="tana-line-mask">
                <span className="tana-line-inner" style={{ '--line-idx': 0 } as CSSProperties}>
                  WELCOME TO
                </span>
              </span>
              <span className="tana-line-mask">
                <span className="tana-line-inner" style={{ '--line-idx': 1 } as CSSProperties}>
                  KERALAM
                </span>
              </span>
              <span className="tana-line-mask">
                <span className="tana-line-inner" style={{ '--line-idx': 2 } as CSSProperties}>
                  15–17 OCT 2027
                </span>
              </span>
            </h1>
          </div>

          <div className="tana-hero-mid-right">
            <p className="tana-hero-venue-text">
              <span className="tana-line-mask">
                <span className="tana-line-inner tana-line-sub" style={{ '--line-idx': 0 } as CSSProperties}>
                  HOTEL UDAYASAMUDRA,
                </span>
              </span>
              <span className="tana-line-mask">
                <span className="tana-line-inner tana-line-sub" style={{ '--line-idx': 1 } as CSSProperties}>
                  KOVALAM · PET AT POOVAR
                </span>
              </span>
            </p>
            <button
              type="button"
              className="tana-hero-register-btn"
              onClick={onRegister}
            >
              <span>REGISTER NOW</span>
              <ArrowRight size={18} aria-hidden="true" />
            </button>
          </div>

          <div className="tana-hero-bottom-right">
            <p>
              <span className="tana-line-mask">
                <span className="tana-line-inner tana-line-right" style={{ '--line-idx': 0 } as CSSProperties}>
                  HOSTED BY
                </span>
              </span>
              <span className="tana-line-mask">
                <span className="tana-line-inner tana-line-right" style={{ '--line-idx': 1 } as CSSProperties}>
                  KAPE &amp; IAP TVM
                </span>
              </span>
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
