const mongoose = require('mongoose');

// Free reservation only — no amount, paymentStatus, gateway, or checkout fields.
const seatBookingSchema = new mongoose.Schema(
  {
    tripId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Trip',
      required: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    userName: { type: String, required: true },
    userRole: {
      type: String,
      enum: ['student', 'teacher', 'admin', 'driver'],
      required: true,
    },
    seatNo: { type: Number, required: true },
    status: {
      type: String,
      enum: ['booked', 'boarded', 'cancelled', 'no_show'],
      default: 'booked',
    },
  },
  { timestamps: true },
);

// Align with seatRules ACTIVE_BOOKING_STATUSES: no_show frees the seat for rebooking.
// MongoDB partial indexes do not support $ne — enumerate occupying statuses only.
const activeSeatFilter = {
  status: { $in: ['booked', 'boarded'] },
};

seatBookingSchema.index(
  { tripId: 1, seatNo: 1 },
  { unique: true, partialFilterExpression: activeSeatFilter },
);

seatBookingSchema.index(
  { tripId: 1, userId: 1 },
  { unique: true, partialFilterExpression: activeSeatFilter },
);

module.exports = mongoose.model('SeatBooking', seatBookingSchema);
