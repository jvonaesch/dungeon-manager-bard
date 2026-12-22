import { useCallback, useEffect, useState } from 'react';

/**
 * The width of an element in CSS pixels, kept up to date (0 until it is measured, and where `ResizeObserver` does not
 * exist, which callers treat as "wide enough"). Returns a callback ref for the element.
 */
export function useWidth<T extends HTMLElement>() {
  const [element, setElement] = useState<T | null>(null);
  const [width, setWidth] = useState(0);
  const attach = useCallback((el: T | null) => setElement(el), []);
  useEffect(() => {
    if (!element || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(([entry]) => setWidth(entry?.contentRect.width ?? 0));
    observer.observe(element);
    return () => observer.disconnect();
  }, [element]);
  return [attach, width] as const;
}
