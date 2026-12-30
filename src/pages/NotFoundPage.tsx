import { ArrowRight } from 'lucide-react';
import { PageLink } from '../components/Header';

export function NotFoundPage({ onHome }: { onHome: () => void }) {
  return (
    <div className="tana-shell">
      <section className="subpage-hero">
        <h1>Page not found</h1>
        <p style={{ margin: '16px 0 24px' }}>There is no page at this address. It may have moved, or the link may have a typing mistake.</p>
        <PageLink href="/" onGo={onHome} className="gold-button" style={{ width: 'fit-content', marginInline: 'auto' }}>
          Go to the home page <ArrowRight size={16} />
        </PageLink>
      </section>
    </div>
  );
}
