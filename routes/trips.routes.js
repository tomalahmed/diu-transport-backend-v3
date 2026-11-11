const express = require('express');
const {
  listTrips,
  getTrip,
  getTripSeats,
  createTrip,
  updateTrip,
  updateTripStatus,
  deleteTrip,
} = require('../controllers/tripsController');
const { authMiddleware, requireRole } = require('../middleware/auth');

const router = express.Router();

router.get('/', listTrips);
router.post('/', authMiddleware, requireRole('admin'), createTrip);
router.get('/:id/seats', authMiddleware, getTripSeats);
router.patch('/:id/status', authMiddleware, requireRole('admin'), updateTripStatus);
router.get('/:id', getTrip);
router.put('/:id', authMiddleware, requireRole('admin'), updateTrip);
router.patch('/:id', authMiddleware, requireRole('admin'), updateTrip);
router.delete('/:id', authMiddleware, requireRole('admin'), deleteTrip);

module.exports = router;
