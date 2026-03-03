import * as THREE from 'three';

/**
 * Invitation Link Panel - shown when Duo mode is selected.
 * Displays a shareable link and waiting status for the second player.
 */
export class InviteLinkPanel {
  constructor(scene, cameraRig) {
    this.scene = scene;
    this.cameraRig = cameraRig;
    this.group = new THREE.Group();
    this.visible = false;
    this.animationTime = 0;
    this.fadeIn = 0;
    this.roomId = null;
    this.status = 'waiting'; // 'waiting' | 'connected' | 'error'
    this.partnerName = '';
    this.interactables = [];
    this.copied = false;
    this.copiedTimer = 0;

    this._createPanel();
    scene.add(this.group);
  }

  _createPanel() {
    const canvas = document.createElement('canvas');
    canvas.width = 900;
    canvas.height = 560;
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.texture = new THREE.CanvasTexture(canvas);

    const geo = new THREE.PlaneGeometry(2.8, 1.75);
    const mat = new THREE.MeshBasicMaterial({
      map: this.texture,
      transparent: true,
      opacity: 0,
      depthTest: false,
    });
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.renderOrder = 900;
    this.group.add(this.mesh);

    // Copy button
    const btnCanvas = document.createElement('canvas');
    btnCanvas.width = 300;
    btnCanvas.height = 80;
    const btnCtx = btnCanvas.getContext('2d');
    const btnTexture = new THREE.CanvasTexture(btnCanvas);
    const btnGeo = new THREE.PlaneGeometry(0.8, 0.2);
    const btnMat = new THREE.MeshBasicMaterial({
      map: btnTexture,
      transparent: true,
      depthTest: false,
    });
    const btnMesh = new THREE.Mesh(btnGeo, btnMat);
    btnMesh.position.set(0, -0.35, 0.01);
    btnMesh.renderOrder = 901;
    this.group.add(btnMesh);

    this.copyBtn = {
      mesh: btnMesh,
      canvas: btnCanvas,
      ctx: btnCtx,
      texture: btnTexture,
      hovered: false,
      getInteractableMesh: () => btnMesh,
      onHoverEnter: () => {
        this.copyBtn.hovered = true;
        this._drawCopyButton();
        document.body.style.cursor = 'pointer';
      },
      onHoverExit: () => {
        this.copyBtn.hovered = false;
        this._drawCopyButton();
        document.body.style.cursor = 'default';
      },
      onSelect: () => {
        if (this.visible && this.roomId) {
          this._copyLink();
        }
      },
    };

    // Start button (shown when partner connects)
    const startCanvas = document.createElement('canvas');
    startCanvas.width = 300;
    startCanvas.height = 80;
    const startCtx = startCanvas.getContext('2d');
    const startTexture = new THREE.CanvasTexture(startCanvas);
    const startGeo = new THREE.PlaneGeometry(0.8, 0.2);
    const startMat = new THREE.MeshBasicMaterial({
      map: startTexture,
      transparent: true,
      depthTest: false,
    });
    const startMesh = new THREE.Mesh(startGeo, startMat);
    startMesh.position.set(0, -0.58, 0.01);
    startMesh.renderOrder = 901;
    startMesh.visible = false;
    this.group.add(startMesh);

    this.startBtn = {
      mesh: startMesh,
      canvas: startCanvas,
      ctx: startCtx,
      texture: startTexture,
      hovered: false,
      onStartGame: null,
      getInteractableMesh: () => startMesh,
      onHoverEnter: () => {
        this.startBtn.hovered = true;
        this._drawStartButton();
        document.body.style.cursor = 'pointer';
      },
      onHoverExit: () => {
        this.startBtn.hovered = false;
        this._drawStartButton();
        document.body.style.cursor = 'default';
      },
      onSelect: () => {
        if (this.status === 'connected' && this.startBtn.onStartGame) {
          this.startBtn.onStartGame();
          this.hide();
        }
      },
    };

    this.interactables.push(this.copyBtn, this.startBtn);
    this._drawCopyButton();
    this._drawStartButton();
    this.group.visible = false;
  }

  _drawCopyButton() {
    const { ctx, canvas, hovered, texture } = this.copyBtn;
    const w = canvas.width;
    const h = canvas.height;

    ctx.clearRect(0, 0, w, h);
    ctx.beginPath();
    ctx.roundRect(5, 5, w - 10, h - 10, 12);

    if (this.copied) {
      ctx.fillStyle = 'rgba(76, 175, 80, 0.4)';
      ctx.strokeStyle = '#4caf50';
    } else if (hovered) {
      ctx.fillStyle = 'rgba(33, 150, 243, 0.4)';
      ctx.strokeStyle = '#2196f3';
    } else {
      ctx.fillStyle = 'rgba(33, 150, 243, 0.2)';
      ctx.strokeStyle = 'rgba(33, 150, 243, 0.6)';
    }
    ctx.lineWidth = 2;
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = this.copied ? '#4caf50' : '#ffffff';
    ctx.font = 'bold 28px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(this.copied ? 'Copied!' : 'Copy Invite Link', w / 2, h / 2);

    texture.needsUpdate = true;
  }

  _drawStartButton() {
    const { ctx, canvas, hovered, texture } = this.startBtn;
    const w = canvas.width;
    const h = canvas.height;

    ctx.clearRect(0, 0, w, h);
    ctx.beginPath();
    ctx.roundRect(5, 5, w - 10, h - 10, 12);

    if (hovered) {
      ctx.fillStyle = 'rgba(76, 175, 80, 0.5)';
      ctx.strokeStyle = '#4caf50';
    } else {
      ctx.fillStyle = 'rgba(76, 175, 80, 0.3)';
      ctx.strokeStyle = 'rgba(76, 175, 80, 0.7)';
    }
    ctx.lineWidth = 2;
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 28px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Start Duo Training', w / 2, h / 2);

    texture.needsUpdate = true;
  }

  _copyLink() {
    const link = `${window.location.origin}${window.location.pathname}?room=${this.roomId}`;
    navigator.clipboard.writeText(link).then(() => {
      this.copied = true;
      this.copiedTimer = 2;
      this._drawCopyButton();
    }).catch(() => {
      // Fallback: create a temp input
      const input = document.createElement('input');
      input.value = link;
      document.body.appendChild(input);
      input.select();
      document.execCommand('copy');
      document.body.removeChild(input);
      this.copied = true;
      this.copiedTimer = 2;
      this._drawCopyButton();
    });
  }

  _drawPanel() {
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;
    const t = this.animationTime;

    ctx.clearRect(0, 0, w, h);

    // Background
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, 'rgba(10, 15, 30, 0.96)');
    grad.addColorStop(1, 'rgba(22, 33, 62, 0.96)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.roundRect(20, 20, w - 40, h - 40, 20);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 136, 0, 0.3)';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Header
    ctx.fillStyle = '#667788';
    ctx.font = '16px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('D U O   M O D E', w / 2, 65);

    // Title
    const titleGrad = ctx.createLinearGradient(w / 2 - 150, 0, w / 2 + 150, 0);
    titleGrad.addColorStop(0, '#ff8800');
    titleGrad.addColorStop(1, '#ff4444');
    ctx.fillStyle = titleGrad;
    ctx.font = 'bold 36px "Segoe UI", system-ui, sans-serif';
    ctx.fillText('Invitation Link', w / 2, 110);

    // Room ID display
    if (this.roomId) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
      ctx.beginPath();
      ctx.roundRect(100, 140, w - 200, 50, 10);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.15)';
      ctx.lineWidth = 1;
      ctx.stroke();

      const link = `${window.location.host}/?room=${this.roomId}`;
      ctx.fillStyle = '#aabbcc';
      ctx.font = '20px monospace';
      ctx.fillText(link, w / 2, 172);
    }

    // Status indicator
    const statusY = 230;
    if (this.status === 'waiting') {
      // Animated waiting dots
      const dots = '.'.repeat(1 + Math.floor(t * 2) % 3);
      ctx.fillStyle = '#ff9800';
      ctx.font = '22px "Segoe UI", system-ui, sans-serif';
      ctx.fillText(`Waiting for partner to join${dots}`, w / 2, statusY);

      // Pulsing circle
      const pulse = 0.5 + 0.5 * Math.sin(t * 3);
      ctx.beginPath();
      ctx.arc(w / 2, statusY + 50, 8 + pulse * 4, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(255, 152, 0, ${0.3 + pulse * 0.4})`;
      ctx.fill();
      ctx.strokeStyle = '#ff9800';
      ctx.lineWidth = 2;
      ctx.stroke();
    } else if (this.status === 'connected') {
      ctx.fillStyle = '#4caf50';
      ctx.font = 'bold 24px "Segoe UI", system-ui, sans-serif';
      ctx.fillText('Partner Connected!', w / 2, statusY);

      if (this.partnerName) {
        ctx.fillStyle = '#88bbaa';
        ctx.font = '18px "Segoe UI", system-ui, sans-serif';
        ctx.fillText(`Player: ${this.partnerName}`, w / 2, statusY + 35);
      }

      // Show start button
      this.startBtn.mesh.visible = true;
    } else if (this.status === 'error') {
      ctx.fillStyle = '#f44336';
      ctx.font = '22px "Segoe UI", system-ui, sans-serif';
      ctx.fillText('Connection error. Please try again.', w / 2, statusY);
    }

    // Instructions
    ctx.fillStyle = '#556677';
    ctx.font = '15px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(
      'Share the link above with your training partner',
      w / 2, h - 55
    );

    this.texture.needsUpdate = true;
  }

  show(roomId) {
    this.roomId = roomId;
    this.visible = true;
    this.fadeIn = 0;
    this.status = 'waiting';
    this.copied = false;
    this.copiedTimer = 0;
    this.startBtn.mesh.visible = false;
    this.group.visible = true;
    this._drawPanel();
    this._drawCopyButton();
  }

  hide() {
    this.visible = false;
    this.group.visible = false;
    document.body.style.cursor = 'default';
  }

  setStatus(status, partnerName) {
    this.status = status;
    if (partnerName) this.partnerName = partnerName;
    this._drawPanel();
    if (status === 'connected') {
      this._drawStartButton();
    }
  }

  getInteractables() {
    return this.interactables;
  }

  update(dt) {
    if (!this.visible) return;

    this.animationTime += dt;

    // Fade in
    if (this.fadeIn < 1) {
      this.fadeIn = Math.min(1, this.fadeIn + dt * 2.5);
      this.mesh.material.opacity = this.fadeIn * 0.95;
      this.copyBtn.mesh.material.opacity = this.fadeIn;
      this.startBtn.mesh.material.opacity = this.fadeIn;
    }

    // Copied timer
    if (this.copiedTimer > 0) {
      this.copiedTimer -= dt;
      if (this.copiedTimer <= 0) {
        this.copied = false;
        this._drawCopyButton();
      }
    }

    // Position in front of camera
    const cam = this.cameraRig;
    const forward = new THREE.Vector3(0, 0, -1);
    forward.applyQuaternion(cam.quaternion);
    forward.y = 0;
    forward.normalize();

    this.group.position.copy(cam.position).add(forward.multiplyScalar(2.5));
    this.group.position.y = cam.position.y + 1.6;
    this.group.lookAt(cam.position.x, cam.position.y + 1.6, cam.position.z);

    // Redraw for animations
    if (this.status === 'waiting' && Math.floor(this.animationTime * 10) % 2 === 0) {
      this._drawPanel();
    }
  }
}
