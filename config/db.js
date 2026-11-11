const mongoose = require('mongoose');

const connectDB = async () => {
  const uri = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/diu-transport';

  try {
    await mongoose.connect(uri);
    console.log(`MongoDB connected (${mongoose.connection.name})`);

    // Ensure partial unique indexes for seat bookings (and other schema indexes).
    const SeatBooking = require('../models/SeatBooking');
    const Trip = require('../models/Trip');
    const Fine = require('../models/Fine');
    await Promise.all([
      SeatBooking.syncIndexes(),
      Trip.syncIndexes(),
      Fine.syncIndexes(),
    ]);
  } catch (error) {
    console.error('MongoDB connection error:', error.message);
    process.exit(1);
  }
};

module.exports = connectDB;
