const mongoose = require('mongoose');
const { getSession } = require('../middleware/auth');

function initSocket(io) {
  io.on('connection', (socket) => {
    console.log(`User connected: ${socket.id}`);

    socket.on('authenticate', async ({ token }) => {
      try {
        if (!token) {
          return;
        }

        const session = await getSession(token);

        if (!session) {
          socket.emit('authError', { message: 'Invalid or expired session' });
          return;
        }

        socket.data.userId = session.user.id;
        socket.join(`user:${session.user.id}`);
        socket.emit('authenticated', { userId: session.user.id });
      } catch (error) {
        console.error('socket authenticate error:', error);
        socket.emit('authError', { message: 'Auth failed' });
      }
    });

    socket.on('joinTrip', ({ tripId } = {}) => {
      if (!tripId || !mongoose.Types.ObjectId.isValid(tripId)) {
        socket.emit('joinTripError', { message: 'Invalid tripId' });
        return;
      }
      const room = `trip:${tripId}`;
      socket.join(room);
      socket.emit('joinedTrip', { tripId: String(tripId) });
    });

    socket.on('leaveTrip', ({ tripId } = {}) => {
      if (!tripId) return;
      socket.leave(`trip:${tripId}`);
      socket.emit('leftTrip', { tripId: String(tripId) });
    });

    socket.on('updateLocation', (data) => {
      io.emit('busLocationUpdated', data);
    });

    socket.on('disconnect', () => {
      console.log(`User disconnected: ${socket.id}`);
    });
  });
}

module.exports = initSocket;
