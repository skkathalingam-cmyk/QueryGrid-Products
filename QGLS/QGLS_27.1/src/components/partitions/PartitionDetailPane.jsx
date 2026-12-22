import StatusBadge, { getPartitionStatus } from '../common/StatusBadge.jsx';
import { copyToClipboard } from '../../services/qglsApi.js';

export default function PartitionDetailPane({ partition, onEdit, onDelete, onIssue, onOpenClient, onDownload, onDeleteClient, onRegenerate, onToast }) {
  async function copy(value, label) {
    try {
      await copyToClipboard(value);
      onToast?.(`${label} copied`);
    } catch (error) {
      onToast?.('Copy failed', error.message, 'error');
    }
  }

  if (!partition) return (
    <aside className="detail-pane detail-pane-empty" aria-label="Partition details">
      <p>Select a license partition from the directory to inspect its counter pool, validity window, and issued client licenses.</p>
    </aside>
  );

  const info = getPartitionStatus(partition);
  const clients = partition.clients || [];
  const allocated = partition.allocatedCounters ?? clients.reduce((sum, client) => sum + client.allocatedCounters, 0);
  const available = partition.availableCounters ?? Math.max(0, partition.totalCounters - allocated);
  const percentage = partition.totalCounters ? Math.min(100, Math.round(allocated * 100 / partition.totalCounters)) : 0;
  const expired = info.status === 'EXPIRED';

  return (
    <aside className="detail-pane" aria-label={`Details for ${partition.name}`}>
      <div className="selected-partition-header">
        <div className="selected-partition-identity">
          <div className="selected-partition-label"><span>Selected Partition</span><StatusBadge status={info.status} /></div>
          <h2 title={partition.name}>{partition.name}</h2>
          <div className="partition-id-line">
            <code>{partition.id}</code>
            <button type="button" onClick={() => copy(partition.id, 'Partition ID')}>Copy ID</button>
          </div>
        </div>
        <div className="partition-header-actions">
          <button className="btn btn-secondary" type="button" onClick={onEdit}><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" /><path d="m18.5 2.5 3 3L12 15l-4 1 1-4z" /></svg>Edit</button>
          <button className="btn btn-secondary btn-delete-outline" type="button" onClick={onDelete}><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M3 6h18M8 6V4h8v2m3 0-1 14H6L5 6m4 3v8m6-8v8" /></svg>Delete</button>
        </div>
      </div>

      {expired && <div className="expired-partition-banner" role="alert">
        <strong>Partition expired on {info.expiryDate}.</strong> An expired partition cannot issue new client licenses or authorize FLOATING certificates. Edit validity or start date to reactivate.
      </div>}

      <div className="partition-overview">
        <p className="partition-description">{partition.description || 'No description provided.'}</p>
        <div className="pool-summary">
          <div className="pool-summary-heading"><strong>Shared Counter Pool Utilization</strong><strong className="mono">{percentage}% allocated</strong></div>
          <div className="pool-progress"><div style={{ width: `${percentage}%` }} /></div>
          <div className="pool-stats">
            <div><span>Total Pool</span><strong>{partition.totalCounters}</strong></div>
            <div><span>Allocated</span><strong className="pool-allocated">{allocated}</strong></div>
            <div><span>Available</span><strong className="pool-available">{available}</strong></div>
          </div>
        </div>
        <div className="partition-date-grid">
          <div><span>Start Date</span><strong>{partition.startDate}</strong></div>
          <div><span>Expiry Date (Derived)</span><strong>{info.expiryDate}</strong></div>
          <div><span>Validity Duration</span><strong>{partition.validityDays} days</strong></div>
        </div>
        <div className="partition-audit"><span>Created: <code>{partition.createdAt || '—'}</code></span><span>Updated: <code>{partition.updatedAt || '—'}</code></span></div>
      </div>

      <section className="client-licenses-section" aria-labelledby="client-licenses-heading">
        <div className="client-licenses-heading">
          <div><h3 id="client-licenses-heading">Client Licenses ({clients.length})</h3><p>Issued from this partition's counter pool</p></div>
          <button className="btn btn-primary" type="button" onClick={onIssue} disabled={expired} title={expired ? 'Cannot issue client licenses on an expired partition' : undefined}>＋ <span>Issue client license</span></button>
        </div>
        {!clients.length ? <div className="no-clients-card">
          <strong>No client licenses issued in this partition</strong>
          <p>Issue a SIMPLE, CRYPTO, or FLOATING client license to allocate counters from this partition's pool ({available} counters available).</p>
          {!expired && <button className="btn btn-primary" type="button" onClick={onIssue}>Issue client license</button>}
        </div> : <div className="client-license-list">
          {clients.map((client) => (
            <article className="client-license-card" key={client.id}>
              <div className="client-license-card-top">
                <div className="client-license-ident">
                  <div className="client-license-titleline">
                    <button type="button" className="client-license-name" onClick={() => onOpenClient(client)}>{client.name}</button>
                    <span className="client-standard">{client.keyStandard} • {client.keySize}</span>
                  </div>
                  <div className="client-license-id">ID: {client.id}<button type="button" onClick={() => copy(client.id, 'Client ID')}>Copy</button></div>
                </div>
                <div className="client-allocation"><strong>{client.allocatedCounters}</strong> counters</div>
              </div>
              <div className="license-key-line">
                <code title={client.licenseKey}>{client.licenseKey}</code>
                <button type="button" onClick={() => copy(client.licenseKey, 'License key')}>Copy key</button>
              </div>
              <div className="client-license-footer">
                <div className="client-telemetry"><span>Accesses: <strong>{(client.accessCount ?? 0).toLocaleString()}</strong></span><span>•</span><span>Last: {client.lastAccessedAt || 'Never'}</span></div>
                <div className="client-row-actions">
                  <button type="button" onClick={() => onOpenClient(client)}>Details</button><span>|</span>
                  <button type="button" onClick={() => onDownload(client)}>.lic</button><span>|</span>
                  {client.keyStandard === 'FLOATING' && <><button type="button" onClick={() => onRegenerate?.(client)}>Regenerate secret</button><span>|</span></>}
                  <button className="client-delete-action" type="button" onClick={() => onDeleteClient?.(client)}>Delete</button>
                </div>
              </div>
            </article>
          ))}
        </div>}
      </section>
    </aside>
  );
}
