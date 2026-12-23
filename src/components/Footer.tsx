import type { CSSProperties } from 'react';
import { EVENT_2027 } from '../data/conference';
import type { PageView } from './Header';
import { REGISTER_CTA_LABEL } from '../data/landing';
import { MotionToggle } from './MotionToggle';
import { ConferenceLogo } from './ConferenceLogo';

interface FooterProps {
  onNavigate: (view: PageView) => void;
  onOpenPoster: () => void;
}

export function Footer({ onNavigate, onOpenPoster }: FooterProps) {
  return (
    <footer className="tana-footer" data-reveal="footer">
      <div className="tana-shell tana-footer-columns">
        <div className="tana-footer-brand-col">
          <div className="tana-footer-brand-top">
            <button
              type="button"
              className="tana-footer-wordmark"
              aria-label="ISPAE 2027 home"
              onClick={() => onNavigate('home')}
            >
              <ConferenceLogo />
            </button>
            <img
              src="/images/mascot/mascot-namaste.png"
              loading="lazy"
              alt=""
              aria-hidden="true"
              className="tana-footer-brand-mascot"
            />
          </div>
          <p className="tana-footer-blurb">
            {EVENT_2027.title} &amp; residential PET programme along Kovalam and Poovar, hosted by
            KAPE &amp; IAP TVM.
          </p>
        </div>

        <div className="tana-footer-col" style={{ '--item-idx': 1 } as CSSProperties}>
          <h3>Explore</h3>
          <ul>
            <li>
              <button type="button" onClick={() => onNavigate('home')}>
                Home
              </button>
            </li>
            <li>
              <button type="button" onClick={() => onNavigate('programme')}>
                Scientific Programme
              </button>
            </li>
            <li>
              <button type="button" onClick={() => onNavigate('workshops')}>
                PET &amp; Clinical Workshops
              </button>
            </li>
            <li><button type="button" onClick={() => onNavigate('abstracts')}>Abstracts</button></li>
            <li>
              <button type="button" onClick={() => onNavigate('faculty')}>
                Faculty &amp; Committee
              </button>
            </li>
          </ul>
        </div>

        <div className="tana-footer-col" style={{ '--item-idx': 2 } as CSSProperties}>
          <h3>Congress</h3>
          <ul>
            <li>
              <button type="button" onClick={() => onNavigate('venue')}>
                Venues &amp; Travel
              </button>
            </li>
            <li>
              <button type="button" onClick={() => onNavigate('about')}>
                About ISPAE
              </button>
            </li>
            <li>
              <button type="button" onClick={onOpenPoster}>
                2027 Official Poster
              </button>
            </li>
            <li>
              <button type="button" onClick={() => onNavigate('contact')}>
                {REGISTER_CTA_LABEL}
              </button>
            </li>
            <li><button type="button" onClick={() => onNavigate('terms')}>Terms and conditions</button></li>
          </ul>
        </div>

        <div className="tana-footer-col" style={{ '--item-idx': 3 } as CSSProperties}>
          <h3>Connect</h3>
          <ul>
            <li>
              <span>Kovalam &amp; Poovar, Keralam</span>
            </li>
            <li>
              <span>Secretariat contacts to be announced</span>
            </li>
            <li><MotionToggle /></li>
          </ul>
        </div>
      </div>

      <div className="tana-shell tana-footer-base">
        <p className="tana-footer-copyright">
          © 2027 10th ISPAE Biennial Meeting · Hotel Udayasamudra, Kovalam &amp; Poovar Island Resort
        </p>
        <div className="tana-footer-maker">
          <img src="/images/logos/gothos-labs-logo.webp" alt="Gothos Labs" width="396" height="372" loading="lazy" />
          <div>
            <p>Website designed and built by Gothos Labs</p>
            <a href="https://www.gothoslabs.com" target="_blank" rel="noreferrer">www.gothoslabs.com</a>
            <a href="mailto:gothoslabs@gmail.com">gothoslabs@gmail.com</a>
          </div>
        </div>
      </div>

      <img
        src="/images/ispae-2027-poster.jpg" loading="lazy"
        alt="Unni on a houseboat in the Kerala backwaters at sunset"
        className="tana-footer-scenic-img"
      />
    </footer>
  );
}
