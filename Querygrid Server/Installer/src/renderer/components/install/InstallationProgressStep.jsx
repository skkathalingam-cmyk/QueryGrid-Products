import React from 'react';

export default function InstallationProgressStep({ progress, status, logs, error, failed, introText, errorLabel = 'Installation failed' }) {
  const hasFailed = Boolean(failed || error);
  return (
    <section className="setup-section installation-progress-section">
      <p className="setup-intro">{introText || 'Installing QueryGrid Server. This may take a few moments.'}</p>
      <div className="installation-progress-track" aria-label="Installation progress">
        <div className={`installation-progress-fill${hasFailed ? ' installation-progress-fill-error' : ''}`} style={{ width: `${progress}%` }} />
      </div>
      <p className="installation-progress-percent">{hasFailed ? `${progress}% - Failed` : `${progress}%`}</p>
      <div className="installation-log" aria-live="polite">
        {logs.map((entry, index) => <p key={`${index}-${entry}`}>{entry}</p>)}
        {status && <p className={hasFailed ? 'installation-log-current installation-log-error' : 'installation-log-current'}>{status}</p>}
      </div>
      {hasFailed && <p className="connection-status connection-status-error">{errorLabel}{error ? `: ${error}` : '.'}</p>}
    </section>
  );
}
