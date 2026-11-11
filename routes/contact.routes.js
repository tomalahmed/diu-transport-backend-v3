const express = require('express');
const { submitContact, getContacts } = require('../controllers/contactController');
const { authMiddleware, requireRole } = require('../middleware/auth');

const router = express.Router();

router.post('/', submitContact);
router.get('/', authMiddleware, requireRole('admin'), getContacts);

module.exports = router;
