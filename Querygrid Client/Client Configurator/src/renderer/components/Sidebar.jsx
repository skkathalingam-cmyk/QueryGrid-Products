import React from 'react';
import qgLogo from '../../assets/images/querygridInstaller.svg';
import useAppVersion from '../hooks/useAppVersion';

export default function Sidebar() {
  const displayVersion = useAppVersion();

  return (
    <div className="sidebar">
      <div className="sidebar-logo">
        <img src={qgLogo} alt="QueryGrid" width="80" height="80" />
      </div>
      <div className="sidebar-text">
        <h1>QueryGrid</h1>
        <p>Client Configurator</p>
        {displayVersion && <p className="sidebar-version">v{displayVersion}</p>}
      </div>
    </div>
  );
}
