/**
 * Complète app.json avec les clés Google Maps, lues dans l'environnement du build
 * (variables EAS) pour ne pas les écrire dans le dépôt.
 * Sans clé iOS, l'iPhone garde Apple Plans.
 */
module.exports = ({ config }) => {
  const androidKey = process.env.GOOGLE_MAPS_ANDROID_API_KEY;
  const iosKey = process.env.GOOGLE_MAPS_IOS_API_KEY;

  return {
    ...config,
    plugins: (config.plugins ?? []).map((plugin) => {
      if (!Array.isArray(plugin) || plugin[0] !== 'react-native-maps') return plugin;
      return [
        plugin[0],
        {
          ...plugin[1],
          ...(androidKey ? { androidGoogleMapsApiKey: androidKey } : {}),
          ...(iosKey ? { iosGoogleMapsApiKey: iosKey } : {}),
        },
      ];
    }),
    extra: { ...config.extra, googleMapsOnIos: !!iosKey },
  };
};
