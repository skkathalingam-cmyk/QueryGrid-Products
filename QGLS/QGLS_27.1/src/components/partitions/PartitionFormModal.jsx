import { useEffect, useMemo, useState } from 'react';
import StatusBadge, { addDays, getPartitionStatus } from '../common/StatusBadge.jsx';

export default function PartitionFormModal({ partition, partitions, onClose, onSave }) {
  const editing = Boolean(partition);
  const [name, setName] = useState(partition?.name || '');
  const [description, setDescription] = useState(partition?.description || '');
  const [totalCounters, setTotalCounters] = useState(String(partition?.totalCounters ?? 500));
  const [startDate, setStartDate] = useState(partition?.startDate || new Date().toISOString().slice(0, 10));
  const [validityDays, setValidityDays] = useState(String(partition?.validityDays ?? 365));
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const allocated = partition?.allocatedCounters ?? (partition?.clients || []).reduce((sum, client) => sum + client.allocatedCounters, 0);
  const expiryDate = useMemo(() => addDays(startDate, Number(validityDays)), [startDate, validityDays]);
  const previewStatus = useMemo(() => getPartitionStatus({ startDate, validityDays: Number(validityDays), expiryDate }).status, [startDate, validityDays, expiryDate]);

  useEffect(() => {
    function keydown(event) { if (event.key === 'Escape' && !busy) onClose(); }
    window.addEventListener('keydown', keydown);
    return () => window.removeEventListener('keydown', keydown);
  }, [busy, onClose]);

  async function submit(event) {
    event.preventDefault();
    setError('');
    if (!name.trim()) return setError('Partition name is required.');
    if (partitions.some((item) => item.id !== partition?.id && item.name.toLowerCase() === name.trim().toLowerCase())) return setError(`A partition named "${name.trim()}" already exists.`);
    if (!Number.isInteger(Number(totalCounters)) || Number(totalCounters) < Math.max(1, allocated)) return setError(`Total counters must be an integer of at least ${Math.max(1, allocated)} (already allocated).`);
    if (!Number.isInteger(Number(validityDays)) || Number(validityDays) < 30) return setError('Partition validity must be at least 30 days.');
    if (!startDate) return setError('Start date is required.');
    setBusy(true);
    try {
      await onSave({ name: name.trim(), description: description.trim() || null, totalCounters: Number(totalCounters), validityDays: Number(validityDays), startDate });
    } catch (saveError) {
      setError(saveError.message || 'Unable to save partition.');
      setBusy(false);
    }
  }

  return (
    <div className="overlay" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onClose(); }}>
      <section className="dialog" role="dialog" aria-modal="true" aria-labelledby="partition-form-title">
        <header className="dialog-header"><h2 id="partition-form-title">{editing ? `Edit partition — ${partition.name}` : 'Create license partition'}</h2><button className="icon-button" type="button" onClick={onClose} aria-label="Close modal">×</button></header>
        <form className="dialog-body" onSubmit={submit} noValidate>
          {error && <div className="alert alert-error" role="alert">{error}</div>}
          <div className="form-grid">
            <label className="field span-all"><span className="field-heading">Partition name <span>{name.length} / 100</span></span><input className="input-field" value={name} onChange={(event) => setName(event.target.value)} maxLength={100} placeholder="e.g., prod-teradata-vantage-us-east" required autoFocus /></label>
            <label className="field span-all"><span className="field-heading">Description <span>{description.length} / 500</span></span><textarea className="input-field" rows={2} value={description} onChange={(event) => setDescription(event.target.value)} maxLength={500} placeholder="Describe target environment, business unit, or cluster assignment..." /></label>
            <label className="field"><span className="field-heading">Total counters</span><input className="input-field mono" type="number" min={Math.max(1, allocated)} step="1" value={totalCounters} onChange={(event) => setTotalCounters(event.target.value)} required /><span className="field-hint">{editing ? `${allocated} currently allocated.` : 'Shared pool across clients.'}</span></label>
            <label className="field"><span className="field-heading">Start date</span><input className="input-field mono" type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} required /><span className="field-hint">Defaults to today.</span></label>
            <label className="field"><span className="field-heading">Validity (days)</span><input className="input-field mono" type="number" min="30" step="1" value={validityDays} onChange={(event) => setValidityDays(event.target.value)} required /><span className="field-hint">Minimum 30 days.</span></label>
          </div>
          <div className="summary-box" style={{ marginBottom: 14 }}>
            <div className="section-heading"><div><strong>Derived Partition Expiry Date</strong><div className="field-hint">Calculated automatically from Start Date + Validity in days.</div></div><div className="inline" style={{ gap: 8 }}><span className="mono expiry-preview-value">{expiryDate || '—'}</span><StatusBadge status={previewStatus} /></div></div>
          </div>
          <div className="dialog-footer"><button className="btn btn-secondary" type="button" onClick={onClose} disabled={busy}>Cancel</button><button className="btn btn-primary" type="submit" disabled={busy}>{busy ? 'Saving…' : editing ? 'Save changes' : 'Create partition'}</button></div>
        </form>
      </section>
    </div>
  );
}
