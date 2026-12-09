const ScheduleBlock = require('../models/ScheduleBlock');

const ALLOWED_DAY_TYPES = new Set(['weekday', 'weekend']);

function mongooseClientMessage(error) {
  if (error?.name === 'ValidationError') {
    const first = Object.values(error.errors || {})[0];
    return first?.message || 'Validation failed';
  }
  if (error?.name === 'CastError') {
    return `Invalid ${error.path || 'value'}`;
  }
  return null;
}

function formatScheduleBlock(block) {
  return {
    id: block._id.toString(),
    route: block.routeLabel,
    routeId: block.routeId,
    dayType: block.dayType,
    startTime: block.startTime,
    endTime: block.endTime,
    frequency: block.frequency,
    totalTrips: block.totalTrips,
    busesRequired: block.busesRequired,
  };
}

async function getScheduleBlocks(req, res) {
  try {
    const filter = {};
    if (req.query.dayType) {
      filter.dayType = req.query.dayType;
    }

    const blocks = await ScheduleBlock.find(filter).sort({ routeLabel: 1 }).lean();
    res.json(blocks.map(formatScheduleBlock));
  } catch (error) {
    console.error('getScheduleBlocks error:', error);
    res.status(500).json({ message: 'Failed to fetch schedule blocks' });
  }
}

async function createScheduleBlock(req, res) {
  try {
    const { route, routeId, dayType, startTime, endTime, frequency, totalTrips, busesRequired } =
      req.body;

    if (!route || !routeId || !dayType || !startTime || !endTime) {
      return res.status(400).json({ message: 'Missing required schedule fields' });
    }

    if (!ALLOWED_DAY_TYPES.has(dayType)) {
      return res.status(400).json({ message: 'dayType must be weekday or weekend' });
    }

    const block = await ScheduleBlock.create({
      routeLabel: route,
      routeId,
      dayType,
      startTime,
      endTime,
      frequency: String(frequency),
      totalTrips: totalTrips ?? 0,
      busesRequired: busesRequired ?? 1,
    });

    res.status(201).json(formatScheduleBlock(block));
  } catch (error) {
    const clientMessage = mongooseClientMessage(error);
    if (clientMessage) {
      return res.status(400).json({ message: clientMessage });
    }
    console.error('createScheduleBlock error:', error);
    res.status(500).json({ message: 'Failed to create schedule block' });
  }
}

async function updateScheduleBlock(req, res) {
  try {
    const updates = { ...req.body };

    if (updates.dayType != null && !ALLOWED_DAY_TYPES.has(updates.dayType)) {
      return res.status(400).json({ message: 'dayType must be weekday or weekend' });
    }

    if (updates.route) {
      updates.routeLabel = updates.route;
      delete updates.route;
    }

    delete updates.id;

    const block = await ScheduleBlock.findByIdAndUpdate(req.params.id, updates, {
      returnDocument: 'after',
      runValidators: true,
    });

    if (!block) {
      return res.status(404).json({ message: 'Schedule block not found' });
    }

    res.json(formatScheduleBlock(block));
  } catch (error) {
    const clientMessage = mongooseClientMessage(error);
    if (clientMessage) {
      return res.status(400).json({ message: clientMessage });
    }
    console.error('updateScheduleBlock error:', error);
    res.status(500).json({ message: 'Failed to update schedule block' });
  }
}

async function deleteScheduleBlock(req, res) {
  try {
    const block = await ScheduleBlock.findByIdAndDelete(req.params.id);

    if (!block) {
      return res.status(404).json({ message: 'Schedule block not found' });
    }

    res.json({ message: 'Schedule block deleted' });
  } catch (error) {
    console.error('deleteScheduleBlock error:', error);
    res.status(500).json({ message: 'Failed to delete schedule block' });
  }
}

module.exports = {
  getScheduleBlocks,
  createScheduleBlock,
  updateScheduleBlock,
  deleteScheduleBlock,
};
