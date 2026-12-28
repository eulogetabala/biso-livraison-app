import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';
import * as Location from 'expo-location';
import { getLocationPermissionStatus, requestLocationPermission, type LocationPermissionStatus } from './permissions';

export type UserCoords = {
  latitude: number;
  longitude: number;
};

/**
 * Une mesure est réutilisée d'un écran à l'autre pendant ce délai, puis refaite :
 * sinon les distances resteraient calculées depuis l'endroit où l'app a été ouverte.
 */
const MAX_FIX_AGE_MS = 2 * 60_000;

/** Dernière position mesurée par le GPS. Jamais de valeur par défaut. */
let lastFix: { coords: UserCoords; at: number } | null = null;
let pending: Promise<UserCoords | null> | null = null;

async function measure(): Promise<UserCoords | null> {
  try {
    const permission = await requestLocationPermission();
    if (permission !== 'granted') return null;
    const position = await Location.getCurrentPositionAsync({
      accuracy: Location.Accuracy.Balanced,
    });
    const coords = {
      latitude: position.coords.latitude,
      longitude: position.coords.longitude,
    };
    lastFix = { coords, at: Date.now() };
    return coords;
  } catch {
    return null;
  }
}

function getCoords(force = false): Promise<UserCoords | null> {
  if (!force && lastFix && Date.now() - lastFix.at < MAX_FIX_AGE_MS) {
    return Promise.resolve(lastFix.coords);
  }
  // Un échec n'est pas mémorisé : le prochain écran réessaiera.
  pending ??= measure().finally(() => {
    pending = null;
  });
  return pending;
}

/**
 * Position GPS du téléphone. `coords` reste `null` tant qu'aucune mesure n'a
 * été obtenue : mieux vaut n'afficher aucune distance qu'une distance inventée.
 */
export function useUserLocation() {
  const [coords, setCoords] = useState<UserCoords | null>(lastFix?.coords ?? null);
  /** `null` tant que l'autorisation n'a pas été lue. */
  const [permission, setPermission] = useState<LocationPermissionStatus | null>(null);

  const load = useCallback(async (force: boolean) => {
    const next = await getCoords(force);
    if (next) setCoords(next);
    setPermission(await getLocationPermissionStatus());
  }, []);

  const refresh = useCallback(() => load(true), [load]);

  useEffect(() => {
    void load(false);
    const sub = AppState.addEventListener('change', async (state) => {
      if (state !== 'active') return;
      const status = await getLocationPermissionStatus();
      setPermission(status);
      if (status === 'granted') void load(false);
    });
    return () => sub.remove();
  }, [load]);

  return { coords, permission, refresh };
}
