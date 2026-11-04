# Configuration stores — App Store + Play Store (EAS Submit)

Automatisation des envois via **EAS Submit** : un build production, puis
`eas submit` (ou build+submit en une commande). Aucun upload manuel une fois
les credentials en place.

Identifiants app :

| | |
| --- | --- |
| Bundle iOS | `com.helloim.biso-livraison` |
| Package Android | `com.helloim.bisolivraison` |
| Projet EAS | `@helloim/biso-livraison` |

---

## A. Google Play (tests internes)

### 1. Créer l’app dans Play Console (une fois)

1. [Play Console](https://play.google.com/console) → **Créer une application**
2. Nom : **Biso Livraison**
3. Langue par défaut : Français
4. Type : Application / Gratuit
5. Accepter les déclarations

> ⚠️ Google exige **au moins un AAB uploadé manuellement** (ou via EAS) avant
> que les soumissions automatiques fonctionnent sur la piste interne. Notre AAB
> production est déjà prêt :
> https://expo.dev/artifacts/eas/9OGxfe3cyyivQVpE7wcB-aaLlsgCjyjF5FnBTPwT-0M.aab

### 2. Compte de service Google (pour EAS)

Suivre : https://github.com/expo/fyi/blob/main/creating-google-service-account.md

Résumé :

1. [Google Cloud Console](https://console.cloud.google.com/) → créer / choisir un projet
2. **IAM → Comptes de service** → Créer (`eas-play-submit`)
3. **Clés → Ajouter → JSON** → télécharger le `.json` (ne jamais le committer)
4. Activer l’API **Google Play Android Developer**
5. Play Console → **Utilisateurs et autorisations** → Inviter l’email du compte de service
6. Permissions app (minimum) :
   - Voir les informations sur l'application
   - Versions : publier vers les pistes de test + gérer les pistes
   - Présence sur le Store : gérer

### 3. Brancher la clé sur EAS

```bash
cd delivery-app
npx eas-cli credentials --platform android
```

Choisir le profil `production` → **Google Service Account** → upload du JSON.

Ou via le dashboard :  
https://expo.dev/accounts/helloim/projects/biso-livraison/credentials

### 4. Premier envoi

```bash
# Soumettre le dernier AAB production
npx eas-cli submit --platform android --profile production --latest

# Ou build + submit d’un coup
npx eas-cli build --platform android --profile production --auto-submit
```

Piste configurée dans `eas.json` : **internal** + `releaseStatus: draft`
(pas d’envoi en revue auto — tu publies la release dans Play Console quand tu veux).

---

## B. App Store / TestFlight

### 1. Créer l’app dans App Store Connect (une fois)

1. [App Store Connect](https://appstoreconnect.apple.com/) → **Mes apps** → **+**
2. Bundle ID : `com.helloim.biso-livraison` (doit exister dans
   [Certificates, Identifiers & Profiles](https://developer.apple.com/account/resources/identifiers/list)
   — EAS peut le créer au premier build iOS)
3. Nom : **Biso Livraison**
4. Langue principale : Français
5. SKU : `biso-livraison-001` (interne, libre)

Noter l’**Apple ID numérique** de l’app (page App Information → Apple ID,
ex. `6754123456`) — optionnel dans `eas.json` sous `ascAppId`.

### 2. Clé API App Store Connect (pour EAS, non-interactif)

1. App Store Connect → **Utilisateurs et accès** → **Intégrations** → **Clés API Team**
2. Générer une clé avec rôle **App Manager** (ou Admin)
3. Télécharger le `.p8` **une seule fois**
4. Noter : **Key ID** + **Issuer ID**

Puis brancher sur EAS :

```bash
cd delivery-app
npx eas-cli credentials --platform ios
```

Profil `production` → **App Store Connect: Manage your API Key** →
**Set up your project to use an API Key for EAS Submit** → upload du `.p8`.

> Alternative : laisser EAS te demander Apple ID + mot de passe d’app au premier
> `eas submit` (moins pratique pour l’automatisation).

### 3. Build iOS + envoi TestFlight

```bash
# Premier build (interactif : login Apple pour certificats)
npx eas-cli build --platform ios --profile production

# Puis submit
npx eas-cli submit --platform ios --profile production --latest

# Ou les deux d’un coup (après config API Key)
npx eas-cli build --platform ios --profile production --auto-submit
```

Dans App Store Connect → TestFlight → ajouter des **testeurs internes**
(même équipe Apple, dispo en quelques minutes après traitement).

---

## C. Commandes du quotidien (une fois configuré)

```bash
# Android → piste interne Play
npm run build:aab && npm run submit:android

# iOS → TestFlight
npm run build:ios && npm run submit:ios

# Les deux plateformes, build + submit auto
npx eas-cli build --platform all --profile production --auto-submit
```

`eas.json` lit les credentials **stockés sur les serveurs EAS** : pas besoin
de remettre les fichiers `.p8` / JSON à chaque fois.

---

## Checklist

| Étape | Statut |
| --- | --- |
| Compte Apple Developer (99 $/an) | à confirmer |
| App créée dans App Store Connect | ☐ |
| Clé API ASC (.p8) uploadée sur EAS | ☐ |
| Premier build iOS production | ☐ |
| Submit iOS → TestFlight | ☐ |
| Compte Google Play Console (25 $) | à confirmer |
| App créée dans Play Console | ☐ |
| Compte de service + JSON uploadé sur EAS | ☐ |
| AAB production (versionCode 2) | ✅ prêt |
| Submit Android → piste internal | ☐ |

---

## Sécurité

- `*.p8`, `*.jks`, `*.p12` déjà dans `.gitignore`
- Ne jamais committer le JSON du compte de service Google
- Les secrets vivent sur EAS Credentials, pas dans le repo
