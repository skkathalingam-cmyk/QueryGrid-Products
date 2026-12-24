import React, { useEffect, useRef, useState } from 'react';
import qgLogo from '../../assets/images/querygridInstaller.svg';
import useAppVersion from '../hooks/useAppVersion';

const SPLASH_DURATION_MS = 2500;
const PROGRESS_TICK_MS = 100;

export default function SplashScreen({ isPaused, onFinish }) {
  const [progress, setProgress] = useState(0);
  const elapsedRef = useRef(0);
  const displayVersion = useAppVersion();

  useEffect(() => {
    if (isPaused) {
      return undefined;
    }

    const startTime = Date.now();

    const interval = setInterval(() => {
      const elapsed = elapsedRef.current + Date.now() - startTime;
      setProgress(Math.min(100, (elapsed / SPLASH_DURATION_MS) * 100));

      if (elapsed >= SPLASH_DURATION_MS) {
        clearInterval(interval);
        onFinish();
      }
    }, PROGRESS_TICK_MS);

    return () => {
      elapsedRef.current += Date.now() - startTime;
      clearInterval(interval);
    };
  }, [isPaused, onFinish]);

  return (
    <div className="splash-container">
      <div className="splash-logo">
        <img src={qgLogo} alt="QueryGrid" width="96" height="96" />
      </div>
      <h1 className="splash-title">QueryGrid Client Configurator</h1>
      {displayVersion && <p className="splash-version">v{displayVersion}</p>}
      <div className="splash-progress-track">
        <div className="splash-progress-fill" style={{ width: `${progress}%` }} />
      </div>
    </div>
  );
}
