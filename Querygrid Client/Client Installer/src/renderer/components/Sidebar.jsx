import React from 'react';
import qgLogo from '../../assets/images/querygridInstaller.svg';
import useAppVersion from '../hooks/useAppVersion';
import { useI18n } from '../i18n';

export const INSTALL_STEPS = ['welcome', 'language', 'detection', 'overview', 'database', 'docbases', 'components', 'installing', 'finish'];
export const MANAGE_STEPS = ['welcome', 'language', 'detection', 'manage'];

function StepIcon({ state }) {
  if (state === 'done') {
    return (
      <span className="step-marker step-marker-done" aria-hidden="true">
        <svg viewBox="0 0 16 16" width="12" height="12"><path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
      </span>
    );
  }
  return <span className={`step-marker step-marker-${state}`} aria-hidden="true" />;
}

// Same sidebar on every wizard screen: product identity on top, the step list, then the build version.
export default function Sidebar({ steps = INSTALL_STEPS, activeStep }) {
  const displayVersion = useAppVersion();
  const { t } = useI18n();
  const activeIndex = steps.indexOf(activeStep);

  return (
    <aside className="sidebar">
      <div className="sidebar-brand">
        <img src={qgLogo} alt="QueryGrid" width="44" height="44" />
        <div>
          <h1>QueryGrid</h1>
          <p>{t('sidebar.subtitle')}</p>
        </div>
      </div>
      <ol className="sidebar-steps">
        {steps.map((step, index) => {
          const state = index < activeIndex ? 'done' : index === activeIndex ? 'active' : 'pending';
          return (
            <li key={step} className={`sidebar-step sidebar-step-${state}`} aria-current={state === 'active' ? 'step' : undefined} data-step={step}>
              <StepIcon state={state} />
              <span>{t(`sidebar.steps.${step}`)}</span>
            </li>
          );
        })}
      </ol>
      {displayVersion && <p className="sidebar-version">{t('sidebar.version', { version: displayVersion })}</p>}
    </aside>
  );
}
