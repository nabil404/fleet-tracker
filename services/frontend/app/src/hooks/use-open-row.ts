import { useState } from 'react';

/** Which row's details are open. A wide screen starts with those of the first row. */
export function useOpenRow(picked: string | undefined, first: string | undefined) {
  const [closed, setClosed] = useState(false);
  return {
    openId: picked ?? (closed ? undefined : first),
    keepClosed: () => setClosed(true),
  };
}
