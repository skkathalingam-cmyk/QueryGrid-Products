import { useMemo, useState } from 'react';
import StatusBadge, { getPartitionStatus } from '../common/StatusBadge.jsx';

const filters = ['ALL', 'ACTIVE', 'PENDING', 'EXPIRED'];

export default function PartitionDirectory({ partitions, selectedId, loading, error, onRetry, onSelect, onCreate }) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('ALL');
  const filtered = useMemo(() => partitions.filter((partition) => {
    const status = getPartitionStatus(partition).status;
    const matchesFilter = filter === 'ALL' || status === filter;
    const normalizedQuery = query.trim().toLowerCase();
    return matchesFilter && (!normalizedQuery || partition.name.toLowerCase().includes(normalizedQuery)
      || partition.id.toLowerCase().includes(normalizedQuery));
  }), [partitions, query, filter]);

  return (
    <section className="directory-pane" aria-label="License partitions directory">
      <div className="page-header">
        <div>
          <div className="breadcrumbs">QGLS 27.1 <span aria-hidden="true">/</span> <strong>License Partitions</strong></div>
          <div className="page-title-line"><h1>License Partitions</h1><span className="count-badge">{partitions.length} partitions</span></div>
        </div>
        <button className="btn btn-primary directory-create" type="button" onClick={onCreate}><span aria-hidden="true">＋</span>Create partition</button>
      </div>
      <div className="toolbar">
        <label className="search-box">
          <svg className="search-icon" aria-hidden="true" viewBox="0 0 24 24"><circle cx="11" cy="11" r="8" /><path d="m21 21-4.35-4.35" /></svg>
          <input className="input-field" type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Filter by partition name or ID..." aria-label="Filter partitions by name or ID" />
        </label>
        <div className="filter-row" role="group" aria-label="Filter partitions by status">
          <span className="filter-caption">Status (client filter):</span>
          {filters.map((status) => <button key={status} className="filter-pill" type="button" aria-pressed={filter === status} onClick={() => setFilter(status)}>{status === 'ALL' ? 'All' : status[0] + status.slice(1).toLowerCase()}</button>)}
        </div>
      </div>
      {loading ? <div className="directory-state-content"><div className="directory-loading" aria-busy="true" aria-label="Loading license partitions"><div /><div /><div /><div /></div></div>
        : error ? <div className="directory-state-content"><div className="directory-error" role="alert">
          <span className="directory-error-icon" aria-hidden="true">ⓘ</span>
          <div className="directory-error-copy">
            <h2>Unable to load license partitions</h2>
            <p>GET <code>/qg-ls/licenses</code> returned HTTP {error.status || 500} {error.status === 503 ? 'Service Unavailable' : error.message}. Check that the QGLS REST backend service is running and reachable.</p>
            <button className="btn btn-secondary" type="button" onClick={onRetry}>Retry request</button>
          </div>
        </div></div>
          : partitions.length === 0 ? <div className="directory-state-content"><div className="directory-empty">
            <span className="directory-empty-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="6" rx="1" /><rect x="3" y="14" width="18" height="6" rx="1" /></svg></span>
            <h2>No license partitions configured</h2>
            <p>A <strong>license partition</strong> is a logical group of client licenses that share a common counter pool and validity period (minimum 30 days). Create a partition first before issuing individual SIMPLE, CRYPTO, or FLOATING client licenses.</p>
            <button className="btn btn-primary" type="button" onClick={onCreate}>＋ Create partition</button>
          </div></div>
            : filtered.length === 0 ? <div className="directory-state-content"><div className="empty-state">No partitions match the current search or status filter.<br /><button className="btn btn-quiet" type="button" onClick={() => { setQuery(''); setFilter('ALL'); }}>Clear filters</button></div></div>
              : <div className="directory-table-pad"><div className="table-wrap">
                <table className="data-table">
                  <thead><tr><th>Partition Name &amp; ID</th><th>Status</th><th>Counter Pool (Alloc / Total / Avail)</th><th>Start &amp; Expiry Window</th><th>Validity</th><th>Clients</th></tr></thead>
                  <tbody>
                    {filtered.map((partition) => {
                      const info = getPartitionStatus(partition);
                      const allocated = partition.allocatedCounters ?? (partition.clients || []).reduce((sum, client) => sum + client.allocatedCounters, 0);
                      const pct = partition.totalCounters ? Math.min(100, Math.round(allocated * 100 / partition.totalCounters)) : 0;
                      return (
                        <tr key={partition.id} className={selectedId === partition.id ? 'selected' : ''} onClick={() => onSelect(partition.id)} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onSelect(partition.id); } }} tabIndex={0} aria-selected={selectedId === partition.id}>
                          <td><span className="name-cell">{partition.name}</span><span className="sub-cell">{partition.id}</span></td>
                          <td><StatusBadge status={info.status} /></td>
                          <td><span className="mono"><strong>{allocated}</strong> / {partition.totalCounters} <span className="available-inline">({partition.availableCounters ?? partition.totalCounters - allocated} avail)</span></span><div className="progress-track"><div className="progress-fill" style={{ width: `${pct}%` }} /></div></td>
                          <td className="mono"><span>Start: {partition.startDate}</span><span className="sub-cell">Exp:&nbsp;&nbsp;{info.expiryDate}</span></td>
                          <td className="mono">{partition.validityDays} days</td>
                          <td className="mono clients-count">{partition.clients?.length ?? 0}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div></div>}
    </section>
  );
}
