const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const helmet = require('helmet');
require('dotenv').config();

const connectDB = require('./config/db');
const { FRONTEND_URL, ALLOWED_ORIGINS, corsOptions, socketCorsOrigin } = require('./config/cors');
const apiRoutes = require('./routes');
const { isMailConfigured, isSmtpConfigured } = require('./services/mailer');
const initSocket = require('./socket');
const { startGpsSimulator } = require('./services/gpsSimulator');
const {
  startTeacherSeatReleaseScheduler,
} = require('./services/teacherSeatReleaseScheduler');

const app = express();
const server = http.createServer(app);

// One hop (Render) so rate limits key on the client IP, not the proxy.
app.set('trust proxy', 1);

// API JSON + Socket.io upgrades — CSP is for document responses; omit on the API.
app.use(
  helmet({
    contentSecurityPolicy: false,
    crossOriginEmbedderPolicy: false,
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
    hsts: process.env.NODE_ENV === 'production' ? undefined : false,
  }),
);
app.use((req, res, next) => {
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  next();
});

app.use(cors(corsOptions));
app.use(express.json());

const io = new Server(server, {
  cors: {
    origin: socketCorsOrigin,
    methods: ['GET', 'POST'],
    credentials: true,
  },
});

app.set('io', io);

app.get('/', (req, res) => {
  res.json({
    message: 'DIU Transport Tracker Backend is running!',
    health: '/api/health',
  });
});

const PORT = process.env.PORT || 5000;

async function start() {
  const { isGoogleConfigured, mountGoogleAuth } = await import('./services/googleAuth.mjs');
  mountGoogleAuth(app);
  app.use('/api', apiRoutes);

  await connectDB();

  initSocket(io);
  startGpsSimulator(io);
  await startTeacherSeatReleaseScheduler(io);

  server.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
    console.log(`Frontend CORS origins: ${ALLOWED_ORIGINS.join(', ') || FRONTEND_URL}`);
    console.log(
      isGoogleConfigured()
        ? 'Google sign-in is configured.'
        : 'Google sign-in is not configured.',
    );
    if (!isMailConfigured()) {
      console.warn(
        process.env.NODE_ENV === 'production'
          ? 'Mail is not configured. New registrations cannot receive a verification email.'
          : 'Mail is not configured. Verification codes are printed in this log.',
      );
    } else if (process.env.NODE_ENV === 'production' && isSmtpConfigured() && !(process.env.BREVO_API_KEY || '').trim()) {
      console.warn(
        'Only SMTP is configured. Render free web services block ports 465 and 587. Set BREVO_API_KEY to send verification email over HTTPS.',
      );
    }
  });
}

start().catch((error) => {
  console.error('Failed to start server:', error.message);
  process.exit(1);
});
