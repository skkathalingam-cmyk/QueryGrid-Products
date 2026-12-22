import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './styles.css';

function App() {
  const [version, setVersion] = useState('Browser preview');

  useEffect(() => {
    window.electronAPI?.getAppVersion().then(setVersion).catch(() => {
      setVersion('Unavailable');
    });
  }, []);

  return (
    <main className="workspace">
      <header className="topbar">
        <a className="brand" href="#home" aria-label="QueryGrid home">
          <span className="brand-mark" aria-hidden="true"><i /><i /><i /></span>
          <span>querygrid</span>
        </a>
        <span className="connection"><span className="connection-dot" /> Desktop client</span>
      </header>

      <section className="welcome" aria-labelledby="welcome-title">
        <p className="eyebrow">QUERYGRID CLIENT <span>/{version}</span></p>
        <h1 id="welcome-title">Your workspace<br />starts here.</h1>
        <p className="welcome-copy">A clean foundation for your QueryGrid desktop experience.</p>
        <div className="status-line"><span className="status-check">✓</span> Renderer connected</div>
      </section>

      <footer className="footer">
        <span>QUERYGRID</span>
        <span>Secure by design <b>·</b> v{version}</span>
      </footer>
    </main>
  );
}

createRoot(document.getElementById('root')).render(<App />);