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
  },
  { timestamps: true },
);

module.exports = mongoose.model('User', userSchema);
