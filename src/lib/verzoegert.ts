import { useEffect, useState } from 'react';

export function useVerzoegert<T>(wert: T, ms = 200): T {
  const [stand, setStand] = useState(wert);
  useEffect(() => {
    const uhr = setTimeout(() => setStand(wert), ms);
    return () => clearTimeout(uhr);
  }, [wert, ms]);
  return stand;
}
