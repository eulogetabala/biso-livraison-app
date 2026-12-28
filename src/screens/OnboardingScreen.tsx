import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type ViewToken,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Haptics from 'expo-haptics';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, fonts } from '../theme';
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

const ONBOARDING_KEY = 'biso_has_seen_onboarding';
const STOP_RATIO = 270 / 300;

type Props = NativeStackScreenProps<RootStackParamList, 'Onboarding'>;

/** Trois arrêts d'une même course : la cuisine, le marché, la porte du client. */
const DATA = [
  {
    id: '1',
    title: 'Les meilleures tables de',
    accent: 'Brazzaville',
    description: 'Cuisine congolaise, pizzas, burgers, pâtisseries : vos adresses préférées, livrées chez vous.',
    stop: require('../../assets/ride/stop-resto.png'),
  },
  {
    id: '2',
    title: 'Commandez en',
    accent: 'quelques gestes',
    description: 'Choisissez, ajoutez au panier, validez. Votre repas part déjà en cuisine.',
    stop: require('../../assets/ride/stop-market.png'),
  },
  {
    id: '3',
    title: 'Suivez votre livreur',
    accent: 'en direct',
    description: 'Position en temps réel jusqu’à votre porte. Votre repas arrive encore chaud.',
    stop: require('../../assets/ride/stop-home.png'),
  },
];

type Slide = (typeof DATA)[number];

/** Une valeur qui boucle de 0 à 1 tant que `run` est vrai. */
function useCycle(duration: number, run: boolean) {
  const value = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!run) return;
    const loop = Animated.loop(
      Animated.timing(value, { toValue: 1, duration, easing: Easing.linear, useNativeDriver: true }),
    );
    loop.start();
    return () => loop.stop();
  }, [value, duration, run]);
  return value;
}

export default function OnboardingScreen({ navigation }: Props) {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const moving = reduced === false;
  const [index, setIndex] = useState(0);
  const scrollX = useRef(new Animated.Value(0)).current;
  const intro = useRef(new Animated.Value(0)).current;
  const press = useRef(new Animated.Value(1)).current;
  const listRef = useRef<Animated.FlatList<Slide> | null>(null);
  const toBasket = useCycle(1500, moving && index === 1);
  const float = useCycle(1800, moving && index === 2);

  useEffect(() => {
    if (reduced === null) return;
    Animated.timing(intro, { toValue: 1, duration: reduced ? 250 : 1100, easing: Easing.out(Easing.exp), useNativeDriver: true }).start();
  }, [intro, reduced]);

  const onViewableItemsChanged = useRef(({ viewableItems }: { viewableItems: ViewToken[] }) => {
    if (viewableItems[0]?.index != null) setIndex(viewableItems[0].index);
  }).current;
  const viewConfig = useRef({ viewAreaCoveragePercentThreshold: 50 }).current;

  const finish = async () => {
    try {
      await AsyncStorage.setItem(ONBOARDING_KEY, 'true');
    } finally {
      navigation.replace('Login');
    }
  };

  const handleNext = () => {
    if (index < DATA.length - 1) {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      listRef.current?.scrollToIndex({ index: index + 1, animated: moving });
    } else {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      finish();
    }
  };

  const handleSkip = () => {
    Haptics.selectionAsync();
    finish();
  };

  const pressTo = (v: number) =>
    Animated.spring(press, { toValue: v, useNativeDriver: true, speed: 40, bounciness: 4 }).start();

  // Géométrie de la scène : le trottoir en bas, la moto devant, le décor derrière.
  const groundY = height - insets.bottom - 196;
  const stopWidth = Math.max(180, Math.min(width * 0.76, 320, (groundY - insets.top - 250) / STOP_RATIO));
  const stopHeight = stopWidth * STOP_RATIO;
  const stopLeft = width - stopWidth - 10;
  const motoWidth = Math.min(width * 0.54, 250);
  const motoHeight = motoWidth * MOTO_RATIO;
  const motoTop = groundY + 92 - motoHeight;

  const last = DATA.length - 1;
  const travel = last * width;
  const copies = Math.ceil((width + travel * 0.55) / TILE_WIDTH) + 1;
  const parallax = (factor: number) =>
    scrollX.interpolate({ inputRange: [0, travel], outputRange: [0, -travel * factor] });
  /** Vaut `peak` à mi-chemin entre deux arrêts, 0 à l'arrêt. */
  const whileRiding = <T extends number | string>(rest: T, peak: T) =>
    scrollX.interpolate({
      inputRange: [0, width * 0.5, width, width * 1.5, width * 2],
      outputRange: (moving ? [rest, peak, rest, peak, rest] : [rest, rest, rest, rest, rest]) as number[] | string[],
      extrapolate: 'clamp',
    });
  const around = (i: number) =>
    scrollX.interpolate({ inputRange: [(i - 0.6) * width, i * width, (i + 0.6) * width], outputRange: [0, 1, 0], extrapolate: 'clamp' });

  // Roues liées à la distance parcourue par le doigt.
  const wheelTurns = travel / (Math.PI * motoWidth * 0.25);
  const spin = scrollX.interpolate({ inputRange: [0, travel], outputRange: ['0deg', `${Math.round(wheelTurns * 360)}deg`] });
  const dashShift = Animated.multiply(Animated.modulo(scrollX, ROAD_DASH_PERIOD), -1);

  const isLast = index === last;

  const renderItem = ({ item, index: i }: { item: Slide; index: number }) => (
    <View style={{ width, paddingTop: insets.top + 64, paddingHorizontal: 26 }}>
      <Animated.View
        style={{
          opacity: around(i),
          transform: [
            { translateX: scrollX.interpolate({ inputRange: [(i - 1) * width, i * width, (i + 1) * width], outputRange: [width * 0.25, 0, -width * 0.25] }) },
          ],
        }}
      >
        <Text style={styles.title} maxFontSizeMultiplier={1.2} accessibilityRole="header">
          {item.title} <Text style={styles.titleAccent}>{item.accent}</Text>
        </Text>
        <Text style={styles.description} maxFontSizeMultiplier={1.3}>
          {item.description}
        </Text>
      </Animated.View>
    </View>
  );

  return (
    <View style={styles.container}>
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        <Sky colors={SKIES.afternoon} horizon={groundY} />
        {[SKIES.dusk, SKIES.night].map((sky, n) => (
          <Animated.View
            key={n}
            style={[
              StyleSheet.absoluteFill,
              { opacity: scrollX.interpolate({ inputRange: [n * width, (n + 1) * width], outputRange: [0, 1], extrapolate: 'clamp' }) },
            ]}
          >
            <Sky colors={sky} horizon={groundY} />
          </Animated.View>
        ))}
        <Animated.View style={[StyleSheet.absoluteFill, { opacity: around(last) }]}>
          <Stars width={width} height={groundY * 0.6} />
        </Animated.View>
        <Strip {...SKYLINE_FAR} bottom={groundY - 30} copies={copies} translateX={parallax(0.22)} />
        <Strip {...SKYLINE_NEAR} bottom={groundY} copies={copies} translateX={parallax(0.5)} />

        {DATA.map((slide, i) => (
          <Animated.View
            key={slide.id}
            style={{
              position: 'absolute',
              top: groundY - stopHeight + 2,
              left: stopLeft,
              transform: [{ translateX: Animated.subtract(i * width, scrollX) }],
            }}
          >
            <Animated.Image
              source={slide.stop}
              style={{
                width: stopWidth,
                height: stopHeight,
                transformOrigin: 'bottom',
                transform: [{ scale: i === 0 ? intro.interpolate({ inputRange: [0, 1], outputRange: [0.7, 1] }) : 1 }],
              }}
            />
          </Animated.View>
        ))}

        {/* Repère GPS qui tombe sur la maison à la dernière étape */}
        <Animated.View
          style={{
            position: 'absolute',
            left: stopLeft + stopWidth / 2 - 24,
            top: groundY - stopHeight - 36,
            opacity: around(last),
            transform: [
              { translateY: scrollX.interpolate({ inputRange: [travel - width, travel], outputRange: [-120, 0], extrapolate: 'clamp' }) },
              { translateY: float.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, -12, 0] }) },
            ],
          }}
        >
          <Image source={require('../../assets/ride/pin.png')} style={{ width: 48, height: 61.5 }} />
        </Animated.View>

        <Road top={groundY} width={width} shift={dashShift} />

        <Animated.View
          style={{
            position: 'absolute',
            top: motoTop,
            left: 8,
            transform: [
              { translateX: Animated.add(intro.interpolate({ inputRange: [0, 1], outputRange: [-width, 0] }), whileRiding(0, width * 0.2)) },
              { rotate: whileRiding('0deg', '-5deg') },
            ],
          }}
        >
          <Animated.View style={[styles.speed, { top: motoHeight * 0.45, opacity: whileRiding(0, 1) }]}>
            {[40, 64, 30].map((w) => (
              <View key={w} style={[styles.speedLine, { width: w }]} />
            ))}
          </Animated.View>
          <Moto width={motoWidth} idle={moving} spin={spin} />
        </Animated.View>

        {/* Les courses sautent de l'étal jusque dans le caisson */}
        {moving &&
          ['#FF8A1F', '#E23B3B', '#FFD23F'].map((color, n) => {
            const t = Animated.modulo(Animated.add(toBasket, n / 3), 1);
            const fromX = stopLeft + stopWidth * (0.3 + n * 0.18);
            const fromY = groundY - stopHeight * 0.3;
            const toX = 8 + motoWidth * 0.18;
            const toY = motoTop + motoHeight * 0.28;
            return (
              <Animated.View
                key={color}
                style={[styles.fruitTrack, { opacity: around(1) }]}
              >
                <Animated.View
                  style={[
                    styles.fruit,
                    {
                      backgroundColor: color,
                      opacity: t.interpolate({ inputRange: [0, 0.1, 0.85, 1], outputRange: [0, 1, 1, 0] }),
                      transform: [
                        { translateX: t.interpolate({ inputRange: [0, 1], outputRange: [fromX, toX] }) },
                        { translateY: t.interpolate({ inputRange: [0, 0.5, 1], outputRange: [fromY, Math.min(fromY, toY) - 90, toY] }) },
                      ],
                    },
                  ]}
                />
              </Animated.View>
            );
          })}
      </View>

      <Animated.FlatList
        ref={listRef}
        data={DATA}
        renderItem={renderItem}
        keyExtractor={(item) => item.id}
        horizontal
        pagingEnabled
        bounces={false}
        showsHorizontalScrollIndicator={false}
        getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
        onScroll={Animated.event([{ nativeEvent: { contentOffset: { x: scrollX } } }], { useNativeDriver: true })}
        scrollEventThrottle={16}
        onViewableItemsChanged={onViewableItemsChanged}
        viewabilityConfig={viewConfig}
      />

      {/* Barres de progression façon « stories » */}
      <View style={[styles.topBar, { top: insets.top + 8 }]}>
        <View style={styles.progressRow}>
          {DATA.map((slide, i) => (
            <View key={slide.id} style={styles.progressTrack}>
              <Animated.View
                style={[
                  styles.progressFill,
                  {
                    transform: [
                      {
                        scaleX: scrollX.interpolate({
                          inputRange: [(i - 1) * width, i * width],
                          outputRange: [0, 1],
                          extrapolate: 'clamp',
                        }),
                      },
                    ],
                  },
                ]}
              />
            </View>
          ))}
        </View>
        {!isLast ? (
          <Pressable onPress={handleSkip} hitSlop={12} style={styles.skip} accessibilityRole="button" accessibilityLabel="Passer l'introduction">
            <Text style={styles.skipText}>Passer</Text>
          </Pressable>
        ) : (
          <View style={styles.skipPlaceholder} />
        )}
      </View>

      <Animated.View style={[styles.footer, { bottom: insets.bottom + 18, transform: [{ scale: press }] }]}>
        <Pressable
          onPress={handleNext}
          onPressIn={() => pressTo(0.96)}
          onPressOut={() => pressTo(1)}
          accessibilityRole="button"
          accessibilityLabel={isLast ? 'Commencer' : 'Continuer'}
          style={styles.cta}
        >
          <Text style={styles.ctaText}>{isLast ? 'C’est parti' : 'Continuer'}</Text>
          <View style={styles.ctaIcon}>
            <Ionicons name={isLast ? 'checkmark' : 'arrow-forward'} size={20} color={colors.primary} />
          </View>
        </Pressable>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.secondaryDark, overflow: 'hidden' },
  title: { color: '#fff', fontFamily: fonts.titleBold, fontSize: 34, lineHeight: 40 },
  titleAccent: { color: '#FFA45C' },
  description: { color: '#EAF0FF', fontFamily: fonts.bodyMedium, fontSize: 15, lineHeight: 23, marginTop: 12 },
  speed: { position: 'absolute', right: '96%', alignItems: 'flex-end', gap: 11 },
  speedLine: { height: 3, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.8)' },
  fruitTrack: { position: 'absolute', top: 0, left: 0 },
  fruit: { position: 'absolute', width: 18, height: 18, borderRadius: 9, borderWidth: 2, borderColor: '#fff' },
  topBar: { position: 'absolute', left: 20, right: 20, height: 34, flexDirection: 'row', alignItems: 'center', gap: 14 },
  progressRow: { flex: 1, flexDirection: 'row', gap: 6 },
  progressTrack: { flex: 1, height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.28)', overflow: 'hidden' },
  progressFill: { flex: 1, backgroundColor: '#fff', transformOrigin: 'left' },
  skip: { paddingHorizontal: 14, paddingVertical: 7, borderRadius: 999, backgroundColor: 'rgba(0,12,40,0.4)' },
  skipText: { color: '#fff', fontFamily: fonts.bodyBold, fontSize: 13 },
  skipPlaceholder: { width: 0 },
  footer: { position: 'absolute', left: 24, right: 24 },
  cta: {
    height: 60,
    borderRadius: 30,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingLeft: 28,
    paddingRight: 8,
    backgroundColor: colors.primary,
    shadowColor: '#000',
    shadowOpacity: 0.35,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 8 },
    elevation: 8,
  },
  ctaText: { color: '#fff', fontFamily: fonts.titleBold, fontSize: 17 },
  ctaIcon: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
});
