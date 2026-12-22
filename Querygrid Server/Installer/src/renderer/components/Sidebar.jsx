import React from 'react';
import qgLogo from '../../assests/images/querygridInstaller.svg';
import useServerVersion from '../hooks/useServerVersion';

export default function Sidebar() {
  const displayVersion = useServerVersion();

  return (
    <div className="sidebar">
      <div className="sidebar-logo">
        <img src={qgLogo} alt="QueryGrid" width="80" height="80" />
      </div>
      <div className="sidebar-text">
        <h1>QueryGrid</h1>
        <p>Server Installer</p>
        {displayVersion && <p className="sidebar-version">v{displayVersion}</p>}
      </div>
    </div>
  );
}
