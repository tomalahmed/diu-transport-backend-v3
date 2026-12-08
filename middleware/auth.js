const Session = require('../models/Session');
const User = require('../models/User');

/**
 * In-memory cache layered on Mongo sessions for fast lookups.
 * Mongo is source of truth so Render restarts do not wipe logins.
 */
const sessionCache = new Map();

async function getSession(token) {
  if (!token) return null;

  const cached = sessionCache.get(token);
  if (cached) {
    if (cached.expires.getTime() < Date.now()) {
      sessionCache.delete(token);
      await Session.deleteOne({ token }).catch(() => {});
      return null;
    }
    return cached;
  }

  const doc = await Session.findOne({ token }).lean();
  if (!doc) return null;

  if (new Date(doc.expires).getTime() < Date.now()) {
    await Session.deleteOne({ token }).catch(() => {});
    return null;
  }

  const session = {
    user: doc.user,
    expires: new Date(doc.expires),
  };
  sessionCache.set(token, session);
  return session;
}

async function setSession(token, payload) {
  const expires = new Date(payload.expires);
  sessionCache.set(token, { user: payload.user, expires });
  await Session.findOneAndUpdate(
    { token },
    { token, user: payload.user, expires },
    { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true },
  );
}

async function deleteSession(token) {
  if (!token) return;
  sessionCache.delete(token);
  await Session.deleteOne({ token }).catch(() => {});
}

function toPublicUser(user) {
  const publicUser = {
    id: user._id.toString(),
    email: user.email,
    name: user.name,
    role: user.role,
    studentId: user.studentId || '',
    phone: user.phone || '',
    status: user.status || 'active',
  };
  if (typeof user.profileComplete === 'boolean') {
    publicUser.profileComplete = user.profileComplete;
  }
  return publicUser;
}

/**
 * Reload the account behind a session token.
 * Missing, inactive, and explicitly unverified users lose the session.
 * A missing emailVerified field (legacy accounts) is still accepted.
 * Returns the public user, or null when the token cannot be used.
 */
async function loadSessionUser(token) {
  const session = await getSession(token);
  if (!session) return null;

  const userId = session.user && session.user.id;
  const account = userId ? await User.findById(userId) : null;

  if (!account || account.status === 'inactive' || account.emailVerified === false) {
    await deleteSession(token);
    return null;
  }

  return toPublicUser(account);
}

async function authMiddleware(req, res, next) {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ message: 'Unauthorized' });
    }

    const token = authHeader.slice(7);
    const session = await getSession(token);

    if (!session) {
      return res.status(401).json({ message: 'Session expired' });
    }

    const user = await loadSessionUser(token);

    if (!user) {
      return res.status(401).json({ message: 'Unauthorized' });
    }

    req.user = user;
    req.authToken = token;
    next();
  } catch (error) {
    console.error('authMiddleware error:', error);
    res.status(500).json({ message: 'Auth failed' });
  }
}

function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ message: 'Forbidden' });
    }
    next();
  };
}

/** @deprecated Prefer getSession/setSession/deleteSession — kept for socket migration */
const sessions = {
  get: (token) => sessionCache.get(token) || null,
  set: (token, value) => {
    const expires = value.expires instanceof Date ? value.expires : new Date(value.expires);
    sessionCache.set(token, { user: value.user, expires });
  },
  delete: (token) => {
    sessionCache.delete(token);
  },
};

module.exports = {
  authMiddleware,
  requireRole,
  getSession,
  setSession,
  deleteSession,
  toPublicUser,
  loadSessionUser,
  sessions,
};
