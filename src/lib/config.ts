// The server the app talks to. Set EXPO_PUBLIC_API_URL when you start or build the app,
// for example EXPO_PUBLIC_API_URL=https://api.example.com
export const API_URL = (process.env.EXPO_PUBLIC_API_URL ?? '').replace(/\/$/, '');
