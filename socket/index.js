const { sessions } = require('../middleware/auth');

function initSocket(io) {
  io.on('connection', (socket) => {
    console.log(`User connected: ${socket.id}`);

    socket.on('authenticate', ({ token }) => {
      if (!token) {
        return;
      }

      const session = sessions.get(token);

      if (!session || session.expires < Date.now()) {
        if (session) {
          sessions.delete(token);
        }
        socket.emit('authError', { message: 'Invalid or expired session' });
        return;
      }

      socket.data.userId = session.user.id;
      socket.join(`user:${session.user.id}`);
      socket.emit('authenticated', { userId: session.user.id });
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
