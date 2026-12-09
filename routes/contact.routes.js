const express = require('express');
const rateLimit = require('express-rate-limit');
const { submitContact, getContacts } = require('../controllers/contactController');
const { authMiddleware, requireRole } = require('../middleware/auth');

const router = express.Router();

const contactLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many contact submissions. Please try again later.' },
});

router.post('/', contactLimiter, submitContact);
router.get('/', authMiddleware, requireRole('admin'), getContacts);

module.exports = router;
