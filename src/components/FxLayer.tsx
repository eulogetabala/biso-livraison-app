import { forwardRef, useCallback, useImperativeHandle, useState } from 'react';
import { Animated, Dimensions, Easing, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../theme';

const { width, height } = Dimensions.get('window');
/** Position de l'onglet « Panier » dans la barre flottante (3e onglet sur 4). */
const CART_TARGET = { x: width * 0.615, y: height - 52 };

type Effect = { id: number; kind: 'fly' | 'burst'; x: number; y: number; progress: Animated.Value };

export type FxLayerHandle = {
  /** Une pastille orange part du point touché et file vers l'onglet Panier. */
  flyToCart: (x: number, y: number) => void;
  /** Petits cœurs qui éclatent autour du point touché. */
  burstHearts: (x: number, y: number) => void;
};

let nextId = 1;
const HEART_ANGLES = [0, 60, 120, 180, 240, 300];

/** Couche d'effets visuels plein écran, posée au-dessus de l'écran et transparente au toucher. */
const FxLayer = forwardRef<FxLayerHandle>(function FxLayer(_, ref) {
  const [effects, setEffects] = useState<Effect[]>([]);

  const spawn = useCallback((kind: Effect['kind'], x: number, y: number, duration: number) => {
    const effect: Effect = { id: nextId++, kind, x, y, progress: new Animated.Value(0) };
    setEffects((list) => [...list, effect]);
    Animated.timing(effect.progress, {
      toValue: 1,
      duration,
      easing: kind === 'fly' ? Easing.bezier(0.5, 0, 0.75, 0.6) : Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start(() => setEffects((list) => list.filter((e) => e.id !== effect.id)));
  }, []);

  useImperativeHandle(ref, () => ({
    flyToCart: (x, y) => spawn('fly', x, y, 650),
    burstHearts: (x, y) => spawn('burst', x, y, 600),
  }), [spawn]);

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {effects.map((effect) => {
        if (effect.kind === 'fly') {
          const dx = CART_TARGET.x - effect.x;
          const dy = CART_TARGET.y - effect.y;
          return (
            <Animated.View
              key={effect.id}
              style={[
                styles.flyDot,
                {
                  left: effect.x - 16,
                  top: effect.y - 16,
                  transform: [
                    { translateX: effect.progress.interpolate({ inputRange: [0, 1], outputRange: [0, dx] }) },
                    // Arc : la pastille monte un peu avant de plonger vers le panier.
                    {
                      translateY: effect.progress.interpolate({
                        inputRange: [0, 0.35, 1],
                        outputRange: [0, -60, dy],
                      }),
                    },
                    { scale: effect.progress.interpolate({ inputRange: [0, 0.2, 1], outputRange: [0.6, 1.15, 0.35] }) },
                  ],
                },
              ]}
            >
              <Ionicons name="fast-food" size={16} color="#fff" />
            </Animated.View>
          );
        }
        return HEART_ANGLES.map((angle) => {
          const rad = (angle * Math.PI) / 180;
          return (
            <Animated.View
              key={`${effect.id}-${angle}`}
              style={{
                position: 'absolute',
                left: effect.x - 7,
                top: effect.y - 7,
                opacity: effect.progress.interpolate({ inputRange: [0, 0.7, 1], outputRange: [1, 1, 0] }),
                transform: [
                  { translateX: effect.progress.interpolate({ inputRange: [0, 1], outputRange: [0, Math.cos(rad) * 34] }) },
                  { translateY: effect.progress.interpolate({ inputRange: [0, 1], outputRange: [0, Math.sin(rad) * 34] }) },
                  { scale: effect.progress.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0.3, 1.1, 0.6] }) },
                ],
              }}
            >
              <Ionicons name="heart" size={14} color={colors.primary} />
            </Animated.View>
          );
        });
      })}
    </View>
  );
});

export default FxLayer;

const styles = StyleSheet.create({
  flyDot: {
    position: 'absolute',
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: colors.primary,
    shadowOpacity: 0.5,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
  },
});
