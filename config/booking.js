/**
 * Seat booking policy (locked decisions).
 *
 * Booking is free: POST /api/bookings accepts only { tripId, seatNo } → status booked.
 * No payment gateway, checkout, card, bKash, amount, or pay-to-confirm on book.
 * Fine "Mark Paid" is offline admin settlement only (PATCH /api/fines/:id/pay) — not a gateway.
 */
module.exports = {
  TEACHER_SEAT_RELEASE_MINUTES: 10,
  CANCEL_CUTOFF_MINUTES: 15,
  DEFAULT_NO_SHOW_FINE_TK: 20,
  BLOCK_BOOKING_IF_UNPAID_FINE: true,
  FINE_TEACHERS_ON_NOSHOW: false,
  DEFAULT_TOTAL_SEATS: 40,
  DEFAULT_TEACHER_SEAT_COUNT: 6,

  /** Locked: creating a seat booking never requires payment. */
  BOOKING_REQUIRES_PAYMENT: false,

  /** Allowed body fields for POST /api/bookings — nothing else (no amount/payment). */
  BOOKING_CREATE_FIELDS: Object.freeze(['tripId', 'seatNo']),

  /**
   * Locked: fine settlement is admin offline Mark Paid only.
   * Do not wire a payment gateway to fines or bookings.
   */
  FINE_MARK_PAID_OFFLINE_ONLY: true,
};
