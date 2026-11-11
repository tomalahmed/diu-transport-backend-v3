const express = require('express');
const {
  getMyFines,
  listFines,
  markFinePaid,
} = require('../controllers/finesController');
const { authMiddleware, requireRole } = require('../middleware/auth');

const router = express.Router();

router.get('/me', authMiddleware, requireRole('student', 'teacher'), getMyFines);
router.get('/', authMiddleware, requireRole('admin'), listFines);
router.patch('/:id/pay', authMiddleware, requireRole('admin'), markFinePaid);

module.exports = router;
