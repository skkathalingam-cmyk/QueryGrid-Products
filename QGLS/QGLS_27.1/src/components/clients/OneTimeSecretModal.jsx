import { useEffect } from 'react';
import CopyableCode from '../common/CopyableCode.jsx';
import { downloadLicFile, qglsApi } from '../../services/qglsApi.js';

export default function OneTimeSecretModal({ issuance, onClose, onToast }) {
  useEffect(() => {
    function keydown(event) { if (event.key === 'Escape') onClose(); }
    window.addEventListener('keydown', keydown);
    return () => window.removeEventListener('keydown', keydown);
  }, [onClose]);
  if (!issuance) return null;
  const { client, clientSecret, partitionId, partition, regenerated } = issuance;
  const usesClientSecret = client.keyStandard === 'FLOATING';
  const authUrl = client.keyStandard === 'FLOATING'
    ? qglsApi.getCertificate(partitionId, client.id, clientSecret)
    : '';
  async function download() {
    try {
      await downloadLicFile(client, { ...partition, id: partitionId }, usesClientSecret ? clientSecret : undefined);
      onToast('License downloaded', usesClientSecret
        ? 'querygrid-license.lic saved with the client secret embedded. Store it securely.'
        : 'querygrid-license.lic saved.', 'success');
    } catch (error) {
      onToast('Download failed', error.message, 'error');
    }
  }
  return (
    <div className="overlay onetime-overlay" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="dialog dialog-wide onetime-dialog" role="dialog" aria-modal="true" aria-labelledby="one-time-title">
        <header className="onetime-header">
          <div className="onetime-title">
            <svg className="onetime-lock" aria-hidden="true" viewBox="0 0 24 24"><path d="M12 15v2m-6 4h12a2 2 0 0 0 2-2v-6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2Zm10-10V7a4 4 0 0 0-8 0v4h8Z" /></svg>
            <h2 id="one-time-title">{!usesClientSecret ? 'Client License Issued' : regenerated ? 'Client License Credentials Regenerated (One-Time Secret)' : 'Client License Credentials Issued (One-Time Secret)'}</h2>
          </div>
          <span className="onetime-standard">{client.keyStandard} • SIZE {client.keySize}</span>
        </header>
        <div className="onetime-body">
          {usesClientSecret && <div className="onetime-warning" role="alert">
            <span aria-hidden="true">⚠</span>
            <div><strong>Copy and store the client secret now — it is shown only once</strong><p>For security, QGLS never stores or displays plaintext client secrets on later visits. If lost, you will need to regenerate the secret.</p></div>
          </div>}
          <div className="credential-summary">
            <div><span>Client Name</span><strong>{client.name}</strong></div>
            <div><span>Allocated Counters</span><strong>{client.allocatedCounters} counters</strong></div>
            <div><span>Standard / Size</span><strong>{client.keyStandard} ({client.keySize})</strong></div>
          </div>
          <div className="credential-fields">
            <div className="credential-field"><label>Client ID</label><CopyableCode value={client.id} label="Client ID" onToast={onToast} buttonText="Copy ID" /></div>
            {usesClientSecret && <div className="credential-field credential-secret"><div className="credential-secret-label"><label>Client Secret (Shown once only)</label><span>One-time display</span></div><CopyableCode value={clientSecret} label="Client secret" onToast={onToast} buttonText="Copy secret" /></div>}
            <div className="credential-field"><label>License Key</label><CopyableCode value={client.licenseKey} label="License key" onToast={onToast} buttonText="Copy key" /></div>
          </div>
          {authUrl && <div className="credential-auth-url">
            <div className="credential-url-heading"><strong>FLOATING Certificate Authorization URL</strong><span>Contains secret</span></div>
            <p>The client uses this URL to fetch its <code>querygrid-license.lic</code> JSON certificate. Because this URL embeds the <code>client_secret</code> query parameter, treat it as sensitive and share only through a secure channel.</p>
            <p><strong>Download .lic</strong> below saves a license file whose <code>authorizationUrl</code> already contains this client secret, so it can be imported without entering the secret again. Protect that file like the secret itself; licenses downloaded later contain a <code>&lt;client_secret&gt;</code> placeholder instead.</p>
            <CopyableCode value={authUrl} label="FLOATING authorization URL" onToast={onToast} buttonText="Copy URL" />
          </div>}
          <div className="onetime-footer">
            <button className="btn btn-secondary" type="button" onClick={download}>↓ <span>{usesClientSecret ? 'Download .lic (includes secret)' : 'Download querygrid-license.lic'}</span></button>
            <button className="btn btn-primary" type="button" onClick={onClose}>{usesClientSecret ? 'I have stored the client secret' : 'Done'}</button>
          </div>
        </div>
      </section>
    </div>
  );
}
