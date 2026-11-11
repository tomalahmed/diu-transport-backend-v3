const sessions = new Map();

function authMiddleware(req, res, next) {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ message: 'Unauthorized' });
  }

  const token = authHeader.slice(7);
  const session = sessions.get(token);

  if (!session || session.expires < Date.now()) {
    if (session) {
      sessions.delete(token);
    }
    return res.status(401).json({ message: 'Session expired' });
  }

  req.user = session.user;
  next();
}

function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ message: 'Forbidden' });
    }
    next();
  };
}

module.exports = { authMiddleware, requireRole, sessions };
