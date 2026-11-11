const express = require('express');
const {
  getBookingSettings,
  updateBookingSettings,
} = require('../controllers/bookingSettingsController');
const { authMiddleware, requireRole } = require('../middleware/auth');

const router = express.Router();

router.get('/', authMiddleware, requireRole('admin'), getBookingSettings);
router.patch('/', authMiddleware, requireRole('admin'), updateBookingSettings);

module.exports = router;
