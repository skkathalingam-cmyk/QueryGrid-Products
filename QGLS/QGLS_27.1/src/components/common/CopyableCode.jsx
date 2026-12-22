import { useState } from 'react';
import { copyToClipboard } from '../../services/qglsApi.js';

export default function CopyableCode({ value, label = 'Value', onToast, className = '', buttonText = 'Copy' }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await copyToClipboard(String(value ?? ''));
      setCopied(true);
      onToast?.(`${label} copied`, '', 'success');
      window.setTimeout(() => setCopied(false), 1800);
    } catch (error) {
      onToast?.('Copy failed', error.message, 'error');
    }
  }
  return (
    <div className={`copy-code ${className}`}>
      <code title={String(value ?? '')}>{value || '—'}</code>
      <button className="btn btn-secondary" type="button" onClick={copy} aria-label={`Copy ${label}`}>
        {copied ? '✓ Copied' : buttonText}
      </button>
    </div>
  );
}
