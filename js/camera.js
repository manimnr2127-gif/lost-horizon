// Dual First-Person & Third-Person Camera Controller.
// Supports mouse Pointer Lock, fallback drag-look, mobile touch drag, smooth V-key toggle,
// terrain-aware spring arm in 3P, subtle head bob in 1P, and cinematic title menu orbit.

import * as THREE from '../vendor/three.module.min.js';
import { WORLD, LANDMARKS } from './config.js';
import { getWalkableHeight } from './island.js';

export class CameraRig {
  constructor(camera, player) {
    this.camera = camera;
    this.player = player;
    this.mode = 'third'; // 'third' | 'first'
    this.pitch = -0.18;
    this.minPitch = -1.15;
    this.maxPitch = 0.82;
    this.distance = 6.2;
    this.currentDist = 6.2;
    this.bobTime = 0;

    this._desiredPos = new THREE.Vector3();
    this._lookTarget = new THREE.Vector3();
    this._menuTarget = new THREE.Vector3(0, 8.5, -6);
  }

  setMode(mode) {
    this.mode = mode === 'first' ? 'first' : 'third';
    this.player.setVisible(this.mode === 'third');
    return this.mode;
  }

  toggleMode() {
    return this.setMode(this.mode === 'first' ? 'third' : 'first');
  }

  addLookDelta(dx, dy, sensitivity = 0.0026) {
    this.player.yaw -= dx * sensitivity;
    this.pitch -= dy * sensitivity;
    this.pitch = Math.max(this.minPitch, Math.min(this.maxPitch, this.pitch));
  }

  updateMenuOrbit(time) {
    const a = time * 0.095 + 0.45;
    const r = 82;
    this.camera.position.set(
      Math.cos(a) * r,
      26 + Math.sin(time * 0.14) * 5,
      Math.sin(a) * r + 10
    );
    this.camera.lookAt(this._menuTarget);
    this.player.setVisible(true);
  }

  updateFinaleView(time) {
    const fx = LANDMARKS.facility.x;
    const fz = LANDMARKS.facility.z;
    const fy = LANDMARKS.facility.y;
    const a = time * 0.25 + 0.9;
    this.camera.position.set(fx + Math.cos(a) * 34, fy + 16 + Math.sin(time * 0.4) * 3, fz + Math.sin(a) * 34 + 6);
    this.camera.lookAt(fx, fy + 22, fz - 2.5);
  }

  update(dt) {
    const p = this.player.pos;
    const yaw = this.player.yaw;

    if (this.mode === 'first') {
      this.player.setVisible(false);
      // Subtle walking head bob
      let bobY = 0;
      if (this.player.isMoving && this.player.onGround) {
        this.bobTime += dt * (this.player.isSprinting ? 13 : 9);
        bobY = Math.sin(this.bobTime) * 0.048;
      } else {
        bobY = Math.sin(performance.now() * 0.002) * 0.012;
      }

      this._desiredPos.set(p.x, p.y + WORLD.PLAYER_HEIGHT - 0.1 + bobY, p.z);
      this.camera.position.lerp(this._desiredPos, Math.min(1, dt * 18));

      const dirX = -Math.sin(yaw) * Math.cos(this.pitch);
      const dirY = Math.sin(this.pitch);
      const dirZ = -Math.cos(yaw) * Math.cos(this.pitch);
      this._lookTarget.set(
        this.camera.position.x + dirX * 10,
        this.camera.position.y + dirY * 10,
        this.camera.position.z + dirZ * 10
      );
      this.camera.lookAt(this._lookTarget);
    } else {
      this.player.setVisible(true);
      const pivotY = p.y + 1.95;
      const horiz = Math.cos(this.pitch) * this.distance;
      const offY = -Math.sin(this.pitch) * this.distance + 0.55;
      const idealX = p.x + Math.sin(yaw) * horiz;
      const idealZ = p.z + Math.cos(yaw) * horiz;
      let idealY = pivotY + offY;

      // Spring-arm pullback if terrain rises beneath camera
      const minGround = getWalkableHeight(idealX, idealZ) + 0.85;
      if (idealY < minGround) idealY = minGround;

      // Keep camera slightly tighter inside facility or cave interior so walls don't block view
      const insideFac = Math.abs(p.x - LANDMARKS.facility.x) < 9.2 && p.z < LANDMARKS.facility.z + 8.5 && p.z > LANDMARKS.facility.z - 8.5;
      const insideCave = Math.abs(p.x + 24) < 7.8 && p.z < -14 && p.z > -29;
      const targetDist = (insideFac || insideCave) ? 3.2 : this.distance;
      this.currentDist += (targetDist - this.currentDist) * Math.min(1, dt * 7);

      const scale = this.currentDist / this.distance;
      this._desiredPos.set(
        p.x + (idealX - p.x) * scale,
        Math.max(minGround, pivotY + (idealY - pivotY) * scale),
        p.z + (idealZ - p.z) * scale
      );

      this.camera.position.lerp(this._desiredPos, Math.min(1, dt * 11));
      this._lookTarget.set(p.x, p.y + 1.68 + Math.sin(this.pitch) * 1.1, p.z);
      this.camera.lookAt(this._lookTarget);
    }
  }
}
