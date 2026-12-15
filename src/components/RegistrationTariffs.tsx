import { TARIFFS } from '../data/landing';

export function RegistrationTariffs({ onOpenTerms }: { onOpenTerms: () => void }) {
  return (
    <section className="tana-section tana-shell" aria-labelledby="tariffs-title">
      <h2 id="tariffs-title" className="section-h2">Registration fees</h2>
      {!TARIFFS.published && (
        <p className="draft-note">The 2027 fees will be published here by the Organising Committee.</p>
      )}
      <div className="tariff-wrap" style={{ marginTop: 18 }}>
        <table className="tariff-table">
          <caption className="visually-hidden">Registration fees by category and period</caption>
          <thead>
            <tr>
              <th scope="col">Category</th>
              {TARIFFS.windows.map((w) => <th key={w.id} scope="col">{w.label}</th>)}
            </tr>
          </thead>
          <tbody>
            {TARIFFS.rows.map((row) => (
              <tr key={row.category}>
                <th scope="row">
                  {row.category}
                  {row.note && <small>{row.note}</small>}
                </th>
                {TARIFFS.windows.map((w) => (
                  <td key={w.id}>{TARIFFS.published && row.fees[w.id] ? row.fees[w.id] : 'To be announced'}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul className="tariff-notes">
        {TARIFFS.notes.map((note) => <li key={note}>{note}</li>)}
        <li>
          Registering means you accept the{' '}
          <button type="button" className="terms-link" onClick={onOpenTerms}>terms and conditions</button>.
        </li>
      </ul>
    </section>
  );
}
