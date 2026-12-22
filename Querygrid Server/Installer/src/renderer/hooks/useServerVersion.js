import { useEffect, useState } from 'react';

// Resolves the actual QueryGrid Server version (installed, or bundled with this installer)
// instead of the installer app's own package.json version, which never changes when the
// same distributed installer is re-run to upgrade.
export default function useServerVersion() {
  const [version, setVersion] = useState('');

  useEffect(() => {
    let isCancelled = false;

    (async () => {
      const serverConfig = await window.electronAPI.readServerConfig();
      const resolvedVersion = serverConfig?.config?.SERVER_VERSION
        || await window.electronAPI.getServerBundleVersion();

      if (!isCancelled) {
        setVersion(resolvedVersion || '');
      }
    })();

    return () => {
      isCancelled = true;
    };
  }, []);

  return version;
}
