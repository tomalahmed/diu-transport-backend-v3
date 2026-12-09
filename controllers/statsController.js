const Bus = require('../models/Bus');
const Route = require('../models/Route');

const DEMO_RECENT_ACTIVITIES = [
  { id: 1, type: 'info', message: 'BUS-001 completed Route 1', time: '5 mins ago' },
  { id: 2, type: 'warning', message: 'BUS-003 delayed by 10 minutes', time: '12 mins ago' },
  { id: 3, type: 'success', message: 'Fleet check completed for Route 2', time: '1 hour ago' },
  { id: 4, type: 'info', message: 'Schedule updated for Route 3', time: '2 hours ago' },
  { id: 5, type: 'warning', message: 'BUS-005 maintenance scheduled', time: '3 hours ago' },
];

function mapDashboardStatus(status) {
  return status === 'delayed' ? 'Delayed' : 'On Time';
}

async function getStats(req, res) {
  try {
    const [totalBuses, activeRoutes, buses, trackingBuses] = await Promise.all([
      Bus.countDocuments(),
      Route.countDocuments(),
      Bus.find().lean(),
      Bus.find({
        status: { $in: ['active', 'delayed'] },
        coordinates: { $exists: true, $ne: null },
      }).lean(),
    ]);

    const busesOnline = buses.filter((bus) => ['active', 'delayed'].includes(bus.status)).length;
    const busesOffline = totalBuses - busesOnline;
    const dailyPassengers = trackingBuses.reduce((sum, bus) => sum + (bus.passengers || 0), 0) * 12;

    res.json({
      totalBuses,
      activeRoutes,
      dailyPassengers,
      busesOnline,
      changes: {
        totalBuses: '+2 from last month',
        activeRoutes: 'All operational',
        dailyPassengers: '+12% from yesterday',
        busesOnline: `${busesOffline} offline`,
      },
      recentActivities: DEMO_RECENT_ACTIVITIES,
      activeBuses: trackingBuses.map((bus) => ({
        id: bus.busId,
        route: bus.assignedRouteLabel,
        status: mapDashboardStatus(bus.status),
        passengers: bus.passengers,
        capacity: bus.capacity,
      })),
      quickStats: {
        onTimePerformance: '98.5%',
        totalTrips: '45.2K',
        averageWaitTime: '12 min',
      },
      demo: {
        recentActivities: true,
        quickStats: true,
        changes: true,
      },
    });
  } catch (error) {
    console.error('getStats error:', error);
    res.status(500).json({ message: 'Failed to fetch stats' });
  }
}

module.exports = { getStats };
