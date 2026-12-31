import { createContext, use } from 'react';

type SearchText = { text: string; setText: (text: string) => void };

/** TrackersLayout provides it, so that the search is still there after Edit. */
export const SearchTextContext = createContext<SearchText | null>(null);

export function useSearchText(): SearchText {
  const search = use(SearchTextContext);
  if (!search) throw new Error('useSearchText needs a SearchTextContext above it');
  return search;
}
