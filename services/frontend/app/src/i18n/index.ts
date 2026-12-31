import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { defaultNS, resources } from './resources';

void i18n.use(initReactI18next).init({
  lng: 'en',
  fallbackLng: 'en',
  defaultNS,
  resources,
  // Everything is in the bundle, so the first render already has its text.
  initAsync: false,
  // React and textContent escape already.
  interpolation: { escapeValue: false },
});

export default i18n;
