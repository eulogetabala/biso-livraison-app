import { useEffect, useRef, useState } from 'react';

type Point = { latitude: number; longitude: number };

const DURATION_MS = 1_000;
/** Au-delà (~500 m), c'est une reprise de signal : on ne traverse pas la ville en glissant. */
const MAX_GLIDE_DEGREES = 0.005;

/** Fait glisser un point vers sa nouvelle position GPS au lieu de le faire sauter. */
export function useSmoothPosition(target: Point | null | undefined): Point | null {
  const [shown, setShown] = useState<Point | null>(target ?? null);
  const shownRef = useRef(shown);
  const latitude = target?.latitude;
  const longitude = target?.longitude;

  useEffect(() => {
    const show = (point: Point | null) => {
      shownRef.current = point;
      setShown(point);
    };
    if (latitude == null || longitude == null) {
      show(null);
      return undefined;
    }

    const from = shownRef.current;
    const farAway =
      !from ||
      Math.abs(from.latitude - latitude) > MAX_GLIDE_DEGREES ||
      Math.abs(from.longitude - longitude) > MAX_GLIDE_DEGREES;
    if (farAway) {
      show({ latitude, longitude });
      return undefined;
    }

    const startedAt = Date.now();
    let frame = requestAnimationFrame(function step() {
      const t = Math.min(1, (Date.now() - startedAt) / DURATION_MS);
      show({
        latitude: from.latitude + (latitude - from.latitude) * t,
        longitude: from.longitude + (longitude - from.longitude) * t,
      });
      if (t < 1) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [latitude, longitude]);

  return shown;
}
