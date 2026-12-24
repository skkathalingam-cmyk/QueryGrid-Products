import React, { useCallback, useEffect, useState } from 'react';
import WizardLayout from '../components/WizardLayout';
import { useI18n } from '../i18n';

function DetailList({ rows }) {
  return (
    <dl className="detail-list">
      {rows.map(([label, value]) => (
        <React.Fragment key={label}>
          <dt>{label}</dt>
          <dd>{value || '—'}</dd>
        </React.Fragment>
      ))}
    </dl>
  );
}

function componentSummary(properties, t) {
  const names = [];
  if (properties.COMPONENT_CLIENT_CONFIGURATOR === 'installed') names.push(t('components.configurator'));
  if (properties.COMPONENT_PLUGIN_EXTENDER === 'installed') names.push(t('components.pluginExtender'));
  if (properties.COMPONENT_LANGUAGE_PACKS === 'installed') names.push(t('components.languagePacks'));
  return names.join(', ');
}

export default function DetectionScreen({ steps, onCancel, detection, onDetected, onPrevious, onInstall, onManage }) {
  const { t } = useI18n();
  const [scanning, setScanning] = useState(!detection);
  const [error, setError] = useState('');
  const [action, setAction] = useState('upgrade');

  const detect = useCallback(async () => {
    setScanning(true);
    setError('');
    try {
      onDetected(await window.electronAPI.detectInstallation());
    } catch (detectError) {
      setError(detectError.message);
    } finally {
      setScanning(false);
    }
  }, [onDetected]);

  useEffect(() => {
    if (!detection) detect();
  }, [detection, detect]);

  const server = detection?.server;
  const serverReady = Boolean(server?.found);
  const installed = Boolean(detection?.installed);

  let footerActions;
  if (installed) {
    footerActions = (
      <button type="button" className="btn btn-primary" onClick={() => onManage(action)} disabled={scanning}>
        {t(action === 'uninstall' ? 'common.uninstall' : 'common.upgrade')}
      </button>
    );
  } else {
    footerActions = (
      <button type="button" className="btn btn-primary" onClick={onInstall} disabled={scanning || !serverReady}>{t('common.install')}</button>
    );
  }

  return (
    <WizardLayout
      steps={steps}
      activeStep="detection"
      title={t('detection.title')}
      onCancel={onCancel}
      footerActions={(
        <>
          <button type="button" className="btn btn-secondary" onClick={onPrevious} disabled={scanning}>{t('common.back')}</button>
          {footerActions}
        </>
      )}
    >
      <section className="setup-section">
        {scanning && (
          <div className="detection-scanning" role="status">
            <span className="spinner" aria-hidden="true" />
            <span>{t('detection.scanning')}</span>
          </div>
        )}

        {!scanning && error && (
          <p className="connection-status connection-status-error" role="alert">{t('detection.failed', { message: error })}</p>
        )}

        {!scanning && detection && (
          <>
            {!serverReady && (
              <p className="connection-status connection-status-error" role="alert">{t('detection.serverMissing', { path: server.configPath })}</p>
            )}
            {serverReady && (
              <p className={`detection-result ${installed ? 'detection-result-installed' : ''}`} role="status">
                {installed ? t('detection.installed', { version: detection.clientVersion || detection.productVersion }) : t('detection.notInstalled')}
              </p>
            )}

            {serverReady && (
              <div className="setup-summary">
                <h3>{t('detection.serverSection')}</h3>
                <DetailList
                  rows={[
                    [t('detection.serverVersion'), server.config.SERVER_VERSION],
                    [t('detection.configFile'), server.configPath],
                    [t('detection.dbType'), server.config.DB_TYPE],
                    [t('detection.dbHost'), server.config.DB_HOST],
                    [t('detection.dbPort'), server.config.DB_PORT],
                    [t('detection.primaryDocbase'), server.docbases.find((docbase) => docbase.isPrimary)?.name],
                    [t('detection.configuredDocbases'), server.docbases.map((docbase) => docbase.name).join(', ')],
                  ]}
                />
              </div>
            )}

            {installed && (
              <>
                <div className="setup-summary">
                  <h3>{t('detection.clientSection')}</h3>
                  <DetailList
                    rows={[
                      [t('detection.clientVersion'), detection.clientVersion],
                      [t('detection.clientHome'), detection.clientRoot],
                    ]}
                  />
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>{t('detection.docbaseColumn')}</th>
                        <th>{t('detection.installedOnColumn')}</th>
                        <th>{t('detection.languageColumn')}</th>
                        <th>{t('detection.componentsColumn')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {detection.client.docbases.map(({ docbase, properties }) => (
                        <tr key={docbase}>
                          <td>{docbase}</td>
                          <td>{properties.INSTALLED_ON ? new Date(properties.INSTALLED_ON).toLocaleString() : '—'}</td>
                          <td>{properties.INTERFACE_LANGUAGE || '—'}</td>
                          <td>{componentSummary(properties, t) || '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="operation-list" role="radiogroup">
                  {['upgrade', 'uninstall'].map((option) => (
                    <label key={option} className={`operation-card${action === option ? ' selected' : ''}`}>
                      <input type="radio" name="client-action" value={option} checked={action === option} onChange={() => setAction(option)} />
                      <div className="operation-card-text">
                        <h3>{t(`common.${option}`)}</h3>
                        <p>{t(`manage.${option}Title`)}</p>
                      </div>
                    </label>
                  ))}
                </div>
              </>
            )}
          </>
        )}

        {!scanning && (
          <div>
            <button type="button" className="btn btn-link" onClick={detect}>{t('detection.detectAgain')}</button>
          </div>
        )}
      </section>
    </WizardLayout>
  );
}
