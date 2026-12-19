# SwamiSaranam app (iOS and Android)

An Expo app for Ayyappa devotees. Sign-in, Home, Pooja and Deeksha are native screens. Community, Toolkit and
Profile still run the earlier prototype page inside the app, until they are rebuilt natively.

The app needs the backend in `backend/`. Setup, rules and endpoints are in `backend/README.md`.

## Run it

```bash
cp .env.example .env     # set EXPO_PUBLIC_API_URL, for example http://localhost:3000
npm install
npx expo start --ios     # or --android, or scan the QR code with Expo Go
```

- iOS simulator: `http://localhost:3000`. Android emulator: `http://10.0.2.2:3000`. A real phone needs your
  computer's address on the same Wi-Fi. Production needs `https`.
- The sign-in code is shown on screen only while the server runs with `NODE_ENV=development` and `OTP_MODE=dev`.
- Without `EXPO_PUBLIC_API_URL` the app shows a "Server not set" screen.

## How it is built

- **Routing:** Expo Router, files in `src/app`. `_layout.tsx` shows sign-in or the tabs depending on the session.
- **Sign-in:** `src/lib/auth.tsx`. The access and refresh tokens are kept in the device keychain or keystore
  (`expo-secure-store`). The refresh token rotates, so `src/lib/api.ts` runs one refresh at a time.
- **Native screens:** `src/app/sign-in.tsx`, `src/app/(tabs)/index.tsx` (Home), `pooja.tsx`, `deeksha.tsx`.
- **Prototype screens:** `src/components/ProtoWebView.tsx` shows `src/html.ts` for Community, Toolkit, Profile and
  the pooja steps. The native app owns the session. The page gets a short-lived access token only, and asks the app
  for a new one through a message when it expires. It never sees the refresh token.
- **Refreshing the prototype page:** after changing `prototype/swamisaranam.html` or `prototype/api-layer.js` run
  `python3 scripts/build-html.py prototype/swamisaranam.html`.

## Make installable builds

You need a free Expo account (`npm install -g eas-cli`, then `eas login`).

- **Android test file (.apk), no Google account needed:** `eas build -p android --profile preview`.
- **Android Play Store file (.aab):** `eas build -p android --profile production`. Needs a Google Play developer account.
- **iPhone:** `eas build -p ios --profile production`. Needs an Apple Developer account (paid). Then `eas submit -p ios`.

The app id in `app.json` is `com.swamisaranam.app`. Change it before the first store build if you want another one.
Set `EXPO_PUBLIC_API_URL` to your real `https` server in the EAS build profile.

## Known gaps

- Community, Toolkit and Profile are still the prototype page. Apple can reject apps that look like a web page,
  so rebuild them natively before an App Store release.
- The pooja steps text is in the prototype page and is sample text. Native pooja steps need reviewed content in
  the database first.
- Niyamalu names are kept on the phone for each Deeksha. Only the done and total counts go to the server.
- Audio for content items is not played yet.
- The prototype page loads web fonts and the QR library from the internet.
- No religious text in the app has been reviewed. Do not publish before a reviewer approves it.
- Nothing here has been run on a phone or simulator. It was typechecked, bundled for iOS and Android, and its
  sign-in and WebView logic were tested against the real backend.
