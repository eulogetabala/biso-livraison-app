import React, { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, View, useWindowDimensions } from 'react-native';
import * as SplashScreen from 'expo-splash-screen';
import * as Haptics from 'expo-haptics';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors } from '../theme';
import { useAuth } from '../lib/auth';
import Wordmark from '../components/ride/Wordmark';
import Moto, { MOTO_RATIO } from '../components/ride/Moto';
import {
  ROAD_DASH_PERIOD,
  Road,
  SKIES,
  SKYLINE_FAR,
  SKYLINE_NEAR,
  Sky,
  Stars,
  Strip,
  TILE_WIDTH,
} from '../components/ride/scenery';
import { useReducedMotion } from '../components/ride/useReducedMotion';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../navigation/types';

type Props = NativeStackScreenProps<RootStackParamList, 'Splash'>;

/** Durée totale : arrivée de la moto, pause sur la marque, départ en trombe. */
const LEAVE_AT = 3100;
const DONE_AT = 3700;

const useLoop = (value: Animated.Value, duration: number, run: boolean) => {
  useEffect(() => {
    if (!run) return;
    const loop = Animated.loop(
      Animated.timing(value, { toValue: 1, duration, easing: Easing.linear, useNativeDriver: true }),
    );
    loop.start();
    return () => loop.stop();
  }, [value, duration, run]);
};

export default function AnimatedSplashScreen({ navigation }: Props) {
  const { user } = useAuth();
  // Toggle for development to always show onboarding
  const FORCE_ONBOARDING_IN_DEV = true; // set to false to restore normal flow

  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const moving = reduced === false;

  const reveal = useRef(new Animated.Value(0)).current;
  const ride = useRef(new Animated.Value(0)).current; // 0 hors champ → 1 au centre → 2 parti
  const far = useRef(new Animated.Value(0)).current;
  const near = useRef(new Animated.Value(0)).current;
  const dashes = useRef(new Animated.Value(0)).current;
  const wheels = useRef(new Animated.Value(0)).current;

  useLoop(far, 36000, moving);
  useLoop(near, 11000, moving);
  useLoop(dashes, 260, moving);
  useLoop(wheels, 380, moving);

  useEffect(() => {
    SplashScreen.hideAsync().catch(() => {});
  }, []);

  useEffect(() => {
    if (reduced === null) return;
    const out = Easing.out(Easing.exp);
    const tween = (value: Animated.Value, toValue: number, duration: number, delay = 0, easing = out) =>
      Animated.timing(value, { toValue, duration, delay, easing, useNativeDriver: true });

    if (reduced) {
      ride.setValue(1);
      tween(reveal, 1, 500).start();
      return;
    }

    const intro = Animated.parallel([
      tween(reveal, 1, 600),
      tween(ride, 1, 1200, 150),
    ]);
    intro.start();

    // Coup d'accélérateur : léger recul, puis la moto file hors champ.
    const leave = tween(ride, 2, DONE_AT - LEAVE_AT, 0, Easing.bezier(0.6, -0.25, 0.9, 0.5));
    const timer = setTimeout(() => {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      leave.start();
    }, LEAVE_AT);

    return () => {
      clearTimeout(timer);
      intro.stop();
      leave.stop();
    };
  }, [reduced, reveal, ride]);

  useEffect(() => {
    const timer = setTimeout(async () => {
      try {
        if (FORCE_ONBOARDING_IN_DEV && __DEV__) {
          navigation.replace('Onboarding');
          return;
        }

        const hasSeenOnboarding = await AsyncStorage.getItem('biso_has_seen_onboarding');

        if (hasSeenOnboarding === 'true') {
          if (user) {
            navigation.replace('Main');
          } else {
            navigation.replace('Login');
          }
        } else {
          navigation.replace('Onboarding');
        }
      } catch (err) {
        // Fallback
        navigation.replace('Onboarding');
      }
    }, DONE_AT);

    return () => clearTimeout(timer);
  }, [navigation, user]);

  const groundY = height - insets.bottom - 190;
  const motoWidth = Math.min(width * 0.74, 340);
  const restX = (width - motoWidth) / 2;
  const copies = Math.ceil(width / TILE_WIDTH) + 1;
  const scroll = (value: Animated.Value, distance: number) =>
    value.interpolate({ inputRange: [0, 1], outputRange: [0, -distance] });

  return (
    <View style={styles.container}>
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: reveal }]}>
        <Sky colors={SKIES.dusk} horizon={groundY} />
        <Stars width={width} height={height * 0.5} />
        <View style={[styles.sun, { top: groundY - 190, left: width * 0.58 }]} />
        <Strip {...SKYLINE_FAR} bottom={groundY - 30} copies={copies} translateX={scroll(far, TILE_WIDTH)} />
        <Strip {...SKYLINE_NEAR} bottom={groundY} copies={copies} translateX={scroll(near, TILE_WIDTH)} />
        <Road top={groundY} width={width} shift={scroll(dashes, ROAD_DASH_PERIOD)} />
      </Animated.View>

      <View style={[styles.brand, { top: insets.top + height * 0.09 }]} accessible accessibilityLabel="Biso Livraison">
        {reduced !== null && <Wordmark width={Math.min(width * 0.84, 360)} still={reduced} />}
      </View>

      <Animated.View
        style={[
          styles.moto,
          {
            top: groundY + 80 - motoWidth * MOTO_RATIO,
            transform: [
              { translateX: ride.interpolate({ inputRange: [0, 1, 2], outputRange: [-motoWidth - 40, restX, width + 80] }) },
              { rotate: ride.interpolate({ inputRange: [0, 0.8, 1, 1.25, 2], outputRange: ['0deg', '2.5deg', '0deg', '-9deg', '-5deg'], extrapolate: 'clamp' }) },
            ],
          },
        ]}
      >
        <Animated.View
          style={[
            styles.speed,
            {
              top: motoWidth * MOTO_RATIO * 0.42,
              opacity: ride.interpolate({ inputRange: [0, 0.6, 1, 1.15, 2], outputRange: [1, 0.8, 0, 0.6, 1], extrapolate: 'clamp' }),
            },
          ]}
        >
          {[70, 110, 52].map((w) => (
            <View key={w} style={[styles.speedLine, { width: w }]} />
          ))}
        </Animated.View>
        <Moto width={motoWidth} idle={moving} spin={wheels.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] })} />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.secondary, overflow: 'hidden' },
  sun: { position: 'absolute', width: 120, height: 120, borderRadius: 60, backgroundColor: '#FFB35C' },
  brand: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  moto: { position: 'absolute', left: 0 },
  speed: { position: 'absolute', right: '96%', alignItems: 'flex-end', gap: 14 },
  speedLine: { height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.75)' },
});
