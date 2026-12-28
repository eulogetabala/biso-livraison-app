import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import * as Haptics from 'expo-haptics';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../navigation/types';
import { useAvailableDriversQuery, useSearchRestaurantsQuery } from '../graphql/operations';
import { driverToDisplay } from '../lib/drivers-display';
import { restaurantDistanceKm } from '../lib/geo-data';
import { useUserLocation } from '../lib/user-location';
import { formatCuisineDisplay } from '../lib/cuisine-display';
import { formatDistanceKm, formatRating } from '../lib/format';
import { colors, fonts, radius, shadows, spacing } from '../theme';
import FloatingBackButton from '../components/FloatingBackButton';
import RestaurantCoverImage from '../components/RestaurantCoverImage';
import { EmptyState, SkeletonBlock } from '../components/ui';

type Props = NativeStackScreenProps<RootStackParamList, 'Around'>;
type Tab = 'restaurants' | 'drivers';

export default function AroundScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState<Tab>('restaurants');
  const { coords } = useUserLocation();
  const restaurantsQuery = useSearchRestaurantsQuery({
    variables: { page: 1, limit: 20, input: { onlyActive: false, excludeMarket: true, featuredOnly: false } },
  });
  const driversQuery = useAvailableDriversQuery();

  const restaurants = useMemo(
    () =>
      (restaurantsQuery.data?.searchRestaurants.items ?? [])
        .map((restaurant) => ({ ...restaurant, distanceKm: restaurantDistanceKm(coords, restaurant) }))
        .sort((a, b) => (a.distanceKm ?? 999) - (b.distanceKm ?? 999)),
    [restaurantsQuery.data, coords],
  );
  const drivers = useMemo(
    () => (driversQuery.data?.availableDrivers ?? []).map(driverToDisplay),
    [driversQuery.data],
  );

  const current = tab === 'restaurants' ? restaurantsQuery : driversQuery;
  const count = tab === 'restaurants' ? restaurants.length : drivers.length;

  return (
    <View style={styles.container}>
      <LinearGradient colors={[colors.secondary, colors.secondaryDark]} style={[styles.hero, { paddingTop: insets.top + 16 }]}>
        <Text style={styles.heroTitle}>Autour de chez vous</Text>
      </LinearGradient>
      <FloatingBackButton navigation={navigation} />

      <View style={styles.segment}>
        {(
          [
            { key: 'restaurants', label: 'Restaurants', icon: 'restaurant' },
            { key: 'drivers', label: 'Livreurs', icon: 'bicycle' },
          ] as const
        ).map((item) => {
          const active = tab === item.key;
          return (
            <Pressable
              key={item.key}
              style={[styles.segmentItem, active && styles.segmentItemActive]}
              onPress={() => {
                Haptics.selectionAsync();
                setTab(item.key);
              }}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
            >
              <Ionicons name={item.icon} size={16} color={active ? '#fff' : colors.secondary} />
              <Text style={[styles.segmentText, active && styles.segmentTextActive]}>{item.label}</Text>
            </Pressable>
          );
        })}
      </View>

      <ScrollView contentContainerStyle={styles.list} showsVerticalScrollIndicator={false}>
        {current.loading && !current.data ? (
          [0, 1, 2].map((i) => <SkeletonBlock key={i} width="100%" height={108} style={{ borderRadius: radius.lg }} />)
        ) : current.error && !current.data ? (
          <EmptyState title="Chargement impossible" subtitle="Vérifiez votre connexion puis réessayez." />
        ) : count === 0 ? (
          <EmptyState
            title={tab === 'restaurants' ? 'Aucun restaurant' : 'Aucun livreur disponible'}
            subtitle="Revenez dans quelques minutes."
          />
        ) : tab === 'restaurants' ? (
          restaurants.map((restaurant) => {
            const distance = formatDistanceKm(restaurant.distanceKm);
            return (
              <Pressable
                key={restaurant.id}
                style={({ pressed }) => [styles.card, pressed && styles.pressed]}
                onPress={() => navigation.navigate('Restaurant', { id: restaurant.id, name: restaurant.name })}
              >
                <RestaurantCoverImage
                  coverImageUrl={restaurant.coverImageUrl}
                  logoImageUrl={restaurant.imageUrl}
                  width={92}
                  height={92}
                  borderRadius={radius.md}
                  nameFallback={restaurant.name}
                  hideLogo
                />
                <View style={styles.body}>
                  <Text style={styles.name} numberOfLines={1}>{restaurant.name}</Text>
                  <Text style={styles.meta} numberOfLines={1}>
                    {formatCuisineDisplay(restaurant.cuisineType)} · {restaurant.city}
                  </Text>
                  <View style={styles.facts}>
                    <Ionicons name="time-outline" size={14} color={colors.primary} />
                    <Text style={styles.fact}>{restaurant.estimatedDeliveryTime} min</Text>
                    {distance ? (
                      <>
                        <Ionicons name="location-outline" size={14} color={colors.primary} style={styles.factIcon} />
                        <Text style={styles.fact}>{distance}</Text>
                      </>
                    ) : null}
                  </View>
                </View>
                <View style={styles.rating}>
                  <Ionicons name="star" size={12} color="#fff" />
                  <Text style={styles.ratingText}>{formatRating(restaurant.rating)}</Text>
                </View>
              </Pressable>
            );
          })
        ) : (
          drivers.map((driver) => (
            <Pressable
              key={driver.id}
              style={({ pressed }) => [styles.card, pressed && styles.pressed]}
              onPress={() => navigation.navigate('DriverDetail', { id: driver.id })}
            >
              <View style={styles.avatar}>
                <Text style={styles.avatarText}>{`${driver.firstName.slice(0, 1)}${driver.lastName.slice(0, 1)}`}</Text>
              </View>
              <View style={styles.body}>
                <Text style={styles.name} numberOfLines={1}>{driver.firstName} {driver.lastName}</Text>
                <Text style={styles.meta} numberOfLines={1}>{driver.type} · {driver.zone}</Text>
              </View>
              <View style={styles.rating}>
                <Ionicons name="star" size={12} color="#fff" />
                <Text style={styles.ratingText}>{formatRating(driver.rating)}</Text>
              </View>
            </Pressable>
          ))
        )}

        {tab === 'restaurants' ? (
          <Pressable style={({ pressed }) => [styles.mapButton, pressed && styles.pressed]} onPress={() => navigation.navigate('NearbyMap')}>
            <Text style={styles.mapButtonText}>Voir sur la carte</Text>
            <Ionicons name="map-outline" size={18} color="#fff" />
          </Pressable>
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.page },
  hero: {
    alignItems: 'center',
    paddingHorizontal: spacing.xl,
    paddingBottom: spacing.xl,
    borderBottomLeftRadius: radius.xl,
    borderBottomRightRadius: radius.xl,
  },
  heroTitle: { color: '#fff', fontFamily: fonts.titleBold, fontSize: 20, textAlign: 'center' },
  segment: {
    flexDirection: 'row',
    marginHorizontal: spacing.lg,
    marginTop: spacing.md,
    padding: 4,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.border,
  },
  segmentItem: { flex: 1, height: 42, flexDirection: 'row', gap: 7, alignItems: 'center', justifyContent: 'center', borderRadius: radius.full },
  segmentItemActive: { backgroundColor: colors.primary },
  segmentText: { color: colors.secondary, fontFamily: fonts.bodyBold, fontSize: 13 },
  segmentTextActive: { color: '#fff' },
  list: { padding: spacing.lg, gap: spacing.md, paddingBottom: 120 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.sm,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  pressed: { opacity: 0.85 },
  body: { flex: 1 },
  name: { color: colors.secondary, fontFamily: fonts.titleSemiBold, fontSize: 15 },
  meta: { color: colors.textMuted, fontFamily: fonts.bodyMedium, fontSize: 12, marginTop: 4 },
  facts: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 8 },
  factIcon: { marginLeft: spacing.sm },
  fact: { color: colors.text, fontFamily: fonts.bodyBold, fontSize: 12 },
  avatar: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.secondary },
  avatarText: { color: '#fff', fontFamily: fonts.titleBold, fontSize: 16 },
  rating: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    height: 26,
    paddingHorizontal: 9,
    borderRadius: radius.full,
    backgroundColor: colors.primary,
  },
  ratingText: { color: '#fff', fontFamily: fonts.bodyBold, fontSize: 12 },
  mapButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 50,
    borderRadius: radius.full,
    backgroundColor: colors.primary,
    ...shadows.sm,
  },
  mapButtonText: { color: '#fff', fontFamily: fonts.bodyBold, fontSize: 14 },
});
