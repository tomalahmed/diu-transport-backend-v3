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

// MongoDB partial indexes do not support $ne — enumerate non-cancelled statuses.
const activeSeatFilter = {
  status: { $in: ['booked', 'boarded', 'no_show'] },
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
