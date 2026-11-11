const express = require('express');
const {
  getRoutes,
  createRoute,
  updateRoute,
  deleteRoute,
} = require('../controllers/routesController');
const { authMiddleware, requireRole } = require('../middleware/auth');

const router = express.Router();

router.get('/', getRoutes);
router.post('/', authMiddleware, requireRole('admin'), createRoute);
router.put('/:id', authMiddleware, requireRole('admin'), updateRoute);
router.delete('/:id', authMiddleware, requireRole('admin'), deleteRoute);

module.exports = router;
