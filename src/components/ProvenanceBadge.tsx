import { CONTENT_REGISTRY, contentTreatment, type ContentCollection } from '../config/provenance';
import { Tba } from './Tba';

export function ProvenanceBadge({ collection }: { collection: ContentCollection | readonly ContentCollection[] }) {
  const collections = typeof collection === 'string' ? [collection] : collection;
  const treatments = new Set(collections.map(key => contentTreatment(CONTENT_REGISTRY[key])));
  return [...treatments].map(treatment => {
    if (treatment === null) return null;
    if (treatment === 'placeholder') return <Tba key={treatment} />;
    return <span className="provenance-badge" key={treatment}>{treatment}</span>;
  });
}
