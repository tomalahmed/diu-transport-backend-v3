const ArrivalSubscription = require('../models/ArrivalSubscription');

function normalize(text) {
  return String(text || '')
    .toLowerCase()
    .trim();
}

/**
 * Returns approaching | arrived | null for a subscription stop vs live location.
 */
function matchPhase(currentLocation, stopName) {
  const current = normalize(currentLocation);
  const target = normalize(stopName);
  if (!current || !target) return null;

  if (current === target || current.includes(target) || target.includes(current)) {
    if (current.startsWith('near ')) {
      return 'approaching';
    }
    return 'arrived';
  }

  const nearTarget = `near ${target}`;
  if (current === nearTarget || current.includes(nearTarget)) {
    return 'approaching';
  }

  return null;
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

    for (const subscription of subscriptions) {
      const phase = matchPhase(payload.currentLocation, subscription.stopName);
      if (!phase) continue;

      const message =
        phase === 'approaching'
          ? `${payload.busId} approaching ${subscription.stopName}`
          : `${payload.busId} arriving at ${subscription.stopName}`;

      io.to(`user:${subscription.userId}`).emit('arrivalAlert', {
        busId: payload.busId,
        stopName: subscription.stopName,
        route: payload.route,
        message,
        currentLocation: payload.currentLocation,
        nextStop: payload.nextStop,
        eta: payload.eta,
        phase,
      });

      await ArrivalSubscription.updateOne({ _id: subscription._id }, { notified: true });
    }
  } catch (error) {
    console.error('checkArrivalAlerts error:', error.message);
  }
}

module.exports = { checkArrivalAlerts, matchPhase };
