const express = require('express');
const {
  getAllBuses,
  getActiveBuses,
  createBus,
  updateBus,
  deleteBus,
} = require('../controllers/busesController');
const { authMiddleware, requireRole } = require('../middleware/auth');

const router = express.Router();

router.get('/active', getActiveBuses);
router.get('/', getAllBuses);
router.post('/', authMiddleware, requireRole('admin'), createBus);
router.put('/:busId', authMiddleware, requireRole('admin'), updateBus);
router.delete('/:busId', authMiddleware, requireRole('admin'), deleteBus);

module.exports = router;
