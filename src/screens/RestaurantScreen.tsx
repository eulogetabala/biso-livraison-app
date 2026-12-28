import React, { useMemo, useEffect, useRef, useCallback, useState } from 'react';
import {
  Animated,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  Dimensions,
  Linking,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import * as Haptics from 'expo-haptics';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useMenuItemsByRestaurantQuery, useRestaurantQuery } from '../graphql/operations';
import type { MenuItemModel, MenuItemCategory } from '../graphql/types';
import { assetUrl } from '../lib/api';
import { useCart } from '../lib/cart';
import { formatDistanceKm, formatRating } from '../lib/format';
import { colors, radius, spacing, fonts, shadows } from '../theme';
import { TAB_BAR_OFFSET } from '../components/AppTabBar';
import { restaurantDistanceKm } from '../lib/geo-data';
import { useUserLocation } from '../lib/user-location';
import { formatPrice, Spinner } from '../components/ui';
import ProductDetailModal from '../components/ProductDetailModal';
import OpenClosedBadge from '../components/OpenClosedBadge';
import { useFavorites } from '../lib/favorites';
import type { CartSupplement } from '../lib/cart';
import { formatCuisineDisplay } from '../lib/cuisine-display';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../navigation/types';

type Props = NativeStackScreenProps<RootStackParamList, 'Restaurant'>;

const { width: SCREEN_WIDTH } = Dimensions.get('window');
const HERO_HEIGHT = 210;
const CARD_OVERLAP = 50;

const CATEGORY_LABELS: Record<string, string> = {
  MAIN_COURSE: 'Plat principal',
  SIDE: 'Accompagnement',
  LUNCH: 'Déjeuner',
  APPETIZER: 'Entrée',
  DRINK: 'Boisson',
  DESSERT: 'Dessert',
  FRUIT: 'Fruit',
  SNACK: 'Snack',
};

/** Regroupe les catégories du menu en onglets "grand public". */
const MENU_GROUPS: { key: string; label: string; icon: string; categories: MenuItemCategory[] }[] = [
  { key: 'repas', label: 'Repas', icon: 'restaurant-outline', categories: ['MAIN_COURSE'] },
  { key: 'dejeuner', label: 'Déjeuner', icon: 'sunny-outline', categories: ['LUNCH'] },
  { key: 'entrees', label: 'Entrées', icon: 'leaf-outline', categories: ['APPETIZER'] },
  { key: 'accompagnements', label: 'Accompagnements', icon: 'restaurant-outline', categories: ['SIDE'] },
  { key: 'boissons', label: 'Boissons', icon: 'wine-outline', categories: ['DRINK'] },
  { key: 'desserts', label: 'Desserts', icon: 'ice-cream-outline', categories: ['DESSERT'] },
  { key: 'fruits', label: 'Fruits', icon: 'nutrition-outline', categories: ['FRUIT'] },
  { key: 'snacks', label: 'Snacks', icon: 'pizza-outline', categories: ['SNACK'] },
];

export default function RestaurantScreen({ navigation, route }: Props) {
  const { id } = route.params;
  const insets = useSafeAreaInsets();
  const { data: restaurantData, loading: restaurantLoading } = useRestaurantQuery({
    variables: { id },
  });
  const { data: menuData, loading: menuLoading } = useMenuItemsByRestaurantQuery({
    variables: { restaurantId: id, page: 1, limit: 50 },
  });

  const restaurant = restaurantData?.restaurant;
  const items = menuData?.menuItemsByRestaurant.items ?? [];
  const { addItem, count, total } = useCart();
  const { coords: userCoords } = useUserLocation();
  const { isFavoriteRestaurant, toggleFavoriteRestaurant } = useFavorites();

  const restaurantDistance = useMemo(
    () => restaurantDistanceKm(userCoords, restaurant),
    [restaurant, userCoords],
  );

  const estimatedTime = restaurant?.estimatedDeliveryTime ?? 30;
  const deliveryFee = restaurant?.deliveryFee ?? 0;

  // Regroupe les items par groupe de menu (Repas, Boissons, ...)
  const groups = useMemo(() => {
    const result = MENU_GROUPS.map((group) => ({
      ...group,
      items: items.filter(
        (item) => item.isAvailable && group.categories.includes(item.category),
      ),
    })).filter((group) => group.items.length > 0);
    return result;
  }, [items]);

  const [activeGroupKey, setActiveGroupKey] = useState<string | null>(null);
  const [selectedItem, setSelectedItem] = useState<MenuItemModel | null>(null);

  // Sélectionne le premier groupe disponible par défaut.
  useEffect(() => {
    if (groups.length > 0 && !groups.some((g) => g.key === activeGroupKey)) {
      setActiveGroupKey(groups[0].key);
    }
  }, [groups, activeGroupKey]);

  const activeGroup = groups.find((g) => g.key === activeGroupKey) ?? groups[0];

  const scrollY = useRef(new Animated.Value(0)).current;
  const [descriptionOpen, setDescriptionOpen] = useState(false);
  const callPulse = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.timing(callPulse, { toValue: 1, duration: 1600, useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [callPulse]);
  const cartTranslateY = useRef(new Animated.Value(120)).current;

  useEffect(() => {
    if (count > 0) {
      Animated.spring(cartTranslateY, {
        toValue: 0,
        tension: 40,
        friction: 8,
        useNativeDriver: true,
      }).start();
    } else {
      Animated.timing(cartTranslateY, {
        toValue: 120,
        duration: 300,
        useNativeDriver: true,
      }).start();
    }
  }, [count, cartTranslateY]);

  const handleAdd = useCallback(
    (menuItem: MenuItemModel) => {
      if (restaurant?.isActive) {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
        addItem(menuItem, restaurant.id, restaurant.name, deliveryFee);
      }
    },
    [restaurant, deliveryFee, addItem],
  );

  // Suppléments liés au plat (API), affichés dans le modal.
  const selectedSupplements = useMemo(
    () =>
      selectedItem
        ? (selectedItem.supplements ?? []).filter((supplement) => supplement.isAvailable)
        : [],
    [selectedItem],
  );

  const showSupplements =
    selectedItem != null && selectedSupplements.length > 0;

  const handleModalAdd = useCallback(
    (quantity: number, supplements: CartSupplement[]) => {
      if (restaurant && restaurant.isActive && selectedItem) {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
        addItem(selectedItem, restaurant.id, restaurant.name, deliveryFee, supplements, quantity);
        setSelectedItem(null);
      }
    },
    [restaurant, selectedItem, deliveryFee, addItem],
  );

  const isOpen = restaurant?.isActive ?? true;

  const isFavorited = restaurant ? isFavoriteRestaurant(restaurant.id) : false;

  const handleToggleFavorite = useCallback(() => {
    if (!restaurant) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    toggleFavoriteRestaurant(restaurant);
  }, [restaurant, toggleFavoriteRestaurant]);

  if (restaurantLoading || menuLoading) return <Spinner />;

  const coverUrl = assetUrl(restaurant?.coverImageUrl ?? restaurant?.imageUrl);

  const heroTranslateY = scrollY.interpolate({
    inputRange: [-HERO_HEIGHT, 0, HERO_HEIGHT],
    outputRange: [-HERO_HEIGHT / 2, 0, HERO_HEIGHT / 3],
    extrapolate: 'clamp',
  });

  const heroScale = scrollY.interpolate({
    inputRange: [-HERO_HEIGHT, 0],
    outputRange: [2, 1],
    extrapolateRight: 'clamp',
  });

  const heroOpacity = scrollY.interpolate({
    inputRange: [0, HERO_HEIGHT * 0.6],
    outputRange: [1, 0.6],
    extrapolate: 'clamp',
  });

  const topBarOpacity = scrollY.interpolate({
    inputRange: [HERO_HEIGHT - 60, HERO_HEIGHT + 20],
    outputRange: [0, 1],
    extrapolate: 'clamp',
  });

  return (
    <View style={styles.container}>
      <Animated.ScrollView
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={16}
        onScroll={Animated.event(
          [{ nativeEvent: { contentOffset: { y: scrollY } } }],
          { useNativeDriver: true },
        )}
        contentContainerStyle={{ paddingBottom: 120 + TAB_BAR_OFFSET }}
      >
        {/* Photo de couverture (sans texte) */}
        <View style={styles.heroWrapper}>
          <Animated.View
            style={[
              styles.heroImageContainer,
              { transform: [{ translateY: heroTranslateY }, { scale: heroScale }], opacity: heroOpacity },
            ]}
          >
            {coverUrl ? (
              <Image source={{ uri: coverUrl }} style={styles.heroImage} />
            ) : (
              <View style={[styles.heroImage, { backgroundColor: colors.secondary }]} />
            )}
          </Animated.View>
          <LinearGradient
            colors={['rgba(0,12,40,0.5)', 'rgba(0,12,40,0)', 'rgba(0,12,40,0.35)']}
            locations={[0, 0.45, 1]}
            style={StyleSheet.absoluteFill}
          />
        </View>

        {/* Carte unique : identité, chiffres clés, description, contact */}
        <View style={styles.infoCard}>
          <View style={styles.nameRow}>
            <Text style={styles.restaurantName} numberOfLines={2}>
              {restaurant?.name ?? route.params.name}
            </Text>
            <View style={styles.ratingPill}>
              <Ionicons name="star" size={12} color={colors.warning} />
              <Text style={styles.ratingPillText}>{formatRating(restaurant?.rating)}</Text>
            </View>
          </View>
          <View style={styles.metaRow}>
            <OpenClosedBadge isOpen={isOpen} compact />
            {restaurant?.cuisineType ? (
              <Text style={styles.cuisineText} numberOfLines={1}>
                {formatCuisineDisplay(restaurant.cuisineType)} · {restaurant.city}
              </Text>
            ) : null}
          </View>
          <View style={styles.chipsRow}>
            <View style={styles.infoChip}>
              <Ionicons name="time-outline" size={12} color={colors.primary} />
              <Text style={styles.infoChipText}>{estimatedTime} min</Text>
            </View>
            {formatDistanceKm(restaurantDistance) ? (
              <View style={styles.infoChip}>
                <Ionicons name="navigate-outline" size={12} color={colors.primary} />
                <Text style={styles.infoChipText}>{formatDistanceKm(restaurantDistance)}</Text>
              </View>
            ) : null}
          </View>

          {!isOpen ? (
            <View style={styles.closedBanner}>
              <Ionicons name="time-outline" size={16} color="#B91C1C" />
              <Text style={styles.closedBannerText}>Fermé pour le moment : vous pouvez consulter le menu.</Text>
            </View>
          ) : null}

          {restaurant?.description ? (
            <Pressable onPress={() => setDescriptionOpen((v) => !v)} hitSlop={6} style={styles.quote}>
              <Ionicons name="chatbubble-ellipses" size={13} color={colors.primary} style={styles.quoteIcon} />
              <Text style={styles.descriptionText} numberOfLines={descriptionOpen ? undefined : 2}>
                {restaurant.description}
              </Text>
            </Pressable>
          ) : null}

          <View style={styles.cardDivider} />
            <View style={styles.contactRow}>
              <Pressable
                style={styles.contactAddress}
                onPress={() =>
                  Linking.openURL(
                    `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                      `${restaurant?.address ?? ''} ${restaurant?.city ?? ''}`.trim(),
                    )}`,
                  )
                }
                accessibilityRole="button"
                accessibilityLabel="Ouvrir l'itinéraire"
              >
                <LinearGradient colors={[colors.secondary, '#1E4FB8']} style={styles.contactPin}>
                  <Ionicons name="location" size={15} color="#fff" />
                </LinearGradient>
                <View style={{ flex: 1 }}>
                  <Text style={styles.contactValue} numberOfLines={1}>
                    {restaurant?.address ?? 'Brazzaville'}
                  </Text>
                  <View style={styles.contactLinkRow}>
                    <Text style={styles.contactLink}>Voir l’itinéraire</Text>
                    <Ionicons name="arrow-forward" size={12} color={colors.primary} />
                  </View>
                </View>
              </Pressable>
              {restaurant?.phone ? (
                <Pressable
                  onPress={() => {
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                    Linking.openURL(`tel:${restaurant.phone}`);
                  }}
                  accessibilityRole="button"
                  accessibilityLabel="Appeler le restaurant"
                  hitSlop={6}
                  style={styles.callWrap}
                >
                  <Animated.View
                    style={[
                      styles.callHalo,
                      {
                        opacity: callPulse.interpolate({ inputRange: [0, 1], outputRange: [0.45, 0] }),
                        transform: [{ scale: callPulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.7] }) }],
                      },
                    ]}
                  />
                  <LinearGradient colors={[colors.primary, '#FF8A3D']} style={styles.callButton}>
                    <Ionicons name="call" size={16} color="#fff" />
                  </LinearGradient>
                </Pressable>
              ) : null}
            </View>
        </View>

        {/* Menu : slider de catégories */}
        {groups.length > 0 ? (
          <View style={styles.menuBlock}>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.groupChipsRow}
            >
              {groups.map((group) => {
                const active = group.key === activeGroup?.key;
                return (
                  <Pressable
                    key={group.key}
                    style={[styles.groupChip, active && styles.groupChipActive]}
                    onPress={() => {
                      Haptics.selectionAsync();
                      setActiveGroupKey(group.key);
                    }}
                  >
                    <View style={[styles.groupChipIcon, active && styles.groupChipIconActive]}>
                      <Ionicons
                        name={group.icon as any}
                        size={15}
                        color={active ? '#fff' : colors.primary}
                      />
                    </View>
                    <Text style={[styles.groupChipLabel, active && styles.groupChipLabelActive]}>
                      {group.label}
                    </Text>
                    <View style={[styles.groupChipCount, active && styles.groupChipCountActive]}>
                      <Text style={[styles.groupChipCountText, active && styles.groupChipCountTextActive]}>
                        {group.items.length}
                      </Text>
                    </View>
                  </Pressable>
                );
              })}
            </ScrollView>

            {activeGroup ? (
              <View style={styles.groupItems}>
                <View style={styles.groupTitleRow}>
                  <View style={styles.groupTitleIcon}>
                    <Ionicons name={activeGroup.icon as any} size={17} color={colors.primary} />
                  </View>
                  <Text style={styles.groupTitle}>{activeGroup.label}</Text>
                  <Text style={styles.groupCount}>{activeGroup.items.length} produits</Text>
                </View>
                {activeGroup.items.map((menuItem) => (
                  <MenuItemCard
                    key={menuItem.id}
                    item={menuItem}
                    onAdd={() => handleAdd(menuItem)}
                    onPress={() => setSelectedItem(menuItem)}
                  />
                ))}
              </View>
            ) : null}
          </View>
        ) : (
          <View style={styles.emptyMenu}>
            <Text style={styles.emptyMenuText}>Le menu de ce restaurant arrive bientôt.</Text>
          </View>
        )}
      </Animated.ScrollView>

      <View style={[styles.topBar, { paddingTop: insets.top + 6 }]} pointerEvents="box-none">
        <Animated.View style={[StyleSheet.absoluteFill, styles.topBarBg, { opacity: topBarOpacity }]} />
        <Pressable
          style={styles.roundButton}
          onPress={() => navigation.goBack()}
          accessibilityRole="button"
          accessibilityLabel="Retour"
          hitSlop={8}
        >
          <Ionicons name="chevron-back" size={22} color="#fff" />
        </Pressable>
        <Animated.Text style={[styles.topBarTitle, { opacity: topBarOpacity }]} numberOfLines={1}>
          {restaurant?.name ?? route.params.name}
        </Animated.Text>
        <Pressable
          style={[styles.roundButton, isFavorited && styles.heartButtonActive]}
          onPress={handleToggleFavorite}
          accessibilityRole="button"
          accessibilityLabel={isFavorited ? 'Retirer des favoris' : 'Ajouter aux favoris'}
          hitSlop={8}
        >
          <Ionicons name={isFavorited ? 'heart' : 'heart-outline'} size={20} color="#fff" />
        </Pressable>
      </View>

      {/* Cart bar */}
      {isOpen && count > 0 ? (
      <Animated.View
        style={[styles.cartBarWrapper, { transform: [{ translateY: cartTranslateY }] }]}
      >
        <Pressable onPress={() => navigation.navigate('Checkout')}>
          <LinearGradient
            colors={[colors.primary, colors.primaryDark]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.cartBar}
          >
            <View style={styles.cartBarLeft}>
              <View style={styles.cartIconWrap}>
                <Ionicons name="cart" size={20} color="#fff" />
                <View style={styles.cartCountBadge}>
                  <Text style={styles.cartCountText}>{count}</Text>
                </View>
              </View>
              <Text style={styles.cartBarLabel}>Voir le panier</Text>
            </View>
            <View style={styles.cartBarRight}>
              <Text style={styles.cartBarPrice}>{formatPrice(total)}</Text>
              <Ionicons name="chevron-forward" size={16} color="#fff" />
            </View>
          </LinearGradient>
        </Pressable>
      </Animated.View>
      ) : null}

      {/* Fiche produit */}
      <ProductDetailModal
        visible={selectedItem != null}
        onClose={() => setSelectedItem(null)}
        id={selectedItem?.id ?? ''}
        imageUrl={selectedItem ? assetUrl(selectedItem.imageUrl) : undefined}
        name={selectedItem?.name ?? ''}
        description={selectedItem?.description}
        price={selectedItem?.price ?? 0}
        categoryLabel={selectedItem ? CATEGORY_LABELS[selectedItem.category] ?? selectedItem.category : undefined}
        seller={restaurant?.name}
        supplements={showSupplements ? selectedSupplements : []}
        onAddToCart={handleModalAdd}
      />
    </View>
  );
}

function MenuItemCard({
  item,
  onAdd,
  onPress,
}: {
  item: MenuItemModel;
  onAdd: () => void;
  onPress: () => void;
}) {
  const imageUrl = assetUrl(item.imageUrl);
  const scaleAnim = useRef(new Animated.Value(1)).current;

  const handlePress = () => {
    Animated.sequence([
      Animated.timing(scaleAnim, {
        toValue: 0.75,
        duration: 80,
        useNativeDriver: true,
      }),
      Animated.spring(scaleAnim, {
        toValue: 1,
        tension: 300,
        friction: 5,
        useNativeDriver: true,
      }),
    ]).start();
    onAdd();
  };

  return (
    <View style={styles.menuCard}>
      <Pressable style={styles.menuCardMain} onPress={onPress}>
        {imageUrl ? (
          <Image source={{ uri: imageUrl }} style={styles.menuCardImage} />
        ) : (
          <View style={[styles.menuCardImage, styles.menuCardImagePlaceholder]}>
            <Ionicons name="fast-food" size={28} color={colors.primary + '30'} />
          </View>
        )}

        <View style={styles.menuCardBody}>
          <Text style={styles.menuCardName} numberOfLines={1}>
            {item.name}
          </Text>
          {item.description ? (
            <Text style={styles.menuCardDesc} numberOfLines={2}>
              {item.description}
            </Text>
          ) : null}
          <Text style={styles.menuCardPrice}>{formatPrice(item.price)}</Text>
        </View>
      </Pressable>

      <Animated.View style={{ transform: [{ scale: scaleAnim }] }}>
        <Pressable onPress={handlePress}>
          <LinearGradient
            colors={[colors.primary, colors.primaryDark]}
            style={styles.addBtn}
          >
            <Ionicons name="add" size={22} color="#fff" />
          </LinearGradient>
        </Pressable>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.page,
  },

  // Hero
  heroWrapper: { height: HERO_HEIGHT, overflow: 'hidden', backgroundColor: colors.secondaryDark },
  heroImageContainer: { ...StyleSheet.absoluteFill },
  heroImage: { width: '100%', height: '100%' },
  infoCard: {
    marginHorizontal: spacing.md,
    marginTop: -36,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    gap: 7,
    ...shadows.md,
  },
  nameRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  ratingPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: '#FFF8E6',
  },
  ratingPillText: { color: '#92400E', fontFamily: fonts.bodyBold, fontSize: 11 },
  restaurantName: { flex: 1, color: colors.secondary, fontFamily: fonts.titleBold, fontSize: 17, lineHeight: 22 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  cuisineText: { flex: 1, color: colors.textMuted, fontFamily: fonts.bodyMedium, fontSize: 12 },
  chipsRow: { flexDirection: 'row', gap: 8 },
  infoChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    height: 22,
    borderRadius: 11,
    backgroundColor: colors.primaryLight,
  },
  infoChipText: { color: colors.primaryDark, fontFamily: fonts.bodyBold, fontSize: 11 },
  cardDivider: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border },
  contactRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  heartButtonActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  topBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: spacing.md,
    paddingBottom: 10,
  },
  topBarBg: { backgroundColor: colors.secondaryDark },
  topBarTitle: { flex: 1, color: '#fff', fontFamily: fonts.titleBold, fontSize: 16, textAlign: 'center' },
  roundButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,12,40,0.35)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.25)',
  },
  closedBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 10,
    borderRadius: radius.sm,
    backgroundColor: '#FEF2F2',
  },
  closedBannerText: { flex: 1, color: '#B91C1C', fontFamily: fonts.bodyMedium, fontSize: 12 },
  quote: { flexDirection: 'row', gap: 10, paddingHorizontal: 4 },
  quoteIcon: { marginTop: 1 },
  descriptionText: { flex: 1, color: colors.textMuted, fontFamily: fonts.bodyMedium, fontSize: 12, lineHeight: 17 },
  contactAddress: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12 },
  contactPin: { width: 34, height: 34, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  contactValue: { color: colors.text, fontFamily: fonts.bodyBold, fontSize: 13 },
  contactLinkRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 },
  contactLink: { color: colors.primary, fontFamily: fonts.bodyBold, fontSize: 11 },
  callWrap: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center' },
  callHalo: { position: 'absolute', width: 38, height: 38, borderRadius: 19, backgroundColor: colors.primary },
  callButton: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  menuBlock: {
    marginTop: spacing.lg,
  },
  groupChipsRow: {
    paddingHorizontal: spacing.md,
    gap: spacing.sm,
  },
  groupChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.surface,
    borderRadius: radius.full,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderWidth: 1.5,
    borderColor: colors.border,
    ...shadows.sm,
  },
  groupChipActive: {
    backgroundColor: colors.secondary,
    borderColor: colors.secondary,
  },
  groupChipIcon: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  groupChipIconActive: {
    backgroundColor: 'rgba(255,255,255,0.2)',
  },
  groupChipLabel: {
    color: colors.secondary,
    fontFamily: fonts.titleSemiBold,
    fontSize: 14,
  },
  groupChipLabelActive: {
    color: '#fff',
  },
  groupChipCount: {
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 5,
  },
  groupChipCountActive: {
    backgroundColor: 'rgba(255,255,255,0.2)',
  },
  groupChipCountText: {
    color: colors.textMuted,
    fontFamily: fonts.bodyBold,
    fontSize: 11,
  },
  groupChipCountTextActive: {
    color: '#fff',
  },
  groupItems: {
    paddingHorizontal: spacing.md,
    marginTop: spacing.lg,
  },
  groupTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.md,
  },
  groupTitleIcon: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 8,
  },
  groupTitle: {
    fontSize: 16,
    fontFamily: fonts.titleBold,
    fontWeight: '700',
    color: colors.secondary,
    flex: 1,
  },
  groupCount: {
    fontSize: 11,
    fontFamily: fonts.bodyMedium,
    color: colors.textMuted,
  },
  emptyMenu: {
    paddingVertical: spacing.xxl,
    alignItems: 'center',
  },
  emptyMenuText: {
    color: colors.textMuted,
    fontFamily: fonts.bodyMedium,
    fontSize: 14,
  },
  section: {
    marginTop: spacing.lg,
    paddingHorizontal: spacing.md,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.md,
    gap: 12,
  },
  sectionTitle: {
    fontSize: 15,
    fontFamily: fonts.titleBold,
    fontWeight: '700',
    color: colors.secondary,
  },
  sectionLine: {
    flex: 1,
    height: 1.5,
    backgroundColor: colors.border,
    borderRadius: 1,
  },

  // Menu card
  menuCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    padding: spacing.md,
    marginBottom: spacing.sm,
    gap: spacing.md,
    ...shadows.sm,
  },
  menuCardMain: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  menuCardImage: {
    width: 80,
    height: 80,
    borderRadius: radius.sm,
    backgroundColor: colors.border,
  } as any,
  menuCardImagePlaceholder: {
    backgroundColor: colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuCardBody: {
    flex: 1,
  },
  menuCardName: {
    fontSize: 14,
    fontFamily: fonts.titleSemiBold,
    fontWeight: '600',
    color: colors.text,
  },
  menuCardDesc: {
    fontSize: 11,
    fontFamily: fonts.bodyMedium,
    color: colors.textMuted,
    lineHeight: 16,
    marginTop: 3,
  },
  menuCardPrice: {
    fontSize: 15,
    fontFamily: fonts.titleBold,
    fontWeight: '700',
    color: colors.primary,
    marginTop: 6,
  },
  addBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadows.glow(colors.primary),
  },

  // Cart bar
  cartBarWrapper: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: TAB_BAR_OFFSET,
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.xl,
    zIndex: 99,
  },
  cartBar: {
    borderRadius: radius.lg,
    paddingVertical: 16,
    paddingHorizontal: spacing.lg,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    ...shadows.glow(colors.primary),
  },
  cartBarLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  cartIconWrap: {
    position: 'relative',
  },
  cartCountBadge: {
    position: 'absolute',
    top: -7,
    right: -9,
    backgroundColor: '#fff',
    borderRadius: 9,
    width: 18,
    height: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cartCountText: {
    color: colors.primary,
    fontSize: 10,
    fontFamily: fonts.bodyBold,
    fontWeight: '800',
  },
  cartBarLabel: {
    color: '#fff',
    fontSize: 15,
    fontFamily: fonts.titleBold,
    fontWeight: '700',
  },
  cartBarRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  cartBarPrice: {
    color: '#fff',
    fontSize: 15,
    fontFamily: fonts.titleBold,
    fontWeight: '700',
  },
});
