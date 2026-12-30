import type { CSSProperties } from 'react';
import { EVENT_2027, SECRETARIAT_CONTACT } from '../data/conference';
import { PageLink, type PageView } from './Header';
import { REGISTER_CTA_LABEL } from '../data/landing';
import { MotionPreference } from './MotionToggle';
import { ConferenceLogo } from './ConferenceLogo';

interface FooterProps {
  onNavigate: (view: PageView) => void;
  onOpenPoster: () => void;
  paths: Record<PageView, string>;
}

export function Footer({ onNavigate, onOpenPoster, paths }: FooterProps) {
  return (
    <footer className="tana-footer" data-reveal="footer">
      <MotionPreference />
      <div className="tana-shell tana-footer-columns">
        <div className="tana-footer-brand-col">
          <div className="tana-footer-brand-top">
            <PageLink
              href={paths.home}
              className="tana-footer-wordmark"
              aria-label="ISPAE 2027 home"
              onGo={() => onNavigate('home')}
            >
              <ConferenceLogo />
            </PageLink>
            <button type="button" className="footer-guide" aria-label="Ask Unnikkuttan in the footer"
              aria-haspopup="dialog" onClick={() => window.dispatchEvent(new Event('unni-open'))}>
              <img src="/images/mascot/mascot-namaste.png" loading="lazy" alt="" className="tana-footer-brand-mascot" />
              <span>Ask Unnikkuttan</span>
            </button>
          </div>
          <p className="tana-footer-blurb">
            {EVENT_2027.title} in Kovalam, hosted by
            KAPE &amp; IAP TVM.
          </p>
        </div>

        <div className="tana-footer-col" style={{ '--item-idx': 1 } as CSSProperties}>
          <h3>Explore</h3>
          <ul>
            <li>
              <PageLink href={paths.home} onGo={() => onNavigate('home')}>
                Home
              </PageLink>
            </li>
            <li><PageLink href={paths.about} onGo={() => onNavigate('about')}>About ISPAE</PageLink></li>
            <li><PageLink href={paths.venue} onGo={() => onNavigate('venue')}>Venue &amp; Travel</PageLink></li>
            <li><button type="button" onClick={onOpenPoster}>2027 Official Poster</button></li>
            <li><PageLink href={paths.terms} onGo={() => onNavigate('terms')}>Terms and conditions</PageLink></li>
          </ul>
        </div>

        <div className="tana-footer-col" style={{ '--item-idx': 2 } as CSSProperties}>
          <h3>Academic</h3>
          <ul>
            <li>
              <PageLink href={paths.programme} onGo={() => onNavigate('programme')}>
                Scientific Programme
              </PageLink>
            </li>
            <li><PageLink href={paths.pet} onGo={() => onNavigate('pet')}>PET programme</PageLink></li>
            <li><PageLink href={paths.workshops} onGo={() => onNavigate('workshops')}>Workshops</PageLink></li>
            <li><PageLink href={paths.abstracts} onGo={() => onNavigate('abstracts')}>Abstracts</PageLink></li>
            <li>
              <PageLink href={paths.faculty} onGo={() => onNavigate('faculty')}>
                Faculty &amp; Committee
              </PageLink>
            </li>
          </ul>
        </div>

        <div className="tana-footer-col" style={{ '--item-idx': 3 } as CSSProperties}>
          <h3>Connect</h3>
          <ul>
            <li>
              <PageLink href={paths.contact} onGo={() => onNavigate('contact')}>
                {REGISTER_CTA_LABEL}
              </PageLink>
            </li>
            <li><PageLink href={paths.secretariat} onGo={() => onNavigate('secretariat')}>Contact us</PageLink></li>
            <li>
              <span>Kovalam, Keralam</span>
            </li>
            <li>
              <address style={{ fontStyle: 'normal' }}>
                <strong>Organising Secretary</strong><br />
                {SECRETARIAT_CONTACT.secretary}<br />
                {SECRETARIAT_CONTACT.address}<br />
                <a href={SECRETARIAT_CONTACT.phoneHref} style={{ textDecoration: 'underline' }}>{SECRETARIAT_CONTACT.phone}</a>
                {SECRETARIAT_CONTACT.email && <><br /><a href={`mailto:${SECRETARIAT_CONTACT.email}`} style={{ textDecoration: 'underline' }}>{SECRETARIAT_CONTACT.email}</a></>}
              </address>
            </li>
          </ul>
        </div>
      </div>

      <div className="tana-shell tana-footer-base">
        <p className="tana-footer-copyright">
          © 2027 10th ISPAE Biennial Meeting · Hotel Udayasamudra, Kovalam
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
        alt="Unnikkuttan on a houseboat in the Keralam backwaters at sunset"
        className="tana-footer-scenic-img"
      />
    </footer>
  );
}
