import qgLogo from '../assets/images/querygridInstaller.svg';
import { version } from '../../package.json';

export default function Sidebar() {
  return (
    <div className="sidebar">
      <div className="sidebar-logo">
        <img src={qgLogo} alt="QueryGrid" width="80" height="80" />
      </div>
      <div className="sidebar-text">
        <h1>QueryGrid</h1>
        <p>Admin Server Configurator</p>
        <p className="sidebar-version">v{version}</p>
      </div>
    </div>
  );
}
