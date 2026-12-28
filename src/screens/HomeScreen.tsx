import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  AppState,
  Dimensions,
  Easing,
  FlatList,
  Image,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import * as Haptics from 'expo-haptics';
import * as Location from 'expo-location';
import { Feather, Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import {
  useActiveCuisineTypesQuery,
  useActiveHomeBannersQuery,
  useActiveMarketCategoriesQuery,
  useAvailableDriversQuery,
  useSearchMenuItemsQuery,
  useSearchRestaurantsQuery,
} from '../graphql/operations';
import type { MenuItemModel } from '../graphql/types';
import { assetUrl } from '../lib/api';
import { useCart } from '../lib/cart';
import { useAuth } from '../lib/auth';
import { useFavorites } from '../lib/favorites';
import { useNotifications } from '../lib/notifications';
import { restaurantDistanceKm } from '../lib/geo-data';
import { useUserLocation } from '../lib/user-location';
import { requestLocationPermission, promptLocationDenied } from '../lib/permissions';
import { colors, radius, spacing, fonts, shadows } from '../theme';
import { EmptyState, formatPrice, SkeletonBlock } from '../components/ui';
import { AppTextInput } from '../components/AppTextInput';
import OpenClosedBadge from '../components/OpenClosedBadge';
import ProductDetailModal from '../components/ProductDetailModal';
import RestaurantCoverImage from '../components/RestaurantCoverImage';
import { menuItemToCatalogProduct, type CatalogProduct } from '../lib/catalog';
import { countProductsByCategory, mapApiMarketCategories } from '../lib/market-categories';
import { useMarketRestaurant } from '../lib/use-market';
import { formatCuisineDisplay } from '../lib/cuisine-display';
import { formatDistanceKm, formatRating } from '../lib/format';
import FxLayer, { type FxLayerHandle } from '../components/FxLayer';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { navigateFromBanner } from '../lib/banner-navigation';
import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import type { CompositeScreenProps } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { MainTabParamList, RootStackParamList } from '../navigation/types';

type Props = CompositeScreenProps<
  BottomTabScreenProps<MainTabParamList, 'Home'>,
  NativeStackScreenProps<RootStackParamList>
>;

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');
/** Hero plein écran : la carte occupe toute la largeur du téléphone. */
const HERO_SIDE = 0;
const HERO_SNAP = SCREEN_WIDTH;
// Hauteurs partagées pour que toutes les cartes restaurant soient identiques.
const RESTAURANT_IMAGE_HEIGHT = 140;
const RESTAURANT_BODY_HEIGHT = 104;
const RESTAURANT_CARD_HEIGHT = 210;

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

type HeroSlide = {
  id: string;
  title: string;
  subtitle?: string | null;
  image: string;
  cta: string;
  linkType: string;
  linkValue?: string | null;
};

function SkeletonCard({ height = 240 }: { height?: number }) {
  return (
    <View style={[styles.card, { overflow: 'hidden' }]}>
      <SkeletonBlock width="100%" height={height} />
      <View style={{ padding: spacing.md, gap: spacing.sm }}>
        <SkeletonBlock width="60%" height={18} style={{ borderRadius: radius.xs }} />
        <SkeletonBlock width="40%" height={14} style={{ borderRadius: radius.xs }} />
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: spacing.xs }}>
          <SkeletonBlock width={100} height={14} style={{ borderRadius: radius.xs }} />
          <SkeletonBlock width={80} height={14} style={{ borderRadius: radius.xs }} />
        </View>
      </View>
    </View>
  );
}

/**
 * Zone pressable avec un léger effet ressort (feedback tactile visuel).
 */
type TappableProps = React.ComponentProps<typeof Pressable> & { scaleTo?: number };

function Tappable({ scaleTo = 0.96, style, children, onPressIn, onPressOut, ...rest }: TappableProps) {
  const scale = useRef(new Animated.Value(1)).current;

  return (
    <AnimatedPressable
      {...rest}
      style={[style as StyleProp<ViewStyle>, { transform: [{ scale }] }]}
      onPressIn={(event) => {
        Animated.spring(scale, {
          toValue: scaleTo,
          useNativeDriver: true,
          speed: 50,
          bounciness: 0,
        }).start();
        onPressIn?.(event);
      }}
      onPressOut={(event) => {
        Animated.spring(scale, {
          toValue: 1,
          useNativeDriver: true,
          speed: 22,
          bounciness: 12,
        }).start();
        onPressOut?.(event);
      }}
    >
      {children}
    </AnimatedPressable>
  );
}

/**
 * Révèle son contenu (fondu + montée) dès qu'il entre dans le viewport.
 * Peut exposer sa progression `0 → 1` pour animer ses enfants en cascade.
 */
type RevealVariant = 'up' | 'zoom' | 'left' | 'right';

type RevealProps = {
  scrollY: Animated.Value;
  delay?: number;
  distance?: number;
  variant?: RevealVariant;
  style?: StyleProp<ViewStyle>;
  children: React.ReactNode | ((progress: Animated.Value) => React.ReactNode);
};

function Reveal({ scrollY, delay = 0, distance = 34, variant = 'up', style, children }: RevealProps) {
  const fade = useRef(new Animated.Value(0)).current;
  const move = useRef(new Animated.Value(0)).current;
  const stagger = useRef(new Animated.Value(0)).current;
  const topRef = useRef<number | null>(null);
  const scrollValueRef = useRef(0);
  const startedRef = useRef(false);

  const tryStart = useCallback(() => {
    if (startedRef.current || topRef.current == null) return;
    if (scrollValueRef.current + SCREEN_HEIGHT * 0.92 < topRef.current) return;
    startedRef.current = true;
    Animated.parallel([
      Animated.timing(fade, {
        toValue: 1,
        duration: 420,
        delay,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }),
      Animated.spring(move, {
        toValue: 1,
        delay,
        friction: 11,
        tension: 95,
        useNativeDriver: true,
      }),
      Animated.timing(stagger, {
        toValue: 1,
        duration: 980,
        delay,
        easing: Easing.linear,
        useNativeDriver: true,
      }),
    ]).start();
  }, [fade, move, stagger, delay]);

  useEffect(() => {
    const id = scrollY.addListener(({ value }) => {
      scrollValueRef.current = value;
      tryStart();
    });
    return () => scrollY.removeListener(id);
  }, [scrollY, tryStart]);

  const translateY = move.interpolate({ inputRange: [0, 1], outputRange: [distance, 0] });
  const translateX = move.interpolate({
    inputRange: [0, 1],
    outputRange: [variant === 'right' ? -distance : distance, 0],
  });
  const settleScale = move.interpolate({ inputRange: [0, 1], outputRange: [0.985, 1] });
  const zoomScale = move.interpolate({ inputRange: [0, 1], outputRange: [0.9, 1] });

  const transform: any[] =
    variant === 'zoom'
      ? [{ scale: zoomScale }]
      : variant === 'up'
        ? [{ translateY }, { scale: settleScale }]
        : [{ translateX }, { scale: settleScale }];

  return (
    <Animated.View
      onLayout={(event) => {
        topRef.current = event.nativeEvent.layout.y;
        tryStart();
      }}
      style={[style, { opacity: fade, transform }]}
    >
      {typeof children === 'function' ? children(stagger) : children}
    </Animated.View>
  );
}

/**
 * Petit pop en cascade : chaque enfant démarre un peu après le précédent,
 * calé sur la progression du `Reveal` parent.
 */
function PopIn({
  progress,
  index,
  children,
}: {
  progress: Animated.Value;
  index: number;
  children: React.ReactNode;
}) {
  const start = Math.min(0.05 + index * 0.075, 0.62);
  const peak = Math.min(start + 0.24, 0.92);
  const opacity = progress.interpolate({
    inputRange: [start, peak],
    outputRange: [0, 1],
    extrapolate: 'clamp',
  });
  const translateY = progress.interpolate({
    inputRange: [start, peak],
    outputRange: [26, 0],
    extrapolate: 'clamp',
  });
  // Léger dépassement (1.05) puis retour à 1 : effet de rebond en cascade.
  const scale = progress.interpolate({
    inputRange: [start, peak, 1],
    outputRange: [0.8, 1.05, 1],
    extrapolate: 'clamp',
  });

  return <Animated.View style={{ opacity, transform: [{ translateY }, { scale }] }}>{children}</Animated.View>;
}

/** Pulsation douce en boucle (pin de localisation, badges, etc.). */
function Pulse({
  children,
  scaleTo = 1.25,
  duration = 850,
}: {
  children: React.ReactNode;
  scaleTo?: number;
  duration?: number;
}) {
  const value = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(value, {
          toValue: scaleTo,
          duration,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(value, {
          toValue: 1,
          duration,
          easing: Easing.in(Easing.quad),
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [value, scaleTo, duration]);

  return <Animated.View style={{ transform: [{ scale: value }] }}>{children}</Animated.View>;
}

/** Petit rebond quand une valeur augmente (badge panier / notifications). */
function useBadgePop(trigger: number) {
  const scale = useRef(new Animated.Value(1)).current;
  const previous = useRef(trigger);

  useEffect(() => {
    if (trigger === previous.current) return;
    previous.current = trigger;
    scale.setValue(1);
    if (trigger === 0) return;
    Animated.sequence([
      Animated.spring(scale, { toValue: 1.5, useNativeDriver: true, speed: 60, bounciness: 0 }),
      Animated.spring(scale, { toValue: 1, useNativeDriver: true, speed: 18, bounciness: 14 }),
    ]).start();
  }, [trigger, scale]);

  return scale;
}

/** Carte hero avec zoom lent (Ken Burns) pour donner de la vie au slider. */
function HeroCard({ slide, onPress }: { slide: HeroSlide; onPress: () => void }) {
  const zoom = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(zoom, {
          toValue: 1,
          duration: 9000,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(zoom, {
          toValue: 0,
          duration: 9000,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [zoom]);

  const scale = zoom.interpolate({ inputRange: [0, 1], outputRange: [1, 1.1] });

  // Entrée en cascade du contenu : badge → titre → sous-titre → bouton.
  const content = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const animation = Animated.timing(content, {
      toValue: 1,
      duration: 920,
      delay: 120,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [content]);

  const layer = (from: number, to: number) => ({
    opacity: content.interpolate({ inputRange: [from, to], outputRange: [0, 1], extrapolate: 'clamp' }),
    transform: [
      {
        translateY: content.interpolate({
          inputRange: [from, to],
          outputRange: [20, 0],
          extrapolate: 'clamp',
        }),
      },
    ],
  });

  return (
    <Tappable style={styles.heroCard} scaleTo={0.985} onPress={onPress}>
      <Animated.Image source={{ uri: slide.image }} style={[styles.heroImage, { transform: [{ scale }] }]} />
      <LinearGradient
        colors={['rgba(4,12,36,0.05)', 'rgba(6,18,52,0.45)', 'rgba(3,10,32,0.93)']}
        locations={[0, 0.45, 1]}
        style={styles.heroOverlay}
      />
      <View style={styles.heroContent}>
        <Animated.View style={[styles.heroBadge, layer(0, 0.34)]}>
          <Pulse scaleTo={1.9} duration={780}>
            <View style={styles.heroBadgeDot} />
          </Pulse>
          <Text style={styles.heroBadgeText}>À la une</Text>
        </Animated.View>
        <Animated.View style={layer(0.14, 0.56)}>
          <Text style={styles.heroTitle} numberOfLines={2}>
            {slide.title}
          </Text>
        </Animated.View>
        {slide.subtitle ? (
          <Animated.View style={layer(0.3, 0.72)}>
            <Text style={styles.heroSubtitle} numberOfLines={2}>
              {slide.subtitle}
            </Text>
          </Animated.View>
        ) : null}
        <Animated.View style={[styles.heroCta, layer(0.46, 0.9)]}>
          <Text style={styles.heroCtaText}>{slide.cta}</Text>
          <View style={styles.heroCtaArrow}>
            <Ionicons name="arrow-forward" size={13} color={colors.primary} />
          </View>
        </Animated.View>
      </View>
    </Tappable>
  );
}

export default function HomeScreen({ navigation }: Props) {
  const { user } = useAuth();
  const [query, setQuery] = useState('');
  const [cuisine, setCuisine] = useState<string | 'ALL'>('ALL');
  const [locationLabel, setLocationLabel] = useState('Localisation en cours...');
  const [refreshing, setRefreshing] = useState(false);
  const [activeCategory, setActiveCategory] = useState<string>('');
  const [selectedProduct, setSelectedProduct] = useState<CatalogProduct | null>(null);
  const [selectedMenuItem, setSelectedMenuItem] = useState<MenuItemModel | null>(null);
  const [parcelMode, setParcelMode] = useState<'local' | 'intercity' | null>(null);
  const { count, total, addItem } = useCart();
  const { isFavorite, toggleFavorite, isFavoriteRestaurant, toggleFavoriteRestaurant } = useFavorites();
  const { unreadCount } = useNotifications();
  const { coords: userCoords } = useUserLocation();
  const { marketId, deliveryFee: simpleDeliveryFee } = useMarketRestaurant();
  const heroScrollX = useRef(new Animated.Value(0)).current;
  const heroListRef = useRef<FlatList<HeroSlide> | null>(null);
  const heroIndexRef = useRef(0);
  const scrollY = useRef(new Animated.Value(0)).current;
  const cartBadgeScale = useBadgePop(count);
  const inboxBadgeScale = useBadgePop(unreadCount);

  const { data: bannersData, refetch: refetchBanners } = useActiveHomeBannersQuery();
  const { data: marketCategoriesData, refetch: refetchMarketCategories } = useActiveMarketCategoriesQuery();
  useActiveCuisineTypesQuery();

  const heroSlides = useMemo<HeroSlide[]>(() => {
    const banners = bannersData?.activeHomeBanners ?? [];
    return banners.map((banner) => ({
      id: banner.id,
      title: banner.title,
      subtitle: banner.subtitle,
      image: assetUrl(banner.imageUrl) ?? banner.imageUrl,
      cta: banner.ctaLabel ?? 'Découvrir',
      linkType: banner.linkType,
      linkValue: banner.linkValue,
    }));
  }, [bannersData]);

  const { data, loading, error, refetch } = useSearchRestaurantsQuery({
    variables: {
      page: 1,
      limit: 20,
      input: {
        query: query || undefined,
        cuisineType: cuisine === 'ALL' ? undefined : cuisine,
        onlyActive: false,
        excludeMarket: true,
        featuredOnly: false,
      },
    },
  });

  const { data: marketData, refetch: refetchMarket } = useSearchMenuItemsQuery({
    variables: {
      page: 1,
      limit: 50,
      input: { simpleProductsOnly: true },
    },
  });

  const { data: featuredMarketData, refetch: refetchFeaturedMarket } = useSearchMenuItemsQuery({
    variables: {
      page: 1,
      limit: 6,
      input: { simpleProductsOnly: true, featuredOnly: true },
    },
  });

  const { data: driversData, refetch: refetchDrivers } = useAvailableDriversQuery();

  const marketMenuItems = marketData?.searchMenuItems.items ?? [];
  const productCounts = useMemo(() => countProductsByCategory(marketMenuItems), [marketMenuItems]);
  const homeCategories = useMemo(
    () =>
      mapApiMarketCategories(marketCategoriesData?.activeMarketCategories ?? [], productCounts),
    [marketCategoriesData, productCounts],
  );
  const products = useMemo(() => marketMenuItems.map(menuItemToCatalogProduct), [marketMenuItems]);
  const featuredMenuItems = featuredMarketData?.searchMenuItems.items ?? [];
  const featuredProducts = useMemo(() => {
    const featured = featuredMenuItems.map(menuItemToCatalogProduct);
    if (featured.length >= 6) return featured.slice(0, 6);
    const featuredIds = new Set(featuredMenuItems.map((item) => item.id));
    const rest = marketMenuItems
      .filter((item) => !featuredIds.has(item.id))
      .map(menuItemToCatalogProduct);
    return [...featured, ...rest].slice(0, 6);
  }, [featuredMenuItems, marketMenuItems]);
  const driversCount = driversData?.availableDrivers?.length ?? 0;

  useEffect(() => {
    // Pas de catégorie présélectionnée : un appui ouvre directement ses produits.
  }, [homeCategories, activeCategory]);

  const fetchLocation = useCallback(async () => {
    const permission = await requestLocationPermission();
    if (permission !== 'granted') {
      setLocationLabel('Position indisponible');
      promptLocationDenied(permission, fetchLocation);
      return;
    }
    try {
      const position = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      const places = await Location.reverseGeocodeAsync(position.coords);
      const place = places[0];
      const primary = place?.district || place?.subregion || place?.city || 'Ma position';
      const city = place?.city && place.city !== primary ? `, ${place.city}` : '';
      setLocationLabel(`${primary}${city}`);
    } catch {
      setLocationLabel('Position indisponible');
    }
  }, []);

  useEffect(() => {
    fetchLocation();
  }, [fetchLocation]);

  const restaurants = data?.searchRestaurants.items ?? [];
  const isLoading = loading;
  const hasError = !!error;

  const featuredRestaurants = useMemo(() => {
    const sorted = [...restaurants].sort((a, b) => {
      if (a.isFeatured !== b.isFeatured) return a.isFeatured ? -1 : 1;
      return (a.sortOrder ?? 0) - (b.sortOrder ?? 0);
    });
    return sorted.slice(0, 6).map((restaurant) => ({
      ...restaurant,
      distanceKm: restaurantDistanceKm(userCoords, restaurant),
      estimatedDeliveryTime: restaurant.estimatedDeliveryTime,
    }));
  }, [restaurants, userCoords]);

  const featuredProductsList = featuredProducts;

  const searchFocusAnim = useRef(new Animated.Value(0)).current;
  const cartTranslateY = useRef(new Animated.Value(120)).current;
  const cartScale = useRef(new Animated.Value(0.8)).current;

  useEffect(() => {
    if (count > 0) {
      Animated.parallel([
        Animated.spring(cartTranslateY, {
          toValue: 0,
          tension: 40,
          friction: 8,
          useNativeDriver: true,
        }),
        Animated.spring(cartScale, {
          toValue: 1,
          tension: 40,
          friction: 8,
          useNativeDriver: true,
        }),
      ]).start();
    } else {
      Animated.parallel([
        Animated.timing(cartTranslateY, {
          toValue: 120,
          duration: 300,
          useNativeDriver: true,
        }),
        Animated.timing(cartScale, {
          toValue: 0.8,
          duration: 300,
          useNativeDriver: true,
        }),
      ]).start();
    }
  }, [count, cartTranslateY, cartScale]);

  const handleSearchFocus = useCallback(
    (focused: boolean) => {
      Animated.timing(searchFocusAnim, {
        toValue: focused ? 1 : 0,
        duration: 200,
        useNativeDriver: false,
      }).start();
    },
    [searchFocusAnim],
  );

  const searchBorderColor = searchFocusAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [colors.border, colors.primary],
  });

  const searchShadowOpacity = searchFocusAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0.04, 0.12],
  });

  const handleCuisineSelect = useCallback(
    (value: string) => {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      setCuisine(value);
      refetch({
        input: {
          query: query || undefined,
          cuisineType: value === 'ALL' ? undefined : value,
        },
      });
    },
    [query, refetch],
  );

  const handleRefresh = useCallback(() => {
    setRefreshing(true);
    Promise.all([
      refetch(),
      refetchMarket(),
      refetchFeaturedMarket(),
      refetchBanners(),
      refetchMarketCategories(),
      refetchDrivers(),
      fetchLocation(),
    ]).finally(() => setRefreshing(false));
  }, [refetch, refetchMarket, refetchFeaturedMarket, refetchBanners, refetchMarketCategories, refetchDrivers, fetchLocation]);

  useEffect(() => {
    if (heroSlides.length <= 1) return;
    const interval = setInterval(() => {
      heroIndexRef.current = (heroIndexRef.current + 1) % heroSlides.length;
      heroListRef.current?.scrollToOffset({
        offset: heroIndexRef.current * HERO_SNAP,
        animated: true,
      });
    }, 4200);
    return () => clearInterval(interval);
  }, [heroSlides.length]);

  const handleHeroCta = useCallback(
    (slide: HeroSlide) => {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      navigateFromBanner(navigation, slide.linkType, slide.linkValue);
    },
    [navigation],
  );

  const handleCategoryPress = useCallback((key: string) => {
    Haptics.selectionAsync();
    setActiveCategory(key);
    const selected = homeCategories.find((category) => category.key === key);
    navigation.navigate('Products', selected ? { category: selected.label } : undefined);
  }, [navigation, homeCategories]);

  const handleProductModalAdd = useCallback(
    (quantity: number) => {
      if (!selectedMenuItem || !marketId) return;
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      addItem(selectedMenuItem, marketId, 'Produits particuliers', simpleDeliveryFee, undefined, quantity);
      setSelectedProduct(null);
      setSelectedMenuItem(null);
    },
    [selectedMenuItem, marketId, simpleDeliveryFee, addItem],
  );

  const findMenuItem = useCallback(
    (productId: string) =>
      [...featuredMenuItems, ...marketMenuItems].find((item) => item.id === productId) ?? null,
    [featuredMenuItems, marketMenuItems],
  );

  const handleQuickAddProduct = useCallback(
    (productId: string) => {
      if (!marketId) return;
      const menuItem = findMenuItem(productId);
      if (!menuItem) return;
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      addItem(menuItem, marketId, 'Produits particuliers', simpleDeliveryFee, undefined, 1);
    },
    [marketId, findMenuItem, simpleDeliveryFee, addItem],
  );

  const greetingName = user?.firstName || 'Client';
  const greeting = useGreeting();
  const fxRef = useRef<FxLayerHandle>(null);
  const insets = useSafeAreaInsets();
  // Voile sous la barre d'état : apparaît dès que le contenu passe dessous.
  const statusScrimOpacity = scrollY.interpolate({ inputRange: [0, 24], outputRange: [0, 1], extrapolate: 'clamp' });

  return (
    <View style={styles.container}>
      <Animated.ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
        scrollEventThrottle={16}
        onScroll={Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], {
          useNativeDriver: false,
        })}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handleRefresh} tintColor={colors.primary} />}
      >
        <Reveal scrollY={scrollY} distance={16} style={[styles.headerWrap, { paddingTop: insets.top + 8 }]}>
          <View style={styles.headerTopRow}>
            <View style={{ flex: 1 }}>
              <View style={styles.greetingRow}>
                <Wiggle>
                  <Ionicons name={greeting.icon} size={15} color={colors.primary} />
                </Wiggle>
                <Text style={styles.greetingText}>
                  {greeting.label}, {greetingName}
                </Text>
              </View>
              <Text style={styles.greetingTitle} numberOfLines={1}>
                {greeting.question}
              </Text>
            </View>
            <View style={styles.topActions}>
              <Tappable
                style={styles.topAction}
                scaleTo={0.88}
                onPress={() => {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  navigation.navigate('Notifications');
                }}
                hitSlop={8}
              >
                <Feather name="bell" size={18} color={colors.secondary} />
                {unreadCount > 0 ? (
                  <Animated.View
                    style={[styles.topActionBadge, { transform: [{ scale: inboxBadgeScale }] }]}
                  >
                    <Text style={styles.topActionBadgeText}>{unreadCount > 99 ? '99+' : unreadCount}</Text>
                  </Animated.View>
                ) : null}
              </Tappable>
              <Tappable
                style={styles.topAction}
                scaleTo={0.88}
                onPress={() => {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  navigation.navigate('Cart');
                }}
                hitSlop={8}
              >
                <Ionicons name="cart-outline" size={18} color={colors.secondary} />
                {count > 0 ? (
                  <Animated.View
                    style={[styles.topActionBadge, { transform: [{ scale: cartBadgeScale }] }]}
                  >
                    <Text style={styles.topActionBadgeText}>{count > 99 ? '99+' : count}</Text>
                  </Animated.View>
                ) : null}
              </Tappable>
            </View>
          </View>

          <View style={styles.locationRow}>
            <View style={styles.locationInline}>
              <Pulse scaleTo={1.3} duration={900}>
                <Ionicons name="location" size={12} color={colors.primary} />
              </Pulse>
              <Text style={styles.locationChipText} numberOfLines={1}>
                {locationLabel}
              </Text>
              <Feather name="chevron-down" size={12} color={colors.textMuted} />
            </View>
          </View>

          <Animated.View
            style={[
              styles.searchContainer,
              { borderColor: searchBorderColor, shadowOpacity: searchShadowOpacity },
            ]}
          >
            <Ionicons name="search" size={19} color={colors.textMuted} />
            <AppTextInput
              style={styles.search}
              value={query}
              onFocus={() => handleSearchFocus(true)}
              onBlur={() => handleSearchFocus(false)}
              onChangeText={(t) => {
                setQuery(t);
                refetch({
                  input: { query: t || undefined, cuisineType: cuisine === 'ALL' ? undefined : cuisine },
                });
              }}
              placeholder=""
            />
            {query.length === 0 ? <RotatingHint /> : null}
            {query.length > 0 ? (
              <Tappable
                hitSlop={8}
                scaleTo={0.8}
                onPress={() => {
                  setQuery('');
                  refetch({
                    input: { cuisineType: cuisine === 'ALL' ? undefined : cuisine },
                  });
                }}
              >
                <Ionicons name="close-circle" size={18} color={colors.textMuted} />
              </Tappable>
            ) : null}
          </Animated.View>
        </Reveal>

        <Reveal scrollY={scrollY} distance={26} variant="zoom" style={styles.heroSectionOuter}>
          {heroSlides.length > 0 ? (
            <>
          <Animated.FlatList
            ref={heroListRef}
            data={heroSlides}
            keyExtractor={(item) => item.id}
            horizontal
            pagingEnabled
            snapToInterval={HERO_SNAP}
            decelerationRate="fast"
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.heroList}
            onScroll={Animated.event([{ nativeEvent: { contentOffset: { x: heroScrollX } } }], {
              useNativeDriver: false,
            })}
            onMomentumScrollEnd={(event) => {
              heroIndexRef.current = Math.round(event.nativeEvent.contentOffset.x / HERO_SNAP);
            }}
            renderItem={({ item }) => (
              <View style={styles.heroPage}>
                <HeroCard slide={item} onPress={() => handleHeroCta(item)} />
              </View>
            )}
          />

          <View style={styles.heroDots}>
            {heroSlides.map((_, index) => {
              const width = heroScrollX.interpolate({
                inputRange: [(index - 1) * HERO_SNAP, index * HERO_SNAP, (index + 1) * HERO_SNAP],
                outputRange: [6, 22, 6],
                extrapolate: 'clamp',
              });
              const opacity = heroScrollX.interpolate({
                inputRange: [(index - 1) * HERO_SNAP, index * HERO_SNAP, (index + 1) * HERO_SNAP],
                outputRange: [0.25, 1, 0.25],
                extrapolate: 'clamp',
              });
              const backgroundColor = heroScrollX.interpolate({
                inputRange: [(index - 1) * HERO_SNAP, index * HERO_SNAP, (index + 1) * HERO_SNAP],
                outputRange: ['rgba(0,39,116,0.22)', colors.primary, 'rgba(0,39,116,0.22)'],
                extrapolate: 'clamp',
              });
              return <Animated.View key={index} style={[styles.heroDot, { width, opacity, backgroundColor }]} />;
            })}
          </View>
            </>
          ) : null}
        </Reveal>

        <Reveal scrollY={scrollY} style={styles.sectionBlock}>
          {(progress) => (
            <>
              <View style={styles.sectionHeadingRow}>
                <Text style={styles.sectionTitle}>Catégories</Text>
                <Tappable scaleTo={0.9} onPress={() => navigation.navigate('Categories')}>
                  <Text style={styles.sectionHint}>Voir tout</Text>
                </Tappable>
              </View>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.categoriesRow}>
                {homeCategories.map((category, index) => {
                  const active = activeCategory === category.key;
                  return (
                    <PopIn key={category.key} progress={progress} index={index}>
                      <Tappable
                        style={styles.categoryCard}
                        scaleTo={0.9}
                        onPress={() => handleCategoryPress(category.key)}
                      >
                        <View style={[styles.categoryOrb, active && styles.categoryOrbActive]}>
                          {category.image ? (
                            <Image source={{ uri: assetUrl(category.image) }} style={styles.categoryPhoto} />
                          ) : category.lib === 'image' ? (
                            <Image source={{ uri: assetUrl(category.icon) }} style={styles.categoryIconImage} />
                          ) : category.lib === 'mci' ? (
                            <MaterialCommunityIcons
                              name={category.icon as any}
                              size={26}
                              color={active ? colors.primary : category.iconColor}
                            />
                          ) : category.lib === 'feather' ? (
                            <Feather
                              name={category.icon as any}
                              size={24}
                              color={active ? colors.primary : category.iconColor}
                            />
                          ) : (
                            <Ionicons
                              name={category.icon as any}
                              size={24}
                              color={active ? colors.primary : category.iconColor}
                            />
                          )}
                        </View>
                        <Text style={[styles.categoryText, active && styles.categoryTextActive]} numberOfLines={2}>
                          {category.label}
                        </Text>
                      </Tappable>
                    </PopIn>
                  );
                })}
              </ScrollView>
            </>
          )}
        </Reveal>

        <Reveal scrollY={scrollY} style={styles.sectionBlock}>
          {(progress) => (
            <>
          <SectionHeader title="Restaurants à découvrir" subtitle="Distance et temps estimé près de toi" action="Voir tout" onPress={() => navigation.navigate('Restaurants')} />
          {isLoading ? (
            <View style={styles.restaurantList}>
              <SkeletonCard />
            </View>
          ) : hasError ? (
            <EmptyState title="Restaurants indisponibles" subtitle="Le catalogue resto n'a pas pu être chargé." />
          ) : (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.horizontalList}>
              {featuredRestaurants.map((restaurant, index) => {
                const favorited = isFavoriteRestaurant(restaurant.id);
                return (
                <PopIn key={restaurant.id} progress={progress} index={index}>
                <Tappable
                  style={styles.restoCard}
                  scaleTo={0.97}
                  onPress={() => navigation.navigate('Restaurant', { id: restaurant.id, name: restaurant.name })}
                >
                  <View>
                    <RestaurantCoverImage
                      coverImageUrl={restaurant.coverImageUrl}
                      logoImageUrl={restaurant.imageUrl}
                      height={156}
                      nameFallback={restaurant.name}
                      hideLogo
                    />
                    <Pressable
                      style={[styles.favBtn, favorited && styles.favBtnActive]}
                      hitSlop={8}
                      onPress={(event) => {
                        Haptics.selectionAsync();
                        if (!favorited) fxRef.current?.burstHearts(event.nativeEvent.pageX, event.nativeEvent.pageY);
                        toggleFavoriteRestaurant(restaurant);
                      }}
                      accessibilityRole="button"
                      accessibilityLabel={favorited ? 'Retirer des favoris' : 'Ajouter aux favoris'}
                    >
                      <Ionicons name={favorited ? 'heart' : 'heart-outline'} size={16} color={favorited ? '#fff' : colors.secondary} />
                    </Pressable>
                    <View style={styles.restaurantStatusBadge}>
                      <OpenClosedBadge isOpen={restaurant.isActive} compact />
                    </View>
                  </View>
                  <View style={styles.restoBody}>
                    <View style={styles.restoTitleRow}>
                      <Text style={styles.restoName} numberOfLines={1}>{restaurant.name}</Text>
                      <View style={styles.restoRating}>
                        <Ionicons name="star" size={12} color="#fff" />
                        <Text style={styles.restoRatingText}>{formatRating(restaurant.rating)}</Text>
                      </View>
                    </View>
                    <Text style={styles.restoMeta} numberOfLines={1}>
                      {formatCuisineDisplay(restaurant.cuisineType)} · {restaurant.city}
                    </Text>
                    <View style={styles.restoInfoRow}>
                      <Ionicons name="time-outline" size={15} color={colors.primary} />
                      <Text style={styles.restoInfoText}>{restaurant.estimatedDeliveryTime} min</Text>
                      {formatDistanceKm(restaurant.distanceKm) ? (
                        <>
                          <Ionicons name="location-outline" size={15} color={colors.primary} style={{ marginLeft: spacing.sm }} />
                          <Text style={styles.restoInfoText}>{formatDistanceKm(restaurant.distanceKm)}</Text>
                        </>
                      ) : null}
                    </View>
                  </View>
                </Tappable>
                </PopIn>
              );
              })}
            </ScrollView>
          )}
            </>
          )}
        </Reveal>

        <Reveal scrollY={scrollY} style={styles.sectionBlock}>
          {(progress) => (
            <>
          <SectionHeader title="Produits populaires" subtitle="Boulangerie, gâteaux, douceurs et produits maison" action="Voir tout" onPress={() => navigation.navigate('Products')} />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.horizontalList}>
            {featuredProductsList.map((product, index) => {
              const favorited = isFavorite(product.id);
              return (
              <PopIn key={product.id} progress={progress} index={index}>
              <Tappable
                style={styles.productCard}
                scaleTo={0.97}
                onPress={() => {
                  setSelectedProduct(product);
                  setSelectedMenuItem(findMenuItem(product.id));
                }}
              >
                <View style={styles.productImageWrap}>
                  <Image source={{ uri: product.imageUrl }} style={styles.productImage} />
                  <Pressable
                    style={[styles.favBtn, favorited && styles.favBtnActive]}
                    hitSlop={8}
                    onPress={(event) => {
                      Haptics.selectionAsync();
                      if (!favorited) fxRef.current?.burstHearts(event.nativeEvent.pageX, event.nativeEvent.pageY);
                      toggleFavorite({
                        id: product.id,
                        name: product.name,
                        kind: 'product',
                        price: product.price,
                        imageUrl: product.imageUrl,
                        seller: product.seller,
                      });
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={favorited ? 'Retirer des favoris' : 'Ajouter aux favoris'}
                  >
                    <Ionicons
                      name={favorited ? 'heart' : 'heart-outline'}
                      size={16}
                      color={favorited ? '#fff' : colors.secondary}
                    />
                  </Pressable>
                  <Pressable
                    style={styles.addBtn}
                    hitSlop={8}
                    onPress={(event) => {
                      fxRef.current?.flyToCart(event.nativeEvent.pageX, event.nativeEvent.pageY);
                      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                      handleQuickAddProduct(product.id);
                    }}
                    accessibilityRole="button"
                    accessibilityLabel="Ajouter"
                  >
                    <Ionicons name="add" size={20} color="#fff" />
                  </Pressable>
                </View>
                <View style={styles.productBody}>
                  <Text style={styles.productName} numberOfLines={1}>{product.name}</Text>
                  <Text style={styles.productSeller}>{product.seller}</Text>
                  <View style={styles.productFooter}>
                    <Text style={styles.productPrice}>{formatPrice(product.price)}</Text>
                  </View>
                </View>
              </Tappable>
              </PopIn>
            );
            })}
          </ScrollView>
            </>
          )}
        </Reveal>

        <Reveal scrollY={scrollY} style={styles.sectionBlock}>
          <LinearGradient colors={['#081A4B', colors.secondary, '#18336E']} style={styles.parcelBanner}>
            <Text style={styles.parcelTitle}>Livrer un colis ici à Brazzaville ou vers Pointe-Noire</Text>
            <Text style={styles.parcelSubtitle}>
              Petits colis, documents, courses urgentes et expéditions interville avec suivi.
            </Text>
            <View style={styles.parcelOptions}>
              {(
                [
                  { key: 'local', icon: 'cube-outline', title: 'Dans Brazzaville', text: 'Express 30 à 90 min' },
                  { key: 'intercity', icon: 'swap-horizontal-outline', title: 'Interville', text: 'Brazzaville → Pointe-Noire' },
                ] as const
              ).map((option) => {
                const active = parcelMode === option.key;
                return (
                  <Tappable
                    key={option.key}
                    style={[styles.parcelOptionCard, active && styles.parcelOptionCardActive]}
                    scaleTo={0.96}
                    onPress={() => {
                      Haptics.selectionAsync();
                      setParcelMode(active ? null : option.key);
                    }}
                  >
                    <View style={[styles.parcelOptionIcon, active && styles.parcelOptionIconActive]}>
                      <Ionicons name={option.icon} size={17} color={active ? colors.primary : '#fff'} />
                    </View>
                    <Text style={[styles.parcelOptionTitle, active && styles.parcelOptionTitleActive]} numberOfLines={1}>
                      {option.title}
                    </Text>
                    <Text style={[styles.parcelOptionText, active && styles.parcelOptionTextActive]} numberOfLines={2}>
                      {option.text}
                    </Text>
                    {active ? (
                      <View style={styles.parcelOptionCheck}>
                        <Ionicons name="checkmark-circle" size={18} color="#fff" />
                      </View>
                    ) : null}
                  </Tappable>
                );
              })}
            </View>
            <Tappable
              style={[styles.parcelCta, !parcelMode && styles.parcelCtaDisabled]}
              scaleTo={0.96}
              disabled={!parcelMode}
              onPress={() => {
                if (!parcelMode) return;
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                navigation.navigate('Parcel', { destination: parcelMode });
              }}
            >
              <Text style={[styles.parcelCtaText, !parcelMode && styles.parcelCtaTextDisabled]}>
                Expédier maintenant
              </Text>
              <Ionicons
                name="arrow-forward"
                size={18}
                color={parcelMode ? colors.secondary : colors.textMuted}
              />
            </Tappable>
            <Text style={styles.parcelCtaHint}>
              {parcelMode === 'local'
                ? 'Course express dans Brazzaville sélectionnée'
                : parcelMode === 'intercity'
                  ? 'Expédition interville sélectionnée'
                  : 'Choisis une destination pour activer l’expédition'}
            </Text>
          </LinearGradient>
        </Reveal>

        <Reveal scrollY={scrollY} style={styles.sectionBlock}>
          <Pressable
            style={({ pressed }) => [styles.aroundToggle, pressed && { opacity: 0.85 }]}
            onPress={() => {
              Haptics.selectionAsync();
              navigation.navigate('Around');
            }}
            accessibilityRole="button"
          >
            <View style={styles.aroundIcon}>
              <Ionicons name="location" size={22} color="#fff" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.aroundTitle}>Autour de chez vous</Text>
              <Text style={styles.aroundSubtitle}>Restaurants et livreurs près de ta position</Text>
            </View>
            <Ionicons name="chevron-forward" size={22} color={colors.primary} />
          </Pressable>

        </Reveal>
      </Animated.ScrollView>

      <FxLayer ref={fxRef} />

      <Animated.View
        pointerEvents="none"
        style={[styles.statusScrim, { height: insets.top + 6, opacity: statusScrimOpacity }]}
      />

      <Animated.View
        style={[
          styles.cartBarWrapper,
          {
            transform: [{ translateY: cartTranslateY }, { scale: cartScale }],
          },
        ]}
      >
        <Tappable
          scaleTo={0.98}
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
            navigation.navigate('Checkout');
          }}
        >
          <LinearGradient colors={[colors.primary, colors.primaryDark]} style={styles.cartBar}>
            <View style={styles.cartBarInfo}>
              <View style={styles.cartIconBadge}>
                <Ionicons name="cart" size={20} color="#fff" />
                <View style={styles.badgeMini}>
                  <Text style={styles.badgeMiniText}>{count}</Text>
                </View>
              </View>
              <Text style={styles.cartBarText}>Voir le panier</Text>
            </View>
            <View style={styles.cartBarPriceWrapper}>
              <Text style={styles.cartBarPrice}>{formatPrice(total)}</Text>
              <Ionicons name="chevron-forward" size={16} color="#fff" />
            </View>
          </LinearGradient>
        </Tappable>
      </Animated.View>

      {/* Fiche produit */}
      <ProductDetailModal
        visible={selectedProduct != null}
        onClose={() => setSelectedProduct(null)}
        id={selectedProduct?.id ?? ''}
        imageUrl={selectedProduct?.imageUrl}
        name={selectedProduct?.name ?? ''}
        price={selectedProduct?.price ?? 0}
        categoryLabel={selectedProduct?.category}
        seller={selectedProduct?.seller}
        onAddToCart={(quantity) => handleProductModalAdd(quantity)}
      />
    </View>
  );
}

function SectionHeader({ title, subtitle, action, onPress }: { title: string; subtitle: string; action?: string; onPress?: () => void }) {
  return (
    <View style={styles.sectionHeadingRow}>
      <View style={{ flex: 1 }}>
        <Text style={styles.sectionTitle}>{title}</Text>
        <Text style={styles.sectionSubtitle}>{subtitle}</Text>
      </View>
      {action ? (
        <Tappable scaleTo={0.9} onPress={onPress}>
          <Text style={styles.sectionAction}>{action}</Text>
        </Tappable>
      ) : null}
    </View>
  );
}

/** Salutation recalculée chaque minute et au retour dans l'app, qui peut rester ouverte des heures. */
function useGreeting() {
  const [greeting, setGreeting] = useState(() => greetingForNow());
  useEffect(() => {
    const refresh = () => setGreeting(greetingForNow());
    const timer = setInterval(refresh, 60_000);
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') refresh();
    });
    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, []);
  return greeting;
}

/** Salutation et accroche selon le moment de la journée. */
function greetingForNow(date = new Date()): {
  label: string;
  question: string;
  icon: React.ComponentProps<typeof Ionicons>['name'];
} {
  const h = date.getHours();
  if (h >= 5 && h < 11) return { label: 'Bonjour', question: 'Un bon petit-déj’ ?', icon: 'sunny' };
  if (h >= 11 && h < 15) return { label: 'Bon appétit', question: 'On mange quoi ce midi ?', icon: 'restaurant' };
  if (h >= 15 && h < 18) return { label: 'Bon après-midi', question: 'Une petite douceur ?', icon: 'ice-cream' };
  if (h >= 18 && h < 23) return { label: 'Bonsoir', question: 'Qu’est-ce qu’on dîne ce soir ?', icon: 'moon' };
  return { label: 'Bonne nuit', question: 'Une petite faim cette nuit ?', icon: 'moon' };
}

/** Petit balancement en boucle pour l'icône de salutation. */
function Wiggle({ children }: { children: React.ReactNode }) {
  const t = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(t, { toValue: 1, duration: 500, useNativeDriver: true }),
        Animated.timing(t, { toValue: -1, duration: 500, useNativeDriver: true }),
        Animated.timing(t, { toValue: 0, duration: 400, useNativeDriver: true }),
        Animated.delay(2200),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [t]);
  const rotate = t.interpolate({ inputRange: [-1, 1], outputRange: ['-14deg', '14deg'] });
  return <Animated.View style={{ transform: [{ rotate }] }}>{children}</Animated.View>;
}

const SEARCH_HINTS = ['Poulet braisé…', 'Pizza, burger…', 'Croissants, gâteaux…', 'Jus frais, boissons…', 'Envoyer un colis…'];

/** Exemple de recherche qui change toutes les 3 s, en glissant vers le haut. */
function RotatingHint() {
  const [index, setIndex] = useState(0);
  const t = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    const id = setInterval(() => {
      Animated.timing(t, { toValue: 0, duration: 220, useNativeDriver: true }).start(() => {
        setIndex((i) => (i + 1) % SEARCH_HINTS.length);
        Animated.timing(t, { toValue: 1, duration: 260, useNativeDriver: true }).start();
      });
    }, 3000);
    return () => clearInterval(id);
  }, [t]);
  return (
    <Animated.Text
      pointerEvents="none"
      numberOfLines={1}
      style={[
        styles.rotatingHint,
        { opacity: t, transform: [{ translateY: t.interpolate({ inputRange: [0, 1], outputRange: [-8, 0] }) }] },
      ]}
    >
      Rechercher « {SEARCH_HINTS[index]} »
    </Animated.Text>
  );
}

function MetricPill({ icon, value, dark = false }: { icon: any; value: string; dark?: boolean }) {
  return (
    <View style={[styles.metricPill, dark && styles.metricPillDark]}>
      <Ionicons name={icon} size={13} color={dark ? '#FFB27A' : colors.primary} />
      <Text style={[styles.metricPillText, dark && { color: '#fff' }]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.page },
  scrollContent: { paddingBottom: 140 },
  headerWrap: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.sm,
  },
  headerTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  heroSectionOuter: {
    marginTop: spacing.md,
  },
  topActions: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  topAction: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  topActionBadge: {
    position: 'absolute',
    top: -4,
    right: -4,
    backgroundColor: colors.primary,
    borderRadius: 9,
    minWidth: 18,
    height: 18,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
    borderWidth: 2,
    borderColor: colors.surface,
  },
  topActionBadgeText: { color: '#fff', fontSize: 9, fontFamily: fonts.bodyBold },
  welcomeText: {
    flex: 1,
    fontSize: 15,
    lineHeight: 20,
    color: colors.textMuted,
    fontFamily: fonts.bodyMedium,
  },
  welcomeName: { color: colors.text, fontFamily: fonts.titleSemiBold },
  locationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: 5,
  },
  locationInline: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  locationChipText: {
    color: colors.textMuted,
    fontFamily: fonts.bodyMedium,
    fontSize: 12,
    flexShrink: 1,
  },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    height: 54,
    marginTop: spacing.md,
    ...shadows.sm,
  },
  search: {
    flex: 1,
    height: '100%',
    color: colors.text,
    fontFamily: fonts.bodyMedium,
    fontSize: 14,
    paddingHorizontal: 10,
  },
  heroList: { paddingHorizontal: HERO_SIDE, paddingTop: 0 },
  heroPage: { width: SCREEN_WIDTH, paddingHorizontal: spacing.lg },
  heroCard: {
    height: 210,
    borderRadius: radius.lg,
    overflow: 'hidden',
    backgroundColor: colors.secondary,
    ...shadows.lg,
  },
  heroImage: { width: '100%', height: '100%' },
  heroOverlay: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 },
  heroContent: {
    position: 'absolute',
    left: spacing.lg,
    right: spacing.lg,
    bottom: spacing.md,
    gap: 7,
  },
  heroBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 5,
    backgroundColor: 'rgba(255,255,255,0.16)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.24)',
    borderRadius: radius.full,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  heroBadgeDot: { width: 4, height: 4, borderRadius: 2, backgroundColor: colors.primary },
  heroBadgeText: {
    color: '#fff',
    fontFamily: fonts.bodyBold,
    fontSize: 9,
    letterSpacing: 0.8,
    textTransform: 'uppercase',
  },
  statusScrim: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    backgroundColor: 'rgba(255,255,255,0.97)',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(14,23,38,0.06)',
  },
  heroTitle: { color: '#fff', fontFamily: fonts.titleBold, fontSize: 18, lineHeight: 23 },
  heroSubtitle: {
    color: 'rgba(255,255,255,0.82)',
    fontFamily: fonts.bodyMedium,
    fontSize: 12,
    lineHeight: 17,
  },
  heroCta: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 8,
    backgroundColor: colors.primary,
    borderRadius: radius.full,
    paddingLeft: 14,
    paddingRight: 5,
    paddingVertical: 5,
    marginTop: 2,
    ...shadows.glow(colors.primary),
  },
  heroCtaText: { color: '#fff', fontFamily: fonts.bodyBold, fontSize: 12 },
  heroCtaArrow: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroDots: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    marginTop: spacing.md,
  },
  heroDot: { height: 6, borderRadius: 999 },
  sectionBlock: { marginTop: spacing.xxl + 4 },
  sectionHeadingRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    marginBottom: spacing.lg,
    gap: spacing.md,
  },
  sectionTitle: { color: colors.secondary, fontFamily: fonts.titleBold, fontSize: 18 },
  sectionSubtitle: { color: colors.textMuted, fontFamily: fonts.bodyMedium, fontSize: 12, marginTop: 4, lineHeight: 17 },
  sectionHint: { color: colors.primary, fontFamily: fonts.bodyBold, fontSize: 12, marginTop: 6 },
  sectionAction: { color: colors.primary, fontFamily: fonts.bodyBold, fontSize: 12, marginTop: 6 },
  categoriesRow: { paddingHorizontal: spacing.lg, gap: spacing.md, paddingBottom: 2 },
  categoryCard: {
    width: 72,
    alignItems: 'center',
    gap: 8,
  },
  categoryOrb: {
    width: 68,
    height: 68,
    borderRadius: 34,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    backgroundColor: '#fff',
    borderWidth: 2.5,
    borderColor: colors.primary,
    padding: 3,
  },
  categoryOrbActive: {
    borderColor: colors.primary,
    borderWidth: 2,
  },
  categoryIconImage: {
    width: 64,
    height: 64,
    resizeMode: 'cover',
  },
  categoryText: {
    color: colors.secondary,
    fontFamily: fonts.bodyMedium,
    fontSize: 11,
    textAlign: 'center',
    lineHeight: 14,
  },
  categoryTextActive: { color: colors.primary, fontFamily: fonts.bodyBold },
  horizontalList: { paddingHorizontal: spacing.lg, gap: spacing.md },
  restaurantList: { paddingHorizontal: spacing.lg },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    overflow: 'hidden',
    ...shadows.md,
  },
  restaurantCard: {
    width: 250,
    height: RESTAURANT_CARD_HEIGHT,
    borderRadius: radius.lg,
    overflow: 'hidden',
    backgroundColor: colors.surface,
    ...shadows.sm,
  },
  restaurantImage: { width: '100%', height: RESTAURANT_IMAGE_HEIGHT, backgroundColor: colors.border },
  restaurantImageOverlay: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    height: RESTAURANT_IMAGE_HEIGHT,
  },
  favBtn: {
    position: 'absolute',
    top: spacing.sm,
    right: spacing.sm,
    zIndex: 3,
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(255,255,255,0.94)',
    alignItems: 'center',
    justifyContent: 'center',
    ...shadows.sm,
  },
  favBtnActive: {
    backgroundColor: colors.primary,
  },
  restaurantStatusBadge: { position: 'absolute', top: spacing.sm, left: spacing.sm, zIndex: 2 },
  restaurantBody: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 14,
    paddingBottom: 14,
    gap: 6,
  },
  restaurantNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  restaurantName: {
    flex: 1,
    color: '#fff',
    fontFamily: fonts.titleBold,
    fontSize: 18,
    lineHeight: 23,
  },
  restaurantRatingInline: { flexDirection: 'row', alignItems: 'center', gap: 3, flexShrink: 0 },
  restaurantRatingInlineText: { color: colors.secondary, fontFamily: fonts.bodyBold, fontSize: 12, lineHeight: 16 },
  restaurantMeta: {
    color: 'rgba(255,255,255,0.8)',
    fontFamily: fonts.bodyMedium,
    fontSize: 12,
    lineHeight: 16,
  },
  metricsRow: { flexDirection: 'row', gap: 8, flexWrap: 'nowrap' },
  metricPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: colors.primaryLight,
    borderRadius: radius.full,
    paddingHorizontal: 10,
    height: 30,
    flexShrink: 0,
  },
  metricPillDark: {
    backgroundColor: 'rgba(255,255,255,0.16)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.25)',
    height: 26,
  },
  greetingRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  greetingText: { color: colors.textMuted, fontFamily: fonts.bodyMedium, fontSize: 13 },
  greetingTitle: { color: colors.secondary, fontFamily: fonts.titleBold, fontSize: 22, lineHeight: 28, marginTop: 2 },
  categoryPhoto: { width: '100%', height: '100%', borderRadius: 30 },
  rotatingHint: { position: 'absolute', left: 46, right: 40, color: 'rgba(98,117,143,0.6)', fontFamily: fonts.bodyMedium, fontSize: 14 },
  metricPillText: {
    color: colors.primary,
    fontFamily: fonts.bodyBold,
    fontSize: 12,
    lineHeight: 16,
  },
  productCard: {
    width: 164,
    borderRadius: radius.lg,
    overflow: 'hidden',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadows.sm,
  },
  productImageWrap: {
    width: '100%',
    height: 120,
    position: 'relative',
    backgroundColor: colors.border,
  },
  productImage: { width: '100%', height: '100%' },
  addBtn: {
    position: 'absolute',
    right: spacing.sm,
    bottom: spacing.sm,
    zIndex: 3,
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadows.sm,
  },
  productBody: { padding: spacing.md },
  productName: { color: colors.secondary, fontFamily: fonts.titleSemiBold, fontSize: 14 },
  productSeller: { color: colors.textMuted, fontFamily: fonts.bodyMedium, fontSize: 11, marginTop: 4 },
  restoCard: {
    width: 290,
    borderRadius: radius.lg,
    overflow: 'hidden',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  restoBody: { padding: spacing.md },
  restoTitleRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  restoName: { flex: 1, color: colors.secondary, fontFamily: fonts.titleBold, fontSize: 17, lineHeight: 22 },
  restoMeta: { color: colors.textMuted, fontFamily: fonts.bodyMedium, fontSize: 12, marginTop: 4 },
  restoInfoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: spacing.sm,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  restoInfoText: { color: colors.text, fontFamily: fonts.bodyBold, fontSize: 12 },
  productFooter: { flexDirection: 'row', alignItems: 'center', marginTop: spacing.sm },
  productPrice: { color: colors.primary, fontFamily: fonts.titleBold, fontSize: 13 },
  parcelBanner: {
    marginHorizontal: spacing.lg,
    borderRadius: radius.xl,
    padding: spacing.lg,
    ...shadows.lg,
  },
  parcelTitle: { color: '#fff', fontFamily: fonts.titleBold, fontSize: 18, marginTop: spacing.md, lineHeight: 24 },
  parcelSubtitle: { color: 'rgba(255,255,255,0.76)', fontFamily: fonts.bodyMedium, fontSize: 13, lineHeight: 19, marginTop: spacing.sm },
  parcelOptions: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.lg },
  parcelOptionCard: {
    flex: 1,
    backgroundColor: 'rgba(255,255,255,0.92)',
    borderRadius: radius.md,
    padding: spacing.md,
    gap: 6,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  parcelOptionCardActive: {
    backgroundColor: colors.primary,
    borderColor: 'rgba(255,255,255,0.55)',
    ...shadows.glow,
  },
  parcelOptionIcon: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.secondary,
  },
  parcelOptionIconActive: { backgroundColor: '#fff' },
  parcelOptionTitle: { color: colors.secondary, fontFamily: fonts.titleSemiBold, fontSize: 14 },
  parcelOptionTitleActive: { color: '#fff' },
  parcelOptionText: { color: colors.textMuted, fontFamily: fonts.bodyMedium, fontSize: 12, lineHeight: 17 },
  parcelOptionTextActive: { color: 'rgba(255,255,255,0.9)' },
  parcelOptionCheck: { position: 'absolute', top: 10, right: 10 },
  parcelCta: {
    marginTop: spacing.lg,
    backgroundColor: '#fff',
    borderRadius: radius.full,
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  parcelCtaDisabled: { backgroundColor: 'rgba(255,255,255,0.28)' },
  parcelCtaText: { color: colors.secondary, fontFamily: fonts.bodyBold, fontSize: 14 },
  parcelCtaTextDisabled: { color: 'rgba(14,23,38,0.55)' },
  parcelCtaHint: {
    marginTop: spacing.sm,
    color: 'rgba(255,255,255,0.7)',
    fontFamily: fonts.bodyMedium,
    fontSize: 11,
    lineHeight: 15,
  },
  driverCard: {
    width: 230,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    padding: spacing.md,
    ...shadows.md,
  },
  driverTopRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  driverAvatar: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: colors.secondary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  driverAvatarText: { color: '#fff', fontFamily: fonts.titleBold, fontSize: 16 },
  driverStatus: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#ECFDF5',
    borderRadius: radius.full,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  driverStatusDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.success },
  driverStatusText: { color: colors.success, fontFamily: fonts.bodyBold, fontSize: 11 },
  driverName: { color: colors.secondary, fontFamily: fonts.titleBold, fontSize: 16, marginTop: spacing.md },
  driverZone: { color: colors.textMuted, fontFamily: fonts.bodyMedium, fontSize: 12, marginTop: 4 },
  driverMetaRow: { flexDirection: 'row', gap: 8, marginTop: spacing.md, flexWrap: 'wrap' },
  driverBottomRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: spacing.md },
  driverRatingRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  driverRatingText: { color: colors.secondary, fontFamily: fonts.bodyBold, fontSize: 12 },
  driverHint: { color: colors.primary, fontFamily: fonts.bodyBold, fontSize: 12 },
  restoRating: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    height: 26,
    paddingHorizontal: 9,
    borderRadius: radius.full,
    backgroundColor: colors.primary,
  },
  restoRatingText: { color: '#fff', fontFamily: fonts.bodyBold, fontSize: 12 },
  aroundToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginHorizontal: spacing.lg,
    padding: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    ...shadows.sm,
  },
  aroundIcon: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primary },
  aroundTitle: { color: colors.secondary, fontFamily: fonts.titleBold, fontSize: 16 },
  aroundSubtitle: { color: colors.textMuted, fontFamily: fonts.bodyMedium, fontSize: 12, marginTop: 3 },
  nearbyStack: { paddingHorizontal: spacing.lg, gap: spacing.sm },
  nearbyCard: {
    flexDirection: 'row',
    alignItems: 'stretch',
    minHeight: 92 + spacing.sm * 2,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.sm,
    gap: spacing.sm,
    ...shadows.sm,
  },
  nearbyImage: { width: 92, height: 92, borderRadius: radius.md, backgroundColor: colors.border },
  nearbyBody: { flex: 1, justifyContent: 'space-between' },
  nearbyTopRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  nearbyName: {
    flex: 1,
    color: colors.secondary,
    fontFamily: fonts.titleSemiBold,
    fontSize: 14,
    lineHeight: 19,
  },
  nearbyDistanceBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.primaryLight,
    borderRadius: radius.full,
    paddingHorizontal: 8,
    paddingVertical: 5,
    flexShrink: 0,
  },
  nearbyDistanceText: { color: colors.primary, fontFamily: fonts.bodyBold, fontSize: 11, lineHeight: 15 },
  nearbyMeta: {
    color: colors.textMuted,
    fontFamily: fonts.bodyMedium,
    fontSize: 12,
    lineHeight: 16,
    marginTop: 3,
  },
  nearbyBottomRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: spacing.sm },
  nearbyHint: {
    flex: 1,
    color: colors.primary,
    fontFamily: fonts.bodyBold,
    fontSize: 12,
    lineHeight: 16,
    marginTop: 6,
  },
  nearbyMapButton: {
    marginTop: spacing.sm,
    backgroundColor: colors.secondary,
    borderRadius: radius.full,
    paddingVertical: 14,
    paddingHorizontal: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  nearbyMapButtonText: { color: '#fff', fontFamily: fonts.bodyBold, fontSize: 14 },
  cartBarWrapper: {
    position: 'absolute',
    left: spacing.lg,
    right: spacing.lg,
    bottom: spacing.lg,
  },
  cartBar: {
    borderRadius: radius.xl,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    ...shadows.glow(colors.primary),
  },
  cartBarInfo: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  cartIconBadge: { position: 'relative' },
  badgeMini: {
    position: 'absolute',
    top: -6,
    right: -8,
    backgroundColor: '#ffffff',
    borderRadius: 8,
    width: 16,
    height: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeMiniText: { color: colors.primary, fontSize: 10, fontFamily: fonts.bodyBold },
  cartBarText: { color: '#fff', fontSize: 15, fontFamily: fonts.titleBold },
  cartBarPriceWrapper: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  cartBarPrice: { color: '#fff', fontSize: 15, fontFamily: fonts.titleBold },
});
