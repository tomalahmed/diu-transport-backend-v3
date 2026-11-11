const express = require('express');
const {
  getScheduleBlocks,
  createScheduleBlock,
  updateScheduleBlock,
  deleteScheduleBlock,
} = require('../controllers/scheduleBlocksController');
const { authMiddleware, requireRole } = require('../middleware/auth');

const router = express.Router();

router.get('/', authMiddleware, requireRole('admin'), getScheduleBlocks);
router.post('/', authMiddleware, requireRole('admin'), createScheduleBlock);
router.put('/:id', authMiddleware, requireRole('admin'), updateScheduleBlock);
router.delete('/:id', authMiddleware, requireRole('admin'), deleteScheduleBlock);

module.exports = router;
