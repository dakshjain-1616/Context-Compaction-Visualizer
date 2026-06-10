import { useEffect, useRef } from 'react';

/**
 * Hook for using D3 to render SVG visualizations.
 * Calls the provided render function on mount and when deps change.
 */
export function useD3(
  renderFn: (svg: SVGSVGElement) => void,
  deps: unknown[] = [],
): React.RefObject<SVGSVGElement | null> {
  const ref = useRef<SVGSVGElement | null>(null);

  useEffect(() => {
    if (ref.current) {
      renderFn(ref.current);
    }
  }, deps); // eslint-disable-line react-hooks/exhaustive-deps

  return ref;
}