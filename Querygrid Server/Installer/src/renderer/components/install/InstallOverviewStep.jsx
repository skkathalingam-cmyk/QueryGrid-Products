import React from 'react';

const INSTALL_COMPONENTS = [
  'QueryGrid Admin Server',
  'Server configuration files',
];

export default function InstallOverviewStep({ serverPath, onServerPathChange, onBrowse }) {
  return (
    <section className="setup-section">
      <p className="setup-intro">The QueryGrid Server Installer will install the following components on this computer.</p>
      <div className="setup-summary">
        <h3>QueryGrid Admin Server</h3>
        <p>The Admin Server manages your QueryGrid Application Data Models.</p>
        <ul className="component-list">
          {INSTALL_COMPONENTS.map((component) => <li key={component}>{component}</li>)}
        </ul>
      </div>
      <p className="setup-note">Select the folder where QueryGrid Server needs to be installed.</p>
      <div className="form-field">
        <label htmlFor="server-path">Server Directory</label>
        <div className="input-action">
          <input
            id="server-path"
            type="text"
            value={serverPath}
            onChange={(event) => onServerPathChange(event.target.value)}
            placeholder="C:\\QueryGrid"
          />
          <button className="btn btn-secondary" type="button" onClick={onBrowse}>Browse</button>
        </div>
      </div>
    </section>
  );
}
