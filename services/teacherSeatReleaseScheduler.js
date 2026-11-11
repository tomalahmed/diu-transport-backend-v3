const { TEACHER_SEAT_RELEASE_MINUTES } = require('../config/booking');
const Trip = require('../models/Trip');

/** @type {Map<string, NodeJS.Timeout>} */
const timers = new Map();

function tripKey(tripOrId) {
  if (tripOrId && typeof tripOrId === 'object') {
    return String(tripOrId._id ?? tripOrId.id);
  }
  return String(tripOrId);
}

function releaseAtForTrip(trip) {
  const departureAt =
    trip.departureAt instanceof Date ? trip.departureAt : new Date(trip.departureAt);
  return new Date(departureAt.getTime() - TEACHER_SEAT_RELEASE_MINUTES * 60 * 1000);
}

function emitTeacherSeatRelease(io, tripId) {
  if (!io) return;
  const id = String(tripId);
  const room = `trip:${id}`;
  io.to(room).emit('teacherSeatsReleased', { tripId: id });
  io.to(room).emit('seatsUpdated', { tripId: id });
}

/**
 * Cancel pending release timer for a trip (e.g. trip cancelled or departureAt changed).
 */
function clearTeacherSeatRelease(tripId) {
  const key = tripKey(tripId);
  const handle = timers.get(key);
  if (handle) {
    clearTimeout(handle);
    timers.delete(key);
  }
}

/**
 * Schedule a one-shot socket emit at departureAt - 10min.
 * Request-time seatRules remain source of truth; timer is UX-only and rebuilt on boot.
 * Does not emit if release time already passed (avoids spam on restart).
 */
function scheduleTeacherSeatRelease(io, trip) {
  const key = tripKey(trip);
  clearTeacherSeatRelease(key);

  if (!trip || !['scheduled', 'boarding'].includes(trip.status)) {
    return;
  }

  const releaseAt = releaseAtForTrip(trip);
  const delayMs = releaseAt.getTime() - Date.now();

  if (delayMs <= 0) {
    return;
  }

  const handle = setTimeout(() => {
    timers.delete(key);
    emitTeacherSeatRelease(io, key);
  }, delayMs);

  // Avoid keeping the process alive solely for demo timers
  if (typeof handle.unref === 'function') {
    handle.unref();
  }

  timers.set(key, handle);
}

/**
 * Load upcoming scheduled/boarding trips and (re)build release timers.
 * Call once after initSocket(io).
 */
async function startTeacherSeatReleaseScheduler(io) {
  const now = new Date();
  const trips = await Trip.find({
    status: { $in: ['scheduled', 'boarding'] },
    departureAt: { $gt: now },
  }).lean();

  let scheduled = 0;
  for (const trip of trips) {
    const releaseAt = releaseAtForTrip(trip);
    if (releaseAt.getTime() <= now.getTime()) continue;
    scheduleTeacherSeatRelease(io, trip);
    scheduled += 1;
  }

  console.log(
    `Teacher seat release scheduler: ${scheduled} trip timer(s) armed (${TEACHER_SEAT_RELEASE_MINUTES} min before departure)`,
  );
}

module.exports = {
  startTeacherSeatReleaseScheduler,
  scheduleTeacherSeatRelease,
  clearTeacherSeatRelease,
  releaseAtForTrip,
};
