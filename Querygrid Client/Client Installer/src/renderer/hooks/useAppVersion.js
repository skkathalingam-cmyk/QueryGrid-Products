import { useEffect, useState } from 'react';

export default function useAppVersion() {
  const [version, setVersion] = useState('');

  useEffect(() => {
    let isCancelled = false;

    window.electronAPI.getAppVersion().then((resolvedVersion) => {
      if (!isCancelled) setVersion(resolvedVersion || '');
    });

    return () => {
      isCancelled = true;
    };
  }, []);

  return version;
}
