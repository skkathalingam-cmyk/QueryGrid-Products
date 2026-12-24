import { useEffect, useState } from 'react';

// Shows the product line (major.minor), e.g. 27.1.0 -> 27.1.
function toDisplayVersion(version) {
  return (version || '').split('.').slice(0, 2).join('.');
}

export default function useAppVersion() {
  const [version, setVersion] = useState('');

  useEffect(() => {
    let isCancelled = false;

    window.electronAPI.getAppVersion().then((resolvedVersion) => {
      if (!isCancelled) setVersion(toDisplayVersion(resolvedVersion));
    });

    return () => {
      isCancelled = true;
    };
  }, []);

  return version;
}
