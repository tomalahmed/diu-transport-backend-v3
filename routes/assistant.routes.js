const express = require('express');
const rateLimit = require('express-rate-limit');
const { ask } = require('../controllers/assistantController');

const router = express.Router();

const assistantLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 40,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many assistant requests. Please try again later.' },
});

router.post('/ask', assistantLimiter, ask);

module.exports = router;
