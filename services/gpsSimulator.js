const fs = require('fs');
const path = require('path');
const Bus = require('../models/Bus');
const { checkArrivalAlerts } = require('./arrivalNotifier');

const ROUTE_FILE = path.join(__dirname, '../data/gps/route3-mirpur.json');
const STEPS_BETWEEN_STOPS = 4;

class GpsSimulator {
  constructor(io) {
    this.io = io;
    this.intervalMs = Number(process.env.GPS_INTERVAL_MS) || 3000;
    this.timer = null;
    this.pointIndex = 0;
    this.config = null;
    this.points = [];
    this.status = 'active';
    this.baseEta = 7;
  }

  load() {
    const data = JSON.parse(fs.readFileSync(ROUTE_FILE, 'utf8'));
    this.config = data;
    this.points = this.buildPoints(data.stops);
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
    };
  }

  async tick() {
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
      },
    ).catch((error) => {
      console.error('Failed to persist simulated bus location:', error.message);
    });

    this.pointIndex = (this.pointIndex + 1) % this.points.length;
  }

  start() {
    this.load();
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

    // tick() advances pointIndex after emitting, so the last published
    // location is the previous index.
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

let simulator = null;

function startGpsSimulator(io) {
  simulator = new GpsSimulator(io);
  simulator.start();
  return simulator;
}

function getGpsSimulator() {
  return simulator;
}

module.exports = { startGpsSimulator, getGpsSimulator };
