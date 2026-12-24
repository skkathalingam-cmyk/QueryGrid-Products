import React, { useEffect, useId, useRef, useState } from 'react';
import { LANGUAGES, useI18n } from '../i18n';

export default function LanguageDropdown({ value, onChange }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const containerRef = useRef(null);
  const listId = useId();
  const selected = LANGUAGES.find((language) => language.code === value) || LANGUAGES[0];

  useEffect(() => {
    if (!open) return undefined;
    const onPointerDown = (event) => {
      if (!containerRef.current?.contains(event.target)) setOpen(false);
    };
    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown, true);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown, true);
    };
  }, [open]);

  const choose = (code) => {
    onChange(code);
    setOpen(false);
  };

  return (
    <div className={`language-dropdown${open ? ' open' : ''}`} ref={containerRef}>
      <button
        type="button"
        className="language-dropdown-toggle"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => setOpen((current) => !current)}
      >
        <span className="language-dropdown-globe" aria-hidden="true">
          <svg viewBox="0 0 20 20" width="16" height="16"><circle cx="10" cy="10" r="8" fill="none" stroke="currentColor" strokeWidth="1.5" /><path d="M2 10h16M10 2c2.5 2.6 2.5 13.4 0 16M10 2c-2.5 2.6-2.5 13.4 0 16" fill="none" stroke="currentColor" strokeWidth="1.5" /></svg>
        </span>
        <span className="language-dropdown-value">{selected.nativeName}</span>
        <span className="language-dropdown-chevron" aria-hidden="true">
          <svg viewBox="0 0 12 12" width="12" height="12"><path d="M2.5 4.5L6 8l3.5-3.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </span>
      </button>
      {open && (
        <div className="language-dropdown-menu">
          <p className="language-dropdown-header">{t('language.listHeader')}</p>
          <ul id={listId} role="listbox" aria-label={t('language.listHeader')}>
            {LANGUAGES.map((language) => (
              <li key={language.code} role="option" aria-selected={language.code === selected.code}>
                <button type="button" className="language-option" data-language={language.code} onClick={() => choose(language.code)}>
                  <span>{language.nativeName}</span>
                  {language.code === selected.code && (
                    <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
                  )}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
