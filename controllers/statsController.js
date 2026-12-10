const Bus = require('../models/Bus');
const Route = require('../models/Route');
const Trip = require('../models/Trip');
const SeatBooking = require('../models/SeatBooking');
const ScheduleBlock = require('../models/ScheduleBlock');

const ACTIVE_BOOKING = { status: { $in: ['booked', 'boarded'] } };
const ONLINE_BUS = { status: { $in: ['active', 'delayed'] } };

function startOfDay(date = new Date()) {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
}

function addDays(date, days) {
  const d = new Date(date);
  d.setDate(d.getDate() + days);
  return d;
}

function startOfMonth(date = new Date()) {
  return new Date(date.getFullYear(), date.getMonth(), 1);
}

function dayTypeFor(date = new Date()) {
  const day = date.getDay();
  return day === 0 || day === 6 ? 'weekend' : 'weekday';
}

function parseMinutes(text) {
  if (!text) return null;
  const match = String(text).match(/(\d+(?:\.\d+)?)/);
  return match ? Number(match[1]) : null;
}

function formatRelativeTime(date) {
  const ms = Date.now() - new Date(date).getTime();
  const mins = Math.floor(ms / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} min${mins === 1 ? '' : 's'} ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} hour${hours === 1 ? '' : 's'} ago`;
  const days = Math.floor(hours / 24);
  return `${days} day${days === 1 ? '' : 's'} ago`;
}

function formatCompact(n) {
  if (n >= 1000) {
    const value = n / 1000;
    const rounded = value >= 10 ? Math.round(value) : Math.round(value * 10) / 10;
    return `${rounded}K`;
  }
  return String(n);
}

function formatDelta(today, yesterday, unit) {
  const diff = today - yesterday;
  if (diff === 0) return `Same as yesterday`;
  const sign = diff > 0 ? '+' : '';
  return `${sign}${diff} ${unit} vs yesterday`;
}

function localDateKey(date) {
  const d = new Date(date);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function formatHourLabel(hour) {
  const period = hour >= 12 ? 'PM' : 'AM';
  const h12 = ((hour + 11) % 12) + 1;
  return `Peak: ${h12}:00 ${period}`;
}

function mapDashboardStatus(status) {
  return status === 'delayed' ? 'Delayed' : 'On Time';
}

function buildRecentActivities({ delayedBuses, recentTrips, recentBookings }) {
  const items = [];

  for (const bus of delayedBuses) {
    items.push({
      id: `bus-delay-${bus.busId}`,
      type: 'warning',
      message: `${bus.busId} delayed on ${bus.assignedRouteLabel || 'route'}`,
      time: formatRelativeTime(bus.updatedAt || bus.createdAt),
      at: new Date(bus.updatedAt || bus.createdAt).getTime(),
    });
  }

  for (const trip of recentTrips) {
    const type =
      trip.status === 'completed'
        ? 'success'
        : trip.status === 'cancelled'
          ? 'warning'
          : 'info';
    items.push({
      id: `trip-${trip._id}`,
      type,
      message: `${trip.busId} ${trip.status} · ${trip.routeLabel}`,
      time: formatRelativeTime(trip.updatedAt || trip.createdAt),
      at: new Date(trip.updatedAt || trip.createdAt).getTime(),
    });
  }

  for (const booking of recentBookings) {
    items.push({
      id: `booking-${booking._id}`,
      type: 'info',
      message: `${booking.userName} booked seat ${booking.seatNo}`,
      time: formatRelativeTime(booking.createdAt),
      at: new Date(booking.createdAt).getTime(),
    });
  }

  return items
    .sort((a, b) => b.at - a.at)
    .slice(0, 5)
    .map(({ id, type, message, time }) => ({ id, type, message, time }));
}

async function getStats(req, res) {
  try {
    const now = new Date();
    const todayStart = startOfDay(now);
    const yesterdayStart = addDays(todayStart, -1);
    const weekStart = addDays(todayStart, -6);
    const monthStart = startOfMonth(now);
    const dayType = dayTypeFor(now);

    const [
      totalBuses,
      activeRoutes,
      buses,
      trackingBuses,
      passengersToday,
      passengersYesterday,
      passengersMonth,
      tripsToday,
      tripsMonth,
      tripsYesterday,
      scheduleBlocks,
      delayedBuses,
      recentTrips,
      recentBookings,
      weekBookings,
      routeTripRows,
    ] = await Promise.all([
      Bus.countDocuments(),
      Route.countDocuments(),
      Bus.find().lean(),
      Bus.find({
        ...ONLINE_BUS,
        coordinates: { $exists: true, $ne: null },
      }).lean(),
      SeatBooking.countDocuments({ ...ACTIVE_BOOKING, createdAt: { $gte: todayStart } }),
      SeatBooking.countDocuments({
        ...ACTIVE_BOOKING,
        createdAt: { $gte: yesterdayStart, $lt: todayStart },
      }),
      SeatBooking.countDocuments({ ...ACTIVE_BOOKING, createdAt: { $gte: monthStart } }),
      Trip.countDocuments({ departureAt: { $gte: todayStart } }),
      Trip.countDocuments({ departureAt: { $gte: monthStart } }),
      Trip.countDocuments({
        departureAt: { $gte: yesterdayStart, $lt: todayStart },
      }),
      ScheduleBlock.find({ dayType }).lean(),
      Bus.find({ status: 'delayed' }).sort({ updatedAt: -1 }).limit(5).lean(),
      Trip.find().sort({ updatedAt: -1 }).limit(8).lean(),
      SeatBooking.find(ACTIVE_BOOKING).sort({ createdAt: -1 }).limit(8).lean(),
      SeatBooking.find({
        ...ACTIVE_BOOKING,
        createdAt: { $gte: weekStart },
      })
        .select('createdAt')
        .lean(),
      Trip.aggregate([
        { $match: { departureAt: { $gte: monthStart } } },
        {
          $group: {
            _id: '$routeLabel',
            trips: { $sum: 1 },
            completed: {
              $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] },
            },
            cancelled: {
              $sum: { $cond: [{ $eq: ['$status', 'cancelled'] }, 1, 0] },
            },
          },
        },
        { $sort: { trips: -1 } },
      ]),
    ]);

    const busesOnline = buses.filter((bus) => ['active', 'delayed'].includes(bus.status)).length;
    const busesOffline = totalBuses - busesOnline;
    const delayedOnline = buses.filter((bus) => bus.status === 'delayed').length;
    const onTimeRate =
      busesOnline > 0
        ? Math.round(((busesOnline - delayedOnline) / busesOnline) * 1000) / 10
        : 100;

    const frequencyMinutes = scheduleBlocks
      .map((block) => parseMinutes(block.frequency))
      .filter((n) => Number.isFinite(n) && n > 0);
    const averageWaitMinutes =
      frequencyMinutes.length > 0
        ? Math.round(
            frequencyMinutes.reduce((sum, n) => sum + n, 0) / frequencyMinutes.length,
          )
        : null;

    const weekDays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const bookingsByDay = new Map();
    const bookingsByHour = new Map();
    for (const booking of weekBookings) {
      const key = localDateKey(booking.createdAt);
      bookingsByDay.set(key, (bookingsByDay.get(key) || 0) + 1);
      if (booking.createdAt >= todayStart) {
        const hour = new Date(booking.createdAt).getHours();
        bookingsByHour.set(hour, (bookingsByHour.get(hour) || 0) + 1);
      }
    }

    const weeklyCounts = [];
    for (let i = 0; i < 7; i += 1) {
      const day = addDays(weekStart, i);
      const key = localDateKey(day);
      weeklyCounts.push({
        day: weekDays[day.getDay()],
        count: bookingsByDay.get(key) || 0,
      });
    }
    const weeklyMax = Math.max(...weeklyCounts.map((d) => d.count), 1);
    const weeklyPassengerTrends = weeklyCounts.map((d) => ({
      day: d.day,
      count: d.count,
      height: Math.max(8, Math.round((d.count / weeklyMax) * 100)),
    }));

    const routePerformance = routeTripRows.map((row) => {
      const decided = row.completed + row.cancelled;
      const percentage =
        decided > 0 ? Math.round((row.completed / decided) * 100) : row.trips > 0 ? 100 : 0;
      return {
        route: row._id || 'Unknown',
        percentage,
        trips: row.trips,
      };
    });

    let peakHour = null;
    let peakCount = 0;
    for (const [hour, count] of bookingsByHour) {
      if (count > peakCount) {
        peakHour = hour;
        peakCount = count;
      }
    }
    const peakLabel = peakHour == null ? 'No bookings yet' : formatHourLabel(peakHour);

    const recentActivities = buildRecentActivities({
      delayedBuses,
      recentTrips,
      recentBookings,
    });

    res.json({
      totalBuses,
      activeRoutes,
      dailyPassengers: passengersToday,
      busesOnline,
      changes: {
        totalBuses: `${totalBuses} in fleet`,
        activeRoutes: `${activeRoutes} registered`,
        dailyPassengers: formatDelta(passengersToday, passengersYesterday, 'bookings'),
        busesOnline: `${busesOffline} offline`,
      },
      recentActivities,
      activeBuses: trackingBuses.map((bus) => ({
        id: bus.busId,
        route: bus.assignedRouteLabel,
        status: mapDashboardStatus(bus.status),
        passengers: bus.passengers || 0,
        capacity: bus.capacity,
      })),
      quickStats: {
        onTimePerformance: `${onTimeRate}%`,
        totalTrips: formatCompact(tripsMonth),
        averageWaitTime:
          averageWaitMinutes != null ? `${averageWaitMinutes} min` : '—',
      },
      analytics: {
        keyMetrics: {
          onTimePerformance: `${onTimeRate}%`,
          monthlyPassengers: formatCompact(passengersMonth),
          dailyTrips: formatCompact(tripsToday),
          averageWaitTime:
            averageWaitMinutes != null ? `${averageWaitMinutes} min` : '—',
        },
        weeklyPassengerTrends,
        routePerformance,
        secondaryStats: {
          tripsToday: String(tripsToday),
          tripsTodayNote: formatDelta(tripsToday, tripsYesterday, 'trips'),
          activeBuses: String(busesOnline),
          activeBusesNote:
            busesOffline === 0 ? 'All buses online' : `${busesOffline} offline`,
          passengersToday: formatCompact(passengersToday),
          passengersTodayNote: peakLabel,
        },
      },
    });
  } catch (error) {
    console.error('getStats error:', error);
    res.status(500).json({ message: 'Failed to fetch stats' });
  }
}

module.exports = { getStats };
