import { useLoader } from '../../hooks/useLoader.js';
import { loadCypherSchema } from '../../lib/practice/cypherRunner.js';

export default function CypherSchema() {
  const { data } = useLoader(loadCypherSchema, []);
  if (!data) return null;

  return (
    <section className="cp-panel" aria-label="OpenAlex graph schema">
      <h3>OpenAlex graph schema</h3>
      <ul className="cp-schema-list">
        {data.labels.map((l) => (
          <li key={l.label}>
            <strong>:{l.label}</strong> <small>({l.count})</small>
            <div className="cp-note"><code>{l.keys.join(', ')}</code></div>
          </li>
        ))}
      </ul>
      <div className="cp-note" style={{ marginTop: 'var(--space-2)' }}>
        <strong>Relationships:</strong>{' '}
        {data.relationships.map((r) => `[:${r.type}] (${r.count})`).join(' · ')}
      </div>
    </section>
  );
}
