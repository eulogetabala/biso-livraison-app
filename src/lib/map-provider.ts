import { Platform } from 'react-native';
import Constants, { ExecutionEnvironment } from 'expo-constants';
import { PROVIDER_GOOGLE } from 'react-native-maps';

const inExpoGo = Constants.executionEnvironment === ExecutionEnvironment.StoreClient;

/**
 * Vrai si la carte affichée est celle de Google : toujours sur Android, et sur
 * iPhone quand l'app a été construite avec une clé (Expo Go ne l'inclut pas).
 * Les itinéraires Google ne peuvent être affichés que sur une carte Google.
 */
export const IS_GOOGLE_MAP =
  Platform.OS === 'android' ||
  (Platform.OS === 'ios' && !inExpoGo && Constants.expoConfig?.extra?.googleMapsOnIos === true);

export const MAP_PROVIDER = IS_GOOGLE_MAP ? PROVIDER_GOOGLE : undefined;
