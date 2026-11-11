const { TEACHER_SEAT_RELEASE_MINUTES } = require('../config/booking');

const ACTIVE_BOOKING_STATUSES = new Set(['booked', 'boarded']);
const BOOKABLE_TRIP_STATUSES = new Set(['scheduled', 'boarding']);

function toDate(value) {
  return value instanceof Date ? value : new Date(value);
}

/**
 * Teacher seats open for students at departureAt - TEACHER_SEAT_RELEASE_MINUTES.
 * Request-time source of truth (works correctly after process restart).
 */
function isTeacherSeatsReleased(trip, now = new Date()) {
  const departureAt = toDate(trip.departureAt);
  const releaseAt = new Date(
    departureAt.getTime() - TEACHER_SEAT_RELEASE_MINUTES * 60 * 1000,
  );
  return toDate(now).getTime() >= releaseAt.getTime();
}

function isTeacherRole(userOrViewer) {
  return userOrViewer?.role === 'teacher';
}

function viewerId(viewer) {
  if (!viewer) return null;
  const id = viewer._id ?? viewer.id ?? viewer.userId;
  return id == null ? null : String(id);
}

function bookingUserId(booking) {
  const id = booking.userId?._id ?? booking.userId;
  return id == null ? null : String(id);
}

/**
 * Build seat map for a trip.
 * States: free | booked | mine | teacher_reserved
 *
 * - Active booking → mine if viewer owns it, else booked
 * - Else teacher-zone seat + non-teacher + before release → teacher_reserved
 * - Teachers never see teacher_reserved (unbooked 1..N are free for them)
 * - After release, unbooked teacher seats are free for students
 */
function getSeatView(trip, bookings = [], viewer = null) {
  const totalSeats = Number(trip.totalSeats) || 0;
  const teacherSeatCount = Number(trip.teacherSeatCount) || 0;
  const me = viewerId(viewer);
  const teacher = isTeacherRole(viewer);
  const released = isTeacherSeatsReleased(trip);

  const bySeat = new Map();
  for (const booking of bookings) {
    if (!ACTIVE_BOOKING_STATUSES.has(booking.status)) continue;
    bySeat.set(Number(booking.seatNo), booking);
  }

  const seats = [];
  for (let seatNo = 1; seatNo <= totalSeats; seatNo += 1) {
    const booking = bySeat.get(seatNo);
    if (booking) {
      const owner = bookingUserId(booking);
      seats.push({
        seatNo,
        state: me && owner === me ? 'mine' : 'booked',
      });
      continue;
    }

    const inTeacherZone = seatNo <= teacherSeatCount;
    if (inTeacherZone && !teacher && !released) {
      seats.push({ seatNo, state: 'teacher_reserved' });
      continue;
    }

    seats.push({ seatNo, state: 'free' });
  }

  return seats;
}

/**
 * Seat/trip rules for booking (occupancy & unpaid fines checked elsewhere).
 * Throws Error with `.status` on failure.
 */
function assertCanBookSeat(trip, user, seatNo, now = new Date()) {
  const n = Number(seatNo);
  if (!Number.isInteger(n) || n < 1) {
    const err = new Error('seatNo must be a positive integer');
    err.status = 400;
    throw err;
  }

  const totalSeats = Number(trip.totalSeats) || 0;
  if (n > totalSeats) {
    const err = new Error(`seatNo must be between 1 and ${totalSeats}`);
    err.status = 400;
    throw err;
  }

  if (!BOOKABLE_TRIP_STATUSES.has(trip.status)) {
    const err = new Error('Trip is not open for booking');
    err.status = 400;
    throw err;
  }

  const teacherSeatCount = Number(trip.teacherSeatCount) || 0;
  const inTeacherZone = n <= teacherSeatCount;

  if (inTeacherZone && !isTeacherRole(user) && !isTeacherSeatsReleased(trip, now)) {
    const err = new Error(
      `Seats 1–${teacherSeatCount} are reserved for teachers until ${TEACHER_SEAT_RELEASE_MINUTES} minutes before departure`,
    );
    err.status = 403;
    throw err;
  }

  return true;
}

module.exports = {
  isTeacherSeatsReleased,
  getSeatView,
  assertCanBookSeat,
  ACTIVE_BOOKING_STATUSES,
  BOOKABLE_TRIP_STATUSES,
};
