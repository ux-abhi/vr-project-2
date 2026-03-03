import * as THREE from 'three';

/**
 * ParticleSystem - manages multiple particle effects for the scene.
 * Includes smoke, sparks, ambient dust, and glow effects.
 */
export class ParticleSystem {
  constructor(scene) {
    this.scene = scene;
    this.systems = [];

    this._createAmbientDust();
    this._createAccidentSmoke();
    this._createAccidentSparks();
    this._createGlowOrbs();
  }

  /**
   * Floating ambient dust particles in the air
   */
  _createAmbientDust() {
    const count = 300;
    const geometry = new THREE.BufferGeometry();
    const positions = new Float32Array(count * 3);
    const velocities = new Float32Array(count * 3);
    const sizes = new Float32Array(count);
    const opacities = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 80;
      positions[i * 3 + 1] = Math.random() * 8;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 80;

      velocities[i * 3] = (Math.random() - 0.5) * 0.02;
      velocities[i * 3 + 1] = Math.random() * 0.01 + 0.005;
      velocities[i * 3 + 2] = (Math.random() - 0.5) * 0.02;

      sizes[i] = Math.random() * 0.08 + 0.02;
      opacities[i] = Math.random();
    }

    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    geometry.setAttribute('aOpacity', new THREE.BufferAttribute(opacities, 1));

    const material = new THREE.ShaderMaterial({
      uniforms: {
        time: { value: 0 },
        color: { value: new THREE.Color(0xffffff) },
      },
      vertexShader: `
        attribute float aSize;
        attribute float aOpacity;
        varying float vOpacity;
        uniform float time;
        void main() {
          vOpacity = aOpacity;
          vec3 pos = position;
          pos.y += sin(time * 0.5 + position.x * 0.1) * 0.3;
          pos.x += sin(time * 0.3 + position.z * 0.1) * 0.2;
          vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
          gl_PointSize = aSize * (200.0 / -mvPosition.z);
          gl_Position = projectionMatrix * mvPosition;
        }
      `,
      fragmentShader: `
        uniform vec3 color;
        varying float vOpacity;
        void main() {
          float d = length(gl_PointCoord - vec2(0.5));
          if (d > 0.5) discard;
          float alpha = smoothstep(0.5, 0.1, d) * vOpacity * 0.3;
          gl_FragColor = vec4(color, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    const points = new THREE.Points(geometry, material);
    this.scene.add(points);

    this.systems.push({
      type: 'dust',
      mesh: points,
      geometry,
      material,
      velocities,
      count,
    });
  }

  /**
   * Smoke rising from the accident scene
   */
  _createAccidentSmoke() {
    const count = 60;
    const geometry = new THREE.BufferGeometry();
    const positions = new Float32Array(count * 3);
    const sizes = new Float32Array(count);
    const lifetimes = new Float32Array(count);
    const seeds = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      this._resetSmokeParticle(positions, sizes, lifetimes, seeds, i);
    }

    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    geometry.setAttribute('aLife', new THREE.BufferAttribute(lifetimes, 1));
    geometry.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));

    const material = new THREE.ShaderMaterial({
      uniforms: {
        time: { value: 0 },
        color: { value: new THREE.Color(0x444444) },
      },
      vertexShader: `
        attribute float aSize;
        attribute float aLife;
        attribute float aSeed;
        varying float vLife;
        uniform float time;
        void main() {
          vLife = aLife;
          vec3 pos = position;
          // Gentle sway
          pos.x += sin(time * 0.8 + aSeed * 6.28) * 0.5 * aLife;
          pos.z += cos(time * 0.6 + aSeed * 6.28) * 0.3 * aLife;
          vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
          gl_PointSize = aSize * (300.0 / -mvPosition.z) * (0.5 + aLife * 0.5);
          gl_Position = projectionMatrix * mvPosition;
        }
      `,
      fragmentShader: `
        uniform vec3 color;
        varying float vLife;
        void main() {
          float d = length(gl_PointCoord - vec2(0.5));
          if (d > 0.5) discard;
          float alpha = smoothstep(0.5, 0.0, d) * (1.0 - vLife) * 0.35;
          gl_FragColor = vec4(color, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
    });

    const points = new THREE.Points(geometry, material);
    this.scene.add(points);

    this.systems.push({
      type: 'smoke',
      mesh: points,
      geometry,
      material,
      positions,
      sizes,
      lifetimes,
      seeds,
      count,
    });
  }

  _resetSmokeParticle(positions, sizes, lifetimes, seeds, i) {
    // Spawn near collision area
    positions[i * 3] = 3 + (Math.random() - 0.5) * 2;
    positions[i * 3 + 1] = 0.5 + Math.random() * 0.5;
    positions[i * 3 + 2] = (Math.random() - 0.5) * 2;
    sizes[i] = Math.random() * 0.5 + 0.3;
    lifetimes[i] = Math.random();
    seeds[i] = Math.random();
  }

  /**
   * Occasional sparks from damaged vehicles
   */
  _createAccidentSparks() {
    const count = 40;
    const geometry = new THREE.BufferGeometry();
    const positions = new Float32Array(count * 3);
    const velocities = new Float32Array(count * 3);
    const lifetimes = new Float32Array(count);
    const colors = new Float32Array(count * 3);

    for (let i = 0; i < count; i++) {
      this._resetSparkParticle(positions, velocities, lifetimes, colors, i);
    }

    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const material = new THREE.PointsMaterial({
      size: 0.06,
      vertexColors: true,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    const points = new THREE.Points(geometry, material);
    this.scene.add(points);

    this.systems.push({
      type: 'sparks',
      mesh: points,
      geometry,
      material,
      positions,
      velocities,
      lifetimes,
      colors,
      count,
    });
  }

  _resetSparkParticle(positions, velocities, lifetimes, colors, i) {
    // Spawn at collision point
    positions[i * 3] = 3 + (Math.random() - 0.5) * 1.5;
    positions[i * 3 + 1] = 0.3 + Math.random() * 0.5;
    positions[i * 3 + 2] = 0.5 + (Math.random() - 0.5) * 1;

    velocities[i * 3] = (Math.random() - 0.5) * 2;
    velocities[i * 3 + 1] = Math.random() * 3 + 1;
    velocities[i * 3 + 2] = (Math.random() - 0.5) * 2;

    lifetimes[i] = 0;

    // Orange-yellow spark colors
    colors[i * 3] = 1.0;
    colors[i * 3 + 1] = 0.5 + Math.random() * 0.5;
    colors[i * 3 + 2] = Math.random() * 0.3;
  }

  /**
   * Ambient glow orbs for atmosphere
   */
  _createGlowOrbs() {
    const count = 15;
    const geometry = new THREE.BufferGeometry();
    const positions = new Float32Array(count * 3);
    const sizes = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 60;
      positions[i * 3 + 1] = 2 + Math.random() * 6;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 60;
      sizes[i] = Math.random() * 0.3 + 0.1;
    }

    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));

    const material = new THREE.ShaderMaterial({
      uniforms: {
        time: { value: 0 },
        color: { value: new THREE.Color(0x4488ff) },
      },
      vertexShader: `
        attribute float aSize;
        uniform float time;
        varying float vPulse;
        void main() {
          float pulse = 0.5 + 0.5 * sin(time * 1.5 + position.x * 0.5);
          vPulse = pulse;
          vec3 pos = position;
          pos.y += sin(time * 0.5 + position.x) * 0.3;
          vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
          gl_PointSize = aSize * (400.0 / -mvPosition.z) * (0.8 + pulse * 0.4);
          gl_Position = projectionMatrix * mvPosition;
        }
      `,
      fragmentShader: `
        uniform vec3 color;
        varying float vPulse;
        void main() {
          float d = length(gl_PointCoord - vec2(0.5));
          if (d > 0.5) discard;
          float glow = exp(-d * 6.0);
          float alpha = glow * 0.15 * (0.5 + vPulse * 0.5);
          gl_FragColor = vec4(color * (1.0 + vPulse * 0.5), alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    const points = new THREE.Points(geometry, material);
    this.scene.add(points);

    this.systems.push({
      type: 'glow',
      mesh: points,
      geometry,
      material,
      count,
    });
  }

  update(dt, elapsed) {
    for (const sys of this.systems) {
      if (sys.material.uniforms && sys.material.uniforms.time) {
        sys.material.uniforms.time.value = elapsed;
      }

      if (sys.type === 'smoke') {
        this._updateSmoke(sys, dt);
      } else if (sys.type === 'sparks') {
        this._updateSparks(sys, dt);
      }
    }
  }

  _updateSmoke(sys, dt) {
    const { positions, lifetimes, sizes, seeds, count, geometry } = sys;

    for (let i = 0; i < count; i++) {
      lifetimes[i] += dt * 0.15;

      // Rise
      positions[i * 3 + 1] += dt * 0.8 * (1 - lifetimes[i] * 0.5);

      // Reset when life expires
      if (lifetimes[i] >= 1) {
        this._resetSmokeParticle(positions, sizes, lifetimes, seeds, i);
      }
    }

    geometry.attributes.position.needsUpdate = true;
    geometry.attributes.aLife.needsUpdate = true;
  }

  _updateSparks(sys, dt) {
    const { positions, velocities, lifetimes, colors, count, geometry } = sys;

    for (let i = 0; i < count; i++) {
      lifetimes[i] += dt;

      if (lifetimes[i] < 1.5) {
        // Physics update
        positions[i * 3] += velocities[i * 3] * dt;
        positions[i * 3 + 1] += velocities[i * 3 + 1] * dt;
        positions[i * 3 + 2] += velocities[i * 3 + 2] * dt;

        // Gravity
        velocities[i * 3 + 1] -= 9.8 * dt;

        // Fade color
        const fade = 1 - lifetimes[i] / 1.5;
        colors[i * 3] = fade;
        colors[i * 3 + 1] = fade * (0.5 + Math.random() * 0.5);
        colors[i * 3 + 2] = fade * 0.1;
      }

      // Reset with random delay
      if (lifetimes[i] >= 1.5 + Math.random() * 3) {
        this._resetSparkParticle(positions, velocities, lifetimes, colors, i);
      }
    }

    geometry.attributes.position.needsUpdate = true;
    geometry.attributes.color.needsUpdate = true;
  }

  dispose() {
    for (const sys of this.systems) {
      this.scene.remove(sys.mesh);
      sys.geometry.dispose();
      sys.material.dispose();
    }
    this.systems = [];
  }
}
