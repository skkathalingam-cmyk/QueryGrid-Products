import React, { useState } from 'react';
import WizardLayout from '../components/WizardLayout';
import { useI18n } from '../i18n';

const OPTIONAL_COMPONENTS = ['pluginExtender', 'languagePacks'];

function ComponentRow({ id, label, description, checked, disabled, required, onChange }) {
  return (
    <li className={`component-option${disabled ? ' component-option-disabled' : ''}`}>
      <input id={id} type="checkbox" checked={checked} disabled={disabled} onChange={onChange} />
      <label htmlFor={id}>
        <span className="component-option-name">
          {label}
          {required && <span className="required-mark" aria-hidden="true">*</span>}
        </span>
        <span className="component-option-description">{description}</span>
      </label>
    </li>
  );
}

// Screen 3: a parent checkbox over the client components; the Configurator is always installed.
export default function ComponentSelectionScreen({ steps, onCancel, components, onComponentsChange, onPrevious, onNext }) {
  const { t } = useI18n();
  const [expanded, setExpanded] = useState(true);

  // The required Configurator is always installed, so the parent stays checked; it only toggles the optional components.
  const allOptionalSelected = OPTIONAL_COMPONENTS.every((name) => components[name]);

  const setAll = (value) => onComponentsChange(Object.fromEntries(OPTIONAL_COMPONENTS.map((name) => [name, value])));
  const toggle = (name) => onComponentsChange({ ...components, [name]: !components[name] });

  return (
    <WizardLayout
      steps={steps}
      activeStep="components"
      title={t('components.title')}
      onCancel={onCancel}
      footerActions={(
        <>
          <button type="button" className="btn btn-secondary" onClick={onPrevious}>{t('common.back')}</button>
          <button type="button" className="btn btn-primary" onClick={onNext}>{t('common.install')}</button>
        </>
      )}
    >
      <section className="setup-section">
        <p className="setup-intro">{t('components.intro')}</p>

        <div className="component-tree">
          <div className="component-group">
            <button
              type="button"
              className={`component-group-toggle${expanded ? ' expanded' : ''}`}
              aria-expanded={expanded}
              aria-controls="component-children"
              aria-label={expanded ? t('components.collapse') : t('components.expand')}
              onClick={() => setExpanded((current) => !current)}
            >
              <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><path d="M4.5 2.5L8 6l-3.5 3.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
            </button>
            <input id="component-group" type="checkbox" checked onChange={() => setAll(!allOptionalSelected)} />
            <label htmlFor="component-group">
              <span className="component-option-name">{t('components.group')}</span>
              <span className="component-option-description">{t('components.groupDescription')}</span>
            </label>
          </div>

          {expanded && (
            <ul id="component-children" className="component-children">
              <ComponentRow
                id="component-configurator"
                label={t('components.configurator')}
                description={t('components.configuratorDescription')}
                checked
                disabled
                required
              />
              <ComponentRow
                id="component-plugin-extender"
                label={t('components.pluginExtender')}
                description={t('components.pluginExtenderDescription')}
                checked={components.pluginExtender}
                onChange={() => toggle('pluginExtender')}
              />
              <ComponentRow
                id="component-language-packs"
                label={t('components.languagePacks')}
                description={t('components.languagePacksDescription')}
                checked={components.languagePacks}
                onChange={() => toggle('languagePacks')}
              />
            </ul>
          )}
        </div>

        <p className="required-note"><span className="required-mark">*</span> {t('components.required')}</p>
      </section>
    </WizardLayout>
  );
}
