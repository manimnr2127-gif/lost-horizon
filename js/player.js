// Sculpted, articulated human 3D Explorer character with realistic proportions,
// expedition clothing, leather harness, backpack with rolled bedroll & swinging brass lantern,
// elbow & knee joints, smooth walk/sprint/idle/jump/landing animations, and sand footprints!

import * as THREE from '../vendor/three.module.min.js';
import { WORLD, LANDMARKS } from './config.js';
import { getWalkableHeight, getSurfaceType } from './island.js';
import { createFootprintTexture } from './textures.js';

export class PlayerController {
  constructor(scene, colliders, sound) {
    this.scene = scene;
    this.colliders = colliders;
    this.sound = sound;

    this.pos = new THREE.Vector3(LANDMARKS.spawn.x, getWalkableHeight(LANDMARKS.spawn.x, LANDMARKS.spawn.z), LANDMARKS.spawn.z);
    this.vel = new THREE.Vector3();
    this.yaw = 0;
    this.modelYaw = 0;
    this.onGround = true;
    this.isMoving = false;
    this.isSprinting = false;
    this.walkPhase = 0;
    this.landingSquash = 0;
    this.lanternOn = true;
    this.footSide = 1;

    // Footprint decal pool for beaches
    this.footprints = [];
    this.fpIndex = 0;
    this._initFootprintPool(scene);

    this._buildCharacter();
    this.group.position.copy(this.pos);
    scene.add(this.group);

    // Warm headlamp / brass lantern light attached to explorer
    this.lantern = new THREE.PointLight('#ffdf9e', 2.2, 22, 1.45);
    this.lantern.position.set(0, 1.65, 0);
    scene.add(this.lantern);
  }

  _initFootprintPool(scene) {
    const tex = createFootprintTexture();
    const geo = new THREE.PlaneGeometry(0.24, 0.36);
    geo.rotateX(-Math.PI / 2);
    for (let i = 0; i < 28; i++) {
      const mat = new THREE.MeshBasicMaterial({
        map: tex,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
      });
      const m = new THREE.Mesh(geo, mat);
      m.visible = false;
      scene.add(m);
      this.footprints.push({ mesh: m, life: 0 });
    }
  }

  _stampFootprint(surface) {
    if (surface !== 'sand') return;
    const fp = this.footprints[this.fpIndex];
    this.fpIndex = (this.fpIndex + 1) % this.footprints.length;
    const sideOff = this.footSide * 0.14;
    this.footSide *= -1;
    const rx = Math.cos(this.modelYaw) * sideOff;
    const rz = -Math.sin(this.modelYaw) * sideOff;
    const fx = this.pos.x + rx;
    const fz = this.pos.z + rz;
    fp.mesh.position.set(fx, getWalkableHeight(fx, fz) + 0.035, fz);
    fp.mesh.rotation.y = this.modelYaw;
    fp.mesh.material.opacity = 0.62;
    fp.mesh.visible = true;
    fp.life = 14.0;
  }

  _buildCharacter() {
    this.group = new THREE.Group();
    this.group.name = 'player_character';

    this.bodyRoot = new THREE.Group();
    this.group.add(this.bodyRoot);

    // Rich PBR Materials (cloth sheen, leather, skin, brass)
    const jacketMat  = new THREE.MeshStandardMaterial({ color: '#8f4a32', roughness: 0.88, metalness: 0.02 }); // Rugged rust canvas jacket
    const shirtMat   = new THREE.MeshStandardMaterial({ color: '#d7cdb8', roughness: 0.9 });                   // Henley under-shirt
    const pantsMat   = new THREE.MeshStandardMaterial({ color: '#2b393b', roughness: 0.92, metalness: 0.02 }); // Slate olive cargo pants
    const leatherMat = new THREE.MeshStandardMaterial({ color: '#452b1b', roughness: 0.62, metalness: 0.08 }); // Straps, belt, hatband
    const bootMat    = new THREE.MeshStandardMaterial({ color: '#332218', roughness: 0.72, metalness: 0.06 }); // Oiled hiking boots
    const soleMat    = new THREE.MeshStandardMaterial({ color: '#1b1d1e', roughness: 0.95 });                  // Rubber tread
    const skinMat    = new THREE.MeshStandardMaterial({ color: '#d9a984', roughness: 0.68, metalness: 0.02 });
    const hairMat    = new THREE.MeshStandardMaterial({ color: '#2a1d14', roughness: 0.85 });
    const packMat    = new THREE.MeshStandardMaterial({ color: '#585741', roughness: 0.9 });                   // Waxed olive pack
    const bedrollMat = new THREE.MeshStandardMaterial({ color: '#374c3d', roughness: 0.94 });
    const hatMat     = new THREE.MeshStandardMaterial({ color: '#3d3629', roughness: 0.88 });
    const brassMat   = new THREE.MeshStandardMaterial({ color: '#c99b49', roughness: 0.28, metalness: 0.85 });
    const steelMat   = new THREE.MeshStandardMaterial({ color: '#8a9499', roughness: 0.35, metalness: 0.8 });

    // ---- PELVIS / HIPS ----
    this.hips = new THREE.Group();
    this.hips.position.y = 0.88;
    const pelvis = new THREE.Mesh(new THREE.CapsuleGeometry(0.155, 0.14, 6, 12), pantsMat);
    pelvis.rotation.z = Math.PI / 2;
    pelvis.scale.set(0.88, 1.0, 0.72);
    pelvis.castShadow = true;
    this.hips.add(pelvis);

    // Leather belt + brass buckle
    const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.185, 0.18, 0.055, 16), leatherMat);
    belt.scale.set(1.06, 1, 0.78);
    belt.position.y = 0.075;
    this.hips.add(belt);
    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.05, 0.025), brassMat);
    buckle.position.set(0, 0.075, -0.142);
    this.hips.add(buckle);
    this.bodyRoot.add(this.hips);

    // ---- TORSO (UPPER BODY PIVOT FOR BREATHING & LEAN) ----
    this.torsoPivot = new THREE.Group();
    this.torsoPivot.position.y = 0.08;
    this.hips.add(this.torsoPivot);

    // Ribcage / expedition field jacket (sculpted tapered oval torso)
    const chest = new THREE.Mesh(new THREE.CylinderGeometry(0.195, 0.165, 0.48, 14), jacketMat);
    chest.scale.set(1.12, 1, 0.76);
    chest.position.y = 0.25;
    chest.castShadow = true;
    this.torsoPivot.add(chest);

    // Jacket collar & inner shirt V
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.105, 0.028, 8, 16), jacketMat);
    collar.rotation.x = Math.PI / 2 + 0.12;
    collar.position.set(0, 0.495, -0.005);
    this.torsoPivot.add(collar);

    const shirtV = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.18, 0.04), shirtMat);
    shirtV.position.set(0, 0.41, -0.125);
    this.torsoPivot.add(shirtV);

    // Chest flap pockets & front zipper placket
    const placket = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.46, 0.022), leatherMat);
    placket.position.set(0, 0.24, -0.138);
    this.torsoPivot.add(placket);
    [-0.095, 0.095].forEach((px) => {
      const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.11, 0.03), jacketMat);
      pocket.position.set(px, 0.31, -0.13);
      this.torsoPivot.add(pocket);
      // Leather backpack shoulder straps curving over chest
      const strap = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.48, 0.03), leatherMat);
      strap.position.set(px * 1.15, 0.27, -0.125);
      strap.rotation.z = px > 0 ? 0.06 : -0.06;
      this.torsoPivot.add(strap);
      // Rounded shoulder cap
      const sh = new THREE.Mesh(new THREE.SphereGeometry(0.098, 10, 8), jacketMat);
      sh.position.set(px * 2.38, 0.44, 0);
      sh.castShadow = true;
      this.torsoPivot.add(sh);
    });

    // Neck
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.072, 0.12, 10), skinMat);
    neck.position.y = 0.54;
    this.torsoPivot.add(neck);

    // ---- DETAILED HEAD + HAIR + EXPLORER HAT ----
    this.headGroup = new THREE.Group();
    this.headGroup.position.set(0, 0.65, 0);
    this.torsoPivot.add(this.headGroup);

    const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.122, 16, 14), skinMat);
    cranium.scale.set(0.92, 1.08, 0.98);
    cranium.castShadow = true;
    this.headGroup.add(cranium);

    // Sculpted jaw/chin taper
    const jaw = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 10), skinMat);
    jaw.scale.set(0.92, 0.85, 0.92);
    jaw.position.set(0, -0.055, -0.025);
    this.headGroup.add(jaw);

    // Nose & ears
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.048, 6), skinMat);
    nose.rotation.x = -Math.PI * 0.42;
    nose.position.set(0, -0.005, -0.125);
    this.headGroup.add(nose);
    [-0.108, 0.108].forEach((ex) => {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.024, 8, 8), skinMat);
      ear.scale.set(0.48, 0.95, 0.7);
      ear.position.set(ex, 0.0, 0.0);
      this.headGroup.add(ear);
    });

    // Subtle dark eyes & brows
    const eyeMat = new THREE.MeshStandardMaterial({ color: '#1b1d1e', roughness: 0.25 });
    [-0.042, 0.042].forEach((ex) => {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.013, 8, 8), eyeMat);
      eye.position.set(ex, 0.02, -0.109);
      this.headGroup.add(eye);
      const brow = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.009, 0.01), hairMat);
      brow.position.set(ex, 0.042, -0.11);
      this.headGroup.add(brow);
    });

    // Hair tuft at back & sides
    const hairBack = new THREE.Mesh(new THREE.SphereGeometry(0.122, 12, 10), hairMat);
    hairBack.scale.set(0.96, 0.85, 0.96);
    hairBack.position.set(0, 0.028, 0.03);
    this.headGroup.add(hairBack);

    // Wide-brim Canvas Explorer Hat with leather band
    const hatCrown = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.132, 0.105, 16), hatMat);
    hatCrown.position.set(0, 0.115, 0.005);
    hatCrown.castShadow = true;
    this.headGroup.add(hatCrown);
    const hatBand = new THREE.Mesh(new THREE.CylinderGeometry(0.133, 0.136, 0.024, 16), leatherMat);
    hatBand.position.set(0, 0.075, 0.005);
    this.headGroup.add(hatBand);
    const hatBrim = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.255, 0.016, 22), hatMat);
    hatBrim.scale.set(1.0, 1.0, 1.12);
    hatBrim.position.set(0, 0.068, -0.005);
    hatBrim.castShadow = true;
    this.headGroup.add(hatBrim);

    // ---- EXPEDITION BACKPACK + BEDROLL + ROPE + SWINGING BRASS LANTERN ----
    const packGroup = new THREE.Group();
    packGroup.position.set(0, 0.27, 0.2);
    const mainPack = new THREE.Mesh(new THREE.CapsuleGeometry(0.145, 0.24, 6, 12), packMat);
    mainPack.scale.set(1.12, 1.05, 0.72);
    mainPack.castShadow = true;
    packGroup.add(mainPack);

    const topFlap = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.09, 0.19), packMat);
    topFlap.position.set(0, 0.18, -0.01);
    packGroup.add(topFlap);
    [-0.08, 0.08].forEach((bx) => {
      const buckleP = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.045, 0.02), brassMat);
      buckleP.position.set(bx, 0.12, 0.095);
      packGroup.add(buckleP);
    });

    // Rolled sleeping mat strapped on top
    const bedroll = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.36, 12), bedrollMat);
    bedroll.rotation.z = Math.PI / 2;
    bedroll.position.set(0, 0.245, 0.02);
    bedroll.castShadow = true;
    packGroup.add(bedroll);

    // Canteen pouch on left side
    const canteen = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.16, 10), steelMat);
    canteen.position.set(-0.2, -0.02, 0.0);
    packGroup.add(canteen);

    // Coiled climbing rope on right side
    const ropeMat = new THREE.MeshStandardMaterial({ color: '#b59a6e', roughness: 0.96 });
    const rope = new THREE.Mesh(new THREE.TorusGeometry(0.072, 0.016, 6, 14), ropeMat);
    rope.position.set(0.2, 0.02, 0.01);
    rope.rotation.y = Math.PI / 2;
    packGroup.add(rope);

    // Physically swinging brass lantern on rear hook!
    this.lanternSwing = new THREE.Group();
    this.lanternSwing.position.set(-0.11, -0.06, 0.13);
    const lCap = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.052, 0.03, 8), brassMat);
    const lBase = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.048, 0.028, 8), brassMat);
    lBase.position.y = -0.115;
    this.lampGlassMat = new THREE.MeshStandardMaterial({
      color: '#ffe8a8',
      emissive: '#ffb84d',
      emissiveIntensity: 2.2,
      roughness: 0.15,
    });
    const lGlass = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.09, 8), this.lampGlassMat);
    lGlass.position.y = -0.06;
    this.lanternSwing.add(lCap, lGlass, lBase);
    packGroup.add(this.lanternSwing);

    this.torsoPivot.add(packGroup);

    // ---- ARTICULATED ARMS (Shoulder -> Upper -> Elbow -> Forearm -> Hand) ----
    const buildArm = (side) => {
      const shPivot = new THREE.Group();
      shPivot.position.set(side * 0.245, 0.42, 0);
      const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.056, 0.18, 5, 10), jacketMat);
      upper.position.y = -0.135;
      upper.castShadow = true;
      shPivot.add(upper);

      // Rolled cuff
      const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.062, 0.04, 10), jacketMat);
      cuff.position.y = -0.24;
      shPivot.add(cuff);

      const elbow = new THREE.Group();
      elbow.position.y = -0.265;
      const forearm = new THREE.Mesh(new THREE.CapsuleGeometry(0.046, 0.16, 5, 10), skinMat);
      forearm.position.y = -0.11;
      forearm.castShadow = true;
      elbow.add(forearm);

      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.042, 8, 8), skinMat);
      hand.scale.set(0.85, 1.1, 0.65);
      hand.position.y = -0.235;
      elbow.add(hand);

      // Watch on left wrist
      if (side === -1) {
        const watch = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.022, 10), leatherMat);
        watch.position.y = -0.19;
        elbow.add(watch);
      }

      shPivot.add(elbow);
      this.torsoPivot.add(shPivot);
      return { shPivot, elbow };
    };
    this.leftArmRig = buildArm(-1);
    this.rightArmRig = buildArm(1);

    // ---- ARTICULATED LEGS (Hip -> Thigh -> Knee -> Shin -> Laced Hiking Boot) ----
    const buildLeg = (side) => {
      const hipPivot = new THREE.Group();
      hipPivot.position.set(side * 0.105, -0.02, 0);
      const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.078, 0.27, 5, 10), pantsMat);
      thigh.position.y = -0.21;
      thigh.castShadow = true;
      hipPivot.add(thigh);

      const knee = new THREE.Group();
      knee.position.y = -0.415;
      const shin = new THREE.Mesh(new THREE.CapsuleGeometry(0.062, 0.26, 5, 10), pantsMat);
      shin.position.y = -0.185;
      shin.castShadow = true;
      knee.add(shin);

      // Sculpted hiking boot + rubber tread sole
      const bootAnkle = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.068, 0.12, 10), bootMat);
      bootAnkle.position.set(0, -0.355, 0);
      const bootFoot = new THREE.Mesh(new THREE.CapsuleGeometry(0.056, 0.12, 5, 8), bootMat);
      bootFoot.rotation.x = Math.PI / 2;
      bootFoot.position.set(0, -0.40, -0.06);
      bootFoot.castShadow = true;
      const sole = new THREE.Mesh(new THREE.BoxGeometry(0.118, 0.026, 0.25), soleMat);
      sole.position.set(0, -0.44, -0.055);
      knee.add(bootAnkle, bootFoot, sole);

      hipPivot.add(knee);
      this.hips.add(hipPivot);
      return { hipPivot, knee };
    };
    this.leftLegRig = buildLeg(-1);
    this.rightLegRig = buildLeg(1);
  }

  setVisible(visible) {
    this.group.visible = visible;
  }

  toggleLantern() {
    this.lanternOn = !this.lanternOn;
    return this.lanternOn;
  }

  resetToSpawn() {
    this.pos.set(LANDMARKS.spawn.x, getWalkableHeight(LANDMARKS.spawn.x, LANDMARKS.spawn.z), LANDMARKS.spawn.z);
    this.vel.set(0, 0, 0);
    this.yaw = 0;
    this.modelYaw = 0;
    this.group.position.copy(this.pos);
    this.group.rotation.y = this.modelYaw;
  }

  setPosition(x, z, yaw = this.yaw) {
    this.pos.set(x, getWalkableHeight(x, z), z);
    this.vel.set(0, 0, 0);
    this.yaw = yaw;
    this.modelYaw = yaw;
    this.group.position.copy(this.pos);
    this.group.rotation.y = this.modelYaw;
  }

  _resolveCollisions(nx, nz) {
    const r = WORLD.PLAYER_RADIUS;

    const waterH = getWalkableHeight(nx, nz);
    if (waterH < -0.75) {
      const curH = getWalkableHeight(this.pos.x, this.pos.z);
      if (waterH < curH) {
        nx = this.pos.x;
        nz = this.pos.z;
      }
    }

    nx = Math.max(-72, Math.min(72, nx));
    nz = Math.max(-68, Math.min(71.0, nz));

    for (const c of this.colliders.cylinders) {
      const dx = nx - c.x;
      const dz = nz - c.z;
      const minD = c.r + r;
      const distSq = dx * dx + dz * dz;
      if (distSq < minD * minD && distSq > 0.00001) {
        const dist = Math.sqrt(distSq);
        const push = minD - dist;
        nx += (dx / dist) * push;
        nz += (dz / dist) * push;
      }
    }

    for (const b of this.colliders.boxes) {
      if (!b.active) continue;
      const closestX = Math.max(b.minX, Math.min(nx, b.maxX));
      const closestZ = Math.max(b.minZ, Math.min(nz, b.maxZ));
      const dx = nx - closestX;
      const dz = nz - closestZ;
      const dSq = dx * dx + dz * dz;
      if (dSq < r * r) {
        if (dSq > 0.00001) {
          const d = Math.sqrt(dSq);
          nx += (dx / d) * (r - d);
          nz += (dz / d) * (r - d);
        } else {
          const dl = Math.abs(nx - b.minX);
          const dr = Math.abs(b.maxX - nx);
          const dt = Math.abs(nz - b.minZ);
          const db = Math.abs(b.maxZ - nz);
          const m = Math.min(dl, dr, dt, db);
          if (m === dl) nx = b.minX - r;
          else if (m === dr) nx = b.maxX + r;
          else if (m === dt) nz = b.minZ - r;
          else nz = b.maxZ + r;
        }
      }
    }

    return [nx, nz];
  }

  update(dt, input, isNight, inCave) {
    // Fade beach footprints over time
    for (const fp of this.footprints) {
      if (fp.life > 0) {
        fp.life -= dt;
        fp.mesh.material.opacity = Math.max(0, (fp.life / 14.0) * 0.6);
        if (fp.life <= 0) fp.mesh.visible = false;
      }
    }

    const forward = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));

    const move = new THREE.Vector3();
    move.addScaledVector(forward, input.moveZ);
    move.addScaledVector(right, input.moveX);

    const len = move.length();
    this.isMoving = len > 0.08;
    this.isSprinting = this.isMoving && input.sprint;

    const targetSpeed = this.isSprinting ? WORLD.SPRINT_SPEED : WORLD.WALK_SPEED;
    if (this.isMoving) {
      move.normalize().multiplyScalar(targetSpeed * Math.min(1, len));
    }

    const accel = this.onGround ? 12.5 : 4.5;
    this.vel.x += (move.x - this.vel.x) * Math.min(1, dt * accel);
    this.vel.z += (move.z - this.vel.z) * Math.min(1, dt * accel);

    let nx = this.pos.x + this.vel.x * dt;
    let nz = this.pos.z + this.vel.z * dt;
    [nx, nz] = this._resolveCollisions(nx, nz);

    const curGround = getWalkableHeight(this.pos.x, this.pos.z);
    const nextGround = getWalkableHeight(nx, nz);
    const slopeDist = Math.hypot(nx - this.pos.x, nz - this.pos.z);
    if (slopeDist > 0.001 && (nextGround - curGround) / Math.max(slopeDist, 0.1) > 1.75 && nextGround > curGround + 0.55) {
      nx = this.pos.x;
      nz = this.pos.z;
    }

    this.pos.x = nx;
    this.pos.z = nz;

    // Jump & Gravity + landing squash & audio sync
    const wasOnGround = this.onGround;
    const prevVelY = this.vel.y;
    if (input.jump && this.onGround) {
      this.vel.y = WORLD.JUMP_FORCE;
      this.onGround = false;
      if (this.sound) this.sound.playJump();
    }

    const groundY = getWalkableHeight(this.pos.x, this.pos.z);
    this.vel.y -= WORLD.GRAVITY * dt;
    this.pos.y += this.vel.y * dt;

    if (this.pos.y <= groundY) {
      this.pos.y = groundY;
      if (!wasOnGround && prevVelY < -4.2) {
        this.landingSquash = Math.min(0.22, Math.abs(prevVelY) * 0.018);
        if (this.sound) this.sound.playLand(getSurfaceType(this.pos.x, this.pos.z), Math.abs(prevVelY));
      }
      this.vel.y = 0;
      this.onGround = true;
    }

    this.landingSquash *= Math.pow(0.001, dt);

    // Smooth turning toward movement direction
    let turnDiff = 0;
    if (this.isMoving) {
      const targetYaw = Math.atan2(-move.x, -move.z);
      turnDiff = targetYaw - this.modelYaw;
      while (turnDiff > Math.PI) turnDiff -= Math.PI * 2;
      while (turnDiff < -Math.PI) turnDiff += Math.PI * 2;
      this.modelYaw += turnDiff * Math.min(1, dt * 11);
    }

    this.group.position.copy(this.pos);
    this.group.rotation.y = this.modelYaw;

    // Expressive procedural character animation
    const t = performance.now() * 0.001;
    if (!this.onGround) {
      // Airborne jump / fall tuck pose
      this.hips.position.y = 0.9;
      this.torsoPivot.rotation.x = 0.14;
      this.leftLegRig.hipPivot.rotation.x = 0.45;
      this.leftLegRig.knee.rotation.x = -0.65;
      this.rightLegRig.hipPivot.rotation.x = -0.25;
      this.rightLegRig.knee.rotation.x = -0.45;
      this.leftArmRig.shPivot.rotation.x = -0.55;
      this.leftArmRig.elbow.rotation.x = 0.4;
      this.rightArmRig.shPivot.rotation.x = 0.35;
      this.rightArmRig.elbow.rotation.x = 0.45;
    } else if (this.isMoving) {
      const prevSin = Math.sin(this.walkPhase);
      this.walkPhase += dt * (this.isSprinting ? 13.0 : 8.6);
      const s = Math.sin(this.walkPhase);
      const c = Math.cos(this.walkPhase);
      const amp = this.isSprinting ? 0.68 : 0.44;

      // Natural hip bob, sway, forward sprint lean & slight turn banking
      this.hips.position.y = 0.88 - this.landingSquash + Math.abs(c) * (this.isSprinting ? 0.055 : 0.028);
      this.hips.rotation.y = s * 0.08;
      this.hips.rotation.z = c * 0.03;
      this.torsoPivot.rotation.x = this.isSprinting ? 0.18 : 0.06;
      this.torsoPivot.rotation.z = Math.max(-0.1, Math.min(0.1, -turnDiff * 0.16));
      this.headGroup.rotation.y = Math.max(-0.35, Math.min(0.35, turnDiff * 0.45));

      // Legs with real knee bend during recovery swing
      this.leftLegRig.hipPivot.rotation.x = s * amp;
      this.rightLegRig.hipPivot.rotation.x = -s * amp;
      this.leftLegRig.knee.rotation.x = Math.max(0, -c) * (this.isSprinting ? 0.85 : 0.52);
      this.rightLegRig.knee.rotation.x = Math.max(0, c) * (this.isSprinting ? 0.85 : 0.52);

      // Arms with natural bent elbow swing
      this.leftArmRig.shPivot.rotation.x = -s * amp * 0.82;
      this.rightArmRig.shPivot.rotation.x = s * amp * 0.82;
      this.leftArmRig.elbow.rotation.x = (this.isSprinting ? 0.95 : 0.42) + Math.max(0, -s) * 0.25;
      this.rightArmRig.elbow.rotation.x = (this.isSprinting ? 0.95 : 0.42) + Math.max(0, s) * 0.25;

      // Swinging backpack lantern reacts to stride!
      this.lanternSwing.rotation.x = s * (this.isSprinting ? 0.34 : 0.18);
      this.lanternSwing.rotation.z = c * (this.isSprinting ? 0.2 : 0.1);

      // Exact stride zero-crossing triggers footstep SFX + beach footprint stamp
      if ((prevSin < 0 && s >= 0) || (prevSin > 0 && s <= 0)) {
        const surf = getSurfaceType(this.pos.x, this.pos.z);
        if (this.sound) this.sound.playFootstep(surf, this.isSprinting);
        this._stampFootprint(surf);
      }
    } else {
      // Natural breathing idle pose
      const breathe = Math.sin(t * 1.9);
      this.hips.position.y = 0.88 - this.landingSquash + breathe * 0.008;
      this.hips.rotation.y *= 0.86;
      this.hips.rotation.z *= 0.86;
      this.torsoPivot.rotation.x = 0.02 + breathe * 0.015;
      this.torsoPivot.rotation.z *= 0.85;
      this.headGroup.rotation.y = Math.sin(t * 0.45) * 0.1;

      this.leftLegRig.hipPivot.rotation.x *= 0.84;
      this.rightLegRig.hipPivot.rotation.x *= 0.84;
      this.leftLegRig.knee.rotation.x *= 0.84;
      this.rightLegRig.knee.rotation.x *= 0.84;
      this.leftArmRig.shPivot.rotation.x *= 0.84;
      this.rightArmRig.shPivot.rotation.x *= 0.84;
      this.leftArmRig.elbow.rotation.x = 0.22 + breathe * 0.02;
      this.rightArmRig.elbow.rotation.x = 0.22 + breathe * 0.02;
      this.lanternSwing.rotation.x = Math.sin(t * 1.4) * 0.05;
      this.lanternSwing.rotation.z = Math.cos(t * 1.1) * 0.04;
    }

    // Dynamic lantern brightness (brighter at night / inside cave)
    const targetLamp = this.lanternOn ? (isNight || inCave ? 4.8 : 0.95) : 0.0;
    this.lantern.intensity += (targetLamp - this.lantern.intensity) * Math.min(1, dt * 3.5);
    this.lantern.position.set(this.pos.x, this.pos.y + 1.85, this.pos.z);
    if (this.lampGlassMat) {
      this.lampGlassMat.emissiveIntensity = this.lanternOn ? (isNight || inCave ? 2.8 : 1.4) : 0.05;
    }
  }
}
