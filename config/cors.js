/**
 * FRONTEND_URL may be a single origin or a comma-separated list.
 * Example (production):
 *   FRONTEND_URL=https://your-app.vercel.app,https://your-app-git-main.vercel.app
 *
 * Trailing slashes are ignored. Must match the browser Origin header exactly
 * (scheme + host + port) — otherwise Vercel → Render API/Socket calls fail.
 */
function parseOrigins(value) {
  return String(value || 'http://localhost:5173')
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean);
}

const ALLOWED_ORIGINS = parseOrigins(process.env.FRONTEND_URL);

/** Primary origin (first entry) — used for logs / single-origin fallbacks. */
const FRONTEND_URL = ALLOWED_ORIGINS[0] || 'http://localhost:5173';

function normalizeOrigin(origin) {
  if (!origin) return '';
  return String(origin).trim().replace(/\/+$/, '');
}

function isAllowedOrigin(origin) {
  const normalized = normalizeOrigin(origin);
  if (!normalized) return true;
  return ALLOWED_ORIGINS.includes(normalized);
}

const corsOptions = {
  origin(origin, callback) {
    if (isAllowedOrigin(origin)) {
      callback(null, true);
      return;
    }
    console.warn(`CORS blocked for origin: ${origin}`);
    callback(null, false);
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
};

/** Socket.io accepts string | string[] for cors.origin */
const socketCorsOrigin =
  ALLOWED_ORIGINS.length === 1 ? ALLOWED_ORIGINS[0] : ALLOWED_ORIGINS;

module.exports = {
  FRONTEND_URL,
  ALLOWED_ORIGINS,
  corsOptions,
  socketCorsOrigin,
  isAllowedOrigin,
};
