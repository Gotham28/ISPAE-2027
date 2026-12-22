import type { CSSProperties } from 'react';
import { Camera, Mail, MapPin } from 'lucide-react';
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

      <div className="tana-footer-scenic">
        <img
          src="/images/ispae-2027-poster.jpg" loading="lazy"
          alt="Kerala backwaters at sunset"
          className="tana-footer-scenic-img"
        />

        <div className="tana-shell tana-footer-pill-wrap">
          <div className="tana-footer-pill">
            <span className="tana-footer-copyright">
              © 2027 10th ISPAE Biennial Meeting · Hotel Udayasamudra, Kovalam &amp; Poovar Island
              Resort · Reference archive from ispae2026.com
            </span>
            <div className="tana-footer-icon-group">
              <button
                type="button"
                className="tana-footer-icon-btn"
                aria-label="Open 2027 official conference poster"
                onClick={onOpenPoster}
              >
                <Camera size={16} aria-hidden="true" />
              </button>
              <button
                type="button"
                className="tana-footer-icon-btn"
                aria-label="Open venues and travel guide"
                onClick={() => onNavigate('venue')}
              >
                <MapPin size={16} aria-hidden="true" />
              </button>
              <button
                type="button"
                className="tana-footer-icon-btn"
                aria-label={REGISTER_CTA_LABEL}
                onClick={() => onNavigate('contact')}
              >
                <Mail size={16} aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
}
