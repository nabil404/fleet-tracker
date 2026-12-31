import { useEffect, useEffectEvent, useState } from 'react';

/**
 * The text of a search box whose search is in the address. The address gets it once the person
 * stops typing, and the box follows when something else changes the address.
 */
export function useAddressSearch(q: string, putInAddress: (q: string) => void, delay = 300) {
  const [text, setText] = useState(q);
  const [last, setLast] = useState(q);
  const [sent, setSent] = useState(q);
  if (q !== last) {
    setLast(q);
    // Our own search arriving must not undo what the person typed since.
    if (q !== sent) {
      setSent(q);
      setText(q);
    }
  }

  const next = text.trim();
  const send = useEffectEvent(() => {
    setSent(next);
    putInAddress(next);
  });
  useEffect(() => {
    if (next === sent) return;
    const timer = setTimeout(send, delay);
    return () => clearTimeout(timer);
  }, [next, sent, delay]);
  return { text, setText };
}
