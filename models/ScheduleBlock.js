const mongoose = require('mongoose');

const scheduleBlockSchema = new mongoose.Schema(
  {
    routeId: { type: String, required: true },
    routeLabel: { type: String, required: true },
    dayType: {
      type: String,
      enum: ['weekday', 'weekend'],
      required: true,
    },
    startTime: { type: String, required: true },
    endTime: { type: String, required: true },
    frequency: { type: String, required: true },
    totalTrips: { type: Number, required: true },
    busesRequired: { type: Number, required: true },
  },
  { timestamps: true },
);

module.exports = mongoose.model('ScheduleBlock', scheduleBlockSchema);
