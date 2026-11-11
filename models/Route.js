const mongoose = require('mongoose');

const stopSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    order: { type: Number, required: true },
    lat: Number,
    lng: Number,
  },
  { _id: false },
);

const routeSchema = new mongoose.Schema(
  {
    routeId: { type: String, required: true, unique: true },
    numericId: { type: Number, required: true, unique: true },
    name: { type: String, required: true },
    stops: { type: [stopSchema], required: true },
    duration: { type: String, required: true },
    frequency: { type: String, required: true },
    frequencyLabel: { type: String, required: true },
    capacity: { type: Number, required: true },
    capacityLabel: { type: String, required: true },
    color: { type: String, required: true },
    activeDays: { type: [String], default: ['weekday', 'weekend'] },
    distance: { type: String, required: true },
    activeBuses: { type: Number, default: 0 },
    totalBuses: { type: Number, default: 0 },
  },
  { timestamps: true },
);

module.exports = mongoose.model('Route', routeSchema);
