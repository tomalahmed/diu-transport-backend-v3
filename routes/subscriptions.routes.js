const express = require('express');
const {
  getMySubscriptions,
  createSubscription,
  deleteSubscription,
} = require('../controllers/subscriptionsController');
const { authMiddleware } = require('../middleware/auth');

const router = express.Router();

router.use(authMiddleware);

router.get('/me', getMySubscriptions);
router.post('/', createSubscription);
router.delete('/:id', deleteSubscription);

module.exports = router;
