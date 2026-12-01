const mongoose = require('mongoose');
const Fine = require('../models/Fine');
const SeatBooking = require('../models/SeatBooking');
const { parseMarkFinePaidBody } = require('../services/freeBookingPolicy');

function formatFine(fine, bookingById = new Map()) {
  const doc = fine.toObject ? fine.toObject() : fine;
  const trip = doc.tripId && typeof doc.tripId === 'object' ? doc.tripId : null;
  const bookingId = String(doc.bookingId?._id || doc.bookingId || '');
  const booking =
    (doc.bookingId && typeof doc.bookingId === 'object' && doc.bookingId.status
      ? doc.bookingId
      : null) || bookingById.get(bookingId) || null;

  return {
    id: String(doc._id),
    userId: String(doc.userId?._id || doc.userId),
    userName: doc.userName,
    userEmail: doc.userEmail,
    tripId: String(doc.tripId?._id || doc.tripId),
    bookingId,
    amount: doc.amount,
    status: doc.status,
    reason: doc.reason,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
    seatNo: booking?.seatNo != null ? Number(booking.seatNo) : undefined,
    bookingStatus: booking?.status || undefined,
    trip: trip
      ? {
          id: String(trip._id),
          busId: trip.busId,
          routeLabel: trip.routeLabel,
          direction: trip.direction,
          departureAt: trip.departureAt,
        }
      : undefined,
  };
}

async function loadBookingsMap(fines) {
  const ids = [
    ...new Set(
      fines
        .map((fine) => {
          const raw = fine.bookingId?._id || fine.bookingId;
          return raw && mongoose.Types.ObjectId.isValid(raw) ? String(raw) : null;
        })
        .filter(Boolean),
    ),
  ];

  if (ids.length === 0) return new Map();

  const bookings = await SeatBooking.find({
    _id: { $in: ids.map((id) => new mongoose.Types.ObjectId(id)) },
  })
    .select('seatNo status')
    .lean();

  return new Map(bookings.map((b) => [String(b._id), b]));
}

async function unpaidTotalForUser(userId) {
  const unpaidAgg = await Fine.aggregate([
    { $match: { userId: new mongoose.Types.ObjectId(String(userId)), status: 'unpaid' } },
    { $group: { _id: null, total: { $sum: '$amount' } } },
  ]);
  return unpaidAgg[0]?.total || 0;
}

async function getMyFines(req, res) {
  try {
    const fines = await Fine.find({ userId: req.user.id })
      .sort({ createdAt: -1 })
      .populate('tripId')
      .lean();

    const bookingById = await loadBookingsMap(fines);
    const unpaidTotal = fines
      .filter((f) => f.status === 'unpaid')
      .reduce((sum, f) => sum + (f.amount || 0), 0);

    res.json({
      fines: fines.map((fine) => formatFine(fine, bookingById)),
      unpaidTotal,
    });
  } catch (error) {
    console.error('getMyFines error:', error);
    res.status(500).json({ message: 'Failed to fetch fines' });
  }
}

async function listFines(req, res) {
  try {
    const filter = {};
    if (req.query.status) {
      filter.status = req.query.status;
    }

    const fines = await Fine.find(filter)
      .sort({ createdAt: -1 })
      .populate('tripId')
      .lean();

    const bookingById = await loadBookingsMap(fines);

    res.json(fines.map((fine) => formatFine(fine, bookingById)));
  } catch (error) {
    console.error('listFines error:', error);
    res.status(500).json({ message: 'Failed to fetch fines' });
  }
}

async function markFinePaid(req, res) {
  try {
    parseMarkFinePaidBody(req.body);

    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid fine id' });
    }

    const fine = await Fine.findById(req.params.id);
    if (!fine) {
      return res.status(404).json({ message: 'Fine not found' });
    }

    const alreadyPaid = fine.status === 'paid';
    if (!alreadyPaid) {
      fine.status = 'paid';
      await fine.save();
    }

    const populated = await Fine.findById(fine._id).populate('tripId').lean();
    const bookingById = await loadBookingsMap([populated]);
    const formatted = formatFine(populated, bookingById);

    if (!alreadyPaid) {
      const io = req.app.get('io');
      if (io) {
        const unpaidTotal = await unpaidTotalForUser(fine.userId);
        io.to(`user:${String(fine.userId)}`).emit('finePaid', {
          fineId: formatted.id,
          status: 'paid',
          unpaidTotal,
          bookingId: formatted.bookingId,
          bookingStatus: formatted.bookingStatus,
          amount: formatted.amount,
        });
      }
    }

    res.json(formatted);
  } catch (error) {
    if (error.status) {
      return res.status(error.status).json({ message: error.message });
    }
    console.error('markFinePaid error:', error);
    res.status(500).json({ message: 'Failed to mark fine paid' });
  }
}

module.exports = {
  getMyFines,
  listFines,
  markFinePaid,
};
