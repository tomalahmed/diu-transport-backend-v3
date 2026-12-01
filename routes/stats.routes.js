const express = require('express');
const { getStats } = require('../controllers/statsController');
const { authMiddleware, requireRole } = require('../middleware/auth');

const router = express.Router();

router.get('/', authMiddleware, requireRole('admin'), getStats);

module.exports = router;
