const Route = require('../models/Route');

function formatRoute(route) {
  return {
    id: route.numericId,
    routeId: route.routeId,
    name: route.name,
    stops: route.stops.map((stop) => stop.name),
    duration: route.duration,
    frequency: route.frequencyLabel,
    frequencyShort: route.frequency,
    capacity: route.capacityLabel,
    capacitySeats: route.capacity,
    color: route.color,
    distance: route.distance,
    activeBuses: route.activeBuses,
    totalBuses: route.totalBuses,
    activeDays: route.activeDays,
  };
}

function mapRouteStops(stopNames) {
  return stopNames.map((name, index) => ({
    name,
    order: index + 1,
  }));
}

async function getRoutes(req, res) {
  try {
    const routes = await Route.find().sort({ numericId: 1 }).lean();
    res.json(routes.map(formatRoute));
  } catch (error) {
    console.error('getRoutes error:', error);
    res.status(500).json({ message: 'Failed to fetch routes' });
  }
}

async function createRoute(req, res) {
  try {
    const {
      name,
      stops,
      duration,
      frequencyShort,
      frequency,
      capacitySeats,
      capacity,
      color,
      distance,
      activeBuses,
      totalBuses,
    } = req.body;

    if (!name || !stops?.length || !duration) {
      return res.status(400).json({ message: 'Missing required route fields' });
    }

    const lastRoute = await Route.findOne().sort({ numericId: -1 }).lean();
    const numericId = (lastRoute?.numericId || 0) + 1;
    const routeId = `route-${numericId}`;
    const seats = capacitySeats || 50;

    const route = await Route.create({
      routeId,
      numericId,
      name,
      stops: mapRouteStops(stops),
      duration,
      frequency: frequencyShort || frequency || '20 mins',
      frequencyLabel: frequency || `Every ${frequencyShort || '20 mins'}`,
      capacity: seats,
      capacityLabel: capacity || `${seats} seats`,
      color: color || 'from-blue-500 to-green-600',
      distance: distance || '20 km',
      activeBuses: activeBuses ?? 0,
      totalBuses: totalBuses ?? 0,
      activeDays: ['weekday', 'weekend'],
    });

    res.status(201).json(formatRoute(route));
  } catch (error) {
    console.error('createRoute error:', error);
    res.status(500).json({ message: 'Failed to create route' });
  }
}

async function updateRoute(req, res) {
  try {
    const numericId = Number(req.params.id);
    const existing = await Route.findOne({ numericId });

    if (!existing) {
      return res.status(404).json({ message: 'Route not found' });
    }

    const updates = { ...req.body };

    if (updates.stops) {
      updates.stops = mapRouteStops(updates.stops);
    }

    if (updates.frequencyShort) {
      updates.frequency = updates.frequencyShort;
      delete updates.frequencyShort;
    }

    if (updates.frequency && !updates.frequencyLabel) {
      updates.frequencyLabel = updates.frequency;
    }

    if (updates.capacitySeats) {
      updates.capacity = updates.capacitySeats;
      delete updates.capacitySeats;
    }

    if (updates.capacity && !updates.capacityLabel?.includes('seats')) {
      updates.capacityLabel = updates.capacity;
    }

    delete updates.id;
    delete updates.routeId;
    delete updates.numericId;

    const route = await Route.findOneAndUpdate({ numericId }, updates, {
      returnDocument: 'after',
      runValidators: true,
    });

    res.json(formatRoute(route));
  } catch (error) {
    console.error('updateRoute error:', error);
    res.status(500).json({ message: 'Failed to update route' });
  }
}

async function deleteRoute(req, res) {
  try {
    const route = await Route.findOneAndDelete({ numericId: Number(req.params.id) });

    if (!route) {
      return res.status(404).json({ message: 'Route not found' });
    }

    res.json({ message: 'Route deleted' });
  } catch (error) {
    console.error('deleteRoute error:', error);
    res.status(500).json({ message: 'Failed to delete route' });
  }
}

module.exports = { getRoutes, createRoute, updateRoute, deleteRoute };
