const express = require('express');
const rateLimit = require('express-rate-limit');
const { login, me, logout, register, verifyEmail, resendVerification, completeProfile } = require('../controllers/authController');
const { startGoogle, finishGoogle, exchangeGoogleCode } = require('../controllers/googleController');
const { authMiddleware } = require('../middleware/auth');

const router = express.Router();

/** Production stays strict; SQA E2E sets SQA_RELAX_RATE_LIMIT=1 for multi-browser runs. */
function authLimiter(limit) {
  const relaxed = process.env.SQA_RELAX_RATE_LIMIT === '1';
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: relaxed ? Math.max(limit, 1000) : limit,
    standardHeaders: true,
    legacyHeaders: false,
    message: { message: 'Too many attempts. Please try again later.' },
  });
}

router.post('/login', authLimiter(20), login);
router.post('/register', authLimiter(10), register);
router.post('/verify-email', authLimiter(20), verifyEmail);
router.post('/resend-verification', authLimiter(5), resendVerification);
router.get('/google', startGoogle);
router.get('/google/finish', finishGoogle);
router.post('/google/exchange', authLimiter(20), exchangeGoogleCode);
router.post('/complete-profile', authMiddleware, completeProfile);
router.get('/me', authMiddleware, me);
router.post('/logout', authMiddleware, logout);

module.exports = router;
