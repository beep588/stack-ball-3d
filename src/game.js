import * as THREE from 'three';
import { getPaletteForLevel, TOTAL_LEVELS } from './palettes.js';

const POLE_RADIUS = 0.85;
const RING_INNER_RADIUS = 0.92;
const RING_OUTER_RADIUS = 2.65;
const RING_HEIGHT = 0.42;
const RING_GAP = 0.24;
const RING_PITCH = RING_HEIGHT + RING_GAP; // vertical distance between rings

const BALL_RADIUS = 0.36;
const BALL_ORBIT_RADIUS = 1.82; // radial distance from tower center (in front, +Z)
const GRAVITY = 38;
const BOUNCE_VELOCITY = 11.4;
const DIVE_SPEED = 16.5;

const FIREBALL_RINGS_NEEDED = 3;
const FIREBALL_DURATION = 3.0; // seconds

export class StackBallGame {
  constructor({ container, audio, callbacks }) {
    this.container = container;
    this.audio = audio;
    this.callbacks = callbacks;

    this.level = 1;
    this.isInfinity = false;
    this.infinitySpawned = 0;
    this.infinityBroken = 0;
    this.poleMesh = null;
    this.score = 0;
    this.bestScore = this._loadBestScore();

    this.state = 'playing'; // 'playing' | 'gameover' | 'levelclear'
    this.isHolding = false;
    this.hasInteracted = false;

    this.rings = []; // ordered top (index 0) to bottom (index N-1)
    this.currentRingIndex = 0;
    this.totalRings = 0;

    // Physics state
    this.ballY = 0;
    this.ballVy = 0;
    this.ballSquash = 0; // > 0 squashed vertically, < 0 stretched

    // Combo & Fireball state
    this.continuousSmashCount = 0;
    this.fireballCharge = 0; // 0..1
    this.fireballActive = false;
    this.fireballTimer = 0;

    // Camera & shake
    this.cameraTargetY = 0;
    this.shakeIntensity = 0;

    // Tower rotation
    this.towerAngle = 0;
    this.rotationSpeed = 1.35;
    this.rotationDir = 1;
    this.reversalTimer = 0;
    this.reversalInterval = 0;

    // Dynamic visual FX pools (zero-allocation during gameplay)
    this.shatteredPieces = [];
    this.flameSpawnAccum = 0;
    this.levelClearTimer = 0;

    // Shared geometries/materials cache
    this._wedgeGeoCache = new Map();
    this._fxMatCache = new Map();
    this._projVec = new THREE.Vector3();
    this._shardGeo = new THREE.BoxGeometry(0.18, 0.14, 0.18);
    this._flameGeo = new THREE.IcosahedronGeometry(0.16, 0);
    this._confettiGeo = new THREE.PlaneGeometry(0.22, 0.12);
    this._ballFragGeo = new THREE.IcosahedronGeometry(0.12, 0);

    this._initScene();
    this._initBall();
    this._initFxPools();
    this.startLevel(1, { resetScore: true });

    this._lastTime = performance.now();
    this._rafId = null;
    this._boundLoop = this._loop.bind(this);
    this._boundResize = this._onResize.bind(this);
    window.addEventListener('resize', this._boundResize);

    this._rafId = requestAnimationFrame(this._boundLoop);
  }

  _loadBestScore() {
    try {
      const val = parseInt(localStorage.getItem('stackball_best_score') || '0', 10);
      return Number.isFinite(val) && val > 0 ? val : 0;
    } catch {
      return 0;
    }
  }

  _saveBestScore(score, persist = false) {
    if (score > this.bestScore) {
      this.bestScore = score;
    }
    if (persist) {
      try {
        localStorage.setItem('stackball_best_score', String(this.bestScore));
      } catch {
        // ignore
      }
    }
  }

  _initScene() {
    this.scene = new THREE.Scene();

    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;

    this.camera = new THREE.PerspectiveCamera(46, width / height, 0.1, 120);
    this.camera.position.set(0, 5.2, 10.6);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;

    this.container.appendChild(this.renderer.domElement);

    // Lighting: bright, clean, soft shadows
    this.hemiLight = new THREE.HemisphereLight(0xffffff, 0xb8c6ff, 1.15);
    this.hemiLight.position.set(0, 20, 0);
    this.scene.add(this.hemiLight);

    this.dirLight = new THREE.DirectionalLight(0xffffff, 1.35);
    this.dirLight.position.set(7, 16, 10);
    this.dirLight.castShadow = true;
    this.dirLight.shadow.mapSize.width = 1024;
    this.dirLight.shadow.mapSize.height = 1024;
    this.dirLight.shadow.camera.near = 1;
    this.dirLight.shadow.camera.far = 45;
    const d = 9;
    this.dirLight.shadow.camera.left = -d;
    this.dirLight.shadow.camera.right = d;
    this.dirLight.shadow.camera.top = d;
    this.dirLight.shadow.camera.bottom = -d;
    this.dirLight.shadow.bias = -0.0008;
    this.scene.add(this.dirLight);
    this.scene.add(this.dirLight.target);

    // Subtle rim light for glossy 3D pop
    this.rimLight = new THREE.DirectionalLight(0xffe6fa, 0.55);
    this.rimLight.position.set(-8, 6, -6);
    this.scene.add(this.rimLight);

    // Root groups
    this.towerGroup = new THREE.Group();
    this.scene.add(this.towerGroup);

    this.fxGroup = new THREE.Group();
    this.scene.add(this.fxGroup);

    this.fxPoolGroup = new THREE.Group();
    this.scene.add(this.fxPoolGroup);

    // Obsidian hazard material (shared)
    this.hazardMaterial = new THREE.MeshStandardMaterial({
      color: 0x151520,
      roughness: 0.24,
      metalness: 0.45,
      emissive: 0x0b0612,
      emissiveIntensity: 0.35,
    });
  }

  _initBall() {
    this.ballGroup = new THREE.Group();
    this.ballGroup.position.set(0, 0, BALL_ORBIT_RADIUS);

    const ballGeo = new THREE.SphereGeometry(BALL_RADIUS, 32, 24);
    this.ballMaterial = new THREE.MeshStandardMaterial({
      color: 0x00f5d4,
      roughness: 0.18,
      metalness: 0.12,
      emissive: 0x00bfa5,
      emissiveIntensity: 0.18,
    });

    this.ballMesh = new THREE.Mesh(ballGeo, this.ballMaterial);
    this.ballMesh.castShadow = true;
    this.ballMesh.receiveShadow = true;
    this.ballGroup.add(this.ballMesh);

    // Glowing Fireball aura halo
    const auraGeo = new THREE.SphereGeometry(BALL_RADIUS * 1.48, 24, 18);
    this.auraMaterial = new THREE.MeshBasicMaterial({
      color: 0xff8c00,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.auraMesh = new THREE.Mesh(auraGeo, this.auraMaterial);
    this.ballGroup.add(this.auraMesh);

    // Dynamic point light for fireball glow
    this.fireLight = new THREE.PointLight(0xff7b00, 0, 7.5);
    this.ballGroup.add(this.fireLight);

    this.scene.add(this.ballGroup);
  }

  /**
   * Builds and caches a beveled 3D pie-slice wedge geometry for a given segment count.
   * Segment angle is centered around +Z (local angle 0 -> Math.PI / 2 in XY extruded).
   */
  _getWedgeGeometry(segmentCount) {
    if (this._wedgeGeoCache.has(segmentCount)) {
      return this._wedgeGeoCache.get(segmentCount);
    }

    const gapAngle = 0.028; // crisp seam between segments
    const arcAngle = (Math.PI * 2) / segmentCount - gapAngle;
    const startAngle = -arcAngle / 2;
    const endAngle = arcAngle / 2;

    const shape = new THREE.Shape();
    shape.absarc(0, 0, RING_OUTER_RADIUS, startAngle, endAngle, false);
    shape.absarc(0, 0, RING_INNER_RADIUS, endAngle, startAngle, true);
    shape.closePath();

    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: RING_HEIGHT - 0.06,
      bevelEnabled: true,
      bevelThickness: 0.03,
      bevelSize: 0.028,
      bevelSegments: 2,
      curveSegments: 14,
    });

    // Rotate so the ring lies flat in the XZ plane with top surface at y = +RING_HEIGHT / 2
    geo.rotateX(-Math.PI / 2);
    geo.translate(0, -(RING_HEIGHT - 0.06) / 2, 0);
    geo.computeVertexNormals();

    this._wedgeGeoCache.set(segmentCount, geo);
    return geo;
  }

  /**
   * Creates a crisp procedural checkered texture for the finish platform.
   */
  _createCheckeredTexture() {
    if (this._checkeredTex) return this._checkeredTex;
    const size = 512;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');

    const cells = 12;
    const step = size / cells;
    for (let y = 0; y < cells; y++) {
      for (let x = 0; x < cells; x++) {
        ctx.fillStyle = (x + y) % 2 === 0 ? '#ffffff' : '#181824';
        ctx.fillRect(x * step, y * step, step, step);
      }
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    this._checkeredTex = tex;
    return tex;
  }

  _getCachedFxMaterial(colorHex, emissiveHex = null) {
    const key = emissiveHex ? `${colorHex}|${emissiveHex}` : colorHex;
    let mat = this._fxMatCache.get(key);
    if (!mat) {
      mat = new THREE.MeshLambertMaterial({
        color: colorHex,
        emissive: emissiveHex || '#000000',
        emissiveIntensity: emissiveHex ? 0.55 : 0,
      });
      this._fxMatCache.set(key, mat);
    }
    return mat;
  }

  _initFxPools() {
    const defaultMat = this._getCachedFxMaterial('#ffffff');

    // Shard pool (used for ring smash bursts + ball shatter)
    this.shardPool = [];
    this._shardCursor = 0;
    for (let i = 0; i < 96; i++) {
      const mesh = new THREE.Mesh(this._shardGeo, defaultMat);
      mesh.visible = false;
      mesh.frustumCulled = false;
      this.fxPoolGroup.add(mesh);
      this.shardPool.push({
        mesh,
        active: false,
        vx: 0,
        vy: 0,
        vz: 0,
        rx: 0,
        ry: 0,
        life: 0,
        maxLife: 1,
        gravity: 24,
        baseScale: 1,
      });
    }

    // Flame trail pool (pre-created additive materials, zero allocation)
    const flameColors = [0xff5500, 0xff9500, 0xffd000, 0xff2a00];
    this._flameMaterials = flameColors.map(
      (color) =>
        new THREE.MeshBasicMaterial({
          color,
          transparent: true,
          opacity: 0.85,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
    );
    this.flamePool = [];
    this._flameCursor = 0;
    for (let i = 0; i < 40; i++) {
      const mesh = new THREE.Mesh(
        this._flameGeo,
        this._flameMaterials[i % this._flameMaterials.length]
      );
      mesh.visible = false;
      mesh.frustumCulled = false;
      this.fxPoolGroup.add(mesh);
      this.flamePool.push({
        mesh,
        active: false,
        vx: 0,
        vy: 0,
        vz: 0,
        rx: 0,
        ry: 0,
        life: 0,
        maxLife: 0.4,
        baseScale: 1,
      });
    }

    // Confetti pool (pre-created double-sided materials)
    const confettiColors = ['#ff5e7e', '#ffd166', '#00f5d4', '#00bbf9', '#9b5de5', '#ffffff'];
    this._confettiMaterials = confettiColors.map(
      (color) =>
        new THREE.MeshBasicMaterial({
          color,
          side: THREE.DoubleSide,
        })
    );
    this.confettiPool = [];
    for (let i = 0; i < 90; i++) {
      const mesh = new THREE.Mesh(
        this._confettiGeo,
        this._confettiMaterials[i % this._confettiMaterials.length]
      );
      mesh.visible = false;
      mesh.frustumCulled = false;
      this.fxPoolGroup.add(mesh);
      this.confettiPool.push({
        mesh,
        active: false,
        vx: 0,
        vy: 0,
        vz: 0,
        rx: 0,
        ry: 0,
        rz: 0,
        life: 0,
      });
    }
  }

  _clearTowerAndFx() {
    // Clear tower children
    while (this.towerGroup.children.length > 0) {
      const child = this.towerGroup.children[0];
      this.towerGroup.remove(child);
    }

    // Clear flying shattered wedges
    while (this.fxGroup.children.length > 0) {
      this.fxGroup.remove(this.fxGroup.children[0]);
    }

    // Reset pooled FX without destroying meshes/materials
    if (this.shardPool) {
      for (const p of this.shardPool) {
        p.active = false;
        p.mesh.visible = false;
      }
    }
    if (this.flamePool) {
      for (const p of this.flamePool) {
        p.active = false;
        p.mesh.visible = false;
      }
    }
    if (this.confettiPool) {
      for (const c of this.confettiPool) {
        c.active = false;
        c.mesh.visible = false;
      }
    }

    this.rings = [];
    this.shatteredPieces = [];
  }

  _appendInfinityRing() {
    const i = this.infinitySpawned++;
    const y = -i * RING_PITCH;
    const ringGroup = new THREE.Group();
    ringGroup.position.y = y;

    if (i > 0 && i % 4 === 0) {
      this._infinityTwist += (Math.random() < 0.7 ? 1 : -1) * 0.24;
    } else {
      this._infinityTwist += 0.1;
    }

    const segmentCount = this._activeSegmentCount;
    const segmentStepAngle = (Math.PI * 2) / segmentCount;
    const segments = [];

    for (let s = 0; s < segmentCount; s++) {
      const mesh = new THREE.Mesh(this._activeWedgeGeo, this._activeTileMat);
      const angle = s * segmentStepAngle;
      mesh.rotation.y = angle;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      ringGroup.add(mesh);

      segments.push({
        mesh,
        localAngle: angle,
        isHazard: false,
        colorHex: this.palette.tileColor,
      });
    }

    const baseTwist = i < 2 ? 0 : this._infinityTwist;
    ringGroup.rotation.y = baseTwist;
    this.towerGroup.add(ringGroup);

    this.rings.push({
      index: i,
      y,
      group: ringGroup,
      baseTwist,
      segmentCount,
      segments,
      broken: false,
    });
  }

  startInfinityMode({ resetScore = false } = {}) {
    this.startLevel(1, { resetScore, infinity: true });
  }

  startLevel(level, { resetScore = false, infinity = false } = {}) {
    this._clearTowerAndFx();

    this.level = infinity ? 1 : level;
    this.isInfinity = Boolean(infinity);
    this.infinitySpawned = 0;
    this.infinityBroken = 0;
    this._infinityTwist = 0;
    if (resetScore) {
      this.score = 0;
    }

    this.state = 'playing';
    this.isHolding = false;
    this.continuousSmashCount = 0;
    this.fireballCharge = 0;
    this.fireballActive = false;
    this.fireballTimer = 0;
    this.shakeIntensity = 0;
    this.levelClearTimer = 0;

    const palette = getPaletteForLevel(level);
    this.palette = palette;

    // Update ball colors
    this.ballMaterial.color.set(palette.ball);
    this.ballMaterial.emissive.set(palette.ballEmissive);
    this.ballMaterial.emissiveIntensity = 0.2;
    this.ballMesh.visible = true;
    this.auraMaterial.opacity = 0;
    this.fireLight.intensity = 0;

    // Level difficulty scaling across 25 distinct levels
    const lvlIdx = Math.max(0, level - 1);
    this.totalRings = Math.min(20 + lvlIdx * 2, 60);
    this.rotationSpeed = Math.min(1.25 + lvlIdx * 0.11, 3.6);
    this.rotationDir = level % 2 === 1 ? 1 : -1;
    this.reversalInterval = level >= 2 ? Math.max(2.0, 5.2 - lvlIdx * 0.14) : 0;
    this.reversalTimer = this.reversalInterval;
    this.towerAngle = 0;
    this.towerGroup.rotation.y = 0;

    // Build central cylindrical pole
    const towerHeight = this.isInfinity ? 90 : this.totalRings * RING_PITCH + 6;
    const poleGeo = new THREE.CylinderGeometry(POLE_RADIUS, POLE_RADIUS, towerHeight, 28);
    const poleMat = new THREE.MeshStandardMaterial({
      color: palette.pole,
      roughness: 0.32,
      metalness: 0.08,
    });
    const poleMesh = new THREE.Mesh(poleGeo, poleMat);
    poleMesh.position.y = this.isInfinity ? -22 : -(this.totalRings * RING_PITCH) / 2 + 1.0;
    poleMesh.receiveShadow = true;
    this.poleMesh = poleMesh;
    this.towerGroup.add(poleMesh);

    // Single solid vibrant breakable tile material for the entire level
    const tileMat = new THREE.MeshStandardMaterial({
      color: palette.tileColor,
      roughness: 0.22,
      metalness: 0.08,
    });
    this._activeTileMat = tileMat;

    // Build stacked rings from top (y = 0) downward
    const segmentCounts = [6, 7, 8, 6, 8, 7];
    const segmentCount = this.isInfinity ? 6 : segmentCounts[lvlIdx % segmentCounts.length];
    const wedgeGeo = this._getWedgeGeometry(segmentCount);
    this._activeSegmentCount = segmentCount;
    this._activeWedgeGeo = wedgeGeo;

    if (this.isInfinity) {
      // Endless solid Level 1 tower with zero black pieces and no bottom finish platform
      for (let i = 0; i < 30; i++) {
        this._appendInfinityRing();
      }
      this.finishY = -Infinity;
    } else {
      const segmentStepAngle = (Math.PI * 2) / segmentCount;

      // Distinct helix twist style per level
      const twistStep = 0.1 + (lvlIdx % 4) * 0.04;
      let currentPatternOffset = 0;
      for (let i = 0; i < this.totalRings; i++) {
        const y = -i * RING_PITCH;
        const ringGroup = new THREE.Group();
        ringGroup.position.y = y;

        // Subtle spiral helix progression
        if (i > 0 && i % 4 === 0) {
          currentPatternOffset += (Math.random() < 0.7 ? 1 : -1) * 0.26;
        } else {
          currentPatternOffset += twistStep;
        }

        // Place black hazard segments (Level 1 has zero black pieces so you can smash straight through!)
        const hazardSet = new Set();
        if (level > 1) {
          let hazardCount = 1;
          if (i >= 2) {
            const roll = Math.random();
            if (level >= 4 && roll < Math.min(0.18 + lvlIdx * 0.015, 0.45)) hazardCount = 3;
            else if (roll < Math.min(0.45 + lvlIdx * 0.02, 0.8)) hazardCount = 2;
          }
          // Guarantee at least 3 breakable segments on every ring
          hazardCount = Math.min(hazardCount, Math.max(1, segmentCount - 3));

          if (i < 2) {
            // Keep the initial landing zone (+Z, alpha = 3*PI/2) strictly safe on top 2 rings
            // by placing the single hazard on the opposite side (-Z, alpha = PI/2).
            const backIdx = Math.round(segmentCount / 4) % segmentCount;
            hazardSet.add(backIdx);
          } else {
            const startIdx = Math.floor(Math.random() * segmentCount);
            for (let h = 0; h < hazardCount; h++) {
              const idx = (startIdx + (h === 2 && Math.random() < 0.5 ? h + 1 : h)) % segmentCount;
              hazardSet.add(idx);
            }
          }
        }

        const segments = [];

        for (let s = 0; s < segmentCount; s++) {
          const isHazard = hazardSet.has(s);
          const mesh = new THREE.Mesh(wedgeGeo, isHazard ? this.hazardMaterial : tileMat);
          const angle = s * segmentStepAngle;
          mesh.rotation.y = angle;
          mesh.castShadow = true;
          mesh.receiveShadow = true;
          ringGroup.add(mesh);

          segments.push({
            mesh,
            localAngle: angle,
            isHazard,
            colorHex: isHazard ? '#151520' : palette.tileColor,
          });
        }

        // Apply helix twist (keep ring 0 aligned cleanly with safe tile at +Z)
        const baseTwist = i < 2 ? 0 : currentPatternOffset;
        ringGroup.rotation.y = baseTwist;
        this.towerGroup.add(ringGroup);

        this.rings.push({
          index: i,
          y,
          group: ringGroup,
          baseTwist,
          segmentCount,
          segments,
          broken: false,
        });
      }

      // Build Checkered Finish Platform at the bottom
      this.finishY = -this.totalRings * RING_PITCH - 0.15;
      const finishGeo = new THREE.CylinderGeometry(
        RING_OUTER_RADIUS + 0.55,
        RING_OUTER_RADIUS + 0.65,
        0.55,
        40
      );
      const checkeredMat = new THREE.MeshStandardMaterial({
        map: this._createCheckeredTexture(),
        roughness: 0.3,
        metalness: 0.1,
      });
      const rimMat = new THREE.MeshStandardMaterial({
        color: palette.accent,
        roughness: 0.25,
        metalness: 0.2,
      });
      const finishMesh = new THREE.Mesh(finishGeo, [rimMat, checkeredMat, rimMat]);
      finishMesh.position.y = this.finishY;
      finishMesh.receiveShadow = true;
      this.towerGroup.add(finishMesh);
    }

    // Position ball above ring 0
    this.currentRingIndex = 0;
    const topSurfaceY = this.rings[0].y + RING_HEIGHT / 2;
    this.ballY = topSurfaceY + BALL_RADIUS + 1.1;
    this.ballVy = 0;
    this.ballSquash = 0;
    this.ballGroup.position.set(0, this.ballY, BALL_ORBIT_RADIUS);

    // Position camera
    this.cameraTargetY = topSurfaceY + 1.4;
    this.camera.position.set(0, this.cameraTargetY + 3.8, 10.2);
    this.camera.lookAt(0, this.cameraTargetY - 1.3, 0);

    // Pre-warm all FX materials & compile shaders upfront (temporarily toggle 1 mesh per pool visible)
    this._getCachedFxMaterial(palette.tileColor);
    this._getCachedFxMaterial('#ff9500', '#ff5500');
    this._getCachedFxMaterial('#ffe600', '#ff5500');
    this._getCachedFxMaterial(palette.ball, palette.ballEmissive);
    this._getCachedFxMaterial('#ffffff', palette.ballEmissive);

    this.shardPool[0].mesh.visible = true;
    this.flamePool[0].mesh.visible = true;
    this.confettiPool[0].mesh.visible = true;
    this.renderer.compile(this.scene, this.camera);
    this.shardPool[0].mesh.visible = false;
    this.flamePool[0].mesh.visible = false;
    this.confettiPool[0].mesh.visible = false;

    // Notify UI
    this.callbacks.onPaletteChange?.(palette);
    this.callbacks.onHudUpdate?.(this.getHudState());
    this.callbacks.onStateChange?.('playing', this.getHudState());
  }

  getHudState() {
    const progress = this.isInfinity
      ? 1
      : this.totalRings > 0
      ? Math.min(1, this.currentRingIndex / this.totalRings)
      : 0;
    return {
      level: this.level,
      isInfinity: this.isInfinity,
      infinityBroken: this.infinityBroken,
      totalLevels: TOTAL_LEVELS,
      score: this.score,
      bestScore: this.bestScore,
      progress,
      state: this.state,
      fireballActive: this.fireballActive,
      fireballCharge: this.fireballActive
        ? Math.max(0, this.fireballTimer / FIREBALL_DURATION)
        : this.fireballCharge,
      combo: this.continuousSmashCount,
    };
  }

  setHolding(holding) {
    if (this.state !== 'playing') return;
    if (holding && !this.hasInteracted) {
      this.hasInteracted = true;
      this.callbacks.onFirstInteraction?.();
    }
    this.isHolding = holding;
    if (!holding) {
      // Releasing resets the continuous smash streak and saves best score in Infinity Mode
      this.continuousSmashCount = 0;
      if (this.isInfinity) {
        this._saveBestScore(this.score, true);
      }
    }
  }

  retryLevel() {
    this.startLevel(this.level, { resetScore: true });
  }

  nextLevel() {
    const next = this.level >= TOTAL_LEVELS ? 1 : this.level + 1;
    this.startLevel(next, { resetScore: false });
  }

  /**
   * Determines whether the ball (located at world +Z, angle = 0 in tower space)
   * is currently over a hazard segment on the given ring.
   */
  _getSegmentUnderBall(ring) {
    // In Three.js, our ExtrudeGeometry wedge is built in XY around angle 0 (+X),
    // then rotatedX(-PI/2) so +X stays +X and +Y maps to -Z.
    // A point at world (0, y, +BALL_ORBIT_RADIUS) is at world polar angle:
    //   atan2(-z, x) = -PI/2  (since rotateY(theta) rotates +X toward -Z by theta).
    // Let's compute the exact local angle of world +Z inside ring.group:
    const totalRotY = this.towerGroup.rotation.y + ring.group.rotation.y;
    // Transform world +Z vector (0, 0, 1) by inverse Y rotation (-totalRotY):
    // localX = -sin(totalRotY), localZ = cos(totalRotY)
    // In our wedge shape (before rotateX(-PI/2), shape x = localX, shape y = -localZ):
    const localX = -Math.sin(totalRotY);
    const localZ = Math.cos(totalRotY);
    const shapeAngle = Math.atan2(-localZ, localX); // angle in [-PI, PI]

    const twoPi = Math.PI * 2;
    const step = twoPi / ring.segmentCount;

    // Normalize shapeAngle into [0, 2*PI) shifted by half a segment
    let normalized = (shapeAngle + step / 2) % twoPi;
    if (normalized < 0) normalized += twoPi;

    const segIndex = Math.floor(normalized / step) % ring.segmentCount;
    return ring.segments[segIndex];
  }

  _shatterRing(ring, isFireballSmash) {
    ring.broken = true;
    this.towerGroup.remove(ring.group);

    // Spawn flying 3D wedge pieces (disable shadows so tumbling debris stays 60fps)
    const worldRotY = this.towerGroup.rotation.y + ring.group.rotation.y;
    for (const seg of ring.segments) {
      const piece = seg.mesh;
      ring.group.remove(piece);

      piece.castShadow = false;
      piece.receiveShadow = false;

      // Compute world orientation and outward radial direction
      const pieceAngle = worldRotY + seg.localAngle;
      piece.position.set(0, ring.y, 0);
      piece.rotation.set(0, pieceAngle, 0);

      const outX = Math.cos(pieceAngle);
      const outZ = -Math.sin(pieceAngle);

      const speed = (isFireballSmash ? 9.5 : 6.8) + Math.random() * 3.2;
      this.fxGroup.add(piece);
      this.shatteredPieces.push({
        mesh: piece,
        vx: outX * speed,
        vy: 1.8 + Math.random() * 3.2,
        vz: outZ * speed,
        rx: (Math.random() - 0.5) * 9,
        ry: (Math.random() - 0.5) * 6,
        rz: (Math.random() - 0.5) * 9,
        life: 0.72,
      });
    }

    // Cap flying wedges to prevent shadow/draw-call buildup during rapid dives
    while (this.shatteredPieces.length > 42) {
      const oldest = this.shatteredPieces.shift();
      this.fxGroup.remove(oldest.mesh);
    }

    // Burst of pooled 3D shard particles (zero allocations)
    const burstCount = isFireballSmash ? 14 : 10;
    const hitColor = isFireballSmash
      ? '#ff9500'
      : ring.segments.find((s) => !s.isHazard)?.colorHex || '#ffffff';
    const primaryMat = this._getCachedFxMaterial(hitColor, isFireballSmash ? '#ff5500' : null);
    const sparkMat = isFireballSmash
      ? this._getCachedFxMaterial('#ffe600', '#ff5500')
      : primaryMat;

    for (let i = 0; i < burstCount; i++) {
      const p = this.shardPool[this._shardCursor];
      this._shardCursor = (this._shardCursor + 1) % this.shardPool.length;

      p.active = true;
      p.mesh.geometry = this._shardGeo;
      p.mesh.material = i % 3 === 0 ? sparkMat : primaryMat;
      p.mesh.visible = true;
      p.mesh.position.set(
        (Math.random() - 0.5) * 0.7,
        ring.y + RING_HEIGHT / 2,
        BALL_ORBIT_RADIUS + (Math.random() - 0.5) * 0.6
      );
      p.baseScale = 0.6 + Math.random() * 0.85;
      p.mesh.scale.setScalar(p.baseScale);

      const angle = Math.random() * Math.PI * 2;
      const spd = 3.2 + Math.random() * 5.8;
      p.vx = Math.cos(angle) * spd;
      p.vy = 2.5 + Math.random() * 5.5;
      p.vz = Math.sin(angle) * spd;
      p.rx = (Math.random() - 0.5) * 14;
      p.ry = (Math.random() - 0.5) * 14;
      p.maxLife = 0.55 + Math.random() * 0.25;
      p.life = p.maxLife;
      p.gravity = 24;
    }
  }

  _spawnBallShatter() {
    this.ballMesh.visible = false;
    this.auraMaterial.opacity = 0;
    this.fireLight.intensity = 0;

    const ballMat = this._getCachedFxMaterial(this.palette.ball, this.palette.ballEmissive);
    const whiteMat = this._getCachedFxMaterial('#ffffff', this.palette.ballEmissive);

    for (let i = 0; i < 22; i++) {
      const p = this.shardPool[this._shardCursor];
      this._shardCursor = (this._shardCursor + 1) % this.shardPool.length;

      p.active = true;
      p.mesh.geometry = this._ballFragGeo;
      p.mesh.material = i % 4 === 0 ? whiteMat : ballMat;
      p.mesh.visible = true;
      p.mesh.position.copy(this.ballGroup.position);
      p.baseScale = 1;
      p.mesh.scale.setScalar(1);

      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI;
      const spd = 3.5 + Math.random() * 6.5;

      p.vx = Math.sin(phi) * Math.cos(theta) * spd;
      p.vy = Math.cos(phi) * spd + 3.5;
      p.vz = Math.sin(phi) * Math.sin(theta) * spd;
      p.rx = (Math.random() - 0.5) * 16;
      p.ry = (Math.random() - 0.5) * 16;
      p.maxLife = 0.9 + Math.random() * 0.35;
      p.life = p.maxLife;
      p.gravity = 22;
    }
  }

  _spawnFlameParticle() {
    const p = this.flamePool[this._flameCursor];
    this._flameCursor = (this._flameCursor + 1) % this.flamePool.length;

    p.active = true;
    p.mesh.visible = true;
    p.mesh.position.set(
      this.ballGroup.position.x + (Math.random() - 0.5) * 0.32,
      this.ballGroup.position.y + 0.1,
      this.ballGroup.position.z + (Math.random() - 0.5) * 0.32
    );
    p.baseScale = 0.7 + Math.random() * 0.8;
    p.mesh.scale.setScalar(p.baseScale);

    p.vx = (Math.random() - 0.5) * 1.4;
    p.vy = 3.5 + Math.random() * 4.5;
    p.vz = (Math.random() - 0.5) * 1.4;
    p.rx = (Math.random() - 0.5) * 8;
    p.ry = (Math.random() - 0.5) * 8;
    p.maxLife = 0.28 + Math.random() * 0.16;
    p.life = p.maxLife;
  }

  _spawnConfetti() {
    for (let i = 0; i < this.confettiPool.length; i++) {
      const c = this.confettiPool[i];
      c.active = true;
      c.mesh.visible = true;
      c.mesh.position.set(
        (Math.random() - 0.5) * 2.5,
        this.finishY + 1.2 + Math.random() * 1.5,
        BALL_ORBIT_RADIUS + (Math.random() - 0.5) * 2.5
      );
      const angle = Math.random() * Math.PI * 2;
      const spd = 2.0 + Math.random() * 6.5;

      c.vx = Math.cos(angle) * spd;
      c.vy = 6.5 + Math.random() * 8.5;
      c.vz = Math.sin(angle) * spd;
      c.rx = (Math.random() - 0.5) * 12;
      c.ry = (Math.random() - 0.5) * 12;
      c.rz = (Math.random() - 0.5) * 12;
      c.life = 2.6 + Math.random() * 1.2;
    }
  }

  _activateFireball() {
    this.fireballActive = true;
    this.fireballTimer = FIREBALL_DURATION;
    this.fireballCharge = 1;
    this.shakeIntensity = Math.max(this.shakeIntensity, 0.24);

    this.ballMaterial.color.set(0xffaa00);
    this.ballMaterial.emissive.set(0xff4500);
    this.ballMaterial.emissiveIntensity = 1.1;
    this.auraMaterial.opacity = 0.45;
    this.fireLight.intensity = 2.6;

    this.audio.playFireballActivate();
  }

  _deactivateFireball() {
    this.fireballActive = false;
    this.fireballTimer = 0;
    this.fireballCharge = 0;
    this.continuousSmashCount = 0;

    this.ballMaterial.color.set(this.palette.ball);
    this.ballMaterial.emissive.set(this.palette.ballEmissive);
    this.ballMaterial.emissiveIntensity = 0.2;
    this.auraMaterial.opacity = 0;
    this.fireLight.intensity = 0;
  }

  _update(dt) {
    // 1. Tower rotation & direction reversals
    if (this.state === 'playing') {
      if (this.reversalInterval > 0) {
        this.reversalTimer -= dt;
        if (this.reversalTimer <= 0) {
          this.rotationDir *= -1;
          this.reversalTimer = this.reversalInterval * (0.8 + Math.random() * 0.45);
        }
      }
      this.towerAngle += this.rotationSpeed * this.rotationDir * dt;
      this.towerGroup.rotation.y = this.towerAngle;
    } else if (this.state === 'levelclear') {
      this.towerAngle += 0.55 * dt;
      this.towerGroup.rotation.y = this.towerAngle;
    }

    // 2. Fireball mode timer & decay
    if (this.state === 'playing') {
      if (this.fireballActive) {
        this.fireballTimer -= dt;
        this.flameSpawnAccum += dt;
        while (this.flameSpawnAccum >= 0.018) {
          this.flameSpawnAccum -= 0.018;
          this._spawnFlameParticle();
        }
        // Pulse aura
        const pulse = 1.38 + Math.sin(performance.now() * 0.025) * 0.14;
        this.auraMesh.scale.setScalar(pulse);

        if (this.fireballTimer <= 0) {
          this._deactivateFireball();
        }
      } else if (!this.isHolding && this.fireballCharge > 0) {
        // Smoothly drain meter when not holding
        this.fireballCharge = Math.max(0, this.fireballCharge - dt * 0.9);
      }
    }

    // 3. Ball physics & ring collisions
    if (this.state === 'playing') {
      if (this.isHolding) {
        // Rapid downward dive
        this.ballVy = -DIVE_SPEED;
        this.ballY += this.ballVy * dt;
        this.ballSquash = THREE.MathUtils.lerp(this.ballSquash, -0.22, dt * 16);
      } else {
        // Continuous elastic bounce in place
        this.ballVy -= GRAVITY * dt;
        this.ballY += this.ballVy * dt;
        this.ballSquash = THREE.MathUtils.lerp(this.ballSquash, 0, dt * 12);
      }

      // Check collision with current ring or finish platform
      if (this.currentRingIndex < this.rings.length) {
        const ring = this.rings[this.currentRingIndex];
        const surfaceY = ring.y + RING_HEIGHT / 2 + BALL_RADIUS;

        if (this.ballY <= surfaceY) {
          const hitSeg = this._getSegmentUnderBall(ring);

          if (this.isHolding) {
            if (hitSeg.isHazard) {
              // Black hazard pieces cannot be broken — trying to break one kills you immediately!
              this.ballY = surfaceY;
              this.state = 'gameover';
              this.isHolding = false;
              this.fireballActive = false;
              this.fireballTimer = 0;
              this.fireballCharge = 0;
              this.shakeIntensity = 0.48;
              this._spawnBallShatter();
              this._saveBestScore(this.score, true);
              this.audio.playGameOver();
              this.callbacks.onStateChange?.('gameover', this.getHudState());
            } else {
              // SMASH RING!
              const isFire = this.fireballActive;
              this._shatterRing(ring, isFire);
              if (this.isInfinity) {
                this.rings.shift();
                this.infinityBroken++;
                this._appendInfinityRing();
              } else {
                this.currentRingIndex++;
              }

              this.continuousSmashCount++;
              const bonus = isFire ? 2 : 1;
              const points = (10 + Math.min(this.continuousSmashCount * 2, 20)) * bonus;
              this.score += points;
              this._saveBestScore(this.score, this.isInfinity && this.infinityBroken % 25 === 0);

              this.shakeIntensity = Math.min(0.32, 0.14 + this.continuousSmashCount * 0.02);
              this.ballSquash = 0.18;
              this.audio.playSmash(this.continuousSmashCount, isFire);

              if (!this.fireballActive) {
                this.fireballCharge = Math.min(
                  1,
                  this.continuousSmashCount / FIREBALL_RINGS_NEEDED
                );
                if (this.continuousSmashCount >= FIREBALL_RINGS_NEEDED) {
                  this._activateFireball();
                }
              }

              this.callbacks.onHudUpdate?.(this.getHudState());
            }
          } else {
            // Touching/bouncing on any piece (including black pieces) is safe without breaking it
            this.ballY = surfaceY;
            this.ballVy = BOUNCE_VELOCITY;
            this.ballSquash = 0.32;
            this.audio.playBounce(hitSeg.isHazard);
          }
        }
      } else {
        // Checkered finish platform at bottom!
        const finishSurfaceY = this.finishY + 0.275 + BALL_RADIUS;
        if (this.ballY <= finishSurfaceY) {
          this.ballY = finishSurfaceY;
          this.ballVy = BOUNCE_VELOCITY * 0.9;
          this.ballSquash = 0.3;
          this.state = 'levelclear';
          this.isHolding = false;
          this.score += 100 * this.level;
          this._saveBestScore(this.score, true);
          this._deactivateFireball();
          this._spawnConfetti();
          this.audio.playLevelClear();
          this.callbacks.onHudUpdate?.(this.getHudState());
          this.callbacks.onStateChange?.('levelclear', this.getHudState());
        }
      }
    } else if (this.state === 'levelclear') {
      // Celebratory gentle bounce on the checkered finish platform
      this.ballVy -= GRAVITY * 0.75 * dt;
      this.ballY += this.ballVy * dt;
      const finishSurfaceY = this.finishY + 0.275 + BALL_RADIUS;
      if (this.ballY <= finishSurfaceY) {
        this.ballY = finishSurfaceY;
        this.ballVy = BOUNCE_VELOCITY * 0.78;
        this.ballSquash = 0.26;
      }
      this.ballSquash = THREE.MathUtils.lerp(this.ballSquash, 0, dt * 10);
    }

    // Apply ball transform & squash/stretch
    this.ballGroup.position.set(0, this.ballY, BALL_ORBIT_RADIUS);
    const scaleY = 1 - this.ballSquash;
    const scaleXZ = 1 + this.ballSquash * 0.55;
    this.ballMesh.scale.set(scaleXZ, scaleY, scaleXZ);

    // 4. Camera smoothly follows downward (never jitters upward on bounce)
    const activeSurfaceY =
      this.currentRingIndex < this.rings.length
        ? this.rings[this.currentRingIndex].y + RING_HEIGHT / 2
        : this.finishY;
    const desiredCamTarget = activeSurfaceY + 1.25;
    if (desiredCamTarget < this.cameraTargetY) {
      this.cameraTargetY = THREE.MathUtils.lerp(this.cameraTargetY, desiredCamTarget, Math.min(1, dt * 10));
    } else {
      this.cameraTargetY = THREE.MathUtils.lerp(this.cameraTargetY, desiredCamTarget, Math.min(1, dt * 3));
    }

    // Decay screen shake
    this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * 1.9);
    const shakeX = (Math.random() - 0.5) * this.shakeIntensity;
    const shakeY = (Math.random() - 0.5) * this.shakeIntensity;

    this.camera.position.set(shakeX, this.cameraTargetY + 3.85 + shakeY, 10.2);
    this.camera.lookAt(0, this.cameraTargetY - 1.35, 0);

    // Keep shadow light (and endless pole in Infinity Mode) tracking the active area
    this.dirLight.position.set(7, this.cameraTargetY + 12, 10);
    this.dirLight.target.position.set(0, this.cameraTargetY - 1, 0);
    if (this.isInfinity && this.poleMesh) {
      this.poleMesh.position.y = this.cameraTargetY - 22;
    }

    // 5. Update shattered ring pieces
    for (let i = this.shatteredPieces.length - 1; i >= 0; i--) {
      const p = this.shatteredPieces[i];
      p.vy -= 26 * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      p.mesh.rotation.x += p.rx * dt;
      p.mesh.rotation.y += p.ry * dt;
      p.mesh.rotation.z += p.rz * dt;
      p.life -= dt;
      if (p.life < 0.25) {
        p.mesh.scale.setScalar(Math.max(0.01, p.life / 0.25));
      }
      if (p.life <= 0) {
        this.fxGroup.remove(p.mesh);
        this.shatteredPieces.splice(i, 1);
      }
    }

    // 6. Update pooled shard / ball-fragment particles (zero GC)
    for (let i = 0; i < this.shardPool.length; i++) {
      const p = this.shardPool[i];
      if (!p.active) continue;
      p.vy -= p.gravity * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      p.mesh.rotation.x += p.rx * dt;
      p.mesh.rotation.y += p.ry * dt;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        p.mesh.visible = false;
      } else {
        const t = p.life / p.maxLife;
        p.mesh.scale.setScalar(Math.max(0.01, t * p.baseScale));
      }
    }

    // 6b. Update pooled flame particles
    for (let i = 0; i < this.flamePool.length; i++) {
      const p = this.flamePool[i];
      if (!p.active) continue;
      p.vy += 2.5 * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      p.mesh.rotation.x += p.rx * dt;
      p.mesh.rotation.y += p.ry * dt;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        p.mesh.visible = false;
      } else {
        const t = p.life / p.maxLife;
        p.mesh.scale.setScalar(Math.max(0.01, t * p.baseScale));
      }
    }

    // 7. Update pooled confetti
    for (let i = 0; i < this.confettiPool.length; i++) {
      const c = this.confettiPool[i];
      if (!c.active) continue;
      c.vy -= 9.5 * dt;
      c.vx *= 0.985;
      c.vz *= 0.985;
      c.mesh.position.x += c.vx * dt;
      c.mesh.position.y += c.vy * dt;
      c.mesh.position.z += c.vz * dt;
      c.mesh.rotation.x += c.rx * dt;
      c.mesh.rotation.y += c.ry * dt;
      c.mesh.rotation.z += c.rz * dt;
      c.life -= dt;
      if (c.life <= 0) {
        c.active = false;
        c.mesh.visible = false;
      }
    }

    // 8. Project ball 3D position to 2D screen coordinates for the radial Fireball meter
    this._projVec.copy(this.ballGroup.position).project(this.camera);
    const screenX = (this._projVec.x * 0.5 + 0.5) * this.container.clientWidth;
    const screenY = (-this._projVec.y * 0.5 + 0.5) * this.container.clientHeight;
    const meterRatio = this.fireballActive
      ? Math.max(0, this.fireballTimer / FIREBALL_DURATION)
      : this.fireballCharge;

    this.callbacks.onFireballMeterUpdate?.({
      x: screenX,
      y: screenY,
      ratio: meterRatio,
      active: this.fireballActive,
      visible: this.state === 'playing' && (meterRatio > 0.01 || this.fireballActive),
    });
  }

  _loop(now) {
    const dt = Math.min(0.05, (now - this._lastTime) / 1000);
    this._lastTime = now;

    this._update(dt);
    this.renderer.render(this.scene, this.camera);

    this._rafId = requestAnimationFrame(this._boundLoop);
  }

  _onResize() {
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  }

  dispose() {
    if (this._rafId) cancelAnimationFrame(this._rafId);
    window.removeEventListener('resize', this._boundResize);
    this.renderer.dispose();
  }
}
