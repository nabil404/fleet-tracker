import i18n from '@/i18n';
import { showDone, showFailed } from '@/lib/toast';

/** Copies a text, and shows `done` or that it did not work. */
export async function copyText(text: string, done: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
    showDone(done);
  } catch {
    showFailed(i18n.t('settings:twoStep.copyFailed'));
  }
}
