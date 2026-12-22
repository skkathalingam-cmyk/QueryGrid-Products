import Sidebar from '../components/Sidebar';

export default function HomeScreen({ onConfigure }) {
  return (
    <div className="home-container">
      <Sidebar />
      <div className="content">
        <div className="content-header">
          <h2>Welcome to QueryGrid Admin Server Configurator</h2>
        </div>
        <div className="content-body">
          <section className="setup-section welcome-panel">
            <h3>QueryGrid Admin Server Configurator 27.1</h3>
            <p className="welcome-instruction">
              Install or remove the QueryGrid Admin Server for configured docbases on this system.
            </p>
            <p className="welcome-instruction">
              The configurator reads your existing QueryGrid Server configuration and verifies access to its database before making changes.
            </p>
          </section>
        </div>
        <div className="content-footer">
          <button className="btn btn-secondary" onClick={() => window.electronAPI.closeApp()}>Cancel</button>
          <div className="button-group">
            <button className="btn btn-primary" onClick={onConfigure}>Configure</button>
          </div>
        </div>
      </div>
    </div>
  );
}
