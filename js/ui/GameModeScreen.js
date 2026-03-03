import * as THREE from 'three';

/**
 * Game Mode Selection Screen - premium 3D UI overlay
 * Allows player to choose between Single Player and Duo Player modes.
 */
export class GameModeScreen {
  constructor(scene, cameraRig, onModeSelected) {
    this.scene = scene;
    this.cameraRig = cameraRig;
    this.onModeSelected = onModeSelected;
    this.group = new THREE.Group();
    this.interactables = [];
    this.visible = false;
    this.animationTime = 0;
    this.fadeIn = 0;

    this._createScreen();
    scene.add(this.group);
  }

  _createScreen() {
    // Background panel
    const bgCanvas = document.createElement('canvas');
    bgCanvas.width = 1024;
    bgCanvas.height = 640;
    this.bgCanvas = bgCanvas;
    this.bgCtx = bgCanvas.getContext('2d');
    this.bgTexture = new THREE.CanvasTexture(bgCanvas);
    this.bgTexture.needsUpdate = true;

    const bgGeo = new THREE.PlaneGeometry(3.2, 2.0);
    const bgMat = new THREE.MeshBasicMaterial({
      map: this.bgTexture,
      transparent: true,
      opacity: 0,
      depthTest: false,
    });
    this.bgMesh = new THREE.Mesh(bgGeo, bgMat);
    this.bgMesh.renderOrder = 900;
    this.group.add(this.bgMesh);

    // Single Player button
    this.singleBtn = this._createButton('single');
    this.singleBtn.mesh.position.set(-0.55, -0.2, 0.01);
    this.group.add(this.singleBtn.mesh);

    // Duo Player button
    this.duoBtn = this._createButton('duo');
    this.duoBtn.mesh.position.set(0.55, -0.2, 0.01);
    this.group.add(this.duoBtn.mesh);

    this.interactables.push(this.singleBtn, this.duoBtn);
    this.group.visible = false;
  }

  _createButton(mode) {
    const canvas = document.createElement('canvas');
    canvas.width = 400;
    canvas.height = 320;
    const ctx = canvas.getContext('2d');
    const texture = new THREE.CanvasTexture(canvas);

    const geo = new THREE.PlaneGeometry(0.9, 0.72);
    const mat = new THREE.MeshBasicMaterial({
      map: texture,
      transparent: true,
      depthTest: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.renderOrder = 901;

    const btn = {
      mesh,
      canvas,
      ctx,
      texture,
      mode,
      hovered: false,
      getInteractableMesh: () => mesh,
      onHoverEnter: () => {
        btn.hovered = true;
        this._drawButton(btn);
        document.body.style.cursor = 'pointer';
      },
      onHoverExit: () => {
        btn.hovered = false;
        this._drawButton(btn);
        document.body.style.cursor = 'default';
      },
      onSelect: () => {
        if (this.visible) {
          this.onModeSelected(mode);
          this.hide();
        }
      },
    };

    this._drawButton(btn);
    return btn;
  }

  _drawButton(btn) {
    const { ctx, canvas, mode, hovered, texture } = btn;
    const w = canvas.width;
    const h = canvas.height;

    ctx.clearRect(0, 0, w, h);

    // Card background
    const radius = 20;
    ctx.beginPath();
    ctx.roundRect(10, 10, w - 20, h - 20, radius);
    ctx.closePath();

    if (hovered) {
      const grad = ctx.createLinearGradient(0, 0, w, h);
      if (mode === 'single') {
        grad.addColorStop(0, 'rgba(33, 150, 243, 0.35)');
        grad.addColorStop(1, 'rgba(0, 170, 255, 0.25)');
      } else {
        grad.addColorStop(0, 'rgba(255, 136, 0, 0.35)');
        grad.addColorStop(1, 'rgba(255, 68, 68, 0.25)');
      }
      ctx.fillStyle = grad;
      ctx.strokeStyle = mode === 'single'
        ? 'rgba(33, 150, 243, 0.8)'
        : 'rgba(255, 136, 0, 0.8)';
      ctx.lineWidth = 3;
    } else {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.15)';
      ctx.lineWidth = 2;
    }
    ctx.fill();
    ctx.stroke();

    // Icon
    ctx.save();
    ctx.translate(w / 2, 90);
    if (mode === 'single') {
      this._drawPlayerIcon(ctx, 0, 0, hovered ? '#2196f3' : '#88aacc');
    } else {
      this._drawPlayerIcon(ctx, -22, 0, hovered ? '#ff8800' : '#cc9966');
      this._drawPlayerIcon(ctx, 22, 0, hovered ? '#ff4444' : '#cc7766');
    }
    ctx.restore();

    // Title
    ctx.fillStyle = hovered
      ? (mode === 'single' ? '#4dc3ff' : '#ffaa44')
      : '#ccccdd';
    ctx.font = 'bold 32px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(
      mode === 'single' ? 'Single Player' : 'Duo Player',
      w / 2, 170
    );

    // Description
    ctx.fillStyle = '#8899aa';
    ctx.font = '18px "Segoe UI", system-ui, sans-serif';
    const desc = mode === 'single'
      ? 'Train solo at your\nown pace'
      : 'Invite a partner\nfor co-op training';
    const lines = desc.split('\n');
    lines.forEach((line, i) => {
      ctx.fillText(line, w / 2, 210 + i * 26);
    });

    // Bottom tag
    ctx.beginPath();
    ctx.roundRect(w / 2 - 60, h - 65, 120, 32, 6);
    ctx.closePath();
    if (mode === 'single') {
      ctx.fillStyle = hovered ? 'rgba(33, 150, 243, 0.3)' : 'rgba(76, 175, 80, 0.15)';
      ctx.fill();
      ctx.fillStyle = hovered ? '#4dc3ff' : '#4caf50';
    } else {
      ctx.fillStyle = hovered ? 'rgba(255, 136, 0, 0.3)' : 'rgba(255, 152, 0, 0.15)';
      ctx.fill();
      ctx.fillStyle = hovered ? '#ffaa44' : '#ff9800';
    }
    ctx.font = 'bold 16px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(mode === 'single' ? 'START' : 'CREATE ROOM', w / 2, h - 44);

    texture.needsUpdate = true;
  }

  _drawPlayerIcon(ctx, x, y, color) {
    ctx.fillStyle = color;
    // Head
    ctx.beginPath();
    ctx.arc(x, y - 15, 12, 0, Math.PI * 2);
    ctx.fill();
    // Body
    ctx.beginPath();
    ctx.roundRect(x - 10, y + 2, 20, 28, 5);
    ctx.fill();
  }

  _drawBackground() {
    const ctx = this.bgCtx;
    const w = this.bgCanvas.width;
    const h = this.bgCanvas.height;

    ctx.clearRect(0, 0, w, h);

    // Dark gradient background
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, 'rgba(10, 15, 30, 0.95)');
    grad.addColorStop(0.5, 'rgba(26, 26, 46, 0.95)');
    grad.addColorStop(1, 'rgba(22, 33, 62, 0.95)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.roundRect(20, 20, w - 40, h - 40, 24);
    ctx.fill();

    // Border
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Title glow
    const t = this.animationTime;
    const glowIntensity = 0.6 + 0.4 * Math.sin(t * 2);

    // "SELECT MODE" header
    ctx.fillStyle = `rgba(100, 120, 150, ${0.6 + 0.1 * Math.sin(t * 3)})`;
    ctx.font = '18px "Segoe UI", system-ui, sans-serif';
    ctx.letterSpacing = '6px';
    ctx.textAlign = 'center';
    ctx.fillText('S E L E C T   M O D E', w / 2, 80);

    // Main title
    const titleGrad = ctx.createLinearGradient(w / 2 - 200, 0, w / 2 + 200, 0);
    titleGrad.addColorStop(0, '#ff4444');
    titleGrad.addColorStop(0.5, `rgba(255, 136, 0, ${glowIntensity})`);
    titleGrad.addColorStop(1, '#ff4444');
    ctx.fillStyle = titleGrad;
    ctx.font = 'bold 48px "Segoe UI", system-ui, sans-serif';
    ctx.fillText('Game Mode', w / 2, 140);

    // Subtitle
    ctx.fillStyle = '#667788';
    ctx.font = '20px "Segoe UI", system-ui, sans-serif';
    ctx.fillText('Choose how you want to train', w / 2, 180);

    // Decorative lines
    ctx.strokeStyle = `rgba(33, 150, 243, ${0.2 + 0.1 * Math.sin(t * 1.5)})`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(w / 2 - 180, 200);
    ctx.lineTo(w / 2 + 180, 200);
    ctx.stroke();

    // Bottom info
    ctx.fillStyle = '#445566';
    ctx.font = '14px "Segoe UI", system-ui, sans-serif';
    ctx.fillText('VR First Aid Training Simulation', w / 2, h - 55);

    this.bgTexture.needsUpdate = true;
  }

  show() {
    this.visible = true;
    this.fadeIn = 0;
    this.group.visible = true;
    this._drawBackground();
    this._drawButton(this.singleBtn);
    this._drawButton(this.duoBtn);
  }

  hide() {
    this.visible = false;
    this.group.visible = false;
    document.body.style.cursor = 'default';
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
      this.bgMesh.material.opacity = this.fadeIn * 0.95;
      this.singleBtn.mesh.material.opacity = this.fadeIn;
      this.duoBtn.mesh.material.opacity = this.fadeIn;
    }

    // Position in front of camera
    const cam = this.cameraRig;
    const forward = new THREE.Vector3(0, 0, -1);
    forward.applyQuaternion(cam.quaternion);
    forward.y = 0;
    forward.normalize();

    this.group.position.copy(cam.position).add(forward.multiplyScalar(2.5));
    this.group.position.y = cam.position.y + 1.6;
    this.group.lookAt(
      cam.position.x,
      cam.position.y + 1.6,
      cam.position.z
    );

    // Animate background
    if (Math.floor(this.animationTime * 10) % 3 === 0) {
      this._drawBackground();
    }
  }
}
