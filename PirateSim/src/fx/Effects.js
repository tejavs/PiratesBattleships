import * as THREE from 'three';
import { sfx } from '../audio/Sfx.js';

const G = 9.81;
const base = import.meta.env.BASE_URL + 'textures/fx/';

/**
 * Lightweight particle + projectile system for cannon fire:
 * muzzle flash, drifting smoke, cannonballs with gravity, and water splashes.
 */
export class Effects {
  constructor(scene, waves) {
    this.scene = scene;
    this.waves = waves;
    const loader = new THREE.TextureLoader();
    this.tex = {
      smoke: loader.load(base + 'smoke.webp', (t) => (t.colorSpace = THREE.SRGBColorSpace)),
      flash: loader.load(base + 'flash.webp', (t) => (t.colorSpace = THREE.SRGBColorSpace)),
    };
    this.particles = [];
    this.pool = [];
    this.balls = [];
    this.ballGeo = new THREE.SphereGeometry(0.22, 10, 8);
    this.ballMat = new THREE.MeshStandardMaterial({ color: 0x151515, metalness: 0.6, roughness: 0.5 });
    this.wind = new THREE.Vector3(); // set from outside: smoke drifts with it
    this.onSplash = null; // optional callback(position)
    this.splashColor = new THREE.Color(0xf2f7fa);
  }

  #sprite(texture, additive) {
    let s = this.pool.pop();
    if (!s) {
      s = new THREE.Sprite(new THREE.SpriteMaterial({ depthWrite: false, transparent: true, fog: false }));
      this.scene.add(s);
    }
    const m = s.material;
    m.map = texture;
    m.blending = additive ? THREE.AdditiveBlending : THREE.NormalBlending;
    m.rotation = Math.random() * Math.PI * 2;
    m.needsUpdate = true;
    s.visible = true;
    return s;
  }

  /** p: {pos, vel, life, size0, size1, color, opacity, additive, texture, gravity, drag, windFactor} */
  spawn(p) {
    const s = this.#sprite(p.texture ?? this.tex.smoke, p.additive);
    s.position.copy(p.pos);
    s.material.color.set(p.color ?? 0xffffff);
    this.particles.push({
      sprite: s, vel: p.vel.clone(), age: 0, life: p.life,
      size0: p.size0, size1: p.size1, opacity: p.opacity ?? 1,
      gravity: p.gravity ?? 0, drag: p.drag ?? 0.5, windFactor: p.windFactor ?? 0,
      spin: (Math.random() - 0.5) * 0.6,
    });
  }

  /** Flash + smoke at a muzzle. dir = unit firing direction, carrier = ship velocity. */
  muzzleBlast(pos, dir, carrier) {
    sfx.play('cannon', pos);
    this.spawn({ pos, vel: carrier, life: 0.14, size0: 2.5, size1: 5, texture: this.tex.flash, additive: true, drag: 0 });
    for (let i = 0; i < 10; i++) {
      const v = dir.clone().multiplyScalar(3 + Math.random() * 9)
        .add(new THREE.Vector3(Math.random() - 0.5, Math.random() * 0.8, Math.random() - 0.5).multiplyScalar(2.5))
        .add(carrier);
      const g = 0.62 + Math.random() * 0.2;
      this.spawn({
        pos: pos.clone().addScaledVector(dir, Math.random() * 1.5), vel: v,
        life: 2.5 + Math.random() * 2, size0: 1.2 + Math.random(), size1: 7 + Math.random() * 4,
        color: new THREE.Color(g, g, g * 0.97), opacity: 0.85, drag: 1.4, gravity: -0.6, windFactor: 1,
      });
    }
  }

  /** owner: who fired it ('local' or a player id) - used for multiplayer hit detection. */
  fireBall(pos, dir, carrier, speed = 75, owner = 'local', { big = false, heavy = false } = {}) {
    const mesh = new THREE.Mesh(this.ballGeo, this.ballMat);
    mesh.position.copy(pos);
    if (big) mesh.scale.setScalar(4.5); // the Crimson Sovereign's bow cannon
    else if (heavy) mesh.scale.setScalar(2.2); // the Iron Admiral's bow battery shells
    this.scene.add(mesh);
    this.balls.push({ mesh, vel: dir.clone().multiplyScalar(speed).add(carrier), age: 0, owner, big, heavy });
  }

  /** Fiery explosion: flash, fireballs, debris, smoke (big cannonball impact). */
  bigBlast(pos, scale = 1) {
    sfx.play('blast', pos, { scale });
    const fire = [0xfff0b0, 0xffb040, 0xff6020, 0xff3010];
    for (let i = 0; i < 26 * scale; i++) {
      const v = new THREE.Vector3(Math.random() - 0.5, Math.random() * 0.9, Math.random() - 0.5).normalize().multiplyScalar((8 + Math.random() * 12) * scale);
      this.spawn({
        pos: pos.clone(), vel: v, life: 0.5 + Math.random() * 0.5, size0: 2 * scale, size1: (6 + Math.random() * 5) * scale,
        texture: this.tex.flash, additive: true, color: fire[i % 4], opacity: 0.95, drag: 2.2, gravity: -2,
      });
    }
    for (let i = 0; i < 14 * scale; i++) {
      this.spawn({
        pos: pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 3, Math.random() * 2, (Math.random() - 0.5) * 3)),
        vel: new THREE.Vector3((Math.random() - 0.5) * 6, 3 + Math.random() * 4, (Math.random() - 0.5) * 6).multiplyScalar(scale),
        life: 3 + Math.random() * 2, size0: 3 * scale, size1: (10 + Math.random() * 6) * scale,
        color: 0x3a3634, opacity: 0.65, drag: 1.2, gravity: -0.8, windFactor: 1,
      });
    }
    for (let i = 0; i < 12 * scale; i++) {
      this.spawn({
        pos: pos.clone(), vel: new THREE.Vector3(Math.random() - 0.5, Math.random() + 0.3, Math.random() - 0.5).multiplyScalar(18 * scale),
        life: 1.2, size0: 0.4, size1: 0.6, color: 0x2a1a10, gravity: 9.8, drag: 0.3,
      });
    }
  }

  /** Torpedo: runs straight and level just under the surface, leaving a bubble wake. */
  fireTorpedo(pos, dir, owner = 'local', speed = 32) {
    sfx.play('torpedo', pos);
    const mesh = new THREE.Mesh(this.torpedoGeo ??= new THREE.CapsuleGeometry(0.28, 2.2, 4, 10).rotateX(Math.PI / 2), this.ballMat);
    mesh.position.copy(pos);
    mesh.position.y = Math.min(pos.y, -0.9);
    mesh.lookAt(mesh.position.clone().add(dir));
    this.scene.add(mesh);
    this.balls.push({ mesh, vel: dir.clone().multiplyScalar(speed), age: 0, owner, torpedo: true });
    this.splash(new THREE.Vector3(pos.x, 0, pos.z), 0.5);
  }

  /** Love Beam heart: flies straight (no gravity, ignores the water), glows and leaves a pink trail. */
  fireHeart(pos, dir, owner = 'local', speed = 70, life = 2) {
    const mesh = new THREE.Mesh(this.heartGeo, this.heartMat);
    mesh.position.copy(pos);
    mesh.scale.setScalar(1.5);
    mesh.lookAt(pos.clone().add(dir)); // heart face looks along the flight
    this.scene.add(mesh);
    this.balls.push({ mesh, vel: dir.clone().multiplyScalar(speed), age: 0, owner, heart: true, life });
    for (let i = 0; i < 8; i++) {
      this.spawn({
        pos: pos.clone(), vel: dir.clone().multiplyScalar(6).add(new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.3, Math.random() - 0.5).multiplyScalar(5)),
        life: 0.5, size0: 1, size1: 3.5, texture: this.tex.flash, additive: true, color: 0xff6ac8, opacity: 0.9, drag: 2,
      });
    }
  }

  /** Pink sparkle burst where a heart lands. */
  heartBurst(pos) {
    sfx.play('chime', pos, { volume: 0.6 });
    for (let i = 0; i < 26; i++) {
      this.spawn({
        pos: pos.clone(), vel: new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.2, Math.random() - 0.5).multiplyScalar(16),
        life: 0.7 + Math.random() * 0.6, size0: 0.8, size1: 3 + Math.random() * 3, texture: this.tex.flash, additive: true,
        color: i % 3 ? 0xff4fb8 : 0xffd6ef, opacity: 0.95, drag: 1.6,
      });
    }
  }

  /** A few bubbles bursting on the surface above `pos` (submerged subs, torpedo wakes). */
  bubbles(pos, depth = 1) {
    const n = 2 + Math.floor(Math.random() * 3);
    for (let i = 0; i < n; i++) {
      this.spawn({
        pos: new THREE.Vector3(pos.x + (Math.random() - 0.5) * 2.5, 0.15, pos.z + (Math.random() - 0.5) * 2.5),
        vel: new THREE.Vector3(0, 0.6 + Math.random(), 0), life: 0.8 + Math.random() * 0.6,
        size0: 0.3, size1: 1.0 + Math.min(depth, 10) * 0.05, color: 0xe8fbff, opacity: 0.75, drag: 2,
      });
    }
  }

  splash(pos, scale = 1) {
    sfx.play('splash', pos, { scale, volume: Math.min(1, 0.4 + scale * 0.4) });
    for (let i = 0; i < 16; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = Math.random() * 2.5;
      this.spawn({
        pos: pos.clone().add(new THREE.Vector3(Math.cos(a) * r * 0.3, 0.2, Math.sin(a) * r * 0.3)),
        vel: new THREE.Vector3(Math.cos(a) * r, 5 + Math.random() * 7, Math.sin(a) * r).multiplyScalar(scale),
        life: 0.9 + Math.random() * 0.6, size0: 0.8 * scale, size1: 3 * scale,
        color: this.splashColor, opacity: 0.9, gravity: G, drag: 0.4,
      });
    }
    for (let i = 0; i < 5; i++) {
      this.spawn({
        pos: pos.clone(), vel: new THREE.Vector3((Math.random() - 0.5) * 2, 1, (Math.random() - 0.5) * 2),
        life: 2.2, size0: 2 * scale, size1: 7 * scale, color: this.splashColor, opacity: 0.55, drag: 1.5, windFactor: 0.5,
      });
    }
    this.onSplash?.(pos);
  }

  update(dt, time) {
    // cannonballs
    for (let i = this.balls.length - 1; i >= 0; i--) {
      const b = this.balls[i];
      b.age += dt;
      // move in small sub-steps so a fast ball can't skip through a hull on a slow frame
      const steps = Math.max(1, Math.ceil((b.vel.length() * dt) / 1.5));
      const h = dt / steps;
      let hit = false;
      for (let s = 0; s < steps && !hit; s++) {
        if (!b.torpedo && !b.heart) b.vel.y -= G * h;
        b.mesh.position.addScaledVector(b.vel, h);
        hit = !!(this.ballHit?.(b) || this.hitTest?.(b.mesh.position, b)); // a ship / the sea monster
      }
      const p = b.mesh.position;
      if (hit) {
        if (b.heart) this.heartBurst(b.mesh.position);
        if (b.big) { this.bigBlast(b.mesh.position); this.onBigImpact?.(b.mesh.position.clone(), b); }
        if (b.heavy) this.bigBlast(b.mesh.position, 0.45);
        this.scene.remove(b.mesh);
        this.balls.splice(i, 1);
        continue;
      }
      if (b.heart) { // spin gently, trail sparkles, fade out at the end of its range
        b.mesh.rotateZ(Math.sin(b.age * 9) * dt * 2);
        if (Math.random() < dt * 40) {
          this.spawn({
            pos: p.clone(), vel: b.vel.clone().multiplyScalar(-0.05), life: 0.45, size0: 1.6, size1: 0.4,
            texture: this.tex.flash, additive: true, color: 0xff7ad0, opacity: 0.85, drag: 1,
          });
        }
        if (b.age > b.life) { this.heartBurst(p); this.scene.remove(b.mesh); this.balls.splice(i, 1); }
        continue;
      }
      const water = this.waves.getHeight(p.x, p.z, time);
      if (b.torpedo) {
        if (Math.random() < dt * 14) this.bubbles(p, 0.5);
        if (b.age > 7) { this.scene.remove(b.mesh); this.balls.splice(i, 1); }
        continue;
      }
      // a ball leaving the muzzle can't be swallowed by the crest right under it
      if (p.y < water - (b.age < 0.25 ? 1.5 : 0.1) || b.age > 12) {
        if (b.big && p.y < water + 1) { // huge geyser + explosion, and the blast reaches nearby ships
          const at = new THREE.Vector3(p.x, water, p.z);
          this.splash(at, 2.6);
          this.bigBlast(at, 0.8);
          this.onBigImpact?.(at, b);
        } else if (b.heavy && p.y < water + 1) {
          this.splash(new THREE.Vector3(p.x, water, p.z), 1.6);
        } else if (p.y < water + 1) this.splash(new THREE.Vector3(p.x, water, p.z));
        this.scene.remove(b.mesh);
        this.balls.splice(i, 1);
      }
    }
    // particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const q = this.particles[i];
      q.age += dt;
      const t = q.age / q.life;
      if (t >= 1) {
        q.sprite.visible = false;
        this.pool.push(q.sprite);
        this.particles.splice(i, 1);
        continue;
      }
      q.vel.y -= q.gravity * dt;
      q.vel.multiplyScalar(Math.exp(-q.drag * dt));
      q.vel.addScaledVector(this.wind, q.windFactor * dt * 0.8);
      q.sprite.position.addScaledVector(q.vel, dt);
      const size = THREE.MathUtils.lerp(q.size0, q.size1, 1 - (1 - t) ** 2);
      q.sprite.scale.set(size, size, 1);
      q.sprite.material.opacity = q.opacity * (1 - t) * Math.min(1, q.age * 20);
      q.sprite.material.rotation += q.spin * dt;
    }
  }
}
