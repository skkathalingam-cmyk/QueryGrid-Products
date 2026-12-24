import React, { useEffect, useState } from 'react';
import WizardLayout from '../components/WizardLayout';

const DEFAULT_CLIENT_PORT = '8090';

// Sets the client port in the docbase's clientDatabaseConfig.json and deploys the Client Server jar into its
// clientapps folder (client\config\<docbase>\tomcat).
export default function ConfiguratorScreen({ onPrevious }) {
  const [docbases, setDocbases] = useState([]);
  const [configDirectory, setConfigDirectory] = useState('');
  const [selectedDocbase, setSelectedDocbase] = useState('');
  const [clientPort, setClientPort] = useState(DEFAULT_CLIENT_PORT);
  const [jarPath, setJarPath] = useState('');
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState(null);

  const loadDocbases = async (keepSelection) => {
    const result = await window.electronAPI.listClientDocbases();
    setConfigDirectory(result.clientConfigDirectory || '');
    setDocbases(result.docbases || []);
    if (!result.success) {
      setStatus({ error: true, message: result.message });
      return;
    }
    const next = result.docbases.find((docbase) => docbase.name === keepSelection) || result.docbases[0];
    if (next) {
      setSelectedDocbase(next.name);
      setClientPort(next.clientPort || DEFAULT_CLIENT_PORT);
    }
  };

  useEffect(() => {
    loadDocbases();
  }, []);

  const handleDocbaseChange = (name) => {
    setSelectedDocbase(name);
    setClientPort(docbases.find((docbase) => docbase.name === name)?.clientPort || DEFAULT_CLIENT_PORT);
    setStatus(null);
  };

  const handleSelectJar = async () => {
    const result = await window.electronAPI.selectClientJar();
    if (result.canceled) return;
    setJarPath(result.success ? result.filePath : '');
    setStatus(result.success ? null : { error: true, message: result.message });
  };

  const handleConfigure = async () => {
    setBusy(true);
    setStatus(null);
    const result = await window.electronAPI.configureClientServer({ docbaseName: selectedDocbase, clientPort: clientPort.trim() });
    setBusy(false);
    if (result.success) {
      setStatus({ error: false, message: `Client Server configured for ${result.docbaseName} on port ${result.clientPort}. Jar deployed to ${result.jarPath}.` });
      await loadDocbases(selectedDocbase);
    } else {
      setStatus({ error: true, message: result.message });
    }
  };

  const canConfigure = !busy && selectedDocbase && /^\d+$/.test(clientPort.trim()) && jarPath;

  return (
    <WizardLayout
      title="Configure Client Server"
      footerActions={(
        <>
          <button className="btn btn-secondary" onClick={onPrevious} disabled={busy}>Previous</button>
          <button className="btn btn-primary" onClick={handleConfigure} disabled={!canConfigure}>
            {busy ? 'Configuring...' : 'Configure'}
          </button>
        </>
      )}
    >
      {docbases.length === 0 ? (
        <section className="setup-section">
          <p className="empty-state">
            No client docbases were found in {configDirectory || 'the client configuration folder'}. Run the QueryGrid Client Installer first.
          </p>
        </section>
      ) : (
        <section className="setup-section database-form">
          <div className="form-field">
            <label htmlFor="client-docbase">Docbase</label>
            <select id="client-docbase" value={selectedDocbase} onChange={(event) => handleDocbaseChange(event.target.value)} disabled={busy}>
              {docbases.map((docbase) => (
                <option key={docbase.name} value={docbase.name}>
                  {docbase.name} ({docbase.status}{docbase.clientPort ? `, port ${docbase.clientPort}` : ''})
                </option>
              ))}
            </select>
          </div>

          <div className="form-field">
            <label htmlFor="client-port">Client port</label>
            <input
              id="client-port"
              inputMode="numeric"
              value={clientPort}
              onChange={(event) => { setClientPort(event.target.value); setStatus(null); }}
              disabled={busy}
            />
            <p className="field-hint">Written to clientPort in clientDatabaseConfig.json. It must not match any Admin Server, Licensing Service or other client port.</p>
          </div>

          <div className="package-picker">
            <div>
              <strong>Client Server jar</strong>
              <p className="field-hint">{jarPath || 'No jar selected. It is copied to the docbase clientapps folder as querygridclient.jar.'}</p>
            </div>
            <button className="btn btn-secondary btn-compact" onClick={handleSelectJar} disabled={busy}>Browse...</button>
          </div>

          {status && (
            <p className={`connection-status${status.error ? ' connection-status-error' : ''}`}>{status.message}</p>
          )}
        </section>
      )}
    </WizardLayout>
  );
}
