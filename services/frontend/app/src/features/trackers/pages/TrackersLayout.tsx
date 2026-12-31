import { useMemo, useState } from 'react';
import { Outlet } from '@tanstack/react-router';
import { SearchTextContext } from '../hooks/search-text';

/** Keeps the search text while the person goes from the list to a form and back. */
export function TrackersLayout() {
  const [text, setText] = useState('');
  const search = useMemo(() => ({ text, setText }), [text]);
  return (
    <SearchTextContext value={search}>
      <Outlet />
    </SearchTextContext>
  );
}
