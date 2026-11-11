const mongoose = require('mongoose');
const Fine = require('../models/Fine');
const { parseMarkFinePaidBody } = require('../services/freeBookingPolicy');

function formatFine(fine) {
  const doc = fine.toObject ? fine.toObject() : fine;
  const trip = doc.tripId && typeof doc.tripId === 'object' ? doc.tripId : null;

  return {
    id: String(doc._id),
    userId: String(doc.userId?._id || doc.userId),
    userName: doc.userName,
    userEmail: doc.userEmail,
    tripId: String(doc.tripId?._id || doc.tripId),
    bookingId: String(doc.bookingId?._id || doc.bookingId),
    amount: doc.amount,
    status: doc.status,
    reason: doc.reason,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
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

async function getMyFines(req, res) {
  try {
    const fines = await Fine.find({ userId: req.user.id })
      .sort({ createdAt: -1 })
      .populate('tripId')
      .lean();

    const unpaidTotal = fines
      .filter((f) => f.status === 'unpaid')
      .reduce((sum, f) => sum + (f.amount || 0), 0);

    res.json({
      fines: fines.map(formatFine),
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

    res.json(fines.map(formatFine));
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

    if (fine.status === 'paid') {
      return res.json(formatFine(fine));
    }

    fine.status = 'paid';
    await fine.save();

    const populated = await Fine.findById(fine._id).populate('tripId').lean();
    res.json(formatFine(populated));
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
