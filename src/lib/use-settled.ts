import { useEffect, useState } from 'react';

/** The value once it has stopped changing, so typing doesn't send a request per letter. */
export function useSettled(value: string, delay = 200): string {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return settled;
}
