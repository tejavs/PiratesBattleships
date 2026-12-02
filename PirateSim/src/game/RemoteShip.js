import * as THREE from 'three';
import { PirateShip } from '../ship/PirateShip.js';

const INTERP_DELAY = 120; // ms behind the newest state, so there is always something to blend toward

/** Shortest-path angle lerp. */
function lerpAngle(a, b, t) {
  const d = Math.atan2(Math.sin(b - a), Math.cos(b - a));
  return a + d * t;
}

/**
 * Another player's ship: a PirateShip driven by network states (smoothly interpolated),
 * floating on the same waves, with a name tag + health bar above it.
 */
export class RemoteShip {
  constructor(renderer, scene, player) {
    this.id = player.id;
    this.name = player.name;
    this.color = player.color;
    this.type = player.ship ?? 'tempest';
    this.renderer = renderer;
    this.ship = new PirateShip(renderer, this.type);
    this.ship.name = `ship_${player.name}`;
    this.buffer = [];
    this.velocity = new THREE.Vector3();
    this.sink = 0;
    this.health = 100;
    scene.add(this.ship);
    this.#makeTag();
    this.ship.visible = false; // until the first state arrives
  }

  #makeTag() {
    this.canvas = document.createElement('canvas');
    this.canvas.width = 512;
    this.canvas.height = 128;
    this.tex = new THREE.CanvasTexture(this.canvas);
    this.tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.SpriteMaterial({ map: this.tex, depthTest: false, transparent: true, sizeAttenuation: false });
    this.tag = new THREE.Sprite(mat);
    this.tag.scale.set(0.2, 0.05, 1);
    this.tag.renderOrder = 10;
    this.tag.position.set(0, this.ship.hull.height + 4, 0);
    this.ship.add(this.tag);
    this.#drawTag();
  }

  /** Redraw the name tag + health bar (bots call this; network ships do it in update). */
  refreshTag() {
    this.#drawTag();
  }

  #drawTag() {
    const c = this.canvas.getContext('2d');
    c.clearRect(0, 0, 512, 128);
    c.font = 'bold 44px system-ui, sans-serif';
    c.textAlign = 'center';
    c.lineWidth = 8;
    c.strokeStyle = 'rgba(0,0,0,0.75)';
    c.strokeText(this.name, 256, 52);
    c.fillStyle = this.color;
    c.fillText(this.name, 256, 52);
    // health bar
    c.fillStyle = 'rgba(0,0,0,0.6)';
    c.fillRect(96, 74, 320, 26);
    const k = Math.max(0, this.health) / 100;
    c.fillStyle = `hsl(${Math.round(k * 120)},75%,50%)`;
    c.fillRect(100, 78, 312 * k, 18);
    this.tex.needsUpdate = true;
    this.drawnHealth = this.health;
  }

  setPlayer(player) {
    if ((player.ship ?? 'tempest') !== this.type) { // changed ship (lobby)
      this.type = player.ship ?? 'tempest';
      this.ship.setType(this.type);
      this.ship.add(this.tag);
      this.tag.position.y = this.ship.hull.height + 4;
    }
    if (player.name !== this.name || player.color !== this.color) {
      this.name = player.name;
      this.color = player.color;
      this.#drawTag();
    }
  }

  /** s: {x, z, h, sail, rud, brace, hp, sink, sp} stamped with server time `st`. */
  push(s, st) {
    this.buffer.push({ ...s, st });
    if (this.buffer.length > 30) this.buffer.shift();
    if (!this.ship.visible) {
      this.ship.visible = true;
      this.ship.position.set(s.x, 0, s.z);
      this.ship.rotation.y = s.h;
    }
  }

  update(dt, time, waves, serverNow, windLocal) {
    const b = this.buffer;
    if (!b.length) return;
    const t = serverNow - INTERP_DELAY;
    let a = b[0], c = b[b.length - 1];
    for (let i = 0; i < b.length - 1; i++) {
      if (b[i].st <= t && b[i + 1].st >= t) { a = b[i]; c = b[i + 1]; break; }
    }
    const span = Math.max(1, c.st - a.st);
    const k = THREE.MathUtils.clamp((t - a.st) / span, 0, 1.5); // allow a little extrapolation
    const x = a.x + (c.x - a.x) * k, z = a.z + (c.z - a.z) * k;
    const prev = this.ship.position.clone();
    this.ship.position.set(x, 0, z);
    this.ship.rotation.y = lerpAngle(a.h, c.h, k);
    if (dt > 0) this.velocity.subVectors(this.ship.position, prev).divideScalar(dt);

    const s = c;
    this.ship.setSailAmount(s.sail ?? 0.5);
    this.ship.setRudder(s.rud ?? 0);
    this.ship.setBrace(s.brace ?? 0);
    this.ship.setWind(windLocal(this.ship.rotation.y), 1);
    this.ship.heel = s.heel ?? 0;
    this.health = s.hp ?? 100;
    this.raceProgress = s.rp ?? 0; // race: gates passed
    this.ship.health = this.health;
    this.sink += ((s.sink ?? 0) - this.sink) * Math.min(1, dt * 4);
    this.ship.sink = this.sink;
    this.ship.depth += ((s.dp ?? 0) - (this.ship.depth ?? 0)) * Math.min(1, dt * 4);
    this.ship.divePitch = s.dpp ?? 0;
    this.ship.air = s.air ?? 0;
    this.ship.setPetrified(!!s.pt);
    this.auraStunned = !!s.hk;
    if (Math.abs(this.health - this.drawnHealth) > 0.5) this.#drawTag();
    this.tag.visible = this.sink < 2 && (this.ship.depth ?? 0) < 4; // a deep sub is hidden
    if ((this.ship.depth ?? 0) > 2 && Math.random() < dt * 5) this.bubbles?.(this.ship.position, this.ship.depth);
    this.ship.update(dt, time, waves);
  }

  dispose(scene) {
    this.ship.parts.dispose?.();
    scene.remove(this.ship);
    this.tex.dispose();
  }
}
