import { useLayoutEffect, useRef } from 'react';
import { api } from '../../api';

/**
 * The recorded page is a native view drawn above the app window, so HTML cannot cover it.
 * This keeps it exactly over the placeholder element, and hides it when `visible` is false.
 */
export function useBrowserBounds<T extends HTMLElement>(visible: boolean) {
  const ref = useRef<T>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || !visible) {
      void api.setBrowserBounds(null);
      return;
    }
    let frame = 0;
    const update = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const r = el.getBoundingClientRect();
        void api.setBrowserBounds({ x: r.left, y: r.top, width: r.width, height: r.height });
      });
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    window.addEventListener('resize', update);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener('resize', update);
      void api.setBrowserBounds(null);
    };
  }, [visible]);
  return ref;
}
