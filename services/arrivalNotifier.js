const ArrivalSubscription = require('../models/ArrivalSubscription');

function matchesStop(currentLocation, stopName) {
  const current = currentLocation.toLowerCase();
  const target = stopName.toLowerCase();

  return current === target || current.includes(target) || target.includes(current);
}

async function checkArrivalAlerts(io, payload) {
  if (!io || !payload?.busId || !payload?.currentLocation) {
    return;
  }

  try {
    const subscriptions = await ArrivalSubscription.find({
      busId: payload.busId,
      notified: false,
    }).lean();

    const matches = subscriptions.filter((subscription) =>
      matchesStop(payload.currentLocation, subscription.stopName),
    );

    for (const subscription of matches) {
      io.to(`user:${subscription.userId}`).emit('arrivalAlert', {
        busId: payload.busId,
        stopName: subscription.stopName,
        route: payload.route,
        message: `${payload.busId} is arriving at ${subscription.stopName}`,
      });

      await ArrivalSubscription.updateOne({ _id: subscription._id }, { notified: true });
    }
  } catch (error) {
    console.error('checkArrivalAlerts error:', error.message);
  }
}

module.exports = { checkArrivalAlerts };
