import { useEffect, useRef } from 'react';
import { Animated, Dimensions, Easing, StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { colors } from '../theme';

const { width, height } = Dimensions.get('window');

const PHOTO =
  'https://images.unsplash.com/photo-1504674900247-0877df9cc836?q=80&w=1200&auto=format&fit=crop';

/** Halo lumineux qui dérive lentement : donne de la vie au fond sans distraire du formulaire. */
function GlowOrb({
  size,
  color,
  start,
  drift,
  duration,
}: {
  size: number;
  color: string;
  start: { x: number; y: number };
  drift: { x: number; y: number };
  duration: number;
}) {
  const t = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(t, { toValue: 1, duration, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(t, { toValue: 0, duration, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [t, duration]);

  return (
    <Animated.View
      pointerEvents="none"
      style={{
        position: 'absolute',
        left: start.x,
        top: start.y,
        width: size,
        height: size,
        alignItems: 'center',
        justifyContent: 'center',
        transform: [
          { translateX: t.interpolate({ inputRange: [0, 1], outputRange: [0, drift.x] }) },
          { translateY: t.interpolate({ inputRange: [0, 1], outputRange: [0, drift.y] }) },
          { scale: t.interpolate({ inputRange: [0, 1], outputRange: [1, 1.15] }) },
        ],
      }}
    >
      {/* Cercles concentriques translucides : simulent un halo flou sans module natif. */}
      {[1, 0.78, 0.56, 0.34].map((k) => (
        <View
          key={k}
          style={{ position: 'absolute', width: size * k, height: size * k, borderRadius: (size * k) / 2, backgroundColor: color }}
        />
      ))}
    </Animated.View>
  );
}

/**
 * Fond immersif des écrans d'authentification : photo culinaire qui zoome lentement,
 * voile bleu marine de la marque et halos orange en mouvement.
 */
export default function AuthBackdrop() {
  const zoom = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(zoom, { toValue: 1, duration: 12000, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        Animated.timing(zoom, { toValue: 0, duration: 12000, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [zoom]);

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <View style={styles.base} />
      <Animated.Image
        source={{ uri: PHOTO }}
        style={[
          styles.photo,
          { transform: [{ scale: zoom.interpolate({ inputRange: [0, 1], outputRange: [1.05, 1.2] }) }] },
        ]}
      />
      <LinearGradient
        colors={['rgba(0,28,83,0.55)', 'rgba(0,28,83,0.85)', colors.secondaryDark, '#000D2B']}
        locations={[0, 0.3, 0.5, 1]}
        style={StyleSheet.absoluteFill}
      />
      <GlowOrb size={260} color="rgba(254,100,0,0.07)" start={{ x: -90, y: height * 0.12 }} drift={{ x: 40, y: 60 }} duration={7000} />
      <GlowOrb size={200} color="rgba(59,130,246,0.07)" start={{ x: width - 120, y: height * 0.05 }} drift={{ x: -30, y: 50 }} duration={8500} />
      <GlowOrb size={320} color="rgba(254,100,0,0.05)" start={{ x: width * 0.3, y: height * 0.7 }} drift={{ x: -50, y: -40 }} duration={9500} />
    </View>
  );
}

const styles = StyleSheet.create({
  base: { ...StyleSheet.absoluteFill, backgroundColor: colors.secondaryDark },
  photo: { position: 'absolute', top: 0, left: 0, width, height: height * 0.5 },
});
