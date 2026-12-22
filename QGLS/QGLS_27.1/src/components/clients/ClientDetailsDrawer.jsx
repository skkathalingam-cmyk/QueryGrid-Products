import { useEffect, useState } from 'react';
import CopyableCode from '../common/CopyableCode.jsx';
import StandardBadge from '../common/StandardBadge.jsx';
import StatusBadge, { getPartitionStatus } from '../common/StatusBadge.jsx';
import { copyToClipboard, createLicensePayload, LICENSE_VERSION, qglsApi } from '../../services/qglsApi.js';

export default function ClientDetailsDrawer({ partition, client, onClose, onDownload, onRegenerate, onDelete, onToast }) {
  const [integrationOpen, setIntegrationOpen] = useState(true);
  useEffect(() => {
    function keydown(event) { if (event.key === 'Escape') onClose(); }
    window.addEventListener('keydown', keydown);
    return () => window.removeEventListener('keydown', keydown);
  }, [onClose]);
  if (!partition || !client) return null;
  const partitionStatus = getPartitionStatus(partition).status;
  const floatingUrl = qglsApi.getCertificate(partition.id, client.id, '<client_secret>');
  const usesClientSecret = client.keyStandard === 'FLOATING';
  const verifyBody = JSON.stringify({ clientId: client.id, licenseKey: client.licenseKey }, null, 2);
  const licenseFile = JSON.stringify(createLicensePayload(client, partition.id), null, 2);
  return (
    <div className="drawer-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <aside className="drawer" role="dialog" aria-modal="true" aria-labelledby="client-detail-title">
        <header className="drawer-header">
          <div>
            <div className="drawer-title-meta"><span>Client License Details</span><StandardBadge standard={client.keyStandard} keySize={client.keySize} /></div>
            <h2 id="client-detail-title">{client.name}</h2>
            <div className="drawer-id-line">
              <code>{client.id}</code>
              <button type="button" className="drawer-copy-id" onClick={async () => {
                try {
                  await copyToClipboard(client.id);
                  onToast('Client ID copied');
                } catch {
                  onToast('Copy failed', 'Clipboard access is unavailable.', 'error');
                }
              }}>Copy ID</button>
            </div>
          </div>
          <button className="icon-button" type="button" onClick={onClose} aria-label="Close client details">×</button>
        </header>
        <div className="drawer-actions">
          <div className="drawer-actions-left">
            <button className="btn btn-primary" type="button" onClick={() => onDownload(client)}>↓ <span>Download .lic file</span></button>
            {usesClientSecret && <button className="btn btn-secondary" type="button" onClick={() => onRegenerate(client)}>↻ <span>Regenerate client secret</span></button>}
          </div>
          <button className="drawer-delete-button" type="button" onClick={() => onDelete(client)}>Delete license</button>
        </div>
        <div className="drawer-content">
          <div className="drawer-metadata">
            <div><span>Parent Partition</span><strong title={partition.name}>{partition.name}</strong></div>
            <div><span>Partition Status</span><StatusBadge status={partitionStatus} /></div>
            <div><span>Allocated Counters</span><strong>{client.allocatedCounters} counters</strong></div>
            <div><span>Issued Date</span><strong>{client.issuedAt || '—'}</strong></div>
            <div><span>Access Count</span><strong>{(client.accessCount ?? 0).toLocaleString()}</strong></div>
            <div><span>Last Accessed Time</span><strong>{client.lastAccessedAt || 'Never'}</strong></div>
          </div>
          <div className="drawer-license-key">
            <label>License Key</label>
            <CopyableCode value={client.licenseKey} label="License key" onToast={onToast} buttonText="Copy key" />
          </div>
          {usesClientSecret && <div className="secret-policy">
            <div><strong>Client Secret Policy</strong><p>Existing client secrets and hashes are never displayed. If credentials are compromised or lost, regenerate the client secret.</p></div>
            <span>Not displayed</span>
          </div>}
          <section className="license-file-preview">
            <header><strong>License File Structure (<code>querygrid-license.lic</code>)</strong><span>Version {LICENSE_VERSION}</span></header>
            <pre>{licenseFile}</pre>
          </section>
          <details className="integration-reference" open={integrationOpen} onToggle={(event) => setIntegrationOpen(event.currentTarget.open)}>
            <summary><strong>Client Integration &amp; REST Endpoint Reference (Read-only)</strong><span>Documentation</span></summary>
            <div className="integration-reference-body">
              <p className="field-hint">Read-only integration reference. Authorization checks update access count and last-access time; they do not reserve concurrent seats.</p>
              {client.keyStandard === 'CRYPTO' && <>
                <div className="integration-title"><strong>CRYPTO License Utilization Verification</strong><span>POST</span></div>
                <p>CRYPTO licenses verify utilization using only the client ID and license key. No client secret is required:</p>
                <div className="copy-code"><code>POST {qglsApi.verifyEndpoint(partition.id)}</code></div>
                <pre className="code-block">{verifyBody}</pre>
              </>}
              {client.keyStandard === 'FLOATING' && <>
                <div className="integration-title"><strong>FLOATING Certificate Authorization</strong><span>GET</span></div>
                <p>The client retrieves the license certificate using its authorization URL:</p>
                <div className="copy-code"><code>GET {floatingUrl}</code></div>
                <div className="alert alert-warning">The URL contains the one-time client secret. Share it only through a secure channel.</div>
              </>}
              {client.keyStandard === 'SIMPLE' && <p>SIMPLE keys are intended for offline validation and do not use a server verification endpoint.</p>}
            </div>
          </details>
        </div>
      </aside>
    </div>
  );
}
