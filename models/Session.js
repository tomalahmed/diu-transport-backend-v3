const mongoose = require('mongoose');

/**
 * Persistent auth sessions (survives Render restarts / cold starts).
 * TTL index deletes documents when `expires` is in the past.
 */
const sessionSchema = new mongoose.Schema(
  {
    token: { type: String, required: true, unique: true, index: true },
    user: {
      id: { type: String, required: true },
      email: { type: String, required: true },
      name: { type: String, required: true },
      role: { type: String, required: true },
      studentId: { type: String, default: '' },
      phone: { type: String, default: '' },
      status: { type: String, default: 'active' },
    },
    expires: { type: Date, required: true },
  },
  { timestamps: true },
);

sessionSchema.index({ expires: 1 }, { expireAfterSeconds: 0 });

module.exports = mongoose.model('Session', sessionSchema);
