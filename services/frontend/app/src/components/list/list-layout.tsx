import { useMemo, useState } from 'react';
import { Outlet } from '@tanstack/react-router';
import { SearchTextContext } from '@/hooks/search-text';

/**
 * Around a list and its forms. It keeps the search text while the person goes to a form and
 * back. The text is not in the address, because people search for phone and tracker numbers.
 */
export function ListLayout() {
  const [text, setText] = useState('');
  const search = useMemo(() => ({ text, setText }), [text]);
  return (
    <SearchTextContext value={search}>
      <Outlet />
    </SearchTextContext>
  );
}
