import { createContext, use } from 'react';

type SearchText = { text: string; setText: (text: string) => void };

/** ListLayout provides it, so that the search is still there after a form. */
export const SearchTextContext = createContext<SearchText | null>(null);

export function useSearchText(): SearchText {
  const search = use(SearchTextContext);
  if (!search) throw new Error('useSearchText needs a ListLayout above it');
  return search;
}
