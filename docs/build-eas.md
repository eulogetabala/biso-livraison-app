# Builds EAS — App client (Biso Livraison)

Automatisation des builds Android/iOS via **Expo Application Services (EAS)**.

## Prérequis (une seule fois)

1. **Compte Expo** (gratuit) : https://expo.dev/signup
2. Connexion sur la machine — **une seule fois, depuis n'importe quel dossier**
   (la session est globale, stockée dans `~/.expo`) :
   ```bash
   npx eas-cli login
   ```
3. **Lier l'app à un projet EAS** — à lancer **dans le dossier de cette app**.
   ⚠️ L'app client et l'app livreur vivent dans deux dépôts séparés : il faut
   donc **deux projets EAS distincts**, et `init` doit être exécuté une fois
   dans **chaque** app :
   ```bash
   cd delivery-app
   npx eas-cli init
   cd ../delivery-driver
   npx eas-cli init
   ```
   Cette commande inscrit un `extra.eas.projectId` dans le `app.json` du dossier
   courant. Si elle n'est pas lancée dans une app, celle-ci n'aura pas de
   `projectId` et **le build échouera**.
4. **Clé Google Maps Android** — ⚠️ **obligatoire avant le premier build**.
   `app.json` contient un placeholder `REMPLACER_PAR_CLE_GOOGLE_MAPS_ANDROID`.
   Sans une vraie clé, le build réussit mais **la carte s'affiche vide** dans l'app.
   Voir la section « Clé Google Maps » plus bas.

## Profils disponibles

| Profil | Sortie | Usage |
| --- | --- | --- |
| `preview` | APK | Distribution interne aux testeurs (lien de téléchargement) |
| `production` | AAB | Play Store |

Le profil `production` utilise `autoIncrement: true` avec `appVersionSource: "remote"` :
**EAS gère lui-même `versionCode` (Android) et `buildNumber` (iOS)** côté serveur.
Il ne faut plus les modifier à la main dans `app.json`.

## Commandes

```bash
# APK de test à envoyer aux testeurs
npm run build:apk

# App Bundle pour le Play Store
npm run build:aab

# iOS (nécessite un compte Apple Developer à 99 $/an)
npm run build:ios

# Envoi sur le Play Store (après configuration du compte de service)
npm run submit:android
```

Équivalents directs (depuis le dossier de l'app) :

```bash
npx eas-cli build --platform android --profile preview
npx eas-cli build --platform android --profile production
```

Suivre / inspecter un build :

```bash
npx eas-cli build:list
npx eas-cli build:view
```

## Première mise en production — ordre recommandé

1. `npm run build:apk` → télécharger l'APK, le tester sur un vrai appareil.
2. Faire tester par les utilisateurs pilotes via le lien de distribution interne.
3. Une fois validé : `npm run build:aab` puis publier sur le Play Store
   (test interne d'abord).

## Clé Google Maps Android

L'app utilise `react-native-maps`, qui exige une clé API Google côté Android.
Sur iOS l'app utilise Apple Maps : **aucune clé n'est requise**.

1. Console Google Cloud → activer **Maps SDK for Android**.
2. Créer une clé API, puis la **restreindre** :
   - Restriction d'application : **Applications Android**
   - Nom de package : `com.helloim.bisolivraison`
   - Empreinte SHA-1 : celle du keystore EAS
3. Renseigner la clé dans `app.json` :

```json
[
  "react-native-maps",
  { "androidGoogleMapsApiKey": "LA_CLE_ICI" }
]
```

Pour récupérer l'empreinte SHA-1 du keystore géré par EAS :

```bash
npx eas-cli credentials --platform android
```

> La clé Maps est **publique** (elle est embarquée dans l'APK). Le secret réside
> dans les restrictions par package + SHA-1, pas dans la valeur elle-même.

## Variables d'environnement

`EXPO_PUBLIC_API_URL` est déclarée dans `eas.json` pour les deux profils.

⚠️ Les fichiers `.env` locaux sont dans `.gitignore` et ne sont **pas** envoyés
à EAS. Le code retombe alors sur `EXPO_PUBLIC_API_URL`, puis sur
`https://biso-api.onrender.com` en dernier recours. Pour toute autre cible
(staging, etc.), il faut déclarer la variable dans `eas.json`.

## Sauvegarde du keystore — À FAIRE

Au premier build Android, EAS génère un **keystore** qui signe l'app de façon
permanente. **S'il est perdu, il devient impossible de publier une mise à jour
de l'app** sur le Play Store (les utilisateurs doivent désinstaller/réinstaller).

Sauvegarder les identifiants après le premier build :

```bash
npx eas-cli credentials --platform android
```

Conserver les fichiers `.jks` + mots de passe dans un coffre sécurisé.

## EAS Update (OTA) — non activé

Les correctifs JS en OTA (sans repasser par le store) ne sont **pas** activés.
Pour les activer plus tard :

```bash
npx expo install expo-updates
npx eas-cli update --channel preview --message "Correctif"
```

Les profils `preview` et `production` déclarent déjà leur `channel` : la
configuration est prête, il ne manque que le paquet `expo-updates`.

⚠️ Une mise à jour OTA ne peut pas modifier le code natif. Tout changement de
dépendance native (ex. `expo-location`, `react-native-maps`) exige un nouveau build.
