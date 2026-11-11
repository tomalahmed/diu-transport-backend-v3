const {
  FINE_TEACHERS_ON_NOSHOW,
} = require('../config/booking');
const SeatBooking = require('../models/SeatBooking');
const Fine = require('../models/Fine');
const BookingSettings = require('../models/BookingSettings');
const User = require('../models/User');

/**
 * When a trip becomes `running`, mark remaining `booked` seats as no_show
 * and fine students only (idempotent — already processed bookings are skipped).
 */
async function applyNoShowFinesForTrip(io, trip) {
  const tripId = trip._id || trip.id;
  const booked = await SeatBooking.find({
    tripId,
    status: 'booked',
  });

  if (booked.length === 0) {
    return { noShows: 0, finesCreated: 0 };
  }

  const amount = await BookingSettings.getNoShowFineAmount();
  let finesCreated = 0;

  for (const booking of booked) {
    booking.status = 'no_show';
    await booking.save();

    const isTeacher = booking.userRole === 'teacher';
    const shouldFine = !isTeacher || FINE_TEACHERS_ON_NOSHOW;

    if (!shouldFine) {
      continue;
    }

    const existing = await Fine.findOne({ bookingId: booking._id });
    if (existing) {
      continue;
    }

    const user = await User.findById(booking.userId).lean();
    const fine = await Fine.create({
      userId: booking.userId,
      userName: booking.userName,
      userEmail: user?.email || '',
      tripId,
      bookingId: booking._id,
      amount,
      status: 'unpaid',
      reason: 'no_show',
    });
    finesCreated += 1;

    if (io) {
      const unpaidAgg = await Fine.aggregate([
        { $match: { userId: booking.userId, status: 'unpaid' } },
        { $group: { _id: null, total: { $sum: '$amount' } } },
      ]);
      const unpaidTotal = unpaidAgg[0]?.total || 0;
      io.to(`user:${booking.userId}`).emit('fineAdded', {
        amount: fine.amount,
        unpaidTotal,
        fineId: fine._id.toString(),
        tripId: String(tripId),
      });
    }
  }

  return { noShows: booked.length, finesCreated };
}

module.exports = {
  applyNoShowFinesForTrip,
};
