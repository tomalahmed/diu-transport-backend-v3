const express = require('express');

const routesRouter = require('./routes.routes');
const schedulesRouter = require('./schedules.routes');
const busesRouter = require('./buses.routes');
const statsRouter = require('./stats.routes');
const authRouter = require('./auth.routes');
const scheduleBlocksRouter = require('./scheduleBlocks.routes');
const usersRouter = require('./users.routes');
const contactRouter = require('./contact.routes');
const subscriptionsRouter = require('./subscriptions.routes');
const demoRouter = require('./demo.routes');
const assistantRouter = require('./assistant.routes');
const tripsRouter = require('./trips.routes');
const bookingsRouter = require('./bookings.routes');
const finesRouter = require('./fines.routes');
const bookingSettingsRouter = require('./bookingSettings.routes');

const router = express.Router();

router.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
  });
});

router.use('/routes', routesRouter);
router.use('/schedules', schedulesRouter);
router.use('/buses', busesRouter);
router.use('/stats', statsRouter);
router.use('/auth', authRouter);
router.use('/schedule-blocks', scheduleBlocksRouter);
router.use('/users', usersRouter);
router.use('/contact', contactRouter);
router.use('/subscriptions', subscriptionsRouter);
router.use('/demo', demoRouter);
router.use('/assistant', assistantRouter);
router.use('/trips', tripsRouter);
router.use('/bookings', bookingsRouter);
router.use('/fines', finesRouter);
router.use('/booking-settings', bookingSettingsRouter);

module.exports = router;
