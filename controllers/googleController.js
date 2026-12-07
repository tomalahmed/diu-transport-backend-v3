const { FRONTEND_URL } = require('../config/cors');
const User = require('../models/User');
const { createSession, isDiuEmail } = require('./authController');
const { issueGoogleCode, linkGoogleUser, takeGoogleCode } = require('../services/googleUsers');

function loginRedirect(code) {
  return `${FRONTEND_URL}/login?google=${code}`;
}

function applyCookies(res, cookies) {
  for (const cookie of cookies || []) res.append('Set-Cookie', cookie);
}

function googleModule() {
  return import('../services/googleAuth.mjs');
}

async function startGoogle(req, res) {
  try {
    const google = await googleModule();
    if (!google.isGoogleConfigured()) {
      return res.redirect(loginRedirect('unavailable'));
    }
    const started = await google.beginGoogleSignIn(req.headers);
    if (!started || !started.url) {
      return res.redirect(loginRedirect('failed'));
    }
    applyCookies(res, started.cookies);
    return res.redirect(started.url);
  } catch (error) {
    console.error('startGoogle error:', error && error.message ? error.message : error);
    return res.redirect(loginRedirect('failed'));
  }
}

async function finishGoogle(req, res) {
  let cookies = [];
  try {
    const google = await googleModule();
    const identity = await google.readGoogleIdentity(req.headers);
    cookies = await google.clearGoogleSession(req.headers);

    if (!identity || !identity.googleId) {
      applyCookies(res, cookies);
      return res.redirect(loginRedirect('failed'));
    }
    if (!identity.emailVerified) {
      applyCookies(res, cookies);
      return res.redirect(loginRedirect('unverified'));
    }
    if (!isDiuEmail(identity.email)) {
      applyCookies(res, cookies);
      return res.redirect(loginRedirect('domain'));
    }

    const user = await linkGoogleUser(identity);
    const code = issueGoogleCode(user._id);
    applyCookies(res, cookies);
    return res.redirect(`${FRONTEND_URL}/auth/google/callback?code=${code}`);
  } catch (error) {
    console.error('finishGoogle error:', error && error.message ? error.message : error);
    applyCookies(res, cookies);
    const code = error && error.code === 'conflict' ? 'conflict' : 'failed';
    return res.redirect(loginRedirect(code));
  }
}

async function exchangeGoogleCode(req, res) {
  try {
    const code = req.body && typeof req.body.code === 'string' ? req.body.code.trim() : '';
    if (!code) {
      return res.status(400).json({ message: 'Sign-in code is required' });
    }

    const entry = takeGoogleCode(code);
    if (!entry) {
      return res.status(400).json({ message: 'This sign-in link has expired. Try Google again.' });
    }

    if (!entry.pending) {
      entry.pending = (async () => {
        const user = await User.findById(entry.userId);
        if (!user || user.status === 'inactive') return null;
        return createSession(user);
      })();
    }

    const session = await entry.pending;
    if (!session) {
      return res.status(401).json({ message: 'This sign-in link has expired. Try Google again.' });
    }
    return res.json(session);
  } catch (error) {
    console.error('exchangeGoogleCode error:', error);
    return res.status(500).json({ message: 'Google sign-in failed' });
  }
}

module.exports = { startGoogle, finishGoogle, exchangeGoogleCode };
