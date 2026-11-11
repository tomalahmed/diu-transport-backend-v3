const {
  BOOKING_REQUIRES_PAYMENT,
  BOOKING_CREATE_FIELDS,
  FINE_MARK_PAID_OFFLINE_ONLY,
} = require('../config/booking');

const PAYMENT_FIELD_HINTS = [
  'amount',
  'price',
  'payment',
  'paymentStatus',
  'paymentId',
  'checkout',
  'gateway',
  'bkash',
  'card',
  'paid',
];

/**
 * Locked free-book policy: seat booking never goes through a payment gateway.
 * Controllers should use parseCreateBookingBody for POST /api/bookings.
 */
function assertFreeBookingPolicy() {
  if (BOOKING_REQUIRES_PAYMENT) {
    const err = new Error('Booking payment is disabled; BOOKING_REQUIRES_PAYMENT must stay false');
    err.status = 500;
    throw err;
  }
}

/**
 * Accept only { tripId, seatNo }. Reject payment/checkout fields.
 * @returns {{ tripId: string, seatNo: number }}
 */
function parseCreateBookingBody(body = {}) {
  assertFreeBookingPolicy();

  const raw = body && typeof body === 'object' ? body : {};
  const paymentKeys = Object.keys(raw).filter((key) =>
    PAYMENT_FIELD_HINTS.some((hint) => key.toLowerCase().includes(hint.toLowerCase())),
  );

  if (paymentKeys.length > 0) {
    const err = new Error(
      'Seat booking is free. Do not send payment fields; use { tripId, seatNo } only.',
    );
    err.status = 400;
    throw err;
  }

  const allowed = new Set(BOOKING_CREATE_FIELDS);
  const unknown = Object.keys(raw).filter((key) => !allowed.has(key));
  if (unknown.length > 0) {
    const err = new Error(
      `Invalid booking fields: ${unknown.join(', ')}. Allowed: ${BOOKING_CREATE_FIELDS.join(', ')}.`,
    );
    err.status = 400;
    throw err;
  }

  const tripId = typeof raw.tripId === 'string' ? raw.tripId.trim() : raw.tripId;
  const seatNo = Number(raw.seatNo);

  if (!tripId || typeof tripId !== 'string') {
    const err = new Error('tripId is required');
    err.status = 400;
    throw err;
  }

  if (!Number.isInteger(seatNo) || seatNo < 1) {
    const err = new Error('seatNo must be a positive integer');
    err.status = 400;
    throw err;
  }

  return { tripId, seatNo };
}

/**
 * Fine Mark Paid is offline admin only — no gateway payload expected.
 * @returns {{}} empty object (status flip only)
 */
function parseMarkFinePaidBody(body = {}) {
  if (!FINE_MARK_PAID_OFFLINE_ONLY) {
    const err = new Error('Fine Mark Paid must remain offline-only');
    err.status = 500;
    throw err;
  }

  const raw = body && typeof body === 'object' ? body : {};
  const paymentKeys = Object.keys(raw).filter((key) =>
    PAYMENT_FIELD_HINTS.some((hint) => key.toLowerCase().includes(hint.toLowerCase())),
  );

  if (paymentKeys.length > 0) {
    const err = new Error(
      'Mark Paid is offline only. Do not send payment gateway fields; admin checkbox flips unpaid → paid.',
    );
    err.status = 400;
    throw err;
  }

  return {};
}

module.exports = {
  assertFreeBookingPolicy,
  parseCreateBookingBody,
  parseMarkFinePaidBody,
};
