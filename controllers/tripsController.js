const mongoose = require('mongoose');
const Trip = require('../models/Trip');
const SeatBooking = require('../models/SeatBooking');
const {
  DEFAULT_TOTAL_SEATS,
  DEFAULT_TEACHER_SEAT_COUNT,
} = require('../config/booking');
const {
  getSeatView,
  ACTIVE_BOOKING_STATUSES,
  isTeacherSeatsReleased,
} = require('../services/seatRules');
const {
  scheduleTeacherSeatRelease,
  clearTeacherSeatRelease,
} = require('../services/teacherSeatReleaseScheduler');
const { applyNoShowFinesForTrip } = require('../services/noShowFines');
const ArrivalSubscription = require('../models/ArrivalSubscription');
const {
  startForTrip,
  stopForBus,
  resolveTripSimConfig,
  restoreDefaultBus003,
} = require('../services/gpsSimulator');
const {
  emitSeatsUpdated,
  emitTripStatusChanged,
} = require('../services/tripSockets');
const { dayRange } = require('../config/dayRange');

const ALLOWED_TRANSITIONS = {
  scheduled: ['boarding', 'cancelled'],
  boarding: ['running', 'cancelled'],
  running: ['completed'],
  completed: [],
  cancelled: [],
};

function formatTrip(trip, extras = {}) {
  const doc = trip.toObject ? trip.toObject() : trip;
  return {
    id: String(doc._id),
    busId: doc.busId,
    routeId: doc.routeId,
    routeLabel: doc.routeLabel,
    direction: doc.direction,
    departureAt: doc.departureAt,
    status: doc.status,
    totalSeats: doc.totalSeats,
    teacherSeatCount: doc.teacherSeatCount,
    teacherSeatsReleased: isTeacherSeatsReleased(doc),
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
    ...extras,
  };
}

async function bookedCountsByTrip(tripIds) {
  if (!tripIds.length) return new Map();
  const rows = await SeatBooking.aggregate([
    {
      $match: {
        tripId: { $in: tripIds },
        status: { $in: [...ACTIVE_BOOKING_STATUSES] },
      },
    },
    { $group: { _id: '$tripId', count: { $sum: 1 } } },
  ]);
  return new Map(rows.map((r) => [String(r._id), r.count]));
}

async function listTrips(req, res) {
  try {
    const filter = {};

    if (req.query.date) {
      const range = dayRange(req.query.date);
      if (!range) {
        return res.status(400).json({ message: 'date must be YYYY-MM-DD' });
      }
      filter.departureAt = { $gte: range.start, $lte: range.end };
    }

    if (req.query.busId) {
      filter.busId = String(req.query.busId).trim();
    }

    if (req.query.status) {
      filter.status = req.query.status;
    } else if (req.query.includeCancelled !== 'true') {
      filter.status = { $ne: 'cancelled' };
    }

    const trips = await Trip.find(filter).sort({ departureAt: 1 }).lean();
    const counts = await bookedCountsByTrip(trips.map((t) => t._id));

    res.json(
      trips.map((trip) => {
        const bookedCount = counts.get(String(trip._id)) || 0;
        return formatTrip(trip, {
          bookedCount,
          availableCount: Math.max(0, (trip.totalSeats || 0) - bookedCount),
        });
      }),
    );
  } catch (error) {
    console.error('listTrips error:', error);
    res.status(500).json({ message: 'Failed to fetch trips' });
  }
}

async function getTrip(req, res) {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid trip id' });
    }

    const trip = await Trip.findById(req.params.id).lean();
    if (!trip) {
      return res.status(404).json({ message: 'Trip not found' });
    }

    const bookedCount = await SeatBooking.countDocuments({
      tripId: trip._id,
      status: { $in: [...ACTIVE_BOOKING_STATUSES] },
    });

    res.json(
      formatTrip(trip, {
        bookedCount,
        availableCount: Math.max(0, (trip.totalSeats || 0) - bookedCount),
      }),
    );
  } catch (error) {
    console.error('getTrip error:', error);
    res.status(500).json({ message: 'Failed to fetch trip' });
  }
}

async function getTripSeats(req, res) {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid trip id' });
    }

    const trip = await Trip.findById(req.params.id).lean();
    if (!trip) {
      return res.status(404).json({ message: 'Trip not found' });
    }

    const bookings = await SeatBooking.find({
      tripId: trip._id,
      status: { $in: [...ACTIVE_BOOKING_STATUSES] },
    }).lean();

    const seats = getSeatView(trip, bookings, req.user);
    res.json({
      tripId: String(trip._id),
      teacherSeatsReleased: isTeacherSeatsReleased(trip),
      seats,
    });
  } catch (error) {
    console.error('getTripSeats error:', error);
    res.status(500).json({ message: 'Failed to fetch seats' });
  }
}

async function createTrip(req, res) {
  try {
    const {
      busId,
      routeId,
      routeLabel,
      direction,
      departureAt,
      status,
      totalSeats,
      teacherSeatCount,
    } = req.body;

    if (!busId || !routeId || !routeLabel || !direction || !departureAt) {
      return res.status(400).json({
        message: 'busId, routeId, routeLabel, direction, and departureAt are required',
      });
    }

    if (!['outbound', 'return'].includes(direction)) {
      return res.status(400).json({ message: 'direction must be outbound or return' });
    }

    const trip = await Trip.create({
      busId: String(busId).trim(),
      routeId: String(routeId).trim(),
      routeLabel: String(routeLabel).trim(),
      direction,
      departureAt: new Date(departureAt),
      status: status || 'scheduled',
      totalSeats: totalSeats ?? DEFAULT_TOTAL_SEATS,
      teacherSeatCount: teacherSeatCount ?? DEFAULT_TEACHER_SEAT_COUNT,
    });

    const io = req.app.get('io');
    scheduleTeacherSeatRelease(io, trip);

    res.status(201).json(formatTrip(trip, { bookedCount: 0, availableCount: trip.totalSeats }));
  } catch (error) {
    console.error('createTrip error:', error);
    res.status(500).json({ message: 'Failed to create trip' });
  }
}

async function updateTrip(req, res) {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid trip id' });
    }

    const updates = { ...req.body };
    delete updates.id;
    delete updates._id;
    delete updates.status;

    if (updates.departureAt) {
      updates.departureAt = new Date(updates.departureAt);
    }

    const trip = await Trip.findByIdAndUpdate(req.params.id, updates, {
      returnDocument: 'after',
      runValidators: true,
    });

    if (!trip) {
      return res.status(404).json({ message: 'Trip not found' });
    }

    const io = req.app.get('io');
    if (updates.departureAt || updates.status) {
      scheduleTeacherSeatRelease(io, trip);
    }

    const bookedCount = await SeatBooking.countDocuments({
      tripId: trip._id,
      status: { $in: [...ACTIVE_BOOKING_STATUSES] },
    });

    res.json(
      formatTrip(trip, {
        bookedCount,
        availableCount: Math.max(0, trip.totalSeats - bookedCount),
      }),
    );
  } catch (error) {
    console.error('updateTrip error:', error);
    res.status(500).json({ message: 'Failed to update trip' });
  }
}

async function updateTripStatus(req, res) {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid trip id' });
    }

    const { status } = req.body;
    if (!status) {
      return res.status(400).json({ message: 'status is required' });
    }

    const trip = await Trip.findById(req.params.id);
    if (!trip) {
      return res.status(404).json({ message: 'Trip not found' });
    }

    const allowed = ALLOWED_TRANSITIONS[trip.status] || [];
    if (trip.status === status) {
      const bookedCount = await SeatBooking.countDocuments({
        tripId: trip._id,
        status: { $in: [...ACTIVE_BOOKING_STATUSES] },
      });
      return res.json(
        formatTrip(trip, {
          bookedCount,
          availableCount: Math.max(0, trip.totalSeats - bookedCount),
        }),
      );
    }

    if (!allowed.includes(status)) {
      return res.status(400).json({
        message: `Cannot transition from ${trip.status} to ${status}`,
      });
    }

    const previous = trip.status;
    trip.status = status;
    await trip.save();

    const io = req.app.get('io');

    if (status === 'cancelled') {
      clearTeacherSeatRelease(trip._id);
    } else {
      scheduleTeacherSeatRelease(io, trip);
    }

    let noShowResult = null;
    if (status === 'running' && previous !== 'running') {
      noShowResult = await applyNoShowFinesForTrip(io, trip);
      try {
        const simConfig = await resolveTripSimConfig(trip);
        startForTrip(io, simConfig);
        await ArrivalSubscription.updateMany(
          { busId: trip.busId },
          { $set: { notified: false } },
        );
      } catch (simError) {
        console.error('Failed to start trip GPS simulation:', simError.message);
      }
    }

    if (
      (status === 'completed' || status === 'cancelled') &&
      previous === 'running'
    ) {
      if (trip.busId === 'BUS-003') {
        // Trip overlaid the always-on demo bus — restore Route 3 default.
        restoreDefaultBus003(io);
      } else {
        stopForBus(trip.busId, { markOffline: true });
      }
    }

    emitTripStatusChanged(io, trip);
    emitSeatsUpdated(io, trip._id);

    const bookedCount = await SeatBooking.countDocuments({
      tripId: trip._id,
      status: { $in: [...ACTIVE_BOOKING_STATUSES] },
    });

    res.json(
      formatTrip(trip, {
        bookedCount,
        availableCount: Math.max(0, trip.totalSeats - bookedCount),
        noShowResult: noShowResult || undefined,
      }),
    );
  } catch (error) {
    console.error('updateTripStatus error:', error);
    res.status(500).json({ message: 'Failed to update trip status' });
  }
}

async function deleteTrip(req, res) {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid trip id' });
    }

    const trip = await Trip.findById(req.params.id);
    if (!trip) {
      return res.status(404).json({ message: 'Trip not found' });
    }

    const bookingCount = await SeatBooking.countDocuments({ tripId: trip._id });
    const io = req.app.get('io');

    if (bookingCount > 0) {
      if (!['scheduled', 'boarding'].includes(trip.status)) {
        return res.status(400).json({
          message: 'Trip with bookings can only be cancelled from scheduled or boarding',
        });
      }
      trip.status = 'cancelled';
      await trip.save();
      clearTeacherSeatRelease(trip._id);
      emitTripStatusChanged(io, trip, `Trip ${trip.busId} was cancelled`);
      emitSeatsUpdated(io, trip._id);
      return res.json({
        message: 'Trip soft-cancelled because bookings exist',
        trip: formatTrip(trip),
      });
    }

    clearTeacherSeatRelease(trip._id);
    await trip.deleteOne();
    res.json({ message: 'Trip deleted' });
  } catch (error) {
    console.error('deleteTrip error:', error);
    res.status(500).json({ message: 'Failed to delete trip' });
  }
}

module.exports = {
  listTrips,
  getTrip,
  getTripSeats,
  createTrip,
  updateTrip,
  updateTripStatus,
  deleteTrip,
};
