import React from 'react';
import { Animated, Image, StyleSheet, View, type ImageSourcePropType } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';

export const TILE_WIDTH = 800;

export const SKYLINE_FAR = { source: require('../../../assets/ride/skyline-far.png'), height: 240 };
export const SKYLINE_NEAR = { source: require('../../../assets/ride/skyline-near.png'), height: 160 };

/** Ciels de la course : après-midi, couchant, nuit. Le haut reste sombre pour le texte blanc. */
export const SKIES = {
  afternoon: ['#06286F', '#1558C0', '#6FA8E8', '#FFC78A'],
  dusk: ['#002774', '#3B2A72', '#B4486A', '#FF8A3D'],
  night: ['#00081F', '#06164A', '#1E2670', '#5A3A86'],
} as const;

export function Sky({ colors, horizon }: { colors: readonly [string, string, ...string[]]; horizon: number }) {
  return (
    <LinearGradient
      colors={colors}
      locations={[0, 0.4, 0.75, 1]}
      style={{ position: 'absolute', top: 0, left: 0, right: 0, height: horizon }}
    />
  );
}

const STARS = [
  [0.08, 0.07, 2], [0.22, 0.19, 1.5], [0.37, 0.05, 2.5], [0.55, 0.14, 1.5], [0.68, 0.06, 2],
  [0.86, 0.17, 2.5], [0.93, 0.04, 1.5], [0.14, 0.33, 1.5], [0.74, 0.29, 1.5], [0.47, 0.27, 2],
];

export function Stars({ width, height }: { width: number; height: number }) {
  return (
    <>
      {STARS.map(([x, y, size]) => (
        <View
          key={`${x}-${y}`}
          style={{
            position: 'absolute',
            left: x * width,
            top: y * height,
            width: size,
            height: size,
            borderRadius: size,
            backgroundColor: '#fff',
          }}
        />
      ))}
    </>
  );
}

/** Bande de décor répétée horizontalement, posée sur la ligne `bottom` (coordonnée Y). */
export function Strip({
  source,
  height,
  bottom,
  copies,
  translateX,
}: {
  source: ImageSourcePropType;
  height: number;
  bottom: number;
  copies: number;
  translateX: Animated.Value | Animated.AnimatedInterpolation<number>;
}) {
  return (
    <Animated.View style={[styles.strip, { top: bottom - height, transform: [{ translateX }] }]}>
      {Array.from({ length: copies }, (_, i) => (
        <Image key={i} source={source} style={{ width: TILE_WIDTH, height }} />
      ))}
    </Animated.View>
  );
}

const DASH_PERIOD = 90;

/** Chaussée ; `shift` fait défiler le marquage (en points, sens négatif). */
export function Road({
  top,
  width,
  shift,
}: {
  top: number;
  width: number;
  shift: Animated.Value | Animated.AnimatedInterpolation<number>;
}) {
  return (
    <View style={[styles.road, { top }]}>
      <View style={styles.kerb} />
      <Animated.View style={[styles.dashes, { transform: [{ translateX: shift }] }]}>
        {Array.from({ length: Math.ceil(width / DASH_PERIOD) + 2 }, (_, i) => (
          <View key={i} style={styles.dash} />
        ))}
      </Animated.View>
    </View>
  );
}

export const ROAD_DASH_PERIOD = DASH_PERIOD;

const styles = StyleSheet.create({
  strip: { position: 'absolute', left: 0, flexDirection: 'row' },
  road: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: '#0A1230', overflow: 'hidden' },
  kerb: { height: 6, backgroundColor: '#3B4A80' },
  dashes: { position: 'absolute', top: 96, left: 0, flexDirection: 'row' },
  dash: { width: 46, height: 6, borderRadius: 3, marginRight: DASH_PERIOD - 46, backgroundColor: '#FFC27A' },
});
