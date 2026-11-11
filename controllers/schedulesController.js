const Schedule = require('../models/Schedule');

async function getSchedules(req, res) {
  try {
    const { dayType } = req.query;

    if (!dayType || !['weekday', 'weekend'].includes(dayType)) {
      return res.status(400).json({ message: 'dayType query param must be weekday or weekend' });
    }

    const schedules = await Schedule.find({ dayType }).sort({ departure: 1 }).lean();

    res.json(
      schedules.map((schedule) => ({
        route: schedule.routeLabel,
        routeId: schedule.routeId,
        departure: schedule.departure,
        from: schedule.from,
        to: schedule.to,
        frequency: schedule.frequency,
      })),
    );
  } catch (error) {
    console.error('getSchedules error:', error);
    res.status(500).json({ message: 'Failed to fetch schedules' });
  }
}

module.exports = { getSchedules };
