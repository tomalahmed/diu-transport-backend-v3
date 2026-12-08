import { betterAuth } from 'better-auth';
import { fromNodeHeaders, toNodeHandler } from 'better-auth/node';
import { ALLOWED_ORIGINS, FRONTEND_URL } from '../config/cors.js';

const BASE_PATH = '/api/auth/oauth';
let auth;

export function isGoogleConfigured() {
  return Boolean(
    process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_ID.trim()
    && process.env.GOOGLE_CLIENT_SECRET && process.env.GOOGLE_CLIENT_SECRET.trim()
    && process.env.BETTER_AUTH_SECRET && process.env.BETTER_AUTH_SECRET.trim()
    && process.env.BETTER_AUTH_URL && process.env.BETTER_AUTH_URL.trim(),
  );
}

function apiOrigin() {
  return process.env.BETTER_AUTH_URL.trim().replace(/\/+$/, '');
}

function getAuth() {
  if (!isGoogleConfigured()) return null;
  if (auth) return auth;
  auth = betterAuth({
    appName: 'DIU Transport Tracker',
    baseURL: apiOrigin(),
    basePath: BASE_PATH,
    secret: process.env.BETTER_AUTH_SECRET,
    // No database: Better Auth keeps the Google handshake in memory.
    // Users, bookings, and sockets stay on the existing Mongo models.
    emailAndPassword: { enabled: false },
    trustedOrigins: [apiOrigin(), ...ALLOWED_ORIGINS],
    advanced: {
      ipAddress: {
        ipAddressHeaders: ['cf-connecting-ip', 'true-client-ip', 'x-forwarded-for'],
        trustedProxies: ['127.0.0.1', '::1', '10.0.0.0/8', '172.16.0.0/12', '192.168.0.0/16'],
      },
    },
    socialProviders: {
      google: {
        clientId: process.env.GOOGLE_CLIENT_ID.trim(),
        clientSecret: process.env.GOOGLE_CLIENT_SECRET.trim(),
      },
    },
    onAPIError: {
      errorURL: `${FRONTEND_URL}/login?google=failed`,
    },
  });
  return auth;
}

export function mountGoogleAuth(app) {
  const instance = getAuth();
  if (!instance) return;
  app.all('/api/auth/oauth/{*path}', toNodeHandler(instance));
}

function cookiesFrom(response) {
  if (response.headers && typeof response.headers.getSetCookie === 'function') {
    return response.headers.getSetCookie();
  }
  return [];
}

export async function beginGoogleSignIn(nodeHeaders) {
  const instance = getAuth();
  if (!instance) return null;
  const response = await instance.api.signInSocial({
    body: {
      provider: 'google',
      callbackURL: `${apiOrigin()}/api/auth/google/finish`,
      disableRedirect: true,
      additionalParams: { hd: 'diu.edu.bd' },
    },
    headers: fromNodeHeaders(nodeHeaders),
    asResponse: true,
  });
  const body = await response.json();
  return {
    url: body && body.url,
    cookies: cookiesFrom(response),
  };
}

export async function readGoogleIdentity(nodeHeaders) {
  const instance = getAuth();
  if (!instance) return null;
  const headers = fromNodeHeaders(nodeHeaders);
  const session = await instance.api.getSession({ headers });
  if (!session || !session.user || !session.user.email) return null;
  const accounts = await instance.api.listUserAccounts({ headers });
  const google = Array.isArray(accounts)
    ? accounts.find((account) => account.providerId === 'google')
    : null;
  return {
    email: session.user.email,
    emailVerified: session.user.emailVerified === true,
    name: session.user.name || '',
    googleId: google && google.accountId ? String(google.accountId) : '',
  };
}

export async function clearGoogleSession(nodeHeaders) {
  const instance = getAuth();
  if (!instance) return [];
  try {
    const response = await instance.api.signOut({
      headers: fromNodeHeaders(nodeHeaders),
      asResponse: true,
    });
    return cookiesFrom(response);
  } catch {
    return [];
  }
}
