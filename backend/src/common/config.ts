export interface AppConfig {
  production: boolean;
  jwtSecret: string;
  otpPepper: string;
  otpDevMode: boolean;
  corsOrigins: string[];
  allowDemoDate: boolean;
  throttleLimit: number;
  minPilgrimages: number;
  /** Google Maps Platform key with the Places API (New) enabled. Without it, city search uses the built-in list. */
  googleMapsKey: string;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  // Anything other than an explicit development or test setting is treated as production. A deployment that
  // forgets NODE_ENV therefore fails closed: it needs real secrets and never returns sign-in codes.
  const dev = env.NODE_ENV === 'development' || env.NODE_ENV === 'test';
  const production = !dev;
  const jwtSecret = env.JWT_ACCESS_SECRET ?? '';
  const otpPepper = env.OTP_PEPPER ?? '';
  if (production && (jwtSecret.length < 32 || otpPepper.length < 32)) {
    throw new Error('JWT_ACCESS_SECRET and OTP_PEPPER must each be at least 32 characters. Set NODE_ENV=development only on a development machine.');
  }
  return {
    production,
    jwtSecret: jwtSecret || 'dev-only-access-secret-change-me-0123456789',
    otpPepper: otpPepper || 'dev-only-otp-pepper-change-me-0123456789',
    // Codes are returned in the response only when development is explicit and OTP_MODE=dev is set.
    otpDevMode: dev && env.OTP_MODE === 'dev',
    corsOrigins: (env.CORS_ORIGINS ?? '').split(',').map((s) => s.trim()).filter(Boolean),
    allowDemoDate: dev && env.ALLOW_DEMO_DATE === 'true',
    throttleLimit: Number(env.THROTTLE_LIMIT ?? 120),
    // The pilgrimage threshold is still a product decision, so it is configurable.
    minPilgrimages: Number(env.MIN_PILGRIMAGES ?? 18),
    googleMapsKey: env.GOOGLE_MAPS_API_KEY ?? '',
  };
}

export const APP_CONFIG = 'APP_CONFIG';
