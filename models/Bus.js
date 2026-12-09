const mongoose = require('mongoose');

const coordinatesSchema = new mongoose.Schema(
  {
    lat: { type: Number, required: true, min: -90, max: 90 },
    lng: { type: Number, required: true, min: -180, max: 180 },
  },
  { _id: false },
);

const busSchema = new mongoose.Schema(
  {
    busId: { type: String, required: true, unique: true },
    model: { type: String, required: true },
    capacity: { type: Number, required: true },
    status: {
      type: String,
      enum: ['active', 'maintenance', 'offline', 'delayed'],
      default: 'active',
    },
    assignedRouteId: { type: String, required: true },
    assignedRouteLabel: { type: String, required: true },
    registrationNumber: { type: String, required: true },
    lastMaintenance: { type: Date, required: true },
    routeLabel: String,
    currentLocation: String,
    nextStop: String,
    eta: String,
    passengers: { type: Number, default: 0 },
    coordinates: coordinatesSchema,
  },
  { timestamps: true },
);

module.exports = mongoose.model('Bus', busSchema);
