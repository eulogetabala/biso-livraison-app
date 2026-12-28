import React, { useEffect, useRef } from 'react';
import { Animated, Easing, Image, View } from 'react-native';

type Rotation = Animated.AnimatedInterpolation<string>;

/** Repère de l'illustration (scripts/ride-art/build.py). */
const ART = { w: 320, h: 232, wheel: 80, rear: 32, front: 222, wheelTop: 150 };
export const MOTO_RATIO = ART.h / ART.w;

/** Livreur Biso : carrosserie qui vibre sur ses amortisseurs, roues pilotées par le parent. */
export default function Moto({ width, spin, idle }: { width: number; spin: Rotation; idle: boolean }) {
  const s = width / ART.w;
  const bob = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!idle) return;
    const step = (toValue: number) =>
      Animated.timing(bob, { toValue, duration: 190, easing: Easing.inOut(Easing.sin), useNativeDriver: true });
    const loop = Animated.loop(Animated.sequence([step(1), step(0)]));
    loop.start();
    return () => loop.stop();
  }, [bob, idle]);

  const wheel = (left: number) => (
    <Animated.Image
      source={require('../../../assets/ride/wheel.png')}
      style={{
        position: 'absolute',
        left: left * s,
        top: ART.wheelTop * s,
        width: ART.wheel * s,
        height: ART.wheel * s,
        transform: [{ rotate: spin }],
      }}
    />
  );

  return (
    <View style={{ width, height: ART.h * s }}>
      {wheel(ART.rear)}
      {wheel(ART.front)}
      <Animated.View style={{ transform: [{ translateY: bob.interpolate({ inputRange: [0, 1], outputRange: [0, -2.5] }) }] }}>
        <Image source={require('../../../assets/ride/moto.png')} style={{ width, height: ART.h * s }} />
      </Animated.View>
    </View>
  );
}
