const mongoose = require('mongoose');
const Trip = require('../models/Trip');
const SeatBooking = require('../models/SeatBooking');
const Fine = require('../models/Fine');
const {
  CANCEL_CUTOFF_MINUTES,
  BLOCK_BOOKING_IF_UNPAID_FINE,
} = require('../config/booking');
const { assertCanBookSeat } = require('../services/seatRules');
const { parseCreateBookingBody } = require('../services/freeBookingPolicy');
const { emitSeatsUpdated } = require('../services/tripSockets');
const { applyNoShowForBooking } = require('../services/noShowFines');
const { dayRange } = require('../config/dayRange');

function formatBooking(booking, trip = null) {
  const doc = booking.toObject ? booking.toObject() : booking;
  const populatedUser =
    doc.userId && typeof doc.userId === 'object' && doc.userId.email !== undefined
      ? doc.userId
      : null;

  const result = {
    id: String(doc._id),
    tripId: String(doc.tripId?._id || doc.tripId),
    userId: String(populatedUser?._id || doc.userId?._id || doc.userId),
    userName: doc.userName || populatedUser?.name || '',
    userEmail: populatedUser?.email || doc.userEmail || '',
    studentId: populatedUser?.studentId || doc.studentId || '',
    userRole: doc.userRole,
    seatNo: doc.seatNo,
    status: doc.status,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };

  const tripDoc = trip || (doc.tripId && typeof doc.tripId === 'object' ? doc.tripId : null);
  if (tripDoc && tripDoc.busId) {
    result.trip = {
      id: String(tripDoc._id || result.tripId),
      busId: tripDoc.busId,
      routeId: tripDoc.routeId,
      routeLabel: tripDoc.routeLabel,
      direction: tripDoc.direction,
      departureAt: tripDoc.departureAt,
      status: tripDoc.status,
    };
  }

  return result;
}

function isDuplicateKeyError(error) {
  return error && (error.code === 11000 || error.code === 11001);
}

async function assertNoUnpaidFineBlock(user) {
  if (!BLOCK_BOOKING_IF_UNPAID_FINE) return;
  if (user.role !== 'student') return;

  const unpaid = await Fine.countDocuments({
    userId: user.id,
    status: 'unpaid',
  });

  if (unpaid > 0) {
    const err = new Error(
      'You have unpaid fines. Pay them (admin Mark Paid) before booking again.',
    );
    err.status = 403;
    throw err;
  }
}

async function createBooking(req, res) {
  try {
    const { tripId, seatNo } = parseCreateBookingBody(req.body);

    if (!mongoose.Types.ObjectId.isValid(tripId)) {
      return res.status(400).json({ message: 'Invalid tripId' });
    }

    await assertNoUnpaidFineBlock(req.user);

    const trip = await Trip.findById(tripId);
    if (!trip) {
      return res.status(404).json({ message: 'Trip not found' });
    }

    assertCanBookSeat(trip, req.user, seatNo);

    const booking = await SeatBooking.create({
      tripId: trip._id,
      userId: req.user.id,
      userName: req.user.name,
      userRole: req.user.role,
      seatNo,
      status: 'booked',
    });

    emitSeatsUpdated(req.app.get('io'), trip._id);

    res.status(201).json(formatBooking(booking, trip));
  } catch (error) {
    if (error.status) {
      return res.status(error.status).json({ message: error.message });
    }
    if (isDuplicateKeyError(error)) {
      return res.status(409).json({
        message: 'Seat already taken or you already have a seat on this trip',
      });
    }
    console.error('createBooking error:', error);
    res.status(500).json({ message: 'Failed to create booking' });
  }
}

async function cancelBooking(req, res) {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid booking id' });
    }

    const booking = await SeatBooking.findById(req.params.id);
    if (!booking) {
      return res.status(404).json({ message: 'Booking not found' });
    }

    if (String(booking.userId) !== String(req.user.id) && req.user.role !== 'admin') {
      return res.status(403).json({ message: 'Forbidden' });
    }

    if (booking.status !== 'booked') {
      return res.status(400).json({
        message: `Cannot cancel booking with status ${booking.status}`,
      });
    }

    const trip = await Trip.findById(booking.tripId);
    if (!trip) {
      return res.status(404).json({ message: 'Trip not found' });
    }

    const cutoff = new Date(
      new Date(trip.departureAt).getTime() - CANCEL_CUTOFF_MINUTES * 60 * 1000,
    );
    if (Date.now() >= cutoff.getTime()) {
      return res.status(400).json({
        message: `Cannot cancel within ${CANCEL_CUTOFF_MINUTES} minutes of departure`,
      });
    }

    booking.status = 'cancelled';
    await booking.save();

    emitSeatsUpdated(req.app.get('io'), trip._id);

    res.json(formatBooking(booking, trip));
  } catch (error) {
    console.error('cancelBooking error:', error);
    res.status(500).json({ message: 'Failed to cancel booking' });
  }
}

async function getMyBookings(req, res) {
  try {
    const bookings = await SeatBooking.find({ userId: req.user.id })
      .sort({ createdAt: -1 })
      .populate('tripId')
      .lean();

    res.json(bookings.map((b) => formatBooking(b)));
  } catch (error) {
    console.error('getMyBookings error:', error);
    res.status(500).json({ message: 'Failed to fetch bookings' });
  }
}

async function listBookings(req, res) {
  try {
    const filter = {};

    if (req.query.tripId) {
      if (!mongoose.Types.ObjectId.isValid(req.query.tripId)) {
        return res.status(400).json({ message: 'Invalid tripId' });
      }
      filter.tripId = req.query.tripId;
    }

    if (req.query.status) {
      filter.status = req.query.status;
    }

    if (req.query.date) {
      const range = dayRange(req.query.date);
      if (!range) {
        return res.status(400).json({ message: 'date must be YYYY-MM-DD' });
      }
      const trips = await Trip.find({
        departureAt: { $gte: range.start, $lte: range.end },
      }).select('_id');
      const dayTripIds = trips.map((t) => t._id);

      if (filter.tripId) {
        const wanted = String(filter.tripId);
        const onDay = dayTripIds.some((id) => String(id) === wanted);
        if (!onDay) {
          return res.json([]);
        }
      } else {
        filter.tripId = { $in: dayTripIds };
      }
    }

    const bookings = await SeatBooking.find(filter)
      .sort({ createdAt: -1 })
      .populate('tripId')
      .populate('userId', 'name email studentId')
      .lean();

    res.json(bookings.map((b) => formatBooking(b)));
  } catch (error) {
    console.error('listBookings error:', error);
    res.status(500).json({ message: 'Failed to fetch bookings' });
  }
}

async function markBoarded(req, res) {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid booking id' });
    }

    const booking = await SeatBooking.findById(req.params.id);
    if (!booking) {
      return res.status(404).json({ message: 'Booking not found' });
    }

    if (booking.status !== 'booked') {
      return res.status(400).json({
        message: `Only booked seats can be marked boarded (current: ${booking.status})`,
      });
    }

    const trip = await Trip.findById(booking.tripId);
    if (!trip) {
      return res.status(404).json({ message: 'Trip not found' });
    }

    if (!['boarding', 'scheduled'].includes(trip.status)) {
      return res.status(400).json({
        message: 'Trip must be scheduled or boarding to mark boarded',
      });
    }

    booking.status = 'boarded';
    await booking.save();

    emitSeatsUpdated(req.app.get('io'), trip._id);

    res.json(formatBooking(booking, trip));
  } catch (error) {
    console.error('markBoarded error:', error);
    res.status(500).json({ message: 'Failed to mark boarded' });
  }
}

async function markNotBoarded(req, res) {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid booking id' });
    }

    const booking = await SeatBooking.findById(req.params.id);
    if (!booking) {
      return res.status(404).json({ message: 'Booking not found' });
    }

    if (booking.status !== 'booked') {
      return res.status(400).json({
        message: `Only booked seats can be marked not boarded (current: ${booking.status})`,
      });
    }

    const trip = await Trip.findById(booking.tripId);
    if (!trip) {
      return res.status(404).json({ message: 'Trip not found' });
    }

    if (!['boarding', 'scheduled'].includes(trip.status)) {
      return res.status(400).json({
        message: 'Trip must be scheduled or boarding to mark not boarded',
      });
    }

    const io = req.app.get('io');
    const result = await applyNoShowForBooking(io, booking, trip._id);

    emitSeatsUpdated(io, trip._id);

    res.json({
      ...formatBooking(booking, trip),
      fineCreated: result.fineCreated,
    });
  } catch (error) {
    console.error('markNotBoarded error:', error);
    res.status(500).json({ message: 'Failed to mark not boarded' });
  }
}

module.exports = {
  createBooking,
  cancelBooking,
  getMyBookings,
  listBookings,
  markBoarded,
  markNotBoarded,
};
