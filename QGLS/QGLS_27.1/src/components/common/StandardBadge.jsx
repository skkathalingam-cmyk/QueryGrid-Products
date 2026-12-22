export default function StandardBadge({ standard, keySize }) {
  return <span className="standard-badge">{standard}{keySize ? ` · ${keySize}` : ''}</span>;
}
