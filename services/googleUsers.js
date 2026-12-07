const crypto = require('crypto');
const User = require('../models/User');

const CODE_TTL_MS = 2 * 60 * 1000;
const codes = new Map();

async function saveLinkedUser(user, googleId) {
  if (user.googleId && user.googleId !== googleId) {
    const error = new Error('This email is linked to a different Google account');
    error.code = 'conflict';
    throw error;
  }
  if (!user.googleId) user.googleId = googleId;
  if (user.emailVerified !== true) user.emailVerified = true;
  await user.save();
  return user;
}

/**
 * Link a verified DIU Google account to the existing user, or create one
 * with no role, ID, or phone. Does not change a password user's role.
 */
async function linkGoogleUser({ email, name, googleId }) {
  const normalized = String(email).toLowerCase().trim();
  const existing = await User.findOne({ email: normalized });
  if (existing) return saveLinkedUser(existing, googleId);

  const displayName = String(name || '').trim() || normalized.split('@')[0];
  try {
    return await User.create({
      email: normalized,
      name: displayName,
      googleId,
      emailVerified: true,
      profileComplete: false,
      status: 'active',
    });
  } catch (error) {
    if (!error || error.code !== 11000) throw error;
    const raced = await User.findOne({ email: normalized });
    if (!raced) throw error;
    return saveLinkedUser(raced, googleId);
  }
}

function issueGoogleCode(userId) {
  const code = crypto.randomBytes(32).toString('hex');
  codes.set(code, { userId: String(userId), expires: Date.now() + CODE_TTL_MS });
  return code;
}

function takeGoogleCode(code) {
  const entry = codes.get(code);
  if (!entry || entry.expires < Date.now()) {
    codes.delete(code);
    return null;
  }
  return entry;
}

module.exports = { linkGoogleUser, issueGoogleCode, takeGoogleCode };
