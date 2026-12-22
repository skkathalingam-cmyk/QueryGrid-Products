export default function BrandMark({ className = '' }) {
  return (
    <svg className={`brand-mark ${className}`} viewBox="0 0 100 100" aria-hidden="true">
      <rect width="100" height="100" rx="12" fill="var(--qg-chrome)" />
      <path d="M46 12A34 34 0 0 0 12 46h30a4 4 0 0 0 4-4V12Z" fill="var(--qg-brand)" />
      <path d="M54 12v30a4 4 0 0 0 4 4h30A34 34 0 0 0 54 12Z" fill="var(--qg-canvas)" />
      <path d="M12 54a34 34 0 0 0 34 34V58a4 4 0 0 0-4-4H12Z" fill="var(--qg-canvas)" />
      <path d="M58 54a4 4 0 0 0-4 4v30h30a4 4 0 0 0 4-4V54H58Z" fill="var(--qg-brand)" />
    </svg>
  );
}
