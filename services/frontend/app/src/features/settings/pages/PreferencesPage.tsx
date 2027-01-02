import { useTranslation } from 'react-i18next';
import { PanelHead } from '@/components/panel';
import { chooseTheme, useThemeChoice, type ThemeChoice } from '@/lib/theme';
import { SettingsRow } from '../components/SettingsRow';

const THEMES = ['dark', 'light', 'device'] as const satisfies ThemeChoice[];

/** The theme stays in this browser, so it needs no Save. */
export function PreferencesPage() {
  const { t } = useTranslation('settings');
  const chosen = useThemeChoice();
  return (
    <>
      <PanelHead title={t('preferences.title')} note={t('preferences.intro')} />
      <SettingsRow title={t('preferences.theme')}>
        <div
          role="group"
          aria-label={t('preferences.theme')}
          className="flex w-full overflow-hidden rounded-md border border-input wide:w-auto"
        >
          {THEMES.map((theme) => (
            <button
              key={theme}
              type="button"
              aria-pressed={theme === chosen}
              onClick={() => chooseTheme(theme)}
              className="ui-label h-[calc(var(--control-height)-2px)] flex-1 px-3 whitespace-nowrap text-muted-foreground -outline-offset-2 outline-ring hover:bg-accent hover:text-foreground focus-visible:outline-2 aria-pressed:bg-tab-selected aria-pressed:text-foreground aria-pressed:shadow-[inset_0_-3px_0_var(--brand)]"
            >
              {t(`preferences.${theme}`)}
            </button>
          ))}
        </div>
      </SettingsRow>
    </>
  );
}
