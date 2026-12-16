import { RefObject, useEffect, useState } from 'react';

/**
 * Vrai tant que l'élément traverse le milieu de l'écran. Une part visible de
 * l'élément ne conviendrait pas : un bloc plus haut que l'écran ne l'atteint pas.
 */
export function useIsElementVisible(ref: RefObject<HTMLElement | null>) {
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    if (!ref.current || typeof IntersectionObserver !== 'function') {
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => setIsVisible(entries.at(-1)?.isIntersecting ?? false),
      { rootMargin: '-25% 0px' }
    );
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, [ref]);

  return isVisible;
}
