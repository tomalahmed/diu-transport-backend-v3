const mongoose = require('mongoose');
const {
  DEFAULT_TOTAL_SEATS,
  DEFAULT_TEACHER_SEAT_COUNT,
} = require('../config/booking');

const tripSchema = new mongoose.Schema(
  {
    busId: { type: String, required: true },
    routeId: { type: String, required: true },
    routeLabel: { type: String, required: true },
    direction: {
      type: String,
      enum: ['outbound', 'return'],
      required: true,
    },
    departureAt: { type: Date, required: true },
    status: {
      type: String,
      enum: ['scheduled', 'boarding', 'running', 'completed', 'cancelled'],
      default: 'scheduled',
    },
    totalSeats: { type: Number, default: DEFAULT_TOTAL_SEATS },
    teacherSeatCount: { type: Number, default: DEFAULT_TEACHER_SEAT_COUNT },
  },
  { timestamps: true },
);

tripSchema.index({ departureAt: 1, status: 1 });
tripSchema.index({ busId: 1, departureAt: 1 });

module.exports = mongoose.model('Trip', tripSchema);
