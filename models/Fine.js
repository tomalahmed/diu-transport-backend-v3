const mongoose = require('mongoose');

// No-show fine only. status unpaid|paid is settled offline by admin Mark Paid — not a gateway.
const fineSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    userName: { type: String, required: true },
    userEmail: { type: String, required: true },
    tripId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Trip',
      required: true,
    },
    bookingId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'SeatBooking',
      required: true,
    },
    amount: { type: Number, required: true },
    status: {
      type: String,
      enum: ['unpaid', 'paid'],
      default: 'unpaid',
    },
    reason: {
      type: String,
      enum: ['no_show'],
      default: 'no_show',
    },
  },
  { timestamps: true },
);

fineSchema.index({ userId: 1, status: 1 });
fineSchema.index({ status: 1 });

module.exports = mongoose.model('Fine', fineSchema);
