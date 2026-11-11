function tripRoom(tripId) {
  return `trip:${String(tripId)}`;
}

function emitSeatsUpdated(io, tripId) {
  if (!io) return;
  const id = String(tripId);
  io.to(tripRoom(id)).emit('seatsUpdated', { tripId: id });
}

function emitTripStatusChanged(io, trip, message) {
  if (!io) return;
  const payload = {
    tripId: String(trip._id || trip.id),
    busId: trip.busId,
    direction: trip.direction,
    status: trip.status,
    message:
      message ||
      `Trip ${trip.busId} (${trip.direction}) is now ${trip.status}`,
  };
  io.emit('tripStatusChanged', payload);
}

module.exports = {
  tripRoom,
  emitSeatsUpdated,
  emitTripStatusChanged,
};
