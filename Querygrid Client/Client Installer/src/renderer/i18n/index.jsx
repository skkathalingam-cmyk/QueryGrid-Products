import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';
import en from '../../../locales/en.json';
import es from '../../../locales/es.json';
import fr from '../../../locales/fr.json';
import de from '../../../locales/de.json';

const MESSAGES = { en, es, fr, de };

export const LANGUAGES = Object.entries(MESSAGES).map(([code, messages]) => ({
  code,
  name: messages.meta.name,
  nativeName: messages.meta.nativeName,
}));

function lookup(messages, key) {
  return key.split('.').reduce((node, part) => (node && typeof node === 'object' ? node[part] : undefined), messages);
}

const I18nContext = createContext(null);

export function I18nProvider({ children }) {
  const [language, setLanguage] = useState('en');

  // Falls back to English for any missing key so a partial translation never shows a raw key.
  const t = useCallback((key, params) => {
    const template = lookup(MESSAGES[language], key) ?? lookup(MESSAGES.en, key) ?? key;
    if (!params || typeof template !== 'string') return template;
    return template.replace(/\{(\w+)\}/g, (match, name) => (params[name] !== undefined ? String(params[name]) : match));
  }, [language]);

  const value = useMemo(() => ({ language, setLanguage, t }), [language, t]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  return useContext(I18nContext);
}
