# Swamy Connect app (iOS and Android)

An Expo app for Ayyappa devotees. Every screen is native React Native: sign-in, Home, Pooja, Deeksha, Community,
Profile, the Guruswami Toolkit and the admin portal.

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
- **Tabs:** `src/app/(tabs)/`: Home (`index.tsx`), Pooja, Community (the admin portal for administrators),
  Toolkit (Guruswamis only) and Profile.
- **Other screens:** one file each in `src/app/`. Deeksha: `journey`, `start-deeksha`, `active-deeksha`,
  `deeksha-history`. Guruswami links: `join-guru`, `my-guru`, `apply-guru`. Toolkit: `guru-*`. Admin: `admin-*`.
  Events for admins and Guruswamis: `manage-events`.
- **Text:** English and Telugu labels in `src/lib/i18n.ts`, `i18n-profile.ts` and `i18n-guru.ts`. The pooja steps
  are in `src/lib/pooja-data.ts`.
- **Errors:** the server marks messages written for people with `friendly: true`. The app shows only those, and a
  general message for anything else.

## Make installable builds

You need a free Expo account (`npm install -g eas-cli`, then `eas login`).

- **Android test file (.apk), no Google account needed:** `eas build -p android --profile preview`.
- **Android Play Store file (.aab):** `eas build -p android --profile production`. Needs a Google Play developer account.
- **iPhone:** `eas build -p ios --profile production`. Needs an Apple Developer account (paid). Then `eas submit -p ios`.

The app id in `app.json` is `com.swamyconnect.app`. Change it before the first store build if you want another one.
Set `EXPO_PUBLIC_API_URL` to your real `https` server in the EAS build profile.

## Known gaps

- The pooja steps in `src/lib/pooja-data.ts` are sample text and need review.
- There is no screen yet for administrators to edit the festival calendar. The server has the endpoints
  (`/admin/festivals`).
- Guruswami codes have no QR code, and there are no one-time invitation links.
- Audio for content items is not played yet.
- No religious text in the app has been reviewed. Do not publish before a reviewer approves it.
- Tested on the iOS simulator in Expo Go. Not yet tested on Android or on a real phone.
