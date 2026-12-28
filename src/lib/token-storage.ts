import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

/**
 * Le JWT est stocké dans le trousseau chiffré (Keychain iOS / Keystore Android)
 * via expo-secure-store, et non plus en AsyncStorage (fichier en clair, lisible
 * sur un appareil rooté ou depuis une sauvegarde).
 *
 * AFTER_FIRST_UNLOCK : la tâche GPS d'arrière-plan doit pouvoir lire le jeton
 * quand l'écran est verrouillé.
 *
 * Le profil utilisateur (non secret) reste en AsyncStorage.
 */
const TOKEN_KEY = 'biso_access_token';
const USER_KEY = 'biso_user';

const SECURE_OPTIONS: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK,
};

const secureAvailable = Platform.OS === 'ios' || Platform.OS === 'android';

export async function getStoredToken(): Promise<string | null> {
  if (!secureAvailable) return AsyncStorage.getItem(TOKEN_KEY);

  const token = await SecureStore.getItemAsync(TOKEN_KEY, SECURE_OPTIONS);
  if (token) return token;

  // Migration : jeton enregistré par une version précédente en AsyncStorage.
  const legacy = await AsyncStorage.getItem(TOKEN_KEY);
  if (legacy) {
    await SecureStore.setItemAsync(TOKEN_KEY, legacy, SECURE_OPTIONS);
    await AsyncStorage.removeItem(TOKEN_KEY);
  }
  return legacy;
}

export async function storeToken(token: string): Promise<void> {
  if (!secureAvailable) {
    await AsyncStorage.setItem(TOKEN_KEY, token);
    return;
  }
  await SecureStore.setItemAsync(TOKEN_KEY, token, SECURE_OPTIONS);
}

export async function clearStoredToken(): Promise<void> {
  if (secureAvailable) {
    await SecureStore.deleteItemAsync(TOKEN_KEY, SECURE_OPTIONS);
  }
  await AsyncStorage.removeItem(TOKEN_KEY);
}

export async function getStoredUser(): Promise<unknown | null> {
  const raw = await AsyncStorage.getItem(USER_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    await AsyncStorage.removeItem(USER_KEY);
    return null;
  }
}

export async function storeUser(user: unknown): Promise<void> {
  await AsyncStorage.setItem(USER_KEY, JSON.stringify(user));
}

export async function clearStoredUser(): Promise<void> {
  await AsyncStorage.removeItem(USER_KEY);
}
