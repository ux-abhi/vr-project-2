import * as THREE from 'three';

/**
 * NetworkManager - handles Socket.io WebSocket communication for multiplayer.
 * Manages room creation, joining, state synchronization, and remote player rendering.
 */
export class NetworkManager {
  constructor(scene, cameraRig) {
    this.scene = scene;
    this.cameraRig = cameraRig;
    this.socket = null;
    this.roomId = null;
    this.playerId = null;
    this.isHost = false;
    this.connected = false;
    this.remotePlayers = new Map();
    this.listeners = new Map();
    this.updateInterval = null;
    this.lastSentPosition = null;
    this.sendRate = 1000 / 20; // 20 updates per second
    this.lastSendTime = 0;
  }

  /**
   * Connect to the WebSocket server
   */
  connect(serverUrl) {
    return new Promise((resolve, reject) => {
      if (typeof io === 'undefined') {
        reject(new Error('Socket.io client not loaded'));
        return;
      }

      this.socket = io(serverUrl || window.location.origin, {
        transports: ['websocket', 'polling'],
        reconnection: true,
        reconnectionAttempts: 5,
        reconnectionDelay: 1000,
      });

      this.socket.on('connect', () => {
        this.connected = true;
        this.playerId = this.socket.id;
        console.log('Connected to server:', this.playerId);
        resolve(this.socket);
      });

      this.socket.on('connect_error', (err) => {
        console.error('Connection error:', err.message);
        reject(err);
      });

      this.socket.on('disconnect', () => {
        this.connected = false;
        console.log('Disconnected from server');
        this._emit('disconnected');
      });

      // Listen for remote player events
      this._setupEventListeners();
    });
  }

  _setupEventListeners() {
    // Player joined the room
    this.socket.on('player-joined', (data) => {
      console.log('Player joined:', data.player.name);
      this._createRemotePlayer(data.player);
      this._emit('player-joined', data);
    });

    // Player left
    this.socket.on('player-left', (data) => {
      console.log('Player left:', data.playerId);
      this._removeRemotePlayer(data.playerId);
      this._emit('player-left', data);
    });

    // Player position/state update
    this.socket.on('player-updated', (data) => {
      this._updateRemotePlayer(data);
    });

    // Game started
    this.socket.on('game-started', (data) => {
      console.log('Game started!');
      this._emit('game-started', data);
    });

    // Game state changed
    this.socket.on('game-state-changed', (data) => {
      this._emit('game-state-changed', data);
    });

    // Item interaction
    this.socket.on('item-interacted', (data) => {
      this._emit('item-interacted', data);
    });

    // Player action
    this.socket.on('player-acted', (data) => {
      this._emit('player-acted', data);
    });
  }

  /**
   * Create a new game room (host)
   */
  createRoom(playerName) {
    return new Promise((resolve, reject) => {
      if (!this.socket) {
        reject(new Error('Not connected'));
        return;
      }

      this.socket.emit('create-room', { name: playerName }, (response) => {
        if (response.success) {
          this.roomId = response.roomId;
          this.isHost = true;
          console.log('Room created:', this.roomId);
          resolve(response);
        } else {
          reject(new Error(response.error || 'Failed to create room'));
        }
      });
    });
  }

  /**
   * Join an existing room (guest)
   */
  joinRoom(roomId, playerName) {
    return new Promise((resolve, reject) => {
      if (!this.socket) {
        reject(new Error('Not connected'));
        return;
      }

      this.socket.emit('join-room', { roomId, name: playerName }, (response) => {
        if (response.success) {
          this.roomId = response.roomId;
          this.isHost = false;
          console.log('Joined room:', this.roomId);

          // Create meshes for existing players in the room
          for (const [id, player] of Object.entries(response.room.players)) {
            if (id !== this.playerId) {
              this._createRemotePlayer(player);
            }
          }

          resolve(response);
        } else {
          reject(new Error(response.error || 'Failed to join room'));
        }
      });
    });
  }

  /**
   * Start the game (host only)
   */
  startGame() {
    return new Promise((resolve, reject) => {
      if (!this.socket || !this.isHost) {
        reject(new Error('Only the host can start the game'));
        return;
      }

      this.socket.emit('start-game', (response) => {
        if (response && response.success) {
          resolve();
        } else {
          reject(new Error('Failed to start game'));
        }
      });
    });
  }

  /**
   * Send local player position and rotation
   */
  sendPlayerUpdate(additionalData) {
    if (!this.socket || !this.connected || !this.roomId) return;

    const now = performance.now();
    if (now - this.lastSendTime < this.sendRate) return;
    this.lastSendTime = now;

    const pos = this.cameraRig.position;
    const rot = this.cameraRig.rotation;

    const data = {
      position: { x: pos.x, y: pos.y, z: pos.z },
      rotation: { x: rot.x, y: rot.y, z: rot.z },
      ...additionalData,
    };

    this.socket.emit('player-update', data);
  }

  /**
   * Send a game state change event
   */
  sendGameStateChange(stateData) {
    if (!this.socket || !this.connected || !this.roomId) return;
    this.socket.emit('game-state-change', stateData);
  }

  /**
   * Send item interaction event
   */
  sendItemInteraction(itemData) {
    if (!this.socket || !this.connected || !this.roomId) return;
    this.socket.emit('item-interaction', itemData);
  }

  /**
   * Send player action event
   */
  sendPlayerAction(actionData) {
    if (!this.socket || !this.connected || !this.roomId) return;
    this.socket.emit('player-action', actionData);
  }

  // ─── Remote Player Rendering ──────────────────────────────

  _createRemotePlayer(playerData) {
    const id = playerData.id;
    if (this.remotePlayers.has(id)) return;

    // Create a simple avatar for the remote player
    const group = new THREE.Group();

    // Body
    const bodyGeo = new THREE.CapsuleGeometry(0.25, 0.8, 4, 8);
    const bodyMat = new THREE.MeshStandardMaterial({
      color: 0xff8800,
      roughness: 0.6,
      metalness: 0.2,
      emissive: 0x331100,
      emissiveIntensity: 0.1,
    });
    const body = new THREE.Mesh(bodyGeo, bodyMat);
    body.position.y = 0.9;
    body.castShadow = true;
    group.add(body);

    // Head
    const headGeo = new THREE.SphereGeometry(0.18, 16, 12);
    const headMat = new THREE.MeshStandardMaterial({
      color: 0xffcc88,
      roughness: 0.5,
    });
    const head = new THREE.Mesh(headGeo, headMat);
    head.position.y = 1.55;
    head.castShadow = true;
    group.add(head);

    // Name label
    const labelCanvas = document.createElement('canvas');
    labelCanvas.width = 256;
    labelCanvas.height = 64;
    const lCtx = labelCanvas.getContext('2d');
    lCtx.fillStyle = 'rgba(0, 0, 0, 0.6)';
    lCtx.beginPath();
    lCtx.roundRect(4, 4, 248, 56, 8);
    lCtx.fill();
    lCtx.fillStyle = '#ffffff';
    lCtx.font = 'bold 24px "Segoe UI", sans-serif';
    lCtx.textAlign = 'center';
    lCtx.textBaseline = 'middle';
    lCtx.fillText(playerData.name || 'Partner', 128, 32);

    const labelTex = new THREE.CanvasTexture(labelCanvas);
    const labelGeo = new THREE.PlaneGeometry(0.6, 0.15);
    const labelMat = new THREE.MeshBasicMaterial({
      map: labelTex,
      transparent: true,
      depthTest: false,
    });
    const label = new THREE.Mesh(labelGeo, labelMat);
    label.position.y = 1.9;
    label.renderOrder = 100;
    group.add(label);

    // Glow ring around feet
    const ringGeo = new THREE.RingGeometry(0.3, 0.4, 32);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xff8800,
      transparent: true,
      opacity: 0.4,
      side: THREE.DoubleSide,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.02;
    group.add(ring);

    // Set initial position
    if (playerData.position) {
      group.position.set(
        playerData.position.x,
        playerData.position.y,
        playerData.position.z
      );
    }

    this.scene.add(group);

    this.remotePlayers.set(id, {
      group,
      label,
      ring,
      targetPosition: new THREE.Vector3(),
      targetRotation: new THREE.Euler(),
      data: playerData,
    });
  }

  _removeRemotePlayer(playerId) {
    const remote = this.remotePlayers.get(playerId);
    if (remote) {
      this.scene.remove(remote.group);
      remote.group.traverse((child) => {
        if (child.geometry) child.geometry.dispose();
        if (child.material) {
          if (child.material.map) child.material.map.dispose();
          child.material.dispose();
        }
      });
      this.remotePlayers.delete(playerId);
    }
  }

  _updateRemotePlayer(data) {
    const remote = this.remotePlayers.get(data.playerId);
    if (!remote) return;

    if (data.position) {
      remote.targetPosition.set(data.position.x, data.position.y, data.position.z);
    }
    if (data.rotation) {
      remote.targetRotation.set(data.rotation.x, data.rotation.y, data.rotation.z);
    }
    if (data.currentState) {
      remote.data.currentState = data.currentState;
    }
  }

  /**
   * Smooth interpolation update for remote players
   */
  update(dt) {
    const lerpFactor = Math.min(1, dt * 10);

    for (const [id, remote] of this.remotePlayers) {
      // Smooth position interpolation
      remote.group.position.lerp(remote.targetPosition, lerpFactor);

      // Smooth rotation interpolation
      const currentRot = remote.group.rotation;
      currentRot.x += (remote.targetRotation.x - currentRot.x) * lerpFactor;
      currentRot.y += (remote.targetRotation.y - currentRot.y) * lerpFactor;
      currentRot.z += (remote.targetRotation.z - currentRot.z) * lerpFactor;

      // Billboard the name label toward local camera
      if (remote.label && this.cameraRig) {
        remote.label.lookAt(
          this.cameraRig.position.x,
          remote.label.position.y + remote.group.position.y,
          this.cameraRig.position.z
        );
      }

      // Animate glow ring
      if (remote.ring) {
        remote.ring.material.opacity = 0.2 + 0.2 * Math.sin(performance.now() * 0.003);
      }
    }
  }

  // ─── Event system ──────────────────────────────────────────

  on(event, callback) {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, []);
    }
    this.listeners.get(event).push(callback);
  }

  _emit(event, data) {
    const callbacks = this.listeners.get(event);
    if (callbacks) {
      for (const cb of callbacks) {
        cb(data);
      }
    }
  }

  /**
   * Disconnect and cleanup
   */
  disconnect() {
    if (this.socket) {
      this.socket.disconnect();
      this.socket = null;
    }
    for (const [id] of this.remotePlayers) {
      this._removeRemotePlayer(id);
    }
    this.remotePlayers.clear();
    this.connected = false;
    this.roomId = null;
  }

  /**
   * Check URL for room ID parameter (for join-via-link)
   */
  static getRoomIdFromURL() {
    const params = new URLSearchParams(window.location.search);
    return params.get('room');
  }
}
