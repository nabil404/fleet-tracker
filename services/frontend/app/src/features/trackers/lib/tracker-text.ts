import i18n from '@/i18n';
import { showFailed } from '@/lib/toast';
import { requestProblem } from './problems';

/** The end of the number is enough to tell trackers apart in a message. */
export const shortNumber = (number: string): string => number.slice(-4);

export const problemText = (error: Error): string => {
  const { key, values } = requestProblem(error);
  return i18n.t(`trackers:problems.${key}`, values ?? {});
};

export const showProblem = (error: Error): void => void showFailed(problemText(error));
