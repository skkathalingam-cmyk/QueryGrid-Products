import { useEffect, useState } from 'react';
import { getPartitionStatus } from '../common/StatusBadge.jsx';

const standards = {
  SIMPLE: { sizes: [12], description: 'Basic hash-derived key; no server communication needed for offline use.' },
  CRYPTO: { sizes: [12, 16, 20], description: 'Server-generated private-key cryptographic license; server verifies for utilization.' },
  FLOATING: { sizes: [12, 16, 20, 24], description: 'Server-managed license; client fetches its certificate from authorization URL.' }
};

export default function IssueClientModal({ partition, onClose, onIssue }) {
  const [name, setName] = useState('');
  const [counters, setCounters] = useState('25');
  const [standard, setStandard] = useState('CRYPTO');
  const [keySize, setKeySize] = useState(12);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const info = getPartitionStatus(partition);
  const available = partition.availableCounters ?? partition.totalCounters - (partition.allocatedCounters ?? partition.clients.reduce((sum, client) => sum + client.allocatedCounters, 0));
  const expired = info.status === 'EXPIRED';

  useEffect(() => {
    function keydown(event) { if (event.key === 'Escape' && !busy) onClose(); }
    window.addEventListener('keydown', keydown);
    return () => window.removeEventListener('keydown', keydown);
  }, [busy, onClose]);

  async function submit(event) {
    event.preventDefault();
    setError('');
    const count = Number(counters);
    if (expired) return setError('Cannot issue a client license because this partition has expired.');
    if (!name.trim()) return setError('Client license name is required.');
    if (partition.clients.some((client) => client.name.toLowerCase() === name.trim().toLowerCase())) return setError(`A client named "${name.trim()}" already exists in this partition.`);
    if (!Number.isInteger(count) || count < 1 || count > available) return setError(`Enter a positive counter allocation no greater than ${available}.`);
    if (!standards[standard].sizes.includes(Number(keySize))) return setError(`Invalid key size for ${standard}.`);
    setBusy(true);
    try {
      await onIssue({ name: name.trim(), allocatedCounters: count, keyStandard: standard, keySize: Number(keySize) });
    } catch (issueError) {
      setError(issueError.message || 'Unable to issue client license.');
      setBusy(false);
    }
  }

  return (
    <div className="overlay" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onClose(); }}>
      <section className="dialog" role="dialog" aria-modal="true" aria-labelledby="issue-client-title">
        <header className="dialog-header"><div><h2 id="issue-client-title">Issue client license</h2><div className="issue-modal-subtitle">Partition: <strong>{partition.name}</strong> ({partition.id})</div></div><button className="icon-button" type="button" onClick={onClose} aria-label="Close modal">×</button></header>
        <form className="dialog-body" onSubmit={submit} noValidate>
          {error && <div className="alert alert-error" role="alert">{error}</div>}
          {expired && <div className="alert alert-error" role="alert">Expired partitions cannot issue licenses or authorize certificates.</div>}
          <label className="field issue-name-field"><span className="field-heading">Client license name <span>Max 100 chars</span></span><input className="input-field" maxLength={100} value={name} onChange={(event) => setName(event.target.value)} placeholder="e.g., qg-node-spark-worker-04" required autoFocus /></label>
          <label className="field issue-counters-field"><span className="field-heading">Allocated counters <span>Available in partition: {available} counters</span></span><input className="input-field mono" type="number" min="1" max={available} step="1" value={counters} onChange={(event) => setCounters(event.target.value)} required /></label>
          <fieldset className="issue-standard-fieldset">
            <legend>Key standard <span>*</span></legend>
            <div className="standard-choice" role="radiogroup" aria-label="Key standard">
              {Object.entries(standards).map(([key, detail]) => <button key={key} className="standard-option" type="button" role="radio" aria-checked={standard === key} onClick={() => { setStandard(key); if (!detail.sizes.includes(Number(keySize))) setKeySize(12); }}><span className="standard-option-heading"><strong>{key}</strong><span className="radio-indicator" /></span><small>{detail.description}</small><small className="standard-sizes">{key === 'SIMPLE' ? 'Valid size: 12 only' : `Sizes: ${detail.sizes.join(', ')}`}</small></button>)}
            </div>
          </fieldset>
          <label className="field issue-keysize-field"><span className="field-heading">Key size <span>(defaults to 12)</span><span>Valid sizes for {standard}: {standards[standard].sizes.join(', ')}</span></span>
            <select className="input-field mono" value={keySize} onChange={(event) => setKeySize(Number(event.target.value))}>
              {standards[standard].sizes.map((size) => <option key={size} value={size}>{size}{size === 12 ? ' (Default)' : ''}</option>)}
            </select>
          </label>
          <div className="dialog-footer"><button className="btn btn-secondary" type="button" onClick={onClose} disabled={busy}>Cancel</button><button className="btn btn-primary" type="submit" disabled={busy || expired}>{busy ? 'Issuing…' : 'Issue client license'}</button></div>
        </form>
      </section>
    </div>
  );
}
