import React, { useEffect, useRef, useState } from 'react';
import qgLogo from '../../assests/images/querygridInstaller.svg';
import Sidebar from '../components/Sidebar';
import CancelConfirmDialog from '../components/CancelConfirmDialog';
import useServerVersion from '../hooks/useServerVersion';

const LOAD_DURATION_MS = 25000;
const PROGRESS_TICK_MS = 150;

export default function ConfigureLoadingScreen({ onNext, appTitle = 'QueryGrid Server Configurator', logEvent, closeLogTarget = 'configure' }) {
  const [progress, setProgress] = useState(0);
  const [isDone, setIsDone] = useState(false);
  const [serverConfig, setServerConfig] = useState(null);
  const [showCancelConfirm, setShowCancelConfirm] = useState(false);
  const elapsedRef = useRef(0);
  const displayVersion = useServerVersion();

  useEffect(() => {
    let isCancelled = false;
    const log = logEvent || window.electronAPI.logConfigureEvent;

    (async () => {
      await log('INFO', 'Fetching existing QueryGrid Server configuration.');
      const result = await window.electronAPI.readServerConfig();
      if (!isCancelled) {
        setServerConfig(result);
      }
    })();

    const startTime = Date.now();
    const interval = setInterval(() => {
      const elapsed = elapsedRef.current + Date.now() - startTime;
      const percent = Math.min(100, (elapsed / LOAD_DURATION_MS) * 100);
      setProgress(percent);

      if (elapsed >= LOAD_DURATION_MS) {
        clearInterval(interval);
        setIsDone(true);
      }
    }, PROGRESS_TICK_MS);

    return () => {
      isCancelled = true;
      elapsedRef.current += Date.now() - startTime;
      clearInterval(interval);
    };
  }, []);

  if (!isDone) {
    return (
      <div className="splash-container configure-loading-container">
        <div className="splash-logo">
          <img src={qgLogo} alt="QueryGrid" width="72" height="72" />
        </div>
        <h1 className="splash-title">{appTitle}</h1>
        {displayVersion && <p className="splash-version">v{displayVersion}</p>}
        <div className="splash-progress-track">
          <div className="splash-progress-fill" style={{ width: `${progress}%` }} />
        </div>
        <p className="splash-loading-text">Fetching Database Server Configurations...</p>
      </div>
    );
  }

  const config = serverConfig?.config || {};
  const docbases = serverConfig?.docbases || [];

  return (
    <div className="welcome-license-container">
      <Sidebar />

      <div className="content">
        <div className="content-header">
          <h2>Server Configuration Information</h2>
        </div>

        <div className="content-body">
          {serverConfig?.found ? (
            <section className="setup-section">
              <div className="setup-summary">
                <h3>Server Details</h3>
                <p>Server Version: {config.SERVER_VERSION || 'Unknown'}</p>
                <p>Java Path: {config.JAVA_PATH || 'Unknown'}</p>
                <p>Database Type: {config.DB_TYPE || 'Unknown'}</p>
                <p>Database Host: {config.DB_HOST || 'Unknown'}</p>
                <p>Database Port: {config.DB_PORT || 'Unknown'}</p>
              </div>
              <div className="setup-summary">
                <h3>Configured Docbases</h3>
                {docbases.length === 0 ? (
                  <p>No docbases have been configured yet.</p>
                ) : (
                  <ul className="component-list">
                    {docbases.map((docbase) => (
                      <li key={docbase.name}>{docbase.name}{docbase.isPrimary ? ' (Primary)' : ''}</li>
                    ))}
                  </ul>
                )}
              </div>
            </section>
          ) : (
            <p className="setup-intro">No existing QueryGrid Server configuration was found on this computer.</p>
          )}
        </div>

        <div className="content-footer">
          <button className="btn btn-secondary" onClick={() => setShowCancelConfirm(true)}>Cancel</button>
          <div className="button-group">
            <button className="btn btn-primary" onClick={() => onNext(serverConfig)}>Continue</button>
          </div>
        </div>
      </div>

      {showCancelConfirm && (
        <CancelConfirmDialog
          onConfirm={() => window.electronAPI.closeApp({ reason: 'Installation Aborted due to user quitting the installer.', level: 'WARN', logTarget: closeLogTarget })}
          onDismiss={() => setShowCancelConfirm(false)}
        />
      )}
    </div>
  );
}
