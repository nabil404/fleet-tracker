import { useTranslation } from 'react-i18next';

export function LogoMark() {
  return (
    <svg
      aria-hidden
      viewBox="11 -3 71 91"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-9 w-7 shrink-0 text-brand"
    >
      <path
        fill="currentColor"
        fillRule="evenodd"
        strokeWidth="2"
        d="M16.4 53.5 A20 20 0 1 1 51.6 53.5 L34 86 Z M34 36.5 A7.5 7.5 0 1 0 34 51.5 A7.5 7.5 0 1 0 34 36.5 Z"
      />
      <path strokeWidth="6.5" d="M39.4 13.5 A31 31 0 0 1 64.5 38.6 M41.5 1.7 A43 43 0 0 1 76.3 36.5" />
    </svg>
  );
}

export function Logo() {
  const { t } = useTranslation();
  return (
    <div className="flex items-center gap-3">
      <LogoMark />
      <span className="panel-title">{t('appName')}</span>
    </div>
  );
}
