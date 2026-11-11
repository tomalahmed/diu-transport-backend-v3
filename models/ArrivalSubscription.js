const mongoose = require('mongoose');

const arrivalSubscriptionSchema = new mongoose.Schema(
  {
    userId: { type: String, required: true, index: true },
    busId: { type: String, required: true },
    stopName: { type: String, required: true },
    notified: { type: Boolean, default: false },
  },
  { timestamps: true },
);

arrivalSubscriptionSchema.index({ userId: 1, busId: 1, stopName: 1 }, { unique: true });

module.exports = mongoose.model('ArrivalSubscription', arrivalSubscriptionSchema);
