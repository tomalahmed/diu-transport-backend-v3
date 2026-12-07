const mongoose = require('mongoose');

const userSchema = new mongoose.Schema(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    // Password accounts always have a hash. A Google-only account does not.
    passwordHash: {
      type: String,
      required() {
        return !this.googleId;
      },
    },
    googleId: { type: String, unique: true, sparse: true },
    name: { type: String, required: true },
    studentId: { type: String, default: '' },
    phone: { type: String, default: '' },
    role: {
      type: String,
      enum: ['admin', 'student', 'driver', 'teacher'],
    },
    status: {
      type: String,
      enum: ['active', 'inactive'],
      default: 'active',
    },
    // No default: missing means a legacy account and may still sign in.
    // false means a new registration that has not confirmed the email code.
    emailVerified: { type: Boolean },
    // false means a new Google account still needs a role, ID, and phone.
    // Missing means a password account that already has those details.
    profileComplete: { type: Boolean },
    verificationCodeHash: { type: String },
    verificationCodeExpires: { type: Date },
    verificationAttempts: { type: Number, default: 0 },
    verificationLastSentAt: { type: Date },
  },
  { timestamps: true },
);

module.exports = mongoose.model('User', userSchema);
