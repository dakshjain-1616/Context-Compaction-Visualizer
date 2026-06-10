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
    // renderFn must be wrapped in useCallback by the caller to avoid re-running
    // on every render. deps should include all values the renderFn closes over.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [renderFn, ...deps]);

  return ref;
}