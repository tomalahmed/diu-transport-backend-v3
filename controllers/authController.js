const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const User = require('../models/User');
const { setSession, deleteSession, toPublicUser } = require('../middleware/auth');
const { isMailConfigured, sendVerificationCode } = require('../services/mailer');

const SESSION_TTL_MS = 24 * 60 * 60 * 1000;
const CODE_TTL_MS = 15 * 60 * 1000;
const RESEND_COOLDOWN_MS = 60 * 1000;
const MAX_VERIFICATION_ATTEMPTS = 5;
const DUMMY_PASSWORD_HASH = bcrypt.hashSync('dummy-password', 10);

const DIU_EMAIL_MESSAGE = 'Use a DIU email address ending in @diu.edu.bd';
const RESEND_GENERIC_MESSAGE = 'If this address needs verification, a new code has been sent.';
const MAIL_UNAVAILABLE_MESSAGE = 'We could not send a verification email. Please try again later.';
const MAIL_FAILED_MESSAGE = 'Could not send the verification email. Please try again.';

function isDiuEmail(email) {
  if (typeof email !== 'string') return false;
  const normalized = email.toLowerCase().trim();
  if (!normalized || /\s/.test(normalized)) return false;
  const at = normalized.indexOf('@');
  if (at <= 0) return false;
  return normalized.endsWith('@diu.edu.bd');
}

function hashVerificationCode(code) {
  const secret = process.env.SESSION_SECRET || '';
  return crypto.createHash('sha256').update(`${secret}:${code}`).digest('hex');
}

function verificationCodeMatches(storedHash, code) {
  if (!storedHash) return false;
  const actual = Buffer.from(hashVerificationCode(code));
  const expected = Buffer.from(String(storedHash));
  if (actual.length !== expected.length) return false;
  return crypto.timingSafeEqual(actual, expected);
}

function assignVerificationCode(user) {
  const code = String(crypto.randomInt(0, 1000000)).padStart(6, '0');
  user.verificationCodeHash = hashVerificationCode(code);
  user.verificationCodeExpires = new Date(Date.now() + CODE_TTL_MS);
  user.verificationAttempts = 0;
  user.verificationLastSentAt = new Date();
  return code;
}

function verificationUnavailable(res) {
  if (process.env.NODE_ENV === 'production' && !isMailConfigured()) {
    res.status(503).json({ message: MAIL_UNAVAILABLE_MESSAGE });
    return true;
  }
  return false;
}

async function createSession(user) {
  const token = crypto.randomBytes(32).toString('hex');
  const safeUser = toPublicUser(user);

  await setSession(token, {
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

    const user = await User.findOne({ email: String(email).toLowerCase().trim() });

    if (!user) {
      await bcrypt.compare(String(password), DUMMY_PASSWORD_HASH);
      return res.status(401).json({ message: 'Invalid email or password' });
    }

    const isValidPassword = await bcrypt.compare(String(password), user.passwordHash);

    if (!isValidPassword) {
      return res.status(401).json({ message: 'Invalid email or password' });
    }

    if (user.status === 'inactive') {
      return res.status(403).json({ message: 'Account is inactive' });
    }

    if (user.emailVerified === false) {
      return res.status(403).json({ message: 'Verify your email before signing in' });
    }

    const session = await createSession(user);
    res.json(session);
  } catch (error) {
    console.error('login error:', error);
    res.status(500).json({ message: 'Login failed' });
  }
}

function me(req, res) {
  res.json({ user: req.user });
}

async function logout(req, res) {
  try {
    const authHeader = req.headers.authorization;

    if (authHeader && authHeader.startsWith('Bearer ')) {
      await deleteSession(authHeader.slice(7));
    }

    res.json({ message: 'Logged out' });
  } catch (error) {
    console.error('logout error:', error);
    res.status(500).json({ message: 'Logout failed' });
  }
}

async function register(req, res) {
  try {
    const { name, email, password, studentId, phone, role } = req.body;

    if (
      typeof name !== 'string' || !name.trim()
      || typeof email !== 'string' || !email.trim()
      || typeof password !== 'string' || !password
      || typeof studentId !== 'string' || !studentId.trim()
      || typeof phone !== 'string' || !phone.trim()
      || typeof role !== 'string' || !role.trim()
    ) {
      return res.status(400).json({
        message: 'Name, email, password, ID, phone, and role are required',
      });
    }

    if (password.length < 8) {
      return res.status(400).json({ message: 'Password must be at least 8 characters' });
    }

    if (!isDiuEmail(email)) {
      return res.status(400).json({ message: DIU_EMAIL_MESSAGE });
    }

    if (role !== 'student' && role !== 'teacher') {
      return res.status(400).json({ message: 'Role must be student or teacher' });
    }

    const normalizedId = studentId.trim();
    if (!/^\d{6,20}$/.test(normalizedId)) {
      return res.status(400).json({ message: 'ID must be 6 to 20 digits' });
    }

    const normalizedPhone = phone.trim();
    if (!/^01\d{9}$/.test(normalizedPhone)) {
      return res.status(400).json({ message: 'Phone must be 11 digits starting with 01' });
    }

    if (verificationUnavailable(res)) return;

    const normalizedEmail = email.toLowerCase().trim();
    const existing = await User.findOne({ email: normalizedEmail });

    if (existing) {
      return res.status(409).json({ message: 'Email already registered' });
    }

    const duplicateId = await User.findOne({ studentId: normalizedId });
    if (duplicateId) {
      return res.status(409).json({ message: 'This ID is already registered' });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const user = new User({
      name: name.trim(),
      email: normalizedEmail,
      passwordHash,
      studentId: normalizedId,
      phone: normalizedPhone,
      role,
      status: 'active',
      emailVerified: false,
    });
    const code = assignVerificationCode(user);
    await user.save();

    try {
      await sendVerificationCode(user.email, code);
    } catch (error) {
      await User.deleteOne({ _id: user._id }).catch((cleanupError) => {
        console.error('register cleanup error:', cleanupError);
      });
      if (error.status === 503) {
        return res.status(503).json({ message: MAIL_UNAVAILABLE_MESSAGE });
      }
      console.error('register mail error:', error);
      return res.status(502).json({ message: MAIL_FAILED_MESSAGE });
    }

    res.status(201).json({
      message: 'Account created. Enter the verification code from your email.',
    });
  } catch (error) {
    if (error && error.code === 11000) {
      return res.status(409).json({ message: 'Email already registered' });
    }
    console.error('register error:', error);
    res.status(500).json({ message: 'Registration failed' });
  }
}

async function verifyEmail(req, res) {
  try {
    const { email, code } = req.body;

    if (typeof email !== 'string' || !email.trim() || typeof code !== 'string' || !code.trim()) {
      return res.status(400).json({ message: 'Email and code are required' });
    }

    const normalizedCode = code.trim();
    const user = await User.findOne({ email: email.toLowerCase().trim() });

    if (!user || user.emailVerified !== false) {
      return res.status(400).json({ message: 'Invalid verification code' });
    }

    if (!user.verificationCodeExpires || user.verificationCodeExpires.getTime() < Date.now()) {
      return res.status(400).json({ message: 'Verification code has expired' });
    }

    if ((user.verificationAttempts || 0) >= MAX_VERIFICATION_ATTEMPTS) {
      return res.status(400).json({ message: 'Too many attempts. Request a new code.' });
    }

    if (!verificationCodeMatches(user.verificationCodeHash, normalizedCode)) {
      user.verificationAttempts = (user.verificationAttempts || 0) + 1;
      await user.save();
      if (user.verificationAttempts >= MAX_VERIFICATION_ATTEMPTS) {
        return res.status(400).json({ message: 'Too many attempts. Request a new code.' });
      }
      return res.status(400).json({ message: 'Invalid verification code' });
    }

    await User.updateOne(
      { _id: user._id },
      {
        $set: { emailVerified: true, verificationAttempts: 0 },
        $unset: { verificationCodeHash: 1, verificationCodeExpires: 1 },
      },
    );
    user.emailVerified = true;

    const session = await createSession(user);
    res.json(session);
  } catch (error) {
    console.error('verifyEmail error:', error);
    res.status(500).json({ message: 'Verification failed' });
  }
}

async function resendVerification(req, res) {
  try {
    const { email } = req.body;

    if (typeof email !== 'string' || !email.trim()) {
      return res.status(400).json({ message: 'Email is required' });
    }

    if (!isDiuEmail(email)) {
      return res.status(400).json({ message: DIU_EMAIL_MESSAGE });
    }

    if (verificationUnavailable(res)) return;

    const user = await User.findOne({ email: email.toLowerCase().trim() });

    if (!user || user.emailVerified !== false) {
      return res.json({ message: RESEND_GENERIC_MESSAGE });
    }

    if (
      user.verificationLastSentAt
      && Date.now() - user.verificationLastSentAt.getTime() < RESEND_COOLDOWN_MS
    ) {
      return res.status(429).json({ message: 'Please wait before requesting another code' });
    }

    const code = assignVerificationCode(user);

    try {
      await sendVerificationCode(user.email, code);
    } catch (error) {
      if (error.status === 503) {
        return res.status(503).json({ message: MAIL_UNAVAILABLE_MESSAGE });
      }
      console.error('resend mail error:', error);
      return res.status(502).json({ message: MAIL_FAILED_MESSAGE });
    }

    await user.save();
    res.json({ message: RESEND_GENERIC_MESSAGE });
  } catch (error) {
    console.error('resendVerification error:', error);
    res.status(500).json({ message: 'Could not send a verification code' });
  }
}

async function completeProfile(req, res) {
  try {
    if (!req.user || req.user.profileComplete !== false) {
      return res.status(400).json({ message: 'Profile is already complete' });
    }

    const { studentId, phone, role } = req.body;

    if (typeof role !== 'string' || !role.trim()
      || typeof studentId !== 'string' || !studentId.trim()
      || typeof phone !== 'string' || !phone.trim()) {
      return res.status(400).json({ message: 'Role, ID, and phone are required' });
    }

    if (role !== 'student' && role !== 'teacher') {
      return res.status(400).json({ message: 'Role must be student or teacher' });
    }

    const normalizedId = studentId.trim();
    if (!/^\d{6,20}$/.test(normalizedId)) {
      return res.status(400).json({ message: 'ID must be 6 to 20 digits' });
    }

    const normalizedPhone = phone.trim();
    if (!/^01\d{9}$/.test(normalizedPhone)) {
      return res.status(400).json({ message: 'Phone must be 11 digits starting with 01' });
    }

    const duplicateId = await User.findOne({ studentId: normalizedId, _id: { $ne: req.user.id } });
    if (duplicateId) {
      return res.status(409).json({ message: 'This ID is already registered' });
    }

    const user = await User.findById(req.user.id);
    if (!user || user.profileComplete !== false) {
      return res.status(400).json({ message: 'Profile is already complete' });
    }

    user.role = role;
    user.studentId = normalizedId;
    user.phone = normalizedPhone;
    user.profileComplete = true;
    await user.save();

    res.json({ user: toPublicUser(user) });
  } catch (error) {
    console.error('completeProfile error:', error);
    res.status(500).json({ message: 'Could not save your profile' });
  }
}

module.exports = {
  login,
  me,
  logout,
  register,
  verifyEmail,
  resendVerification,
  completeProfile,
  createSession,
  isDiuEmail,
};
