const express = require('express');
const rateLimit = require('express-rate-limit');
const { login, me, logout, register, verifyEmail, resendVerification } = require('../controllers/authController');
const { authMiddleware } = require('../middleware/auth');

const router = express.Router();

function authLimiter(limit) {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    limit,
    standardHeaders: true,
    legacyHeaders: false,
    message: { message: 'Too many attempts. Please try again later.' },
  });
}

router.post('/login', authLimiter(20), login);
router.post('/register', authLimiter(10), register);
router.post('/verify-email', authLimiter(20), verifyEmail);
router.post('/resend-verification', authLimiter(5), resendVerification);
router.get('/me', authMiddleware, me);
router.post('/logout', authMiddleware, logout);

module.exports = router;
