'use client';
import { useCallback, useState } from 'react';

// Screens show the last known data at once and refresh it in the background.
// Memory only: gone when the app is closed or the person logs out.
const store = new Map();

export const put = (key, val) => store.set(key, val);
export const has = (key) => store.has(key);
export const clearCache = () => store.clear();

export function useStored(key, empty = null) {
  const [, redraw] = useState(0);
  const set = useCallback((val) => {
    store.set(key, val);
    redraw((n) => n + 1);
  }, [key]);
  return [store.has(key) ? store.get(key) : empty, set];
}
