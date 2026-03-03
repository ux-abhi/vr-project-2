import * as THREE from 'three';
import { VRButton } from 'three/addons/webxr/VRButton.js';
import { PostProcessing } from '../effects/PostProcessing.js';

export class SceneManager {
  constructor(container) {
    this.container = container;

    // Scene
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0x87ceeb, 0.0025);

    // Camera
    this.camera = new THREE.PerspectiveCamera(
      70,
      window.innerWidth / window.innerHeight,
      0.1,
      500
    );
    this.camera.position.set(0, 1.6, 0);

    // Camera rig (dolly) for VR teleportation
    this.cameraRig = new THREE.Group();
    this.cameraRig.add(this.camera);
    this.scene.add(this.cameraRig);

    // Renderer with enhanced settings
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
      stencil: false,
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.3;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.xr.enabled = true;

    container.appendChild(this.renderer.domElement);

    // VR Button
    this.vrButton = VRButton.createButton(this.renderer);
    document.body.appendChild(this.vrButton);

    // Enhanced lighting
    this._setupLighting();

    // Post-processing pipeline (disabled in VR mode)
    this.postProcessing = new PostProcessing(
      this.renderer, this.scene, this.camera
    );
    this.usePostProcessing = true;

    // Disable post-processing when entering VR
    this.renderer.xr.addEventListener('sessionstart', () => {
      this.usePostProcessing = false;
    });
    this.renderer.xr.addEventListener('sessionend', () => {
      this.usePostProcessing = true;
    });

    // Resize handler
    window.addEventListener('resize', () => this._onResize());

    // Clock
    this.clock = new THREE.Clock();
  }

  _setupLighting() {
    // Hemisphere light (sky blue / ground green) - slightly warmer
    const hemiLight = new THREE.HemisphereLight(0x88ccee, 0x446622, 0.7);
    hemiLight.position.set(0, 50, 0);
    this.scene.add(hemiLight);

    // Main directional light (sun) - enhanced shadows
    const dirLight = new THREE.DirectionalLight(0xfff4e0, 1.5);
    dirLight.position.set(30, 50, 30);
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.width = 4096;
    dirLight.shadow.mapSize.height = 4096;
    dirLight.shadow.camera.near = 0.5;
    dirLight.shadow.camera.far = 150;
    dirLight.shadow.camera.left = -50;
    dirLight.shadow.camera.right = 50;
    dirLight.shadow.camera.top = 50;
    dirLight.shadow.camera.bottom = -50;
    dirLight.shadow.bias = -0.0005;
    dirLight.shadow.normalBias = 0.02;
    this.scene.add(dirLight);
    this.sunLight = dirLight;

    // Secondary fill light (blue bounce from sky)
    const fillLight = new THREE.DirectionalLight(0x8899cc, 0.3);
    fillLight.position.set(-20, 30, -10);
    this.scene.add(fillLight);

    // Ambient fill - slightly warmer
    const ambientLight = new THREE.AmbientLight(0xfff8f0, 0.25);
    this.scene.add(ambientLight);

    // Accent point lights near collision area
    const warningLight = new THREE.PointLight(0xff6600, 0.5, 15);
    warningLight.position.set(3, 2, 0);
    this.scene.add(warningLight);
    this.warningLight = warningLight;

    // Subtle blue light for atmosphere
    const atmosphereLight = new THREE.PointLight(0x4488ff, 0.2, 30);
    atmosphereLight.position.set(-10, 4, -15);
    this.scene.add(atmosphereLight);
  }

  _onResize() {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    if (this.postProcessing) {
      this.postProcessing.setSize(window.innerWidth, window.innerHeight);
    }
  }

  getDelta() {
    return this.clock.getDelta();
  }

  getElapsed() {
    return this.clock.getElapsedTime();
  }

  /**
   * Render with post-processing when available and not in VR
   */
  render(elapsed) {
    // Animate warning light flicker
    if (this.warningLight) {
      this.warningLight.intensity = 0.4 + 0.3 * Math.sin(elapsed * 4);
    }

    if (this.usePostProcessing && this.postProcessing && !this.renderer.xr.isPresenting) {
      this.postProcessing.update(0, elapsed);
      this.postProcessing.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }
}
