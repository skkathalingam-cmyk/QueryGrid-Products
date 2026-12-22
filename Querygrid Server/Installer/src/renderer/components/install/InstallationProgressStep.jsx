import React from 'react';

export default function InstallationProgressStep({ progress, status, logs, error, introText }) {
  return (
    <section className="setup-section installation-progress-section">
      <p className="setup-intro">{introText || 'Installing QueryGrid Server. This may take a few moments.'}</p>
      <div className="installation-progress-track" aria-label="Installation progress">
        <div className="installation-progress-fill" style={{ width: `${progress}%` }} />
      </div>
      <p className="installation-progress-percent">{progress}%</p>
      <div className="installation-log" aria-live="polite">
        {logs.map((entry) => <p key={entry}>{entry}</p>)}
        {status && <p className="installation-log-current">{status}</p>}
      </div>
      {error && <p className="connection-status connection-status-error">Installation failed: {error}</p>}
    </section>
  );
}
