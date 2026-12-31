export function initials(name: string): string {
  const words = name.split(/\s+/).filter(Boolean);
  const [first = '', last = ''] = [words[0], words.length > 1 ? words.at(-1) : ''];
  return [first, last].map((word) => Array.from(word)[0] ?? '').join('').toUpperCase();
}

/** Such as 09:41 AM. */
export const formatTime = (date: Date): string =>
  date.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });

/** Such as 21:41:05. */
export const formatExactTime = (date: Date): string => date.toLocaleTimeString('en-GB');

/** Such as Dec 28. */
export const formatDay = (date: Date): string =>
  date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
