import * as THREE from 'three';
import { CONFIG } from './config.js';

// Core
import { SceneManager } from './core/SceneManager.js';
import { InputManager } from './core/InputManager.js';
import { StateManager } from './core/StateManager.js';
import { AudioManager } from './core/AudioManager.js';
import { NetworkManager } from './core/NetworkManager.js';

// World
import { Environment } from './world/Environment.js';
import { Vehicles } from './world/Vehicles.js';
import { Victim } from './world/Victim.js';

// Systems
import { Locomotion } from './systems/Locomotion.js';
import { Interaction } from './systems/Interaction.js';
import { ArrowGuide } from './systems/ArrowGuide.js';
import { ScoringSystem } from './systems/ScoringSystem.js';

// Items
import { SafetyVest } from './items/SafetyVest.js';
import { WarningTriangle } from './items/WarningTriangle.js';
import { EmergencyPhone } from './items/EmergencyPhone.js';

// UI
import { DialoguePanel } from './ui/DialoguePanel.js';
import { ScoreScreen } from './ui/ScoreScreen.js';
import { HUDOverlay } from './ui/HUDOverlay.js';
import { FailScreen } from './ui/FailScreen.js';

// Effects
import { ParticleSystem } from './effects/ParticleSystem.js';

class FirstAidVRApp {
  constructor() {
    this.container = document.getElementById('app');
    this.initialized = false;
    this.gameMode = 'single'; // 'single' or 'duo'
    this.networkManager = null;

    // Check for room ID in URL (joining via invite link)
    this.joinRoomId = NetworkManager.getRoomIdFromURL();

    // Set up start button and mode selection
    this.startButton = document.getElementById('start-button');
    this.modeSelectionOverlay = document.getElementById('mode-selection-overlay');

    this.startButton.addEventListener('click', () => this._showModeSelection());

    // If joining via link, skip mode selection
    if (this.joinRoomId) {
      this.startButton.textContent = 'Join Duo Training';
      this.startButton.addEventListener('click', () => {}, { once: true });
    }
  }

  _showModeSelection() {
    // If joining via invite link, go straight to duo mode
    if (this.joinRoomId) {
      document.getElementById('loading-overlay').style.display = 'none';
      this._selectMode('duo-join');
      return;
    }

    // Show the mode selection screen
    document.getElementById('loading-overlay').style.display = 'none';

    const overlay = document.getElementById('mode-selection-overlay');
    overlay.style.display = 'flex';

    // Button handlers
    document.getElementById('single-player-btn').addEventListener('click', () => {
      overlay.style.display = 'none';
      this._selectMode('single');
    });

    document.getElementById('duo-player-btn').addEventListener('click', () => {
      overlay.style.display = 'none';
      this._selectMode('duo');
    });
  }

  async _selectMode(mode) {
    if (mode === 'single') {
      this.gameMode = 'single';
      this._init();
      this._buildWorld();
      this._setupItems();
      this._setupUI();
      this._setupSystems();
      this._setupGameLogic();
      this._startRenderLoop();
      this.initialized = true;

      // Start game
      setTimeout(() => {
        this.stateManager.transition(CONFIG.STATES.VEST_PICKUP);
      }, 500);
    } else if (mode === 'duo' || mode === 'duo-join') {
      this.gameMode = 'duo';
      this._init();
      this._buildWorld();
      this._setupItems();
      this._setupUI();
      this._setupSystems();
      this._startRenderLoop();

      // Initialize networking
      await this._setupMultiplayer(mode === 'duo-join');
    }
  }

  async _setupMultiplayer(isJoining) {
    const scene = this.sceneManager.scene;
    const rig = this.sceneManager.cameraRig;

    this.networkManager = new NetworkManager(scene, rig);

    try {
      // Connect to server
      const serverUrl = window.location.origin;
      await this.networkManager.connect(serverUrl);

      if (isJoining && this.joinRoomId) {
        // Joining via invite link
        const result = await this.networkManager.joinRoom(this.joinRoomId, 'Player 2');

        // Notify the game is ready
        this.networkManager.on('game-started', () => {
          this._setupGameLogic();
          setTimeout(() => {
            this.stateManager.transition(CONFIG.STATES.VEST_PICKUP);
          }, 500);
        });

        // Show waiting overlay
        this._showJoinWaiting();
      } else {
        // Creating a new room
        const result = await this.networkManager.createRoom('Player 1');
        const roomId = result.roomId;

        // Show invite link panel
        this._showInvitePanel(roomId);

        // Wait for partner
        this.networkManager.on('player-joined', (data) => {
          this._onPartnerJoined(data);
        });
      }

      // Set up multiplayer state sync
      this._setupMultiplayerSync();

    } catch (err) {
      console.error('Multiplayer setup failed:', err);
      // Fallback to single player
      this._showMultiplayerError(err.message);
    }
  }

  _showInvitePanel(roomId) {
    const panel = document.getElementById('invite-panel');
    const linkEl = document.getElementById('invite-link');
    const link = `${window.location.origin}${window.location.pathname}?room=${roomId}`;
    linkEl.textContent = link;
    linkEl.dataset.link = link;
    panel.style.display = 'flex';

    document.getElementById('copy-link-btn').addEventListener('click', () => {
      navigator.clipboard.writeText(link).catch(() => {
        const input = document.createElement('input');
        input.value = link;
        document.body.appendChild(input);
        input.select();
        document.execCommand('copy');
        document.body.removeChild(input);
      });
      const btn = document.getElementById('copy-link-btn');
      btn.textContent = 'Copied!';
      btn.style.background = 'linear-gradient(135deg, #4caf50, #66bb6a)';
      setTimeout(() => {
        btn.textContent = 'Copy Invite Link';
        btn.style.background = '';
      }, 2000);
    });
  }

  _showJoinWaiting() {
    const panel = document.getElementById('join-waiting-panel');
    panel.style.display = 'flex';
  }

  _onPartnerJoined(data) {
    // Update invite panel to show connected state
    const panel = document.getElementById('invite-panel');
    const statusEl = document.getElementById('invite-status');
    statusEl.innerHTML = `<span style="color: #4caf50; font-weight: bold;">Partner Connected!</span><br><span style="color: #88bbaa;">${data.player.name}</span>`;

    // Show start button
    const startBtn = document.getElementById('start-duo-btn');
    startBtn.style.display = 'block';
    startBtn.addEventListener('click', async () => {
      panel.style.display = 'none';
      await this.networkManager.startGame();
      this._setupGameLogic();
      setTimeout(() => {
        this.stateManager.transition(CONFIG.STATES.VEST_PICKUP);
      }, 500);
    });
  }

  _showMultiplayerError(message) {
    const overlay = document.getElementById('multiplayer-error');
    overlay.style.display = 'flex';
    document.getElementById('error-message').textContent = message || 'Could not connect to server.';
    document.getElementById('fallback-single-btn').addEventListener('click', () => {
      overlay.style.display = 'none';
      this._setupGameLogic();
      setTimeout(() => {
        this.stateManager.transition(CONFIG.STATES.VEST_PICKUP);
      }, 500);
    });
  }

  _setupMultiplayerSync() {
    if (!this.networkManager) return;

    // Sync game state changes
    this.networkManager.on('game-state-changed', (data) => {
      if (data.state) {
        console.log(`Remote player state: ${data.state}`);
      }
    });

    // Sync item interactions
    this.networkManager.on('item-interacted', (data) => {
      console.log(`Remote player interacted with: ${data.item}`);
    });

    this.networkManager.on('player-left', () => {
      console.log('Partner disconnected');
    });
  }

  _init() {
    // Core managers
    this.sceneManager = new SceneManager(this.container);
    this.stateManager = new StateManager();
    this.inputManager = new InputManager(this.sceneManager);
    this.audioManager = new AudioManager(this.sceneManager.camera);

    // Scoring
    this.scoringSystem = new ScoringSystem(this.stateManager);

    // Particle effects
    this.particleSystem = new ParticleSystem(this.sceneManager.scene);

    // Set player start position
    const start = CONFIG.PLAYER_START;
    this.sceneManager.cameraRig.position.set(start.x, start.y, start.z);
  }

  _buildWorld() {
    this.environment = new Environment(this.sceneManager.scene);
    this.vehicles = new Vehicles(this.sceneManager.scene);
    this.victim = new Victim(this.sceneManager.scene);

    // Start distress sounds
    this.audioManager.createDistressSound(this.victim.getMesh());
  }

  _setupItems() {
    const scene = this.sceneManager.scene;
    const sm = this.stateManager;
    const am = this.audioManager;

    this.safetyVest = new SafetyVest(scene, sm, am);
    this.warningTriangle = new WarningTriangle(
      scene, sm, am, this.sceneManager.cameraRig
    );
    this.emergencyPhone = new EmergencyPhone(scene, sm, am);
  }

  _setupUI() {
    const scene = this.sceneManager.scene;
    const rig = this.sceneManager.cameraRig;
    const sm = this.stateManager;
    const am = this.audioManager;

    this.hudOverlay = new HUDOverlay(scene, rig, sm);
    this.dialoguePanel = new DialoguePanel(scene, rig, sm, am);
    this.scoreScreen = new ScoreScreen(scene, rig, sm, this.scoringSystem);
    this.failScreen = new FailScreen(scene, rig, sm, am);
  }

  _setupSystems() {
    const navMeshObjects = this.environment.navMeshObjects;

    this.locomotion = new Locomotion(
      this.sceneManager, this.inputManager, navMeshObjects
    );

    this.interaction = new Interaction(this.sceneManager, this.inputManager);

    // Register all interactable objects
    this.interaction.register(this.safetyVest);
    this.interaction.register(this.warningTriangle);
    this.interaction.register(this.emergencyPhone);

    // Register dialogue panel buttons
    for (const btn of this.dialoguePanel.getInteractables()) {
      this.interaction.register(btn);
    }

    // Register score screen retry button
    this.interaction.register(this.scoreScreen.getInteractable());

    // Register fail screen continue button
    this.interaction.register(this.failScreen.getInteractable());

    // Arrow guide
    this.arrowGuide = new ArrowGuide(
      this.sceneManager.scene, this.sceneManager.cameraRig
    );

    // Handle select events
    this.inputManager.onSelect((controller, index) => {
      const handled = this.interaction.handleSelect();
      if (!handled) {
        this.locomotion.executeTeleport();
      }
    });
  }

  _setupGameLogic() {
    const sm = this.stateManager;

    // State change handler
    sm.on((oldState, newState) => {
      // Log step for scoring
      this.scoringSystem.logStep(newState);

      // Update arrow guide
      this.arrowGuide.updateForState(newState);

      // Start distress audio once the game begins
      if (newState === CONFIG.STATES.VEST_PICKUP) {
        this.audioManager.playDistress();
      }

      // Show dialogue panel on calling 112
      if (newState === CONFIG.STATES.CALLING_112) {
        this.dialoguePanel.show();
      }

      // Show score screen on completion
      if (newState === CONFIG.STATES.COMPLETE) {
        this.audioManager.stopDistress();
        this.scoreScreen.show();
        this.arrowGuide.hide();
      }

      // Show fail screen
      if (newState === CONFIG.STATES.FAIL) {
        this.failScreen.show();
      }

      // Sync state to multiplayer
      if (this.networkManager && this.networkManager.connected) {
        this.networkManager.sendGameStateChange({ state: newState });
      }
    });

    this.initialized = true;
  }

  _checkFailState() {
    const sm = this.stateManager;

    if (sm.isState(CONFIG.STATES.FAIL, CONFIG.STATES.COMPLETE, CONFIG.STATES.INTRO)) return;
    if (sm.isTrianglePlacedOrLater()) return;

    const playerPos = this.sceneManager.cameraRig.position;
    const victimPos = this.victim.getPosition();
    const dist = new THREE.Vector2(
      playerPos.x - victimPos.x,
      playerPos.z - victimPos.z
    ).length();

    if (dist < CONFIG.VICTIM_FAIL_RADIUS) {
      sm.transition(CONFIG.STATES.FAIL);
    }
  }

  _checkTrianglePlacement() {
    if (!this.warningTriangle.isPickedUp || this.warningTriangle.isPlaced) return;
    if (!this.stateManager.isState(CONFIG.STATES.TRIANGLE_HELD)) return;

    const playerPos = this.sceneManager.cameraRig.position;
    this.warningTriangle.tryPlace(playerPos);
  }

  _checkVictimApproach() {
    if (!this.stateManager.isState(CONFIG.STATES.CALL_COMPLETE, CONFIG.STATES.APPROACH_VICTIM)) return;

    const playerPos = this.sceneManager.cameraRig.position;
    const victimPos = this.victim.getPosition();
    const dist = new THREE.Vector2(
      playerPos.x - victimPos.x,
      playerPos.z - victimPos.z
    ).length();

    if (dist < 3) {
      if (this.stateManager.isState(CONFIG.STATES.CALL_COMPLETE)) {
        this.stateManager.transition(CONFIG.STATES.APPROACH_VICTIM);
      }
      if (dist < 1.5 && this.stateManager.isState(CONFIG.STATES.APPROACH_VICTIM)) {
        this.stateManager.transition(CONFIG.STATES.COMPLETE);
      }
    }
  }

  _startRenderLoop() {
    const renderer = this.sceneManager.renderer;

    renderer.setAnimationLoop((time, frame) => {
      const dt = Math.min(this.sceneManager.getDelta(), 0.1);
      const elapsed = this.sceneManager.getElapsed();

      // Update systems
      this.inputManager.update(dt);
      this.locomotion.update(dt);
      this.interaction.update(dt);

      if (this.arrowGuide) {
        this.arrowGuide.update(dt);
      }

      // Update world
      this.vehicles.update(elapsed);
      this.victim.update(dt, elapsed);

      // Update items
      this.safetyVest.update(dt, elapsed);
      this.warningTriangle.update(dt, elapsed);
      this.emergencyPhone.update(dt, elapsed);

      // Update UI
      this.hudOverlay.update(dt);
      this.dialoguePanel.update(dt);
      this.scoreScreen.update(dt);
      this.failScreen.update(dt);

      // Update particle effects
      this.particleSystem.update(dt, elapsed);

      // Update network (send position, update remote players)
      if (this.networkManager) {
        this.networkManager.sendPlayerUpdate({
          currentState: this.stateManager.currentState,
        });
        this.networkManager.update(dt);
      }

      // Game logic checks (only when game is initialized with game logic)
      if (this.initialized) {
        this._checkFailState();
        this._checkTrianglePlacement();
        this._checkVictimApproach();
      }

      // Render with post-processing
      this.sceneManager.render(elapsed);
    });
  }
}

// Initialize
const app = new FirstAidVRApp();
