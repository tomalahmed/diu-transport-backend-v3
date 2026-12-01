const express = require('express');
const {
  createBooking,
  cancelBooking,
  getMyBookings,
  listBookings,
  markBoarded,
  markNotBoarded,
} = require('../controllers/bookingsController');
const { authMiddleware, requireRole } = require('../middleware/auth');

const router = express.Router();

router.get('/me', authMiddleware, requireRole('student', 'teacher'), getMyBookings);
router.get('/', authMiddleware, requireRole('admin'), listBookings);
router.post(
  '/',
  authMiddleware,
  requireRole('student', 'teacher'),
  createBooking,
);
router.patch('/:id/board', authMiddleware, requireRole('admin'), markBoarded);
router.patch('/:id/not-boarded', authMiddleware, requireRole('admin'), markNotBoarded);
router.delete(
  '/:id',
  authMiddleware,
  requireRole('student', 'teacher', 'admin'),
  cancelBooking,
);

module.exports = router;
