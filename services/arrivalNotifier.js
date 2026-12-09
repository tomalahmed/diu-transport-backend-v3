const ArrivalSubscription = require('../models/ArrivalSubscription');
const Route = require('../models/Route');

const PROXIMITY_RADIUS_KM = 0.5;

function normalize(text) {
  return String(text || '')
    .toLowerCase()
    .trim();
}

/**
 * Great-circle distance in kilometres.
 */
function haversineKm(lat1, lon1, lat2, lon2) {
  const radiusKm = 6371;
  const toRad = (degrees) => (degrees * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * radiusKm * Math.asin(Math.sqrt(a));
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

function matchGeoPhase(coordinates, stopCoords, radiusKm = PROXIMITY_RADIUS_KM) {
  if (!coordinates || !stopCoords) return null;

  const busLat = Number(coordinates.lat);
  const busLng = Number(coordinates.lng);
  const stopLat = Number(stopCoords.lat);
  const stopLng = Number(stopCoords.lng);
  if (![busLat, busLng, stopLat, stopLng].every(Number.isFinite)) return null;

  const km = haversineKm(busLat, busLng, stopLat, stopLng);
  if (km <= 0.05) return 'arrived';
  if (km <= radiusKm) return 'approaching';
  return null;
}

async function findStopCoords(stopName) {
  const target = normalize(stopName);
  if (!target) return null;

  const routes = await Route.find({ 'stops.name': { $exists: true } })
    .select('stops')
    .lean();

  for (const route of routes) {
    for (const stop of route.stops || []) {
      if (normalize(stop.name) !== target) continue;
      if (Number.isFinite(stop.lat) && Number.isFinite(stop.lng)) {
        return { lat: stop.lat, lng: stop.lng };
      }
    }
  }

  return null;
}

async function resolveStopCoords(stopName, payloadStop) {
  if (
    payloadStop
    && Number.isFinite(Number(payloadStop.lat))
    && Number.isFinite(Number(payloadStop.lng))
  ) {
    return { lat: Number(payloadStop.lat), lng: Number(payloadStop.lng) };
  }
  return findStopCoords(stopName);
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

    const stopCoordCache = new Map();

    for (const subscription of subscriptions) {
      let phase = matchPhase(payload.currentLocation, subscription.stopName);

      if (!phase && payload.coordinates) {
        let stopCoords = stopCoordCache.get(subscription.stopName);
        if (stopCoords === undefined) {
          stopCoords = await resolveStopCoords(subscription.stopName, payload.stop);
          stopCoordCache.set(subscription.stopName, stopCoords);
        }
        phase = matchGeoPhase(payload.coordinates, stopCoords);
      }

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

module.exports = {
  checkArrivalAlerts,
  matchPhase,
  matchGeoPhase,
  haversineKm,
  PROXIMITY_RADIUS_KM,
};
