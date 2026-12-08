const Bus = require('../models/Bus');

function formatDate(date) {
  return date.toISOString().split('T')[0];
}

function formatBusForAdmin(bus) {
  return {
    id: bus.busId,
    busId: bus.busId,
    model: bus.model,
    capacity: bus.capacity,
    status: bus.status,
    assignedRoute: bus.assignedRouteLabel,
    assignedRouteId: bus.assignedRouteId,
    registrationNumber: bus.registrationNumber,
    lastMaintenance: formatDate(bus.lastMaintenance),
  };
}

function formatBusForTracking(bus) {
  return {
    id: bus.busId,
    busId: bus.busId,
    route: bus.routeLabel || bus.assignedRouteLabel,
    currentLocation: bus.currentLocation || 'Unknown',
    nextStop: bus.nextStop || 'Unknown',
    eta: bus.eta || 'N/A',
    passengers: bus.passengers,
    capacity: bus.capacity,
    status: bus.status,
    coordinates: bus.coordinates || null,
  };
}

async function getAllBuses(req, res) {
  try {
    const buses = await Bus.find().sort({ busId: 1 }).lean();
    res.json(buses.map(formatBusForAdmin));
  } catch (error) {
    console.error('getAllBuses error:', error);
    res.status(500).json({ message: 'Failed to fetch buses' });
  }
}

async function getActiveBuses(req, res) {
  try {
    const buses = await Bus.find({
      status: { $in: ['active', 'delayed'] },
      coordinates: { $exists: true, $ne: null },
    })
      .sort({ busId: 1 })
      .lean();

    res.json(buses.map(formatBusForTracking));
  } catch (error) {
    console.error('getActiveBuses error:', error);
    res.status(500).json({ message: 'Failed to fetch active buses' });
  }
}

async function createBus(req, res) {
  try {
    const {
      busId,
      model,
      capacity,
      status,
      assignedRouteId,
      assignedRoute,
      registrationNumber,
      lastMaintenance,
    } = req.body;

    if (!busId || !model || !capacity || !assignedRouteId || !registrationNumber) {
      return res.status(400).json({ message: 'Missing required bus fields' });
    }

    const exists = await Bus.findOne({ busId });
    if (exists) {
      return res.status(409).json({ message: 'Bus ID already exists' });
    }

    const bus = await Bus.create({
      busId,
      model,
      capacity,
      status: status || 'active',
      assignedRouteId,
      assignedRouteLabel: assignedRoute || assignedRouteId,
      registrationNumber,
      lastMaintenance: lastMaintenance ? new Date(lastMaintenance) : new Date(),
    });

    res.status(201).json(formatBusForAdmin(bus));
  } catch (error) {
    console.error('createBus error:', error);
    res.status(500).json({ message: 'Failed to create bus' });
  }
}

async function updateBus(req, res) {
  try {
    const { busId } = req.params;
    const updates = { ...req.body };

    if (updates.assignedRoute) {
      updates.assignedRouteLabel = updates.assignedRoute;
      delete updates.assignedRoute;
    }

    if (updates.lastMaintenance) {
      updates.lastMaintenance = new Date(updates.lastMaintenance);
    }

    delete updates.busId;
    delete updates.id;

    const bus = await Bus.findOneAndUpdate({ busId }, updates, {
      returnDocument: 'after',
      runValidators: true,
    });

    if (!bus) {
      return res.status(404).json({ message: 'Bus not found' });
    }

    res.json(formatBusForAdmin(bus));
  } catch (error) {
    console.error('updateBus error:', error);
    res.status(500).json({ message: 'Failed to update bus' });
  }
}

async function deleteBus(req, res) {
  try {
    const bus = await Bus.findOneAndDelete({ busId: req.params.busId });

    if (!bus) {
      return res.status(404).json({ message: 'Bus not found' });
    }

    res.json({ message: 'Bus deleted' });
  } catch (error) {
    console.error('deleteBus error:', error);
    res.status(500).json({ message: 'Failed to delete bus' });
  }
}

module.exports = {
  getAllBuses,
  getActiveBuses,
  createBus,
  updateBus,
  deleteBus,
};
