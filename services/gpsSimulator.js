const fs = require('fs');
const path = require('path');
const Bus = require('../models/Bus');
const Route = require('../models/Route');
const { checkArrivalAlerts } = require('./arrivalNotifier');

const ROUTE_FILE = path.join(__dirname, '../data/gps/route3-mirpur.json');
const STEPS_BETWEEN_STOPS = 4;
const ASHULIA = { name: 'Ashulia Campus', lat: 23.9167, lng: 90.278 };

const simulatorsByBusId = new Map();
let demoBusId = null;

function loadDefaultRouteFile() {
  return JSON.parse(fs.readFileSync(ROUTE_FILE, 'utf8'));
}

function stopsHaveCoordinates(stops) {
  return (
    Array.isArray(stops) &&
    stops.length >= 2 &&
    stops.every(
      (stop) =>
        stop &&
        typeof stop.lat === 'number' &&
        typeof stop.lng === 'number' &&
        Number.isFinite(stop.lat) &&
        Number.isFinite(stop.lng),
    )
  );
}

function syntheticStopsFromNames(stopNames, routeLabel) {
  const names =
    Array.isArray(stopNames) && stopNames.length >= 2
      ? stopNames
      : ['Ashulia Campus', routeLabel || 'Destination'];

  return names.map((name, index) => ({
    name: typeof name === 'string' ? name : name?.name || `Stop ${index + 1}`,
    lat: ASHULIA.lat - index * 0.012,
    lng: ASHULIA.lng + index * 0.018,
  }));
}

function normalizeStops(rawStops) {
  return rawStops.map((stop, index) => ({
    name: stop.name || `Stop ${index + 1}`,
    lat: Number(stop.lat),
    lng: Number(stop.lng),
  }));
}

class GpsSimulator {
  constructor(io, config = null) {
    this.io = io;
    this.intervalMs = Number(process.env.GPS_INTERVAL_MS) || 3000;
    this.timer = null;
    this.pointIndex = 0;
    this.config = config;
    this.points = [];
    this.status = 'active';
    this.baseEta = 7;
  }

  applyConfig(config) {
    this.config = {
      busId: config.busId,
      routeId: config.routeId,
      routeLabel: config.routeLabel,
      stops: normalizeStops(config.stops),
    };
    this.points = this.buildPoints(this.config.stops);
    this.pointIndex = 0;
  }

  loadDefaultFile() {
    const data = loadDefaultRouteFile();
    this.applyConfig(data);
  }

  buildPoints(stops) {
    const points = [];

    stops.forEach((stop, index) => {
      if (index === 0) {
        points.push({ lat: stop.lat, lng: stop.lng, stopName: stop.name });
        return;
      }

      const previous = stops[index - 1];

      for (let step = 1; step <= STEPS_BETWEEN_STOPS; step += 1) {
        const progress = step / STEPS_BETWEEN_STOPS;
        points.push({
          lat: previous.lat + (stop.lat - previous.lat) * progress,
          lng: previous.lng + (stop.lng - previous.lng) * progress,
          stopName: step === STEPS_BETWEEN_STOPS ? stop.name : `Near ${stop.name}`,
        });
      }
    });

    return points;
  }

  getNextStop(currentLocation) {
    const stopNames = this.config.stops.map((stop) => stop.name);
    const currentIndex = stopNames.findIndex(
      (name) => currentLocation.includes(name) || name.includes(currentLocation),
    );

    if (currentIndex >= 0 && currentIndex < stopNames.length - 1) {
      return stopNames[currentIndex + 1];
    }

    return stopNames[stopNames.length - 1];
  }

  buildPayload(point) {
    const currentLocation = point.stopName;
    const nextStop = this.getNextStop(currentLocation);
    const etaMinutes = this.status === 'delayed' ? this.baseEta + 10 : this.baseEta;

    return {
      busId: this.config.busId,
      id: this.config.busId,
      route: this.config.routeLabel,
      coordinates: { lat: point.lat, lng: point.lng },
      currentLocation,
      nextStop,
      eta: `${etaMinutes} mins`,
      passengers: 35,
      capacity: 45,
      status: this.status,
      stops: this.config.stops.map((stop) => stop.name),
    };
  }

  async tick() {
    if (!this.config || this.points.length === 0) return;

    const point = this.points[this.pointIndex];
    const payload = this.buildPayload(point);

    this.io.emit('busLocationUpdated', payload);

    checkArrivalAlerts(this.io, payload);

    Bus.updateOne(
      { busId: this.config.busId },
      {
        coordinates: payload.coordinates,
        currentLocation: payload.currentLocation,
        nextStop: payload.nextStop,
        eta: payload.eta,
        status: this.status,
        passengers: payload.passengers,
        routeLabel: this.config.routeLabel,
      },
    ).catch((error) => {
      console.error('Failed to persist simulated bus location:', error.message);
    });

    this.pointIndex = (this.pointIndex + 1) % this.points.length;
  }

  start(config) {
    this.stop();
    if (config) {
      this.applyConfig(config);
    } else if (!this.config) {
      this.loadDefaultFile();
    } else {
      this.points = this.buildPoints(this.config.stops);
      this.pointIndex = 0;
    }

    this.status = 'active';
    this.tick();
    this.timer = setInterval(() => {
      this.tick();
    }, this.intervalMs);
    console.log(`GPS simulator started for ${this.config.busId} (${this.intervalMs}ms interval)`);
  }

  stop() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  setIntervalMs(intervalMs) {
    this.intervalMs = intervalMs;
    if (!this.timer) {
      return;
    }

    clearInterval(this.timer);
    this.timer = setInterval(() => {
      this.tick();
    }, this.intervalMs);
  }

  setStatus(status) {
    const previousStatus = this.status;
    this.status = status;

    if (previousStatus !== status) {
      this.io.emit('busStatusChanged', {
        busId: this.config.busId,
        status,
        message:
          status === 'delayed'
            ? `${this.config.busId} is delayed due to traffic`
            : `${this.config.busId} is back on schedule`,
      });

      Bus.updateOne({ busId: this.config.busId }, { status }).catch((error) => {
        console.error('Failed to persist bus status:', error.message);
      });
    }
  }

  getSnapshot() {
    if (!this.config || this.points.length === 0) {
      return null;
    }

    const currentIndex =
      (this.pointIndex - 1 + this.points.length) % this.points.length;
    const point = this.points[currentIndex];
    const payload = this.buildPayload(point);

    return {
      busId: this.config.busId,
      routeId: this.config.routeId,
      routeLabel: this.config.routeLabel,
      status: this.status,
      intervalMs: this.intervalMs,
      currentLocation: payload.currentLocation,
      nextStop: payload.nextStop,
      pointIndex: currentIndex,
      points: this.points,
      stopNames: this.config.stops.map((stop) => stop.name),
    };
  }
}

function registerSimulator(busId, simulator) {
  simulatorsByBusId.set(busId, simulator);
}

function getSimulator(busId) {
  return simulatorsByBusId.get(busId) || null;
}

function getGpsSimulator() {
  if (demoBusId && simulatorsByBusId.has(demoBusId)) {
    return simulatorsByBusId.get(demoBusId);
  }
  const first = simulatorsByBusId.values().next();
  return first.done ? null : first.value;
}

function stopForBus(busId, { markOffline = false } = {}) {
  const existing = simulatorsByBusId.get(busId);
  if (existing) {
    existing.stop();
    simulatorsByBusId.delete(busId);
  }

  if (markOffline) {
    Bus.updateOne(
      { busId },
      {
        status: 'offline',
        eta: 'N/A',
      },
    ).catch((error) => {
      console.error('Failed to mark bus offline after sim stop:', error.message);
    });
  }

  if (demoBusId === busId) {
    demoBusId = null;
  }
}

function startForTrip(io, tripConfig) {
  const busId = tripConfig.busId;
  stopForBus(busId);

  const simulator = new GpsSimulator(io);
  simulator.start(tripConfig);
  registerSimulator(busId, simulator);

  Bus.updateOne(
    { busId },
    {
      status: 'active',
      routeLabel: tripConfig.routeLabel,
    },
  ).catch((error) => {
    console.error('Failed to mark bus active for trip sim:', error.message);
  });

  return simulator;
}

async function resolveTripSimConfig(trip) {
  const route = await Route.findOne({ routeId: trip.routeId }).lean();
  let stops = route?.stops || [];

  if (trip.direction === 'return' && stops.length > 1) {
    stops = [...stops].reverse();
  }

  if (!stopsHaveCoordinates(stops)) {
    const file = loadDefaultRouteFile();
    if (trip.routeId === 'route-3' || trip.routeId === file.routeId) {
      console.warn(
        `Trip ${trip.busId}: route stops missing coords — using ${file.routeId} GPS file`,
      );
      stops = file.stops;
      if (trip.direction === 'return') {
        stops = [...stops].reverse();
      }
    } else {
      console.warn(
        `Trip ${trip.busId}: route stops missing coords — using synthetic path`,
      );
      const names = stops.map((s) => s.name).filter(Boolean);
      stops = syntheticStopsFromNames(names, trip.routeLabel);
    }
  }

  return {
    busId: trip.busId,
    routeId: trip.routeId,
    routeLabel: trip.routeLabel,
    stops: normalizeStops(stops),
  };
}

function startGpsSimulator(io) {
  const data = loadDefaultRouteFile();
  const simulator = new GpsSimulator(io);
  simulator.start(data);
  registerSimulator(data.busId, simulator);
  demoBusId = data.busId;
  return simulator;
}

/** Restart the always-on BUS-003 Route 3 demo after a BUS-003 trip sim ends. */
function restoreDefaultBus003(io) {
  const data = loadDefaultRouteFile();
  stopForBus(data.busId);
  const simulator = new GpsSimulator(io);
  simulator.start(data);
  registerSimulator(data.busId, simulator);
  demoBusId = data.busId;
  Bus.updateOne(
    { busId: data.busId },
    {
      status: 'active',
      routeLabel: data.routeLabel,
    },
  ).catch((error) => {
    console.error('Failed to restore BUS-003 after trip sim:', error.message);
  });
  return simulator;
}

module.exports = {
  GpsSimulator,
  startGpsSimulator,
  getGpsSimulator,
  getSimulator,
  startForTrip,
  stopForBus,
  resolveTripSimConfig,
  restoreDefaultBus003,
};
