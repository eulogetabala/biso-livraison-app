import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

/** « Réduire les animations » (iOS / Android). `null` tant que le réglage n'est pas connu. */
export function useReducedMotion() {
  const [reduced, setReduced] = useState<boolean | null>(null);

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setReduced, () => setReduced(false));
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduced);
    return () => sub.remove();
  }, []);

  return reduced;
}
