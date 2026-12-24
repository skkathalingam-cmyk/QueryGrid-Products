import React, { useCallback, useEffect, useState } from 'react';
import WizardLayout from '../components/WizardLayout';
import { useI18n } from '../i18n';

// Screen 2: re-connects with the tested superuser, checks every configured docbase and selects all available ones.
export default function DocbaseSelectionScreen({ steps, onCancel, server, credentials, inspection, onInspection, selected, onSelectedChange, onPrevious, onNext }) {
  const { t } = useI18n();
  const [checking, setChecking] = useState(!inspection);

  const inspect = useCallback(async () => {
    setChecking(true);
    try {
      onInspection(await window.electronAPI.inspectDocbases(credentials));
    } catch (error) {
      onInspection({ success: false, message: error.message, docbases: [] });
    } finally {
      setChecking(false);
    }
  }, [credentials, onInspection]);

  useEffect(() => {
    if (!inspection) inspect();
    // Runs once per visit; "Check again" re-inspects explicitly.
  }, []);

  const docbases = inspection?.success ? inspection.docbases : [];
  const available = docbases.filter((docbase) => docbase.available);
  const allSelected = available.length > 0 && available.every((docbase) => selected.includes(docbase.name));

  const toggle = (name) => {
    onSelectedChange(selected.includes(name) ? selected.filter((item) => item !== name) : [...selected, name]);
  };

  const toggleAll = () => {
    onSelectedChange(allSelected ? [] : available.map((docbase) => docbase.name));
  };

  return (
    <WizardLayout
      steps={steps}
      activeStep="docbases"
      title={t('docbases.title')}
      onCancel={onCancel}
      footerStart={!checking && inspection?.success && selected.length === 0 && <span className="footer-hint">{t('docbases.selectOne')}</span>}
      footerActions={(
        <>
          <button type="button" className="btn btn-secondary" onClick={onPrevious} disabled={checking}>{t('common.back')}</button>
          <button type="button" className="btn btn-primary" onClick={onNext} disabled={checking || selected.length === 0}>{t('common.next')}</button>
        </>
      )}
    >
      <section className="setup-section">
        <p className="setup-intro">{t('docbases.intro', { host: server.config.DB_HOST, port: server.config.DB_PORT })}</p>

        {checking && (
          <div className="detection-scanning" role="status">
            <span className="spinner" aria-hidden="true" />
            <span>{t('docbases.checking')}</span>
          </div>
        )}

        {!checking && inspection && !inspection.success && (
          <p className="connection-status connection-status-error" role="alert">{inspection.message}</p>
        )}

        {!checking && inspection?.success && (
          <>
            <table className="data-table docbase-table">
              <thead>
                <tr>
                  <th className="data-table-check">
                    <input type="checkbox" aria-label={t('docbases.nameColumn')} checked={allSelected} disabled={available.length === 0} onChange={toggleAll} />
                  </th>
                  <th>{t('docbases.nameColumn')}</th>
                  <th>{t('docbases.versionColumn')}</th>
                  <th>{t('docbases.roleColumn')}</th>
                  <th>{t('docbases.statusColumn')}</th>
                </tr>
              </thead>
              <tbody>
                {docbases.map((docbase) => (
                  <tr key={docbase.name} className={docbase.available ? '' : 'data-table-row-disabled'} data-docbase={docbase.name}>
                    <td className="data-table-check">
                      <input
                        type="checkbox"
                        aria-label={docbase.name}
                        checked={selected.includes(docbase.name)}
                        disabled={!docbase.available}
                        onChange={() => toggle(docbase.name)}
                      />
                    </td>
                    <td>
                      {docbase.name}
                      {docbase.isPrimary && <span className="tag tag-brand">{t('docbases.primary')}</span>}
                    </td>
                    <td>{docbase.version || '—'}</td>
                    <td>{t(`docbases.roles.${docbase.role}`)}</td>
                    <td>
                      <span className={`tag ${docbase.available ? 'tag-success' : 'tag-error'}`}>
                        {docbase.available ? t('docbases.available') : t('docbases.unavailable')}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="field-hint">{t('docbases.selectedCount', { count: selected.length, total: docbases.length })}</p>
          </>
        )}

        {!checking && (
          <div>
            <button type="button" className="btn btn-link" onClick={inspect}>{t('docbases.checkAgain')}</button>
          </div>
        )}
      </section>
    </WizardLayout>
  );
}
