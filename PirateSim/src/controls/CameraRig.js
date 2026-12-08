import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { PointerLockControls } from 'three/addons/controls/PointerLockControls.js';

const MODES = ['follow', 'orbit', 'fly'];
const FOLLOW_HEIGHT = 7;                     // look at this point above the ship's waterline
const FOLLOW_OFFSET = new THREE.Vector3(-26, 15, -44); // ship-local: behind and off the starboard quarter

/**
 * Camera modes (C cycles, F jumps to/from fly, R resets):
 *  - follow: orbits the ship and travels/turns with it. Drag rotate, wheel zoom. Keys steer the ship.
 *  - orbit:  free orbit around any point. Drag rotate, right-drag pan, wheel zoom, WASD/QE move.
 *  - fly:    pointer-lock mouse look, WASD/QE free flight.
 * The camera never goes below the water surface.
 */
export class CameraRig {
  constructor(camera, domElement, { onModeChange, followTarget } = {}) {
    this.camera = camera;
    this.dom = domElement;
    this.onModeChange = onModeChange;
    this.target = followTarget;   // Object3D to follow (the ship)
    this.mode = 'follow';
    this.moveSpeed = 25;          // m/s
    this.fastMultiplier = 5;
    this.followTurn = true;       // rotate with the ship's heading
    this.keys = new Set();

    this.orbit = new OrbitControls(camera, domElement);
    this.orbit.enableDamping = true;
    this.orbit.dampingFactor = 0.08;
    this.orbit.minDistance = 3;
    this.orbit.maxDistance = 4000;
    this.orbit.maxPolarAngle = Math.PI * 0.55;

    this.fly = new PointerLockControls(camera, domElement);
    this.fly.enabled = false;

    this._lastPos = new THREE.Vector3();
    this._lastYaw = 0;

    domElement.addEventListener('click', () => {
      if (this.mode === 'fly' && !this.fly.isLocked) this.fly.lock();
    });
    window.addEventListener('keydown', (e) => this.#onKey(e, true));
    window.addEventListener('keyup', (e) => this.#onKey(e, false));
    window.addEventListener('blur', () => this.keys.clear());

    this.#applyModeSettings();
    this.reset();
  }

  #onKey(e, down) {
    if (e.target instanceof HTMLInputElement) return; // typing in the GUI
    const k = e.code;
    if (down && !e.repeat) {
      if (k === 'KeyC') this.setMode(MODES[(MODES.indexOf(this.mode) + 1) % MODES.length]);
      else if (k === 'KeyF') this.setMode(this.mode === 'fly' ? (this.target ? 'follow' : 'orbit') : 'fly');
      else if (k === 'KeyR') this.reset();
    }
    if (down) this.keys.add(k); else this.keys.delete(k);
  }

  #applyModeSettings() {
    const walker = !!this.target?.walker;
    this.orbit.enablePan = this.mode === 'orbit';
    this.orbit.minDistance = this.mode === 'follow' ? (walker ? 2.5 : 12) : 3;
    this.orbit.maxDistance = this.mode === 'follow' ? (walker ? 60 : 300) : 4000;
  }

  /** Follow something else (the ship, or the pirate on foot: an object with `walker = true`). */
  setTarget(t) {
    this.target = t;
    this.#applyModeSettings();
    if (this.mode !== 'follow') this.setMode('follow');
    this.reset();
  }

  /** Height the follow camera rides at: a walker's feet, else the ship's waterline (or flight height). */
  #followY(t) { return t.walker ? t.position.y : (t.air ?? 0); }

  setMode(mode) {
    if (mode === this.mode || (mode === 'follow' && !this.target)) return;
    const prev = this.mode;
    this.mode = mode;
    this.#applyModeSettings();
    if (mode === 'fly') {
      this.orbit.enabled = false;
      this.fly.enabled = true;
      this.fly.lock();
    } else {
      if (prev === 'fly') {
        this.fly.unlock();
        this.fly.enabled = false;
      }
      if (mode === 'follow') {
        this.#syncFollow();
        this.orbit.target.copy(this.target.position).setY(this.target.walker ? this.target.position.y + 1.6 : FOLLOW_HEIGHT);
        if (prev === 'fly') this.reset();
      } else {
        // put the orbit target in front of where we are looking
        const fwd = new THREE.Vector3();
        this.camera.getWorldDirection(fwd);
        this.orbit.target.copy(this.camera.position).addScaledVector(fwd, 40);
        this.orbit.target.y = Math.max(this.orbit.target.y, 0);
      }
      this.orbit.enabled = true;
      this.orbit.update();
    }
    this.onModeChange?.(mode);
  }

  #syncFollow() {
    if (!this.target) return;
    this._lastPos.copy(this.target.position).setY(this.#followY(this.target));
    this._lastYaw = this.target.rotation.y;
  }

  reset() {
    if (this.target && this.mode !== 'orbit') {
      if (this.mode === 'fly') this.setMode('follow');
      const t = this.target;
      if (t.walker) { // on foot: close behind the shoulder
        const off = new THREE.Vector3(0, 3.2, -7.5).applyAxisAngle(new THREE.Vector3(0, 1, 0), t.rotation.y);
        this.orbit.target.copy(t.position).setY(t.position.y + 1.6);
        this.camera.position.copy(this.orbit.target).add(off);
        this.#syncFollow();
        this.camera.lookAt(this.orbit.target);
        this.orbit.update();
        return;
      }
      // small boats (the race skiff) get the camera closer in; galleons keep the full offset
      const k = THREE.MathUtils.clamp((t.hull?.halfLength ?? 14) / 14, 0.24, 1);
      const off = FOLLOW_OFFSET.clone().multiplyScalar(k).applyAxisAngle(new THREE.Vector3(0, 1, 0), t.rotation.y);
      this.orbit.target.copy(t.position).setY(FOLLOW_HEIGHT * Math.max(k, 0.5));
      this.camera.position.copy(t.position).add(off);
      this.#syncFollow();
    } else {
      this.camera.position.set(-42, 15, 34);
      this.orbit.target.set(0, FOLLOW_HEIGHT, 0);
    }
    this.camera.lookAt(this.orbit.target);
    this.orbit.update();
  }

  /** @param {(x:number,z:number)=>number} waterHeightAt */
  update(dt, waterHeightAt) {
    if (this.mode === 'follow') {
      // carry the camera along with the ship's movement (and turning)
      const t = this.target;
      const now = t.position.clone().setY(this.#followY(t)); // rise with a ship in the air / climb with a walker
      const delta = new THREE.Vector3().subVectors(now, this._lastPos);
      this.camera.position.add(delta);
      this.orbit.target.add(delta);
      if (this.followTurn && !t.walker) {
        const dYaw = t.rotation.y - this._lastYaw;
        const off = new THREE.Vector3().subVectors(this.camera.position, this.orbit.target);
        off.applyAxisAngle(new THREE.Vector3(0, 1, 0), dYaw);
        this.camera.position.copy(this.orbit.target).add(off);
      }
      this.#syncFollow();
      this.orbit.update();
    } else {
      this.#freeMove(dt);
    }

    // keep the camera above the waves
    const minY = waterHeightAt(this.camera.position.x, this.camera.position.z) + 1.2;
    if (this.camera.position.y < minY) this.camera.position.y = minY;
  }

  #freeMove(dt) {
    const k = this.keys;
    const speed = this.moveSpeed * (k.has('ShiftLeft') || k.has('ShiftRight') ? this.fastMultiplier : 1) * dt;
    const fwd = (k.has('KeyW') ? 1 : 0) - (k.has('KeyS') ? 1 : 0);
    const right = (k.has('KeyD') ? 1 : 0) - (k.has('KeyA') ? 1 : 0);
    const up = (k.has('KeyE') || k.has('Space') ? 1 : 0) - (k.has('KeyQ') ? 1 : 0);

    const move = new THREE.Vector3();
    const dir = new THREE.Vector3();
    this.camera.getWorldDirection(dir);

    if (this.mode === 'fly') {
      const side = new THREE.Vector3().crossVectors(dir, this.camera.up).normalize();
      move.addScaledVector(dir, fwd).addScaledVector(side, right);
      move.y += up;
      if (move.lengthSq() > 0) this.camera.position.addScaledVector(move.normalize(), speed);
    } else {
      // move horizontally relative to the view, carrying the orbit target along
      dir.y = 0;
      if (dir.lengthSq() < 1e-6) dir.set(0, 0, -1);
      dir.normalize();
      const side = new THREE.Vector3(-dir.z, 0, dir.x);
      move.addScaledVector(dir, fwd).addScaledVector(side, right);
      move.y += up;
      if (move.lengthSq() > 0) {
        move.normalize().multiplyScalar(speed);
        this.camera.position.add(move);
        this.orbit.target.add(move);
      }
      this.orbit.update();
    }
  }
}
