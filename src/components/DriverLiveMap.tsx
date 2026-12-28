import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import MapView, { Marker, Polyline } from 'react-native-maps';
import { Ionicons } from '@expo/vector-icons';
import { MAP_PROVIDER } from '../lib/map-provider';
import { useSmoothPosition } from '../lib/use-smooth-position';
import { colors, radius, spacing, fonts, shadows } from '../theme';

export type LiveMapPoint = {
  latitude: number;
  longitude: number;
};

type Props = {
  /** Restaurant ou lieu de ramassage, si son point GPS est connu. */
  origin: LiveMapPoint | null;
  originIcon?: 'storefront' | 'cube';
  /** Point GPS choisi par le client, s'il est connu. */
  destination: LiveMapPoint | null;
  driverName?: string | null;
  /** Dernière position GPS reçue du livreur. */
  driverPosition?: LiveMapPoint | null;
  /** Ancienneté de cette position, en secondes. */
  positionAgeSeconds?: number;
  statusLabel?: string;
  /** Itinéraire routier calculé par le serveur. */
  route?: LiveMapPoint[] | null;
  /** Temps et distance, ex. « ~8 min · 2,3 km ». */
  etaLabel?: string | null;
  mapHeight?: number;
  onExpand?: () => void;
};

/** Au-delà, la position n'est plus présentée comme du direct. */
const LIVE_MAX_AGE_SECONDS = 120;

function formatAge(seconds: number): string {
  const minutes = Math.max(1, Math.round(seconds / 60));
  return minutes < 60 ? `il y a ${minutes} min` : `il y a ${Math.round(minutes / 60)} h`;
}

/**
 * Carte de suivi. N'affiche que des points GPS réels : un point inconnu est
 * absent de la carte, et une position ancienne est annoncée comme telle.
 */
export default function DriverLiveMap({
  origin,
  originIcon = 'storefront',
  destination,
  driverName,
  driverPosition,
  positionAgeSeconds = 0,
  statusLabel = 'En livraison',
  route,
  etaLabel,
  mapHeight = 220,
  onExpand,
}: Props) {
  const mapRef = useRef<MapView>(null);
  const [loaded, setLoaded] = useState(false);
  const [movedByUser, setMovedByUser] = useState(false);

  const shownPosition = useSmoothPosition(driverPosition);

  const isLive = driverPosition != null && positionAgeSeconds <= LIVE_MAX_AGE_SECONDS;
  const points = [origin, destination, driverPosition].filter((p): p is LiveMapPoint => p != null);
  const pointsKey = points.map((p) => `${p.latitude.toFixed(5)},${p.longitude.toFixed(5)}`).join('|');

  const fit = useCallback(
    (animated: boolean) => {
      const map = mapRef.current;
      if (!map || points.length === 0) return;
      if (points.length === 1) {
        map.animateToRegion(
          { ...points[0], latitudeDelta: 0.012, longitudeDelta: 0.012 },
          animated ? 600 : 1,
        );
        return;
      }
      map.fitToCoordinates(points, {
        edgePadding: { top: 56, right: 48, bottom: 96, left: 48 },
        animated,
      });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [pointsKey],
  );

  // Recadre quand un point bouge, sauf si l'utilisateur explore la carte.
  useEffect(() => {
    if (loaded && !movedByUser) fit(true);
  }, [loaded, movedByUser, fit]);

  if (points.length === 0) return null;

  return (
    <View style={styles.wrap}>
      <MapView
        ref={mapRef}
        provider={MAP_PROVIDER}
        style={[styles.map, { height: mapHeight }]}
        initialRegion={{ ...(driverPosition ?? points[0]), latitudeDelta: 0.03, longitudeDelta: 0.03 }}
        onMapReady={() => setLoaded(true)}
        onPanDrag={() => setMovedByUser(true)}
        pitchEnabled={false}
        rotateEnabled={false}
        toolbarEnabled={false}
      >
        {route && route.length > 1 ? (
          <Polyline
            coordinates={route}
            strokeColor={colors.primary}
            strokeWidth={5}
            lineCap="round"
            lineJoin="round"
          />
        ) : null}

        {origin ? (
          <Marker coordinate={origin} anchor={{ x: 0.5, y: 0.5 }}>
            <View style={[styles.marker, styles.markerOrigin]}>
              <Ionicons name={originIcon} size={14} color="#fff" />
            </View>
          </Marker>
        ) : null}

        {destination ? (
          <Marker coordinate={destination} anchor={{ x: 0.5, y: 0.5 }}>
            <View style={[styles.marker, styles.markerDestination]}>
              <Ionicons name="home" size={14} color="#fff" />
            </View>
          </Marker>
        ) : null}

        {shownPosition ? (
          <Marker key={isLive ? 'live' : 'stale'} coordinate={shownPosition} anchor={{ x: 0.5, y: 0.5 }}>
            <View style={styles.driverPulse}>
              <View style={[styles.marker, isLive ? styles.markerDriver : styles.markerStale]}>
                <Ionicons name="bicycle" size={16} color="#fff" />
              </View>
            </View>
          </Marker>
        ) : null}
      </MapView>

      {isLive ? (
        <View style={styles.liveBadge}>
          <View style={styles.liveDot} />
          <Text style={styles.liveText}>En direct</Text>
        </View>
      ) : null}

      {movedByUser ? (
        <Pressable
          style={styles.recenterBtn}
          onPress={() => setMovedByUser(false)}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Recentrer la carte"
        >
          <Ionicons name="locate" size={18} color={colors.primary} />
        </Pressable>
      ) : null}

      <View style={styles.card}>
        <View style={styles.avatar}>
          <Ionicons name="bicycle" size={18} color={colors.secondary} />
        </View>
        <View style={styles.info}>
          <Text style={styles.driverName}>{driverName ?? 'Livreur'}</Text>
          <Text style={[styles.status, !isLive && styles.statusWaiting]}>
            {isLive
              ? statusLabel
              : driverPosition
                ? `Dernière position reçue ${formatAge(positionAgeSeconds)}`
                : 'En attente de position GPS…'}
          </Text>
        </View>
        {etaLabel && isLive ? (
          <View style={styles.eta}>
            <Ionicons name="time-outline" size={13} color={colors.primary} />
            <Text style={styles.etaText}>{etaLabel}</Text>
          </View>
        ) : null}
        {onExpand ? (
          <Pressable style={styles.expandBtn} onPress={onExpand} hitSlop={8} accessibilityRole="button" accessibilityLabel="Agrandir la carte">
            <Ionicons name="expand-outline" size={18} color={colors.primary} />
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    borderRadius: radius.md,
    overflow: 'hidden',
    ...shadows.md,
  },
  map: {
    height: 220,
    width: '100%',
  },
  marker: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2.5,
    borderColor: '#fff',
  },
  markerOrigin: { backgroundColor: colors.secondary },
  markerDestination: { backgroundColor: colors.primary },
  markerDriver: { backgroundColor: colors.secondary },
  driverPulse: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.primary + '22',
    alignItems: 'center',
    justifyContent: 'center',
  },
  markerStale: { backgroundColor: colors.textMuted },
  recenterBtn: {
    position: 'absolute',
    top: spacing.sm,
    left: spacing.sm,
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.95)',
    alignItems: 'center',
    justifyContent: 'center',
    ...shadows.sm,
  },
  liveBadge: {
    position: 'absolute',
    top: spacing.sm,
    right: spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(255,255,255,0.95)',
    borderRadius: radius.full,
    paddingHorizontal: 10,
    paddingVertical: 5,
    ...shadows.sm,
  },
  liveDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.success,
  },
  liveText: {
    fontSize: 11,
    fontFamily: fonts.bodyBold,
    color: colors.success,
  },
  card: {
    position: 'absolute',
    left: spacing.md,
    right: spacing.md,
    bottom: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: 'rgba(255,255,255,0.96)',
    borderRadius: radius.md,
    padding: spacing.sm + 2,
    ...shadows.lg,
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.secondaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  info: { flex: 1 },
  driverName: {
    fontSize: 14,
    fontFamily: fonts.titleSemiBold,
    color: colors.secondary,
  },
  status: {
    fontSize: 11,
    fontFamily: fonts.bodyMedium,
    color: colors.success,
    marginTop: 1,
  },
  statusWaiting: {
    color: colors.textMuted,
  },
  eta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.primaryLight,
    borderRadius: radius.full,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  etaText: { fontSize: 12, fontFamily: fonts.bodyBold, color: colors.primary },
  expandBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
