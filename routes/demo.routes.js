const express = require('express');
const { getScenario, setNormalScenario, setDelayScenario } = require('../controllers/demoController');
const { authMiddleware, requireRole } = require('../middleware/auth');

const router = express.Router();

router.use(authMiddleware, requireRole('admin'));

router.get('/scenario', getScenario);
router.post('/scenario/normal', setNormalScenario);
router.post('/scenario/delay', setDelayScenario);

module.exports = router;
