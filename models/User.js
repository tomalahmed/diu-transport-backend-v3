const mongoose = require('mongoose');

const userSchema = new mongoose.Schema(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },
    name: { type: String, required: true },
    studentId: { type: String, default: '' },
    phone: { type: String, default: '' },
    role: {
      type: String,
      enum: ['admin', 'student', 'driver', 'teacher'],
      default: 'student',
    },
    status: {
      type: String,
      enum: ['active', 'inactive'],
      default: 'active',
    },
    // No default: missing means a legacy account and may still sign in.
    // false means a new registration that has not confirmed the email code.
    emailVerified: { type: Boolean },
    verificationCodeHash: { type: String },
    verificationCodeExpires: { type: Date },
    verificationAttempts: { type: Number, default: 0 },
    verificationLastSentAt: { type: Date },
  },
  { timestamps: true },
);

module.exports = mongoose.model('User', userSchema);
