import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

/**
 * Ustawienie systemu „Ogranicz ruch” (iOS, Android; w wersji web `prefers-reduced-motion`), zasada 6 design systemu
 * i ICK U18 (ADR 0087). Gdy włączone: kamera mapy przeskakuje bez animacji, arkusze pojawiają się bez przejścia,
 * a gałka suwaka wraca bez sprężyny.
 */
export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    let active = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((value) => {
      if (active) setReduced(value);
    });
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduced);
    return () => {
      active = false;
      subscription.remove();
    };
  }, []);
  return reduced;
}
