/**
 * Reads configuration from the environment once, so every module sees the
 * same values and missing production settings fail at startup.
 */
export interface AppConfig {
  isProduction: boolean;
  port: number;
  databaseUrl: string;
  /** Origin of the web app, trusted for cookie-authenticated writes. */
  webOrigin: string;
  /** Secret used to hash OTP codes before they are stored. */
  otpSecret: string;
  /** Development only: return the OTP in the API response so it can be typed in without email. */
  otpDevEcho: boolean;
  /** Emails of the platform team (A6): they can open the admin area. */
  adminEmails: string[];
  /** Google sign-in; null (button hidden) until GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET are set. */
  google: { clientId: string; clientSecret: string } | null;
  /** Razorpay keys; null keeps payments off and publishing free (local development, tests). */
  razorpay: { keyId: string; keySecret: string; webhookSecret: string | null } | null;
  /** Where photos are stored: S3-compatible storage such as Cloudflare R2, a local folder, or memory (tests). */
  storage: S3Storage | { driver: 'local'; root: string } | { driver: 'memory' };
  /**
   * Sign-in by an emailed 6-digit code. Off in production, where people sign in with Google only;
   * on while developing and testing, so the app works without Google keys. EMAIL_SIGN_IN overrides.
   */
  emailSignIn: boolean;
  /** Sends the sign-in codes. Null (development only) prints them to the log instead. */
  mail: { resendApiKey: string; from: string } | null;
  /** How many reverse proxies sit in front of the API, so the visitor's real IP is read from X-Forwarded-For. */
  trustProxy: number;
}

export interface S3Storage {
  driver: 's3';
  bucket: string;
  /** e.g. https://<account>.r2.cloudflarestorage.com for Cloudflare R2. Empty for AWS S3. */
  endpoint: string | null;
  /** 'auto' for R2. */
  region: string;
  accessKeyId: string;
  secretAccessKey: string;
}

const DEV_OTP_SECRET = 'dev-only-otp-secret-change-me-in-production';

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const isProduction = env.NODE_ENV === 'production';
  const emailSignIn = env.EMAIL_SIGN_IN ? env.EMAIL_SIGN_IN === 'true' : !isProduction;
  const otpSecret = env.OTP_SECRET ?? (isProduction ? '' : DEV_OTP_SECRET);
  if (emailSignIn && otpSecret.length < 32) {
    throw new Error('OTP_SECRET must be set to at least 32 characters when email sign-in is on');
  }
  const databaseUrl = env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error('DATABASE_URL must be set (see apps/api/.env.example)');
  }
  const storage = loadStorage(env, isProduction);
  const mail = env.RESEND_API_KEY ? { resendApiKey: env.RESEND_API_KEY, from: env.MAIL_FROM || 'Hello Kalyani <onboarding@resend.dev>' } : null;
  if (isProduction && emailSignIn && !mail) {
    throw new Error('RESEND_API_KEY must be set when email sign-in is on in production: without it nobody receives a sign-in code');
  }
  if (isProduction && emailSignIn && mail && !env.MAIL_FROM) {
    throw new Error('MAIL_FROM must be set in production, e.g. "Hello Kalyani <login@yourdomain.com>", on a domain verified at Resend');
  }
  const google =
    env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET ? { clientId: env.GOOGLE_CLIENT_ID, clientSecret: env.GOOGLE_CLIENT_SECRET } : null;
  return {
    isProduction,
    emailSignIn,
    port: Number(env.PORT ?? 3000),
    databaseUrl,
    webOrigin: env.WEB_ORIGIN ?? 'http://localhost:5173',
    otpSecret,
    otpDevEcho: !isProduction && env.OTP_DEV_ECHO === 'true',
    adminEmails: (env.ADMIN_EMAILS ?? '')
      .split(',')
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean),
    google,
    razorpay:
      env.RAZORPAY_KEY_ID && env.RAZORPAY_KEY_SECRET
        ? { keyId: env.RAZORPAY_KEY_ID, keySecret: env.RAZORPAY_KEY_SECRET, webhookSecret: env.RAZORPAY_WEBHOOK_SECRET || null }
        : null,
    storage,
    mail,
    trustProxy: parseTrustProxy(env.TRUST_PROXY, isProduction),
  };
}

function loadStorage(env: NodeJS.ProcessEnv, isProduction: boolean): AppConfig['storage'] {
  const driver = env.STORAGE_DRIVER || (isProduction ? '' : 'local');
  if (driver === 'memory') return { driver: 'memory' };
  if (driver === 'local') return { driver: 'local', root: env.UPLOAD_DIR ?? './.data/uploads' };
  if (driver === 's3') {
    const { S3_BUCKET: bucket, S3_ACCESS_KEY_ID: accessKeyId, S3_SECRET_ACCESS_KEY: secretAccessKey } = env;
    if (!bucket || !accessKeyId || !secretAccessKey) {
      throw new Error('STORAGE_DRIVER=s3 needs S3_BUCKET, S3_ACCESS_KEY_ID and S3_SECRET_ACCESS_KEY (and S3_ENDPOINT for Cloudflare R2)');
    }
    return { driver: 's3', bucket, endpoint: env.S3_ENDPOINT || null, region: env.S3_REGION || 'auto', accessKeyId, secretAccessKey };
  }
  throw new Error('STORAGE_DRIVER must be s3 (photos in Cloudflare R2 or S3), local (a folder that survives restarts) or memory (tests)');
}

/** TRUST_PROXY: the number of proxies in front of the API. Production defaults to 2 (the web app's proxy, then the host's). */
function parseTrustProxy(value: string | undefined, isProduction: boolean): number {
  if (value === undefined || value === '') return isProduction ? 2 : 0;
  const hops = Number(value);
  if (!Number.isInteger(hops) || hops < 0 || hops > 5) throw new Error('TRUST_PROXY must be a whole number from 0 to 5');
  return hops;
}

export const APP_CONFIG = Symbol('APP_CONFIG');
