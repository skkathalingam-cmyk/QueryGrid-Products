import React, { useEffect, useRef, useState } from 'react';
import WizardLayout from '../components/WizardLayout';
import { useI18n } from '../i18n';

function formatTime(date) {
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

function LogIcon({ failed }) {
  return failed ? (
    <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><circle cx="8" cy="8" r="7" className="log-icon-error-bg" /><path d="M5.5 5.5l5 5M10.5 5.5l-5 5" className="log-icon-mark" /></svg>
  ) : (
    <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><circle cx="8" cy="8" r="7" className="log-icon-success-bg" /><path d="M4.8 8.3l2.2 2.2 4.2-4.6" className="log-icon-mark" /></svg>
  );
}

// Screen 4: runs the installation once on mount and streams the main-process progress into a timestamped log.
export default function InstallationScreen({ steps, onCancel, options, credentials, onRunningChange, onComplete, onPrevious, onNext, result }) {
  const { t } = useI18n();
  const [progress, setProgress] = useState(0);
  const [entries, setEntries] = useState([]);
  const [savedPath, setSavedPath] = useState('');
  const startedRef = useRef(false);
  const logEndRef = useRef(null);

  useEffect(() => {
    if (startedRef.current) return undefined;
    startedRef.current = true;

    const unsubscribe = window.electronAPI.onInstallationProgress((update) => {
      setProgress(update.progress);
      setEntries((current) => [...current, { time: new Date(), text: update.log, failed: Boolean(update.failed) }]);
    });

    onRunningChange(true);
    window.electronAPI.installQueryGridClient(options, credentials)
      .catch((error) => ({ success: false, message: error.message, rolledBack: false }))
      .then((installResult) => {
        onComplete(installResult);
        onRunningChange(false);
        unsubscribe();
      });
    return undefined;
    // The installation must run exactly once per visit to this screen.
  }, []);

  useEffect(() => {
    logEndRef.current?.scrollIntoView({ block: 'nearest' });
  }, [entries]);

  const running = !result;
  const failed = result && !result.success;

  const saveLogs = async () => {
    const text = entries.map((entry) => `[${entry.time.toISOString()}] ${entry.failed ? 'ERROR' : 'INFO'} ${entry.text}`).join('\r\n');
    const saved = await window.electronAPI.saveInstallLog(text);
    if (saved.saved) setSavedPath(saved.filePath);
  };

  return (
    <WizardLayout
      steps={steps}
      activeStep="installing"
      title={t('installing.title')}
      onCancel={onCancel}
      cancelDisabled={running}
      footerStart={(
        <button type="button" className="btn btn-link" onClick={saveLogs} disabled={entries.length === 0}>
          <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M8 2v8M4.5 6.5L8 10l3.5-3.5M3 13h10" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
          {t('installing.saveLogs')}
        </button>
      )}
      footerActions={(
        <>
          <button type="button" className="btn btn-secondary" onClick={onPrevious} disabled={!failed}>{t('common.back')}</button>
          <button type="button" className="btn btn-primary" onClick={onNext} disabled={!result?.success}>{t('common.continue')}</button>
        </>
      )}
    >
      <section className="setup-section installation-progress-section">
        <div className="installation-status-line">
          <span className={`installation-status-text${failed ? ' installation-status-error' : ''}`} role="status">
            {failed ? t('installing.failed') : result ? t('installing.completed') : t('installing.inProgress')}
          </span>
          <span className="installation-progress-percent">{progress}%</span>
        </div>
        <div className="installation-progress-track" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress}>
          <div className={`installation-progress-fill${failed ? ' installation-progress-fill-error' : ''}`} style={{ width: `${progress}%` }} />
        </div>

        {failed && (
          <p className="connection-status connection-status-error" role="alert">
            {result.message} {result.rolledBack ? t('installing.rolledBack') : t('installing.rollbackIncomplete')}
          </p>
        )}

        <ol className="installation-log" aria-live="polite">
          {entries.map((entry, index) => (
            <li key={index} className={entry.failed ? 'installation-log-error' : ''}>
              <LogIcon failed={entry.failed} />
              <time>{formatTime(entry.time)}</time>
              <span>{entry.text}</span>
            </li>
          ))}
          <li ref={logEndRef} className="installation-log-end" aria-hidden="true" />
        </ol>

        {savedPath && <p className="field-hint">{t('installing.logSaved', { path: savedPath })}</p>}
      </section>
    </WizardLayout>
  );
}
