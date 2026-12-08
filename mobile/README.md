# CarVypaar mobile app (iOS + Android)

One React Native codebase built with [Expo](https://expo.dev) (SDK 58, Expo Router, TypeScript). It talks to the
same FastAPI backend as the website and signs people in with the same Clerk instance.

What's in it:

| Tab / screen | What it does |
| --- | --- |
| Home | Live auctions, newest cars, site stats |
| Buy | Search, sort and filter listings, with infinite scroll; car detail with photos, specs, AI estimate, save, make an offer |
| Auctions | Live / upcoming / ended; the auction screen has live bidding over the WebSocket (REST fallback), a countdown and bid history |
| Price | The AI price check (`POST /api/predict-price`) |
| Garage | Sign in or out, my bids, saved cars, my listings |

Selling a car and admin still happen on the website (the Garage tab links there).

## Run it

```bash
cd mobile
npm install
cp .env.example .env        # defaults point at the live API and the site's Clerk key
npx expo start
```

Then:

- **Android**: press `a` to open an Android emulator (Android Studio), or scan the QR code with the **Expo Go** app on a phone.
- **iOS**: on Windows there's no iOS simulator. Install **Expo Go** from the App Store on an iPhone and scan the QR code
  with the Camera app. The phone and PC must be on the same network (or run `npx expo start --tunnel`). On a Mac, press `i`.

Checks:

```bash
npx tsc --noEmit     # typecheck
npx expo-doctor      # dependency / config check
```

### Configuration (`.env`)

| Variable | Default | |
| --- | --- | --- |
| `EXPO_PUBLIC_API_URL` | `https://carvypaar-api.onrender.com` | The API. For a local backend use your PC's LAN IP, e.g. `http://192.168.1.20:8000` (not `localhost`, which is the phone itself). |
| `EXPO_PUBLIC_WS_URL` | derived from the API URL | WebSocket base, if different. |
| `EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY` | the site's key | Without it the app runs signed-out only. |
| `EXPO_PUBLIC_WEB_URL` | `https://carvypaar.vercel.app` | "Sell a car" link, and the `Origin` the app's WebSockets present (it must be in the API's `CORS_ORIGINS`). |

`EXPO_PUBLIC_*` values are compiled into the app, so never put secrets there.

## How sign-in works

1. Clerk signs the person in (hosted sign-in page in a browser sheet, which works in Expo Go).
2. The app trades the Clerk session token for a CarVypaar session: `POST /api/auth/clerk`, as the website does.
3. The access token stays in memory. The **refresh token is stored in the device keychain / keystore**
   (`expo-secure-store`) and sent in the request body to `POST /api/auth/refresh` and `/api/auth/logout`, since apps
   have no httpOnly cookies. The API already accepts it there; no backend change was needed.

### Clerk dashboard setup (one-time)

The site currently uses a Clerk **development** instance (`pk_test_…`). For native apps:

1. Clerk Dashboard → **Native applications** → enable **Native API**.
2. Register the apps: iOS (App ID prefix / Team ID + bundle ID `com.carvypaar.app`) and Android (package
   `com.carvypaar.app` + the SHA-256 signing fingerprint that EAS prints with `npx eas-cli credentials`).
3. Allowlist the redirect `carvypaar://` (the app's scheme) if Clerk asks for redirect URLs.
4. Before store release, switch the site and the app to a **production** Clerk instance (`pk_live_…`).

## The sleeping server

The API runs on Render's free plan and sleeps when idle; waking takes up to about a minute, during which it answers
502/503/504 or drops connections. The app retries those with backoff for up to 90 seconds and shows a yellow
"Waking up the server…" banner meanwhile (`src/lib/api.ts`). Bids and other writes are only retried on 502/503, when
the gateway answered and the request never reached the app, so a bid is never placed twice.

## Live auctions and the WebSocket Origin

React Native's WebSocket sends an `Origin` header equal to the socket's own host
(`https://carvypaar-api.onrender.com`), and the API's cross-site-hijacking check rejects that with HTTP 403. The app
therefore presents the website's origin (`EXPO_PUBLIC_WEB_URL`), which is in `CORS_ORIGINS`
(`src/hooks/useSocket.ts`). If the socket can't connect, bids still go through over REST.

## Status of the first version

Verified: `npx tsc --noEmit` and `npx expo-doctor` (20/20) pass, iOS and Android bundles export, `npx expo start`
serves the app, and the live API accepts the app's WebSocket origin.

Not yet verified on a device: this PC has no Android emulator and iOS needs Expo Go on an iPhone. Also open:

- Signing in against the live API: `POST /api/auth/clerk` currently answers 502 for real Clerk tokens (being
  diagnosed separately). The app retries for 90 s and then shows the error with a "Try again" button.
- Bidding end-to-end: the live database has no auctions yet, so a seller has to create one on the website first.
- The Clerk dashboard steps above (Native API) are needed before hosted sign-in works in the app.

## Build store binaries with EAS

EAS builds in the cloud, so iOS builds work from Windows (you need an Apple Developer account, $99/yr, and a Google
Play developer account, $25 once).

```bash
npm install -g eas-cli      # or prefix each command with npx eas-cli@latest
eas login
eas init                    # links the project to your Expo account (writes the project ID into app.json)

# Installable test builds (APK for Android, ad-hoc for registered iPhones)
eas build --profile preview --platform android
eas build --profile preview --platform ios

# Store builds (.aab for Play, .ipa for the App Store)
eas build --profile production --platform all

# Upload to the stores
eas submit --platform android
eas submit --platform ios
```

Set the `EXPO_PUBLIC_*` variables for cloud builds with `eas env:create` (or the Expo dashboard), since `.env`
is not uploaded.

## Layout

```
src/app/            screens (Expo Router: every file is a route)
  (tabs)/           Home, Buy, Auctions, Price, Garage
  cars/[id].tsx     car detail
  auctions/[id].tsx live auction + bidding
  sign-in.tsx       Clerk sign-in
src/context/        AuthContext (Clerk -> CarVypaar session)
src/hooks/          useSocket, useLiveAuction, useCountdown, useAsync
src/lib/            api client, endpoints, types (mirrors frontend/src/lib), formatting, theme
```
