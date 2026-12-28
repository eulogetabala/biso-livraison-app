/** Au-delà, la position de l'utilisateur est manifestement hors zone (GPS absent ou simulateur) : on n'affiche rien. */
const MAX_DISPLAYED_DISTANCE_KM = 80;

export function formatDistanceKm(km: number | null | undefined): string | null {
  if (km == null || !Number.isFinite(km) || km > MAX_DISPLAYED_DISTANCE_KM) return null;
  if (km < 1) return `${Math.max(50, Math.round((km * 1000) / 50) * 50)} m`;
  return `${km.toFixed(1).replace('.', ',')} km`;
}

/** Un restaurant sans avis affiche « Nouveau » plutôt qu'un « 0.0 » dévalorisant. */
export function formatRating(rating: number | null | undefined): string {
  if (!rating || rating <= 0) return 'Nouveau';
  return rating.toFixed(1).replace('.', ',');
}
