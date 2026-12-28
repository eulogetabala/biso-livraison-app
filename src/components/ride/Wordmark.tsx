import React, { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';
import { colors, fonts } from '../../theme';

/** Lettres dessinées par scripts/ride-art/build.py (hauteur de repère : 140). */
const LETTERS = [
  { key: 'B', width: 136, source: require('../../../assets/ride/letter-b.png') },
  { key: 'I', width: 76, source: require('../../../assets/ride/letter-i.png') },
  { key: 'S', width: 130, source: require('../../../assets/ride/letter-s.png') },
];
const O = 140;
const OVERLAP = 14;
const TOTAL = LETTERS.reduce((sum, l) => sum + l.width - OVERLAP, O);
const SERVICE = 'LIVRAISON'.split('');
const TAGLINE = ['Plus', 'qu’un', 'service,', 'une', 'solution.'];

const FROM = 250;

/**
 * « BISO » arrive lettre par lettre, la roue du « O » roule jusqu'à sa place,
 * puis le ruban « LIVRAISON » se déroule et la signature suit mot à mot.
 */
export default function Wordmark({ width, still }: { width: number; still: boolean }) {
  const s = width / TOTAL;
  const letters = useRef(LETTERS.map(() => new Animated.Value(0))).current;
  const roll = useRef(new Animated.Value(0)).current;
  const ribbon = useRef(new Animated.Value(0)).current;
  const service = useRef(SERVICE.map(() => new Animated.Value(0))).current;
  const words = useRef(TAGLINE.map(() => new Animated.Value(0))).current;

  useEffect(() => {
    const all = [...letters, roll, ribbon, ...service, ...words];
    if (still) {
      all.forEach((v) => v.setValue(1));
      return;
    }
    const tween = (value: Animated.Value, duration: number, easing = Easing.out(Easing.cubic)) =>
      Animated.timing(value, { toValue: 1, duration, easing, useNativeDriver: true });
    const anim = Animated.parallel([
      Animated.sequence([
        Animated.delay(FROM),
        Animated.stagger(
          120,
          letters.map((v) => Animated.spring(v, { toValue: 1, tension: 70, friction: 7, useNativeDriver: true })),
        ),
      ]),
      Animated.sequence([Animated.delay(FROM + 380), tween(roll, 750)]),
      Animated.sequence([Animated.delay(FROM + 800), tween(ribbon, 450, Easing.out(Easing.exp))]),
      Animated.sequence([Animated.delay(FROM + 950), Animated.stagger(45, service.map((v) => tween(v, 320, Easing.out(Easing.back(2.5)))))]),
      Animated.sequence([Animated.delay(FROM + 1350), Animated.stagger(110, words.map((v) => tween(v, 350)))]),
    ]);
    anim.start();
    return () => anim.stop();
  }, [still, letters, roll, ribbon, service, words]);

  const rise = (v: Animated.Value, distance: number) => ({
    opacity: v,
    transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [distance, 0] }) }],
  });

  return (
    <View style={styles.root}>
      <View style={{ flexDirection: 'row', width, height: O * s }}>
        {LETTERS.map((letter, i) => (
          <Animated.Image
            key={letter.key}
            source={letter.source}
            style={{
              width: letter.width * s,
              height: O * s,
              marginRight: -OVERLAP * s,
              opacity: letters[i].interpolate({ inputRange: [0, 0.3], outputRange: [0, 1], extrapolate: 'clamp' }),
              transform: [
                { translateX: letters[i].interpolate({ inputRange: [0, 1], outputRange: [160, 0] }) },
                { skewX: letters[i].interpolate({ inputRange: [0, 1], outputRange: ['-28deg', '0deg'] }) },
              ],
            }}
          />
        ))}
        <Animated.View
          style={{
            width: O * s,
            height: O * s,
            marginLeft: 4 * s,
            opacity: roll.interpolate({ inputRange: [0, 0.15], outputRange: [0, 1], extrapolate: 'clamp' }),
            transform: [{ translateX: roll.interpolate({ inputRange: [0, 1], outputRange: [width * 0.75, 0] }) }],
          }}
        >
          {/* Le relief reste fixe (ombre portée), seule la roue tourne. */}
          <Animated.Image
            source={require('../../../assets/ride/letter-o-depth.png')}
            style={{ position: 'absolute', width: 154 * s, height: 154 * s }}
          />
          <Animated.Image
            source={require('../../../assets/ride/letter-o.png')}
            style={{
              width: O * s,
              height: O * s,
              transform: [{ rotate: roll.interpolate({ inputRange: [0, 1], outputRange: ['540deg', '0deg'] }) }],
            }}
          />
        </Animated.View>
      </View>

      <View style={styles.ribbonWrap}>
        <Animated.View style={[styles.ribbon, { transform: [{ skewX: '-12deg' }, { scaleX: ribbon }] }]} />
        {SERVICE.map((char, i) => (
          <Animated.Text key={i} style={[styles.service, rise(service[i], 16)]} maxFontSizeMultiplier={1}>
            {char}
          </Animated.Text>
        ))}
      </View>

      <View style={styles.taglineRow}>
        {TAGLINE.map((word, i) => (
          <Animated.View key={word} style={rise(words[i], 10)}>
            <Text style={[styles.tagline, i === TAGLINE.length - 1 && styles.taglineStrong]} maxFontSizeMultiplier={1.2}>
              {word}
            </Text>
          </Animated.View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { alignItems: 'center' },
  ribbonWrap: { flexDirection: 'row', gap: 7, paddingHorizontal: 22, paddingVertical: 7, marginTop: 8 },
  ribbon: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, borderRadius: 7, backgroundColor: colors.primary },
  service: { color: '#fff', fontFamily: fonts.titleBold, fontSize: 21 },
  taglineRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 4, marginTop: 14, paddingHorizontal: 20 },
  tagline: { color: '#E8EEFF', fontFamily: fonts.bodyMedium, fontSize: 15 },
  taglineStrong: { color: '#FFC27A', fontFamily: fonts.bodyBold },
});
