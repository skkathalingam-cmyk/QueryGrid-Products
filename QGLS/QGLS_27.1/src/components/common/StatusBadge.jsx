export function getPartitionStatus(partition, today = new Date().toISOString().slice(0, 10)) {
  const expiry = partition.expiryDate || addDays(partition.startDate, partition.validityDays);
  if (partition.startDate > today) return { status: 'PENDING', expiryDate: expiry };
  if (expiry <= today) return { status: 'EXPIRED', expiryDate: expiry };
  return { status: 'ACTIVE', expiryDate: expiry };
}

export function addDays(dateString, days) {
  if (!dateString || !Number.isFinite(Number(days))) return '';
  const date = new Date(`${dateString}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + Number(days));
  return date.toISOString().slice(0, 10);
}

export default function StatusBadge({ status }) {
  const normalized = String(status || '').toUpperCase();
  const label = normalized.charAt(0) + normalized.slice(1).toLowerCase();
  return (
    <span className={`status-badge status-${normalized.toLowerCase()}`} aria-label={`Status: ${label}`}>
      {normalized === 'ACTIVE' ? <span className="status-dot" aria-hidden="true" /> : normalized === 'PENDING' ? (
        <svg aria-hidden="true" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 3" /></svg>
      ) : (
        <svg aria-hidden="true" viewBox="0 0 24 24"><path d="m6 6 12 12M18 6 6 18" /></svg>
      )}
      <span>{label}</span>
    </span>
  );
}
