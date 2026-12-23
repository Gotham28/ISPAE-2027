import { PageMascot } from '../components/PageMascot';

interface WorkshopsPageProps {
  initialTrackId?: string;
}

export function WorkshopsPage(_props: WorkshopsPageProps) {
  void _props;
  return (
    <div className="tana-shell">
      <section className="subpage-hero">
        <div className="subpage-hero-grid">
          <PageMascot pose="doctor" />
          <div>
            <h1>Clinical Workshops</h1>
          </div>
          <div>
            <p>
              Workshop details will be announced shortly.
            </p>
          </div>
        </div>

        <div className="subpage-banner-media">
          <img
            src="/images/generated/spotlight-4.jpg"
            alt="Continuous glucose monitor and insulin pump"
          />
        </div>
      </section>

    </div>
  );
}
