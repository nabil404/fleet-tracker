import type { CompanyRole } from '@tracker/types/company';

export const roleNames: Record<CompanyRole, string> = {
  owner: 'Owner',
  dispatcher: 'Dispatcher',
  viewer: 'Viewer',
};

export function initials(name: string): string {
  const words = name.split(/\s+/).filter(Boolean);
  const [first = '', last = ''] = [words[0], words.length > 1 ? words.at(-1) : ''];
  return [first, last].map((word) => Array.from(word)[0] ?? '').join('').toUpperCase();
}
