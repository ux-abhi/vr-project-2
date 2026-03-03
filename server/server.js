const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const { v4: uuidv4 } = require('uuid');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST'],
  },
  pingTimeout: 60000,
  pingInterval: 25000,
});

// Serve static files from root
app.use(express.static(path.join(__dirname, '..')));

// Room management
const rooms = new Map();

class GameRoom {
  constructor(id, hostId) {
    this.id = id;
    this.hostId = hostId;
    this.players = new Map();
    this.gameState = 'waiting'; // waiting | playing | complete
    this.createdAt = Date.now();
    this.stateData = {};
  }

  addPlayer(socketId, playerData) {
    this.players.set(socketId, {
      id: socketId,
      name: playerData.name || `Player ${this.players.size + 1}`,
      position: { x: 0, y: 0, z: 0 },
      rotation: { x: 0, y: 0, z: 0 },
      currentState: 'INTRO',
      isHost: socketId === this.hostId,
      joinedAt: Date.now(),
    });
    return this.players.get(socketId);
  }

  removePlayer(socketId) {
    this.players.delete(socketId);
  }

  getPlayerCount() {
    return this.players.size;
  }

  toJSON() {
    return {
      id: this.id,
      hostId: this.hostId,
      players: Object.fromEntries(this.players),
      gameState: this.gameState,
      stateData: this.stateData,
    };
  }
}

// Cleanup stale rooms every 5 minutes
setInterval(() => {
  const now = Date.now();
  for (const [roomId, room] of rooms) {
    if (room.getPlayerCount() === 0 && now - room.createdAt > 300000) {
      rooms.delete(roomId);
      console.log(`Cleaned up stale room: ${roomId}`);
    }
  }
}, 300000);

io.on('connection', (socket) => {
  console.log(`Player connected: ${socket.id}`);
  let currentRoomId = null;

  // Create a new room
  socket.on('create-room', (data, callback) => {
    const roomId = uuidv4().slice(0, 8);
    const room = new GameRoom(roomId, socket.id);
    const player = room.addPlayer(socket.id, data || {});
    rooms.set(roomId, room);
    currentRoomId = roomId;

    socket.join(roomId);
    console.log(`Room created: ${roomId} by ${socket.id}`);

    callback({
      success: true,
      roomId,
      player,
      room: room.toJSON(),
    });
  });

  // Join an existing room
  socket.on('join-room', (data, callback) => {
    const { roomId } = data;
    const room = rooms.get(roomId);

    if (!room) {
      callback({ success: false, error: 'Room not found' });
      return;
    }

    if (room.getPlayerCount() >= 2) {
      callback({ success: false, error: 'Room is full' });
      return;
    }

    if (room.gameState !== 'waiting') {
      callback({ success: false, error: 'Game already in progress' });
      return;
    }

    const player = room.addPlayer(socket.id, data);
    currentRoomId = roomId;
    socket.join(roomId);

    console.log(`Player ${socket.id} joined room: ${roomId}`);

    // Notify the host
    socket.to(roomId).emit('player-joined', {
      player,
      room: room.toJSON(),
    });

    callback({
      success: true,
      roomId,
      player,
      room: room.toJSON(),
    });
  });

  // Start the game (host only)
  socket.on('start-game', (callback) => {
    if (!currentRoomId) return;
    const room = rooms.get(currentRoomId);
    if (!room || room.hostId !== socket.id) return;

    room.gameState = 'playing';
    io.to(currentRoomId).emit('game-started', { room: room.toJSON() });

    if (typeof callback === 'function') {
      callback({ success: true });
    }
  });

  // Player position/state update (sent frequently)
  socket.on('player-update', (data) => {
    if (!currentRoomId) return;
    const room = rooms.get(currentRoomId);
    if (!room) return;

    const player = room.players.get(socket.id);
    if (!player) return;

    // Update player data
    if (data.position) player.position = data.position;
    if (data.rotation) player.rotation = data.rotation;
    if (data.currentState) player.currentState = data.currentState;
    if (data.animationState) player.animationState = data.animationState;

    // Broadcast to other players in the room
    socket.to(currentRoomId).emit('player-updated', {
      playerId: socket.id,
      ...data,
      timestamp: Date.now(),
    });
  });

  // Game state synchronization
  socket.on('game-state-change', (data) => {
    if (!currentRoomId) return;
    const room = rooms.get(currentRoomId);
    if (!room) return;

    room.stateData = { ...room.stateData, ...data };

    // Broadcast to all other players
    socket.to(currentRoomId).emit('game-state-changed', {
      playerId: socket.id,
      ...data,
      timestamp: Date.now(),
    });
  });

  // Item interaction sync
  socket.on('item-interaction', (data) => {
    if (!currentRoomId) return;
    socket.to(currentRoomId).emit('item-interacted', {
      playerId: socket.id,
      ...data,
      timestamp: Date.now(),
    });
  });

  // Chat / voice cue sync
  socket.on('player-action', (data) => {
    if (!currentRoomId) return;
    socket.to(currentRoomId).emit('player-acted', {
      playerId: socket.id,
      ...data,
      timestamp: Date.now(),
    });
  });

  // Disconnect handling
  socket.on('disconnect', () => {
    console.log(`Player disconnected: ${socket.id}`);

    if (currentRoomId) {
      const room = rooms.get(currentRoomId);
      if (room) {
        room.removePlayer(socket.id);

        // Notify remaining players
        io.to(currentRoomId).emit('player-left', {
          playerId: socket.id,
          room: room.toJSON(),
        });

        // Clean up empty rooms
        if (room.getPlayerCount() === 0) {
          rooms.delete(currentRoomId);
          console.log(`Room deleted (empty): ${currentRoomId}`);
        }
      }
    }
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`VR First Aid Training Server running on port ${PORT}`);
  console.log(`Open http://localhost:${PORT} in your browser`);
});
