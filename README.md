# SwamiSaranam app (iOS and Android)

An Expo app that shows the SwamiSaranam prototype (Swami and Guruswami roles, Deeksha, Bhakti, Community, Toolkit) as an installable phone app. Everything in it is sample data. There is no backend yet.

## Try it on your phone (about 5 minutes)

1. Install Node 20 or newer on your computer.
2. In this folder run `npm install`, then `npx expo start`.
3. Install **Expo Go** on your phone and scan the QR code that appears. The phone and computer must be on the same Wi-Fi.

On a Mac, press `i` for the iPhone simulator. With Android Studio installed, press `a` for the Android emulator.

## Make installable builds

You need a free Expo account (`npm install -g eas-cli`, then `eas login`).

- **Android test file (.apk), no Google account needed:** `eas build -p android --profile preview`. Download the file and open it on an Android phone.
- **Android Play Store file (.aab):** `eas build -p android --profile production`. Needs a Google Play developer account.
- **iPhone:** `eas build -p ios --profile production`. Needs an Apple Developer account (paid). Use `eas submit -p ios` to send it to TestFlight.

Before any store build, change the app id in `app.json` (`com.swamisaranam.app` is a placeholder) and the `APP_ORIGIN` placeholder in `App.tsx`.

## Updating the screens

The app shows the page in `src/html.ts`. To refresh it from a new prototype file: `python3 scripts/build-html.py path/to/swamisaranam.html`.

## Things to know

- The screens load web fonts and the QR library from the internet, so the first launch needs a connection.
- The "Demo scenario", "Own Deeksha" and "Content date" bar at the top is prototype tooling. Remove it before a public release.
- This is a first version that wraps the prototype. Apple's review can reject apps that are only a web page, so before an App Store release the main screens should be rebuilt as native screens. The plan for that is in the planning document.
- No religious text in the app has been reviewed. Do not publish before a reviewer approves it.


## Connect the app to the backend

The app runs on built-in sample data until you give it a server address.

```bash
cp .env.example .env     # set EXPO_PUBLIC_API_URL
npx expo start --ios     # or --android
```

- iOS simulator: `http://localhost:3000`. Android emulator: `http://10.0.2.2:3000`. Production needs `https`.
- With a server set, the app asks for a mobile number and code, then every action goes to the API. The demo scenario bar
  is hidden. The sign-in code is shown on screen only while the server is in development mode.
- The API layer is `prototype/api-layer.js`. After changing it or the prototype, run
  `python3 scripts/build-html.py prototype/swamisaranam.html` to refresh `src/html.ts`.
- Server setup, rules and endpoints are in `backend/README.md`.
- Sign-in tokens are kept in the page's local storage for now. Moving them to the device keychain
  (`expo-secure-store`) is a follow-up.
