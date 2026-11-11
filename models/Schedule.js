const mongoose = require('mongoose');

const scheduleSchema = new mongoose.Schema(
  {
    routeId: { type: String, required: true },
    routeLabel: { type: String, required: true },
    dayType: {
      type: String,
      enum: ['weekday', 'weekend'],
      required: true,
    },
    departure: { type: String, required: true },
    from: { type: String, required: true },
    to: { type: String, required: true },
    frequency: { type: String, required: true },
  },
  { timestamps: true },
);

scheduleSchema.index({ dayType: 1, routeId: 1 });

module.exports = mongoose.model('Schedule', scheduleSchema);
