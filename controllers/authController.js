const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const User = require('../models/User');
const { sessions } = require('../middleware/auth');

const SESSION_TTL_MS = 24 * 60 * 60 * 1000;

function createSession(user) {
  const token = crypto.randomBytes(32).toString('hex');
  const safeUser = {
    id: user._id.toString(),
    email: user.email,
    name: user.name,
    role: user.role,
    studentId: user.studentId || '',
    phone: user.phone || '',
    status: user.status || 'active',
  };

  sessions.set(token, {
    user: safeUser,
    expires: Date.now() + SESSION_TTL_MS,
  });

  return { token, user: safeUser };
}

async function login(req, res) {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ message: 'Email and password are required' });
    }

    const user = await User.findOne({ email: email.toLowerCase().trim() });

    if (!user) {
      return res.status(401).json({ message: 'Invalid email or password' });
    }

    const isValidPassword = await bcrypt.compare(password, user.passwordHash);

    if (!isValidPassword) {
      return res.status(401).json({ message: 'Invalid email or password' });
    }

    if (user.status === 'inactive') {
      return res.status(403).json({ message: 'Account is inactive' });
    }

    const session = createSession(user);
    res.json(session);
  } catch (error) {
    console.error('login error:', error);
    res.status(500).json({ message: 'Login failed' });
  }
}

function me(req, res) {
  res.json({ user: req.user });
}

function logout(req, res) {
  const authHeader = req.headers.authorization;

  if (authHeader && authHeader.startsWith('Bearer ')) {
    sessions.delete(authHeader.slice(7));
  }

  res.json({ message: 'Logged out' });
}

async function register(req, res) {
  try {
    const { name, email, password, studentId, phone } = req.body;

    if (!name || !email || !password) {
      return res.status(400).json({ message: 'Name, email, and password are required' });
    }

    if (password.length < 6) {
      return res.status(400).json({ message: 'Password must be at least 6 characters' });
    }

    const normalizedEmail = email.toLowerCase().trim();
    const existing = await User.findOne({ email: normalizedEmail });

    if (existing) {
      return res.status(409).json({ message: 'Email already registered' });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const user = await User.create({
      name: name.trim(),
      email: normalizedEmail,
      passwordHash,
      studentId: studentId?.trim() || '',
      phone: phone?.trim() || '',
      role: 'student',
      status: 'active',
    });

    const session = createSession(user);
    res.status(201).json(session);
  } catch (error) {
    console.error('register error:', error);
    res.status(500).json({ message: 'Registration failed' });
  }
}

module.exports = { login, me, logout, register };
