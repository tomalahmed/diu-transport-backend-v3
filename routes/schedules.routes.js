const express = require('express');
const { getSchedules } = require('../controllers/schedulesController');

const router = express.Router();

router.get('/', getSchedules);

module.exports = router;
