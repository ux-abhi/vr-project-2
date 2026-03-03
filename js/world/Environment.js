import * as THREE from 'three';
import { CONFIG } from '../config.js';

export class Environment {
  constructor(scene) {
    this.scene = scene;
    this.navMeshObjects = [];
    this._createSkybox();
    this._createGround();
    this._createRoad();
    this._createSidewalk();
    this._createBuildings();
    this._createTrees();
    this._createLampPosts();
    this._createEnvironmentDetails();
  }

  _createSkybox() {
    // Enhanced procedural sky gradient with sun glow
    const skyGeo = new THREE.SphereGeometry(400, 64, 32);
    const skyMat = new THREE.ShaderMaterial({
      uniforms: {
        topColor: { value: new THREE.Color(0x0055cc) },
        horizonColor: { value: new THREE.Color(0x88ccee) },
        bottomColor: { value: new THREE.Color(0xccddee) },
        sunPosition: { value: new THREE.Vector3(100, 150, -200) },
        sunColor: { value: new THREE.Color(0xffffcc) },
        offset: { value: 20 },
        exponent: { value: 0.35 },
      },
      vertexShader: `
        varying vec3 vWorldPosition;
        varying vec3 vPosition;
        void main() {
          vec4 worldPosition = modelMatrix * vec4(position, 1.0);
          vWorldPosition = worldPosition.xyz;
          vPosition = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 topColor;
        uniform vec3 horizonColor;
        uniform vec3 bottomColor;
        uniform vec3 sunPosition;
        uniform vec3 sunColor;
        uniform float offset;
        uniform float exponent;
        varying vec3 vWorldPosition;
        varying vec3 vPosition;
        void main() {
          float h = normalize(vWorldPosition + offset).y;
          // Sky gradient with horizon band
          vec3 sky = mix(bottomColor, horizonColor, max(pow(max(h, 0.0), 0.4), 0.0));
          sky = mix(sky, topColor, max(pow(max(h, 0.0), exponent), 0.0));

          // Sun glow
          vec3 sunDir = normalize(sunPosition);
          vec3 viewDir = normalize(vPosition);
          float sunAngle = max(dot(viewDir, sunDir), 0.0);
          float sunGlow = pow(sunAngle, 64.0) * 1.5;
          float sunHalo = pow(sunAngle, 8.0) * 0.3;
          sky += sunColor * (sunGlow + sunHalo);

          // Subtle cloud-like noise
          float clouds = 0.0;
          if (h > 0.1) {
            float cx = vPosition.x * 0.005;
            float cz = vPosition.z * 0.005;
            clouds = sin(cx * 3.0) * sin(cz * 2.5) * 0.03 * h;
            sky += vec3(clouds);
          }

          gl_FragColor = vec4(sky, 1.0);
        }
      `,
      side: THREE.BackSide,
    });
    this.scene.add(new THREE.Mesh(skyGeo, skyMat));

    // Sun disc with glow
    const sunGeo = new THREE.CircleGeometry(12, 64);
    const sunMat = new THREE.MeshBasicMaterial({
      color: 0xffffdd,
      side: THREE.DoubleSide,
    });
    const sun = new THREE.Mesh(sunGeo, sunMat);
    sun.position.set(100, 150, -200);
    sun.lookAt(0, 0, 0);
    this.scene.add(sun);

    // Sun outer glow ring
    const glowGeo = new THREE.CircleGeometry(30, 64);
    const glowMat = new THREE.MeshBasicMaterial({
      color: 0xffffaa,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.15,
    });
    const glow = new THREE.Mesh(glowGeo, glowMat);
    glow.position.copy(sun.position);
    glow.lookAt(0, 0, 0);
    this.scene.add(glow);
  }

  _createGround() {
    // PBR grass ground
    const groundGeo = new THREE.PlaneGeometry(CONFIG.GROUND_SIZE, CONFIG.GROUND_SIZE, 64, 64);

    // Add subtle height variation for realism
    const positions = groundGeo.attributes.position;
    for (let i = 0; i < positions.count; i++) {
      const x = positions.getX(i);
      const y = positions.getY(i);
      // Subtle rolling terrain
      const height = Math.sin(x * 0.05) * Math.cos(y * 0.05) * 0.15;
      positions.setZ(i, height);
    }
    groundGeo.computeVertexNormals();

    const groundMat = new THREE.MeshStandardMaterial({
      color: 0x4a8c3f,
      roughness: 0.92,
      metalness: 0.0,
      flatShading: false,
    });

    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.01;
    ground.receiveShadow = true;
    this.scene.add(ground);
    this.navMeshObjects.push(ground);
  }

  _createRoad() {
    // PBR asphalt road
    const roadGeo = new THREE.PlaneGeometry(CONFIG.ROAD_WIDTH, CONFIG.ROAD_LENGTH, 8, 64);
    const roadMat = new THREE.MeshStandardMaterial({
      color: 0x2a2a2a,
      roughness: 0.85,
      metalness: 0.05,
    });
    const road = new THREE.Mesh(roadGeo, roadMat);
    road.rotation.x = -Math.PI / 2;
    road.position.y = 0.01;
    road.receiveShadow = true;
    this.scene.add(road);
    this.navMeshObjects.push(road);

    // Road dashes (center line) - reflective paint
    const dashMat = new THREE.MeshStandardMaterial({
      color: 0xeeeeee,
      roughness: 0.3,
      metalness: 0.1,
      emissive: 0x222222,
      emissiveIntensity: 0.1,
    });
    for (let z = -CONFIG.ROAD_LENGTH / 2; z < CONFIG.ROAD_LENGTH / 2; z += 4) {
      const dashGeo = new THREE.PlaneGeometry(0.15, 2);
      const dash = new THREE.Mesh(dashGeo, dashMat);
      dash.rotation.x = -Math.PI / 2;
      dash.position.set(0, 0.02, z);
      this.scene.add(dash);
    }

    // Road edge lines
    for (const side of [-1, 1]) {
      const edgeGeo = new THREE.PlaneGeometry(0.12, CONFIG.ROAD_LENGTH);
      const edge = new THREE.Mesh(edgeGeo, dashMat);
      edge.rotation.x = -Math.PI / 2;
      edge.position.set(side * (CONFIG.ROAD_WIDTH / 2 - 0.2), 0.02, 0);
      this.scene.add(edge);
    }

    // Sidewalks with proper PBR
    for (const side of [-1, 1]) {
      const sidewalkGeo = new THREE.BoxGeometry(2, 0.15, CONFIG.ROAD_LENGTH);
      const sidewalkMat = new THREE.MeshStandardMaterial({
        color: 0x888888,
        roughness: 0.75,
        metalness: 0.02,
      });
      const sidewalk = new THREE.Mesh(sidewalkGeo, sidewalkMat);
      sidewalk.position.set(side * (CONFIG.ROAD_WIDTH / 2 + 1), 0.075, 0);
      sidewalk.receiveShadow = true;
      sidewalk.castShadow = true;
      this.scene.add(sidewalk);
      this.navMeshObjects.push(sidewalk);
    }
  }

  _createSidewalk() {
    // PBR curbs
    const curbMat = new THREE.MeshStandardMaterial({
      color: 0x999999,
      roughness: 0.7,
      metalness: 0.02,
    });
    for (const side of [-1, 1]) {
      const curbGeo = new THREE.BoxGeometry(0.2, 0.15, CONFIG.ROAD_LENGTH);
      const curb = new THREE.Mesh(curbGeo, curbMat);
      curb.position.set(side * (CONFIG.ROAD_WIDTH / 2 + 0.1), 0.075, 0);
      curb.castShadow = true;
      this.scene.add(curb);
    }
  }

  _createBuildings() {
    // PBR building materials with varied properties
    const buildingMats = [
      new THREE.MeshStandardMaterial({
        color: 0xccbbaa, roughness: 0.8, metalness: 0.05,
      }),
      new THREE.MeshStandardMaterial({
        color: 0xbbaa88, roughness: 0.75, metalness: 0.08,
      }),
      new THREE.MeshStandardMaterial({
        color: 0xddccbb, roughness: 0.85, metalness: 0.03,
      }),
      new THREE.MeshStandardMaterial({
        color: 0xaa9977, roughness: 0.7, metalness: 0.1,
      }),
      new THREE.MeshStandardMaterial({
        color: 0xc8b8a0, roughness: 0.78, metalness: 0.06,
      }),
    ];

    for (const side of [-1, 1]) {
      for (let i = 0; i < 10; i++) {
        const w = 6 + Math.random() * 5;
        const h = 8 + Math.random() * 14;
        const d = 6 + Math.random() * 5;
        const geo = new THREE.BoxGeometry(w, h, d);
        const mat = buildingMats[Math.floor(Math.random() * buildingMats.length)];
        const building = new THREE.Mesh(geo, mat);

        const xOffset = side * (CONFIG.ROAD_WIDTH / 2 + 5 + w / 2);
        const zOffset = -50 + i * 12 + (Math.random() - 0.5) * 3;
        building.position.set(xOffset, h / 2, zOffset);
        building.castShadow = true;
        building.receiveShadow = true;
        this.scene.add(building);

        // Windows with PBR glass
        this._addWindows(building, w, h, d, side);

        // Rooftop details
        this._addRooftopDetails(building, w, h, d);
      }
    }
  }

  _addWindows(building, w, h, d, side) {
    const windowMat = new THREE.MeshStandardMaterial({
      color: 0x88bbdd,
      emissive: 0x112233,
      emissiveIntensity: 0.15,
      metalness: 0.9,
      roughness: 0.1,
    });

    const winW = 0.8;
    const winH = 1.2;
    const floors = Math.floor(h / 3.5);
    const cols = Math.floor(w / 2.5);

    for (let f = 0; f < floors; f++) {
      for (let c = 0; c < cols; c++) {
        const winGeo = new THREE.PlaneGeometry(winW, winH);
        const win = new THREE.Mesh(winGeo, windowMat);
        const wx = -w / 2 + 1.5 + c * 2.2;
        const wy = -h / 2 + 2 + f * 3.2;
        win.position.set(wx, wy, -side * (d / 2 + 0.01));
        if (side < 0) win.rotation.y = Math.PI;
        building.add(win);
      }
    }
  }

  _addRooftopDetails(building, w, h, d) {
    // Random rooftop structures (AC units, vents)
    if (Math.random() > 0.4) {
      const boxGeo = new THREE.BoxGeometry(
        0.8 + Math.random() * 1,
        0.5 + Math.random() * 0.5,
        0.8 + Math.random() * 1
      );
      const boxMat = new THREE.MeshStandardMaterial({
        color: 0x666666, roughness: 0.6, metalness: 0.5,
      });
      const box = new THREE.Mesh(boxGeo, boxMat);
      box.position.set(
        (Math.random() - 0.5) * w * 0.5,
        h / 2 + 0.3,
        (Math.random() - 0.5) * d * 0.5
      );
      box.castShadow = true;
      building.add(box);
    }
  }

  _createTrees() {
    const trunkMat = new THREE.MeshStandardMaterial({
      color: 0x4a3222,
      roughness: 0.9,
      metalness: 0.0,
    });

    // Multiple foliage shades for variety
    const foliageMats = [
      new THREE.MeshStandardMaterial({ color: 0x2d5a1e, roughness: 0.85 }),
      new THREE.MeshStandardMaterial({ color: 0x3a6b28, roughness: 0.8 }),
      new THREE.MeshStandardMaterial({ color: 0x256618, roughness: 0.88 }),
    ];

    for (const side of [-1, 1]) {
      for (let i = 0; i < 8; i++) {
        const tree = new THREE.Group();

        // Trunk with slight taper
        const trunkGeo = new THREE.CylinderGeometry(0.12, 0.22, 2.8, 8);
        const trunk = new THREE.Mesh(trunkGeo, trunkMat);
        trunk.position.y = 1.4;
        trunk.castShadow = true;
        tree.add(trunk);

        // Multi-layered foliage for fullness
        const foliageMat = foliageMats[Math.floor(Math.random() * foliageMats.length)];

        const mainGeo = new THREE.SphereGeometry(1.5 + Math.random() * 0.5, 12, 8);
        const main = new THREE.Mesh(mainGeo, foliageMat);
        main.position.y = 3.5 + Math.random() * 0.5;
        main.castShadow = true;
        main.receiveShadow = true;
        tree.add(main);

        // Secondary foliage cluster
        const secGeo = new THREE.SphereGeometry(1 + Math.random() * 0.3, 8, 6);
        const sec = new THREE.Mesh(secGeo, foliageMat);
        sec.position.set(
          (Math.random() - 0.5) * 1.2,
          3 + Math.random() * 0.5,
          (Math.random() - 0.5) * 1.2
        );
        sec.castShadow = true;
        tree.add(sec);

        const x = side * (CONFIG.ROAD_WIDTH / 2 + 2.5 + Math.random() * 0.5);
        const z = -35 + i * 10 + (Math.random() - 0.5) * 2;
        tree.position.set(x, 0, z);
        this.scene.add(tree);
      }
    }
  }

  _createLampPosts() {
    const metalMat = new THREE.MeshStandardMaterial({
      color: 0x444444,
      metalness: 0.9,
      roughness: 0.3,
    });

    for (const side of [-1, 1]) {
      for (let i = 0; i < 5; i++) {
        const post = new THREE.Group();

        // Pole
        const poleGeo = new THREE.CylinderGeometry(0.04, 0.08, 5, 12);
        const pole = new THREE.Mesh(poleGeo, metalMat);
        pole.position.y = 2.5;
        pole.castShadow = true;
        post.add(pole);

        // Arm
        const armGeo = new THREE.CylinderGeometry(0.03, 0.03, 1.4, 8);
        const arm = new THREE.Mesh(armGeo, metalMat);
        arm.rotation.z = side * Math.PI / 2;
        arm.position.set(-side * 0.7, 5, 0);
        post.add(arm);

        // Lamp head with emissive glow
        const lampGeo = new THREE.BoxGeometry(0.5, 0.08, 0.25);
        const lampMat = new THREE.MeshStandardMaterial({
          color: 0xffffee,
          emissive: 0xffddaa,
          emissiveIntensity: 0.6,
          metalness: 0.3,
          roughness: 0.5,
        });
        const lamp = new THREE.Mesh(lampGeo, lampMat);
        lamp.position.set(-side * 1.3, 4.96, 0);
        post.add(lamp);

        // Small point light from lamp
        const light = new THREE.PointLight(0xffeecc, 0.15, 8);
        light.position.set(-side * 1.3, 4.9, 0);
        post.add(light);

        const x = side * (CONFIG.ROAD_WIDTH / 2 + 2);
        const z = -30 + i * 16;
        post.position.set(x, 0, z);
        this.scene.add(post);
      }
    }
  }

  _createEnvironmentDetails() {
    // Manhole covers on the road
    const manholeMat = new THREE.MeshStandardMaterial({
      color: 0x555555,
      roughness: 0.5,
      metalness: 0.7,
    });
    for (let i = 0; i < 3; i++) {
      const geo = new THREE.CylinderGeometry(0.3, 0.3, 0.02, 16);
      const manhole = new THREE.Mesh(geo, manholeMat);
      manhole.position.set(2, 0.02, -15 + i * 20);
      manhole.receiveShadow = true;
      this.scene.add(manhole);
    }

    // Trash cans near sidewalk
    const trashMat = new THREE.MeshStandardMaterial({
      color: 0x336633,
      roughness: 0.6,
      metalness: 0.3,
    });
    for (let i = 0; i < 3; i++) {
      const can = new THREE.Group();
      const bodyGeo = new THREE.CylinderGeometry(0.25, 0.22, 0.8, 12);
      const body = new THREE.Mesh(bodyGeo, trashMat);
      body.position.y = 0.4;
      body.castShadow = true;
      can.add(body);

      const lidGeo = new THREE.CylinderGeometry(0.27, 0.27, 0.05, 12);
      const lid = new THREE.Mesh(lidGeo, trashMat);
      lid.position.y = 0.82;
      can.add(lid);

      const side = i % 2 === 0 ? -1 : 1;
      can.position.set(
        side * (CONFIG.ROAD_WIDTH / 2 + 1.8),
        0.15,
        -10 + i * 15
      );
      this.scene.add(can);
    }

    // Fire hydrant
    const hydrantMat = new THREE.MeshStandardMaterial({
      color: 0xcc2222,
      roughness: 0.5,
      metalness: 0.4,
    });
    const hydrant = new THREE.Group();
    const hydrantBody = new THREE.CylinderGeometry(0.12, 0.15, 0.6, 8);
    const hBody = new THREE.Mesh(hydrantBody, hydrantMat);
    hBody.position.y = 0.3;
    hBody.castShadow = true;
    hydrant.add(hBody);

    const hydrantTop = new THREE.SphereGeometry(0.14, 8, 6);
    const hTop = new THREE.Mesh(hydrantTop, hydrantMat);
    hTop.position.y = 0.65;
    hydrant.add(hTop);

    hydrant.position.set(-CONFIG.ROAD_WIDTH / 2 - 1.5, 0, 5);
    this.scene.add(hydrant);

    // Road debris near collision
    const debrisMat = new THREE.MeshStandardMaterial({
      color: 0x555555,
      roughness: 0.8,
      metalness: 0.3,
    });
    for (let i = 0; i < 8; i++) {
      const size = 0.05 + Math.random() * 0.15;
      const debrisGeo = new THREE.BoxGeometry(size, size * 0.5, size * 0.8);
      const debris = new THREE.Mesh(debrisGeo, debrisMat);
      debris.position.set(
        3 + (Math.random() - 0.5) * 3,
        size * 0.25,
        (Math.random() - 0.5) * 3
      );
      debris.rotation.set(
        Math.random() * Math.PI,
        Math.random() * Math.PI,
        Math.random() * Math.PI
      );
      debris.castShadow = true;
      this.scene.add(debris);
    }

    // Glass shards (flat shiny pieces)
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0xaaddee,
      roughness: 0.1,
      metalness: 0.8,
      transparent: true,
      opacity: 0.5,
    });
    for (let i = 0; i < 6; i++) {
      const shardGeo = new THREE.PlaneGeometry(
        0.05 + Math.random() * 0.1,
        0.05 + Math.random() * 0.1
      );
      const shard = new THREE.Mesh(shardGeo, glassMat);
      shard.rotation.x = -Math.PI / 2 + (Math.random() - 0.5) * 0.3;
      shard.position.set(
        3 + (Math.random() - 0.5) * 2,
        0.02,
        0.5 + (Math.random() - 0.5) * 2
      );
      this.scene.add(shard);
    }

    // Benches along sidewalk
    const woodMat = new THREE.MeshStandardMaterial({
      color: 0x664422,
      roughness: 0.8,
      metalness: 0.05,
    });
    const benchMetalMat = new THREE.MeshStandardMaterial({
      color: 0x333333,
      roughness: 0.4,
      metalness: 0.8,
    });
    for (let i = 0; i < 2; i++) {
      const bench = new THREE.Group();

      // Seat
      const seatGeo = new THREE.BoxGeometry(1.2, 0.05, 0.4);
      const seat = new THREE.Mesh(seatGeo, woodMat);
      seat.position.y = 0.45;
      seat.castShadow = true;
      bench.add(seat);

      // Legs
      for (const lx of [-0.5, 0.5]) {
        const legGeo = new THREE.BoxGeometry(0.04, 0.45, 0.35);
        const leg = new THREE.Mesh(legGeo, benchMetalMat);
        leg.position.set(lx, 0.225, 0);
        leg.castShadow = true;
        bench.add(leg);
      }

      // Backrest
      const backGeo = new THREE.BoxGeometry(1.2, 0.4, 0.04);
      const back = new THREE.Mesh(backGeo, woodMat);
      back.position.set(0, 0.65, -0.18);
      bench.add(back);

      const side = i === 0 ? -1 : 1;
      bench.position.set(
        side * (CONFIG.ROAD_WIDTH / 2 + 1.8),
        0,
        -20 + i * 30
      );
      bench.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2;
      this.scene.add(bench);
    }
  }
}
