import * as THREE from 'three';
import { sfx } from '../audio/Sfx.js';

const PURPLE = new THREE.Color('#7a2cff');
const DEEP = new THREE.Color('#1a0630');

/** The darkness spreading over the sea: a spiral of black and purple, densest at the middle. */
function vortexMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { uTime: { value: 0 }, uFade: { value: 0 }, uPurple: { value: PURPLE.clone() }, uDeep: { value: DEEP.clone() } },
    vertexShader: /* glsl */`
      varying vec2 vUv;
      void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */`
      uniform float uTime; uniform float uFade; uniform vec3 uPurple; uniform vec3 uDeep;
      varying vec2 vUv;
      void main() {
        float r = length(vUv);
        if (r > 1.0) discard;
        float a = atan(vUv.y, vUv.x);
        // spiral arms winding inward, turning faster near the middle
        float swirl = sin(a * 4.0 + log(r + 0.02) * 9.0 + uTime * (3.0 + 4.0 * (1.0 - r)));
        float arms = smoothstep(0.1, 1.0, swirl);
        float body = mix(0.92, 0.25, smoothstep(0.0, 1.0, r));           // pitch black at the heart
        float rim = smoothstep(0.86, 0.97, r) * (1.0 - smoothstep(0.97, 1.0, r));
        vec3 col = mix(vec3(0.0), uDeep, arms * 0.9) + uPurple * (rim * 1.4 + arms * 0.25 * r);
        float alpha = (body + arms * 0.35 * (1.0 - r * 0.4) + rim * 0.8) * uFade;
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 1.0));
      }`,
  });
}

/** Purple rim glow round the black core sphere. */
function haloMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.BackSide,
    uniforms: { uColor: { value: PURPLE.clone() }, uFade: { value: 0 } },
    vertexShader: /* glsl */`
      varying vec3 vN; varying vec3 vV;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vN = normalize(mat3(modelMatrix) * normal);
        vV = normalize(cameraPosition - wp.xyz);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uColor; uniform float uFade;
      varying vec3 vN; varying vec3 vV;
      void main() {
        float d = abs(dot(normalize(vN), normalize(vV)));
        float glow = pow(d, 3.0);
        gl_FragColor = vec4(uColor * glow * 1.6 * uFade, 1.0);
      }`,
  });
}

/**
 * Black Hole (Black Requiem): press V and darkness pours out of the ship - a black vortex spreads
 * over the sea to the Aura Blast radius with a black orb hanging over the deck, and every ship
 * inside is dragged toward the Saber for a few seconds (they keep steering; it's hard to escape).
 * Then the darkness collapses back into the orb. Timed: the cooldown restarts after every use.
 * Also plays other players' black holes (startRemote) - which drag our ship.
 */
export class BlackHole {
  constructor({ scene, ship, controller, effects, fish, waves }) {
    Object.assign(this, { scene, ship, controller, effects, fish, waves });
    this.params = {
      cooldown: 24,     // seconds, restarts after every use
      charge: 0.8,      // darkness gathering round the ship
      spread: 0.7,      // seconds for the vortex to reach full size
      duration: 4.5,    // seconds of pull
      collapse: 0.6,
      radius: 100,      // metres (same as Dread Aura)
      pull: 15,         // m/s drag at the edge ...
      pullCore: 24,     // ... rising to this near the middle
      stopAt: 22,       // metres: don't drag ships closer than this (they'd be on top of us)
      damage: 15,       // % hull to every ship still inside when the darkness collapses
      orbHeight: 34,    // the black orb hangs above the mastheads
    };
    this.label = 'Black Hole';
    this.cooldownLeft = 0;
    this.holes = [];           // { ship, owner, phase, t, disk, core, halo, ring, light, hit:Set }
    this.onFire = null;        // () => void                multiplayer
    this.onHit = null;         // (owner) => void           our ship caught in someone's darkness
    this.extraTargets = null;  // () => bots (multiplayer host)
    this.localId = 'local';
    window.addEventListener('keydown', (e) => {
      if (e.code === 'KeyV' && !e.repeat && !(e.target instanceof HTMLInputElement) && this.ready) { sfx.play('magic'); this.fire(); }
    });
  }

  get available() {
    return !!this.ship.def?.blackHole;
  }

  get active() {
    return this.holes.find((h) => h.ship === this.ship && h.owner === 'local');
  }

  get ready() {
    return this.available && this.cooldownLeft <= 0 && !this.active && this.controller.enabled && !this.ship.wrecked;
  }

  /** HUD text for the ability row. */
  get statusText() {
    const a = this.active;
    if (a) return a.phase === 'charge' ? 'darkness gathers...' : a.phase === 'collapse' ? 'collapsing' : 'Black Vortex!';
    return this.cooldownLeft > 0 ? `recharging ${this.cooldownLeft.toFixed(1)}s` : 'ready (V)';
  }

  /** Is our own ship being dragged right now? (HUD banner) */
  get pullingUs() {
    return this.holes.some((h) => h.owner !== 'local' && h.phase === 'pull' && h.hit.has('me') && h.inside?.has('me'));
  }

  fire() {
    if (!this.ready) return false;
    this.cooldownLeft = this.params.cooldown;
    this.#start(this.ship, 'local');
    this.onFire?.();
    return true;
  }

  /** Someone else's Black Requiem (visuals; the pull drags our ship). */
  startRemote(ship, owner) {
    sfx.play('magic', ship?.position);
    this.#start(ship, owner);
  }

  #start(ship, owner) {
    const light = new THREE.PointLight(0x8a3cff, 0, 140, 1.2);
    this.scene.add(light);
    this.holes.push({ ship, owner, phase: 'charge', t: 0, light, hit: new Set(), inside: new Set(), bots: new Map() });
  }

  #build(h) {
    h.disk = new THREE.Mesh(BlackHole.#diskGeometry(), vortexMaterial());
    h.disk.renderOrder = 5;
    h.disk.frustumCulled = false;
    h.core = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), new THREE.MeshBasicMaterial({ color: 0x000000 }));
    h.halo = new THREE.Mesh(new THREE.SphereGeometry(1.45, 32, 16), haloMaterial());
    h.halo.renderOrder = 6;
    h.ring = new THREE.Mesh(new THREE.TorusGeometry(1.9, 0.08, 8, 64), new THREE.MeshBasicMaterial({
      color: PURPLE, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
    }));
    this.scene.add(h.disk, h.core, h.halo, h.ring);
  }

  /** A polar grid (unit radius, uv = the local xz): its vertices ride the waves each frame. */
  static #diskGeometry(rings = 18, segs = 60) {
    const pos = [], uv = [], idx = [];
    for (let i = 0; i <= rings; i++) {
      const r = (i / rings) ** 1.4;
      for (let j = 0; j <= segs; j++) {
        const a = (j / segs) * Math.PI * 2;
        pos.push(Math.cos(a) * r, 0, Math.sin(a) * r);
        uv.push(Math.cos(a) * r, Math.sin(a) * r);
      }
    }
    for (let i = 0; i < rings; i++) {
      for (let j = 0; j < segs; j++) {
        const a = i * (segs + 1) + j, b = a + segs + 1;
        idx.push(a, b, a + 1, a + 1, b, b + 1);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.userData.local = pos.slice();
    return g;
  }

  /** Lay the vortex on the sea: world-space vertices at the wave height (plus a hair). */
  #drape(h, c, r, time) {
    const g = h.disk.geometry, P = g.attributes.position, loc = g.userData.local;
    for (let i = 0; i < P.count; i++) {
      const x = c.x + loc[i * 3] * r, z = c.z + loc[i * 3 + 2] * r;
      const y = (this.waves ? this.waves.getHeight(x, z, time) : 0) + 0.35;
      P.setXYZ(i, x, y, z);
    }
    P.needsUpdate = true;
  }

  #dispose(h) {
    for (const o of [h.disk, h.core, h.halo, h.ring]) {
      if (!o) continue;
      this.scene.remove(o);
      o.geometry.dispose();
      o.material.dispose();
    }
    h.disk = h.core = h.halo = h.ring = null;
    this.scene.remove(h.light);
  }

  /** Drag one ship toward the centre. Returns true while it's inside the darkness. */
  #drag(pos, center, r, dt) {
    const p = this.params;
    const dx = center.x - pos.x, dz = center.z - pos.z;
    const d = Math.hypot(dx, dz);
    if (d > r || d < 1e-3) return false;
    if (d > p.stopAt) {
      const k = 1 - Math.min(1, d / p.radius);
      const v = Math.min(p.pull + (p.pullCore - p.pull) * k, (d - p.stopAt) / dt);
      pos.x += (dx / d) * v * dt;
      pos.z += (dz / d) * v * dt;
    }
    return true;
  }

  /** The darkness snaps shut: every ship still caught in it takes the damage (each owner applies its own). */
  #crush(h) {
    const p = this.params;
    const ownerId = h.owner === 'local' ? this.localId : h.owner;
    if (h.inside.has('me') && this.ship.health > 0) this.ship.damage(p.damage, 'blackhole', this.ship.position.clone().setY(4));
    for (const t of h.bots.values()) if (!t.sinking) t.damage(p.damage, 'blackhole', t.ship.position.clone().setY(4), ownerId);
  }

  #pull(h, r, dt) {
    const center = h.ship.position;
    const ownerId = h.owner === 'local' ? this.localId : h.owner;
    // our own ship (someone else's black hole)
    if (h.owner !== 'local' && this.ship.visible && this.ship.health > 0 && !((this.ship.depth ?? 0) > 6)) {
      if (this.#drag(this.ship.position, center, r, dt)) {
        h.inside.add('me');
        if (!h.hit.has('me')) { h.hit.add('me'); this.onHit?.(h.owner); }
      } else h.inside.delete('me');
    }
    // bots (multiplayer host)
    for (const t of this.extraTargets?.() ?? []) {
      if (t.id === ownerId || t.ship === h.ship || t.sinking || !t.ship.visible) continue;
      if (this.#drag(t.ship.position, center, r, dt)) { h.hit.add(t.id); h.bots.set(t.id, t); } else h.bots.delete(t.id);
    }
  }

  /** Dark wisps streaming in from the edge, purple sparks spiralling round the orb. */
  #wisps(h, r, dt) {
    const fx = this.effects, c = h.ship.position;
    const n = Math.random() < dt * 60 ? 2 : 1;
    for (let k = 0; k < n; k++) {
      const a = Math.random() * Math.PI * 2, rr = r * (0.45 + Math.random() * 0.55);
      const pos = new THREE.Vector3(c.x + Math.cos(a) * rr, 0.8 + Math.random() * 3, c.z + Math.sin(a) * rr);
      const inward = new THREE.Vector3(-Math.cos(a), 0, -Math.sin(a)).multiplyScalar(rr * 0.7);
      const swirl = new THREE.Vector3(-Math.sin(a), 0.1, Math.cos(a)).multiplyScalar(rr * 0.25);
      fx.spawn({ pos, vel: inward.add(swirl), life: 1.2, size0: 3 + Math.random() * 3, size1: 1, color: 0x0a0010, opacity: 0.75, drag: 0.2 });
    }
    if (Math.random() < dt * 25) {
      const a = Math.random() * Math.PI * 2;
      const pos = c.clone().add(new THREE.Vector3(Math.cos(a) * 9, this.params.orbHeight + (Math.random() - 0.5) * 4, Math.sin(a) * 9));
      fx.spawn({ pos, vel: new THREE.Vector3(-Math.sin(a) * 10, 0, Math.cos(a) * 10), life: 0.6, size0: 1.2, size1: 0.2,
        texture: fx.tex.flash, additive: true, color: 0xa060ff, opacity: 0.9, drag: 0.5 });
    }
  }

  update(dt, time = performance.now() / 1000) {
    this.cooldownLeft = Math.max(0, this.cooldownLeft - dt);
    const p = this.params;
    for (let i = this.holes.length - 1; i >= 0; i--) {
      const h = this.holes[i];
      h.t += dt;
      const c = h.ship.position;
      if (h.phase === 'charge') {
        const k = Math.min(1, h.t / p.charge);
        if (Math.random() < dt * 40) { // darkness oozing up off the deck
          this.effects.spawn({
            pos: c.clone().add(new THREE.Vector3((Math.random() - 0.5) * 12, 3 + Math.random() * 4, (Math.random() - 0.5) * 12)),
            vel: new THREE.Vector3(0, 4 + Math.random() * 4, 0), life: 0.9, size0: 2, size1: 5, color: 0x08000e, opacity: 0.8, drag: 1,
          });
        }
        h.light.position.copy(c).setY(12);
        h.light.intensity = 25 * k;
        if (k >= 1) { h.phase = 'pull'; h.t = 0; this.#build(h); this.effects.splash?.(c.clone().setY(0), 2.5); }
        continue;
      }
      // pull + collapse: size of the darkness
      let r, fade, orb;
      if (h.phase === 'pull') {
        const k = Math.min(1, h.t / p.spread);
        r = Math.max(3, p.radius * (1 - (1 - k) ** 2.4));
        fade = Math.min(1, h.t / 0.25);
        orb = 4.5 * Math.min(1, h.t / 0.4) * (1 + 0.06 * Math.sin(time * 9));
        this.#pull(h, r, dt);
        this.#wisps(h, r, dt);
        if (h.t >= p.duration) { h.phase = 'collapse'; h.t = 0; this.#crush(h); }
      } else {
        const k = Math.min(1, h.t / p.collapse);
        r = p.radius * (1 - k) ** 2 + 2;
        fade = 1 - k * k;
        orb = 4.5 * (1 + 0.6 * k) * (1 - k ** 4);
        if (k >= 1) {
          for (let q = 0; q < 24; q++) { // the darkness snaps shut: a purple burst from the orb
            this.effects.spawn({
              pos: c.clone().setY(p.orbHeight), vel: new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.3, Math.random() - 0.5).multiplyScalar(26),
              life: 0.7, size0: 2, size1: 5, texture: this.effects.tex.flash, additive: true, color: q % 2 ? 0x7a2cff : 0x200040, opacity: 0.9, drag: 1.5,
            });
          }
          this.#dispose(h);
          this.holes.splice(i, 1);
          continue;
        }
      }
      this.#drape(h, c, r, time);
      h.disk.material.uniforms.uTime.value = time;
      h.disk.material.uniforms.uFade.value = fade;
      h.core.position.set(c.x, p.orbHeight, c.z);
      h.core.scale.setScalar(Math.max(0.01, orb));
      h.halo.position.copy(h.core.position);
      h.halo.scale.setScalar(Math.max(0.01, orb));
      h.halo.material.uniforms.uFade.value = fade;
      h.ring.position.copy(h.core.position);
      h.ring.scale.setScalar(Math.max(0.01, orb));
      h.ring.rotation.set(1.2 + Math.sin(time) * 0.15, time * 2.5, 0.3);
      h.ring.material.opacity = 0.9 * fade;
      h.light.position.copy(c).setY(10);
      h.light.intensity = 45 * fade * (0.85 + 0.15 * Math.random());
    }
  }

  reset() {
    for (const h of this.holes) this.#dispose(h);
    this.holes.length = 0;
    this.cooldownLeft = 0;
  }
}
