import * as THREE from 'three';
import { sfx } from '../audio/Sfx.js';

const BLUE = new THREE.Color('#8fd8ff');
const PALE = new THREE.Color('#e8f8ff');

/** Law's ROOM: a translucent pale-blue shell with a faint lat/long grid and a bright rim. */
function roomMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { uColor: { value: BLUE.clone() }, uPale: { value: PALE.clone() }, uFade: { value: 1 }, uTime: { value: 0 } },
    vertexShader: /* glsl */`
      varying vec3 vN; varying vec3 vV; varying vec2 vUv;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vUv = uv;
        vN = normalize(mat3(modelMatrix) * normal);
        vV = normalize(cameraPosition - wp.xyz);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uColor; uniform vec3 uPale; uniform float uFade; uniform float uTime;
      varying vec3 vN; varying vec3 vV; varying vec2 vUv;
      void main() {
        float rim = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.5);
        // a faint grid of meridians and parallels, slowly turning
        vec2 g = abs(fract(vec2(vUv.x * 24.0 + uTime * 0.15, vUv.y * 10.0)) - 0.5);
        float grid = 1.0 - smoothstep(0.0, 0.035, min(g.x, g.y));
        // a shimmer band sweeping up the shell
        float sweep = smoothstep(0.08, 0.0, abs(fract(vUv.y - uTime * 0.25) - 0.5) - 0.42);
        vec3 col = mix(uColor, uPale, rim * 0.7 + grid * 0.4);
        float a = (0.06 + 0.55 * rim + 0.16 * grid + 0.12 * sweep) * uFade;
        gl_FragColor = vec4(col * (0.8 + rim), a);
      }`,
  });
}

/**
 * Tide Grip (Polar Tang): press V and a pale-blue dome spreads out round the submarine. Once it
 * stands, every enemy ship inside is lifted out of the sea ("Grip!") up to `height`, hangs there
 * helpless (no steering, guns or specials), then drops back and takes `damage`% when it smacks
 * into the water. Timed: the cooldown restarts after every use. Other players' ROOMs play through
 * startRemote and lift our ship when it's inside; the host lifts its bots.
 */
export class TideGrip {
  constructor({ scene, ship, controller, effects, fish }) {
    Object.assign(this, { scene, ship, controller, effects, fish });
    this.params = {
      cooldown: 20,     // seconds, restarts after every use
      expand: 0.8,      // seconds for the dome to spread
      radius: 100,      // metres (same as the Aura Blast / Black Hole)
      delay: 0.35,      // pause once the dome stands, before the lift
      rise: 1.5,        // seconds to float up
      height: 18,       // metres above the water
      hold: 0.6,        // seconds hanging at the top
      gravity: 24,      // m/s^2 on the way down (snappier than real)
      damage: 15,       // % hull on the splash
      linger: 0.8,      // dome fade after the last ship lands
    };
    this.label = 'Tide Grip';
    this.cooldownLeft = 0;
    this.rooms = [];          // { ship, owner, phase, t, center, dome, ring, light, lifts: [] }
    this.onFire = null;       // () => void                     multiplayer
    this.onHit = null;        // (owner) => void                our ship was lifted
    this.onLand = null;       // (amount) => void               our ship hit the water (shake)
    this.extraTargets = null; // () => bots (multiplayer host)
    this.localId = 'local';
    window.addEventListener('keydown', (e) => {
      if (e.code === 'KeyV' && !e.repeat && !(e.target instanceof HTMLInputElement) && this.ready) { sfx.play('magic'); this.fire(); }
    });
  }

  get available() {
    return !!this.ship.def?.tideGrip;
  }

  get active() {
    return this.rooms.find((r) => r.ship === this.ship && r.owner === 'local');
  }

  get ready() {
    return this.available && this.cooldownLeft <= 0 && !this.active && this.controller.enabled && !this.ship.wrecked;
  }

  get statusText() {
    const a = this.active;
    if (a) return a.phase === 'expand' ? '"Grip"' : a.phase === 'fade' ? 'released' : '"Lift!"';
    return this.cooldownLeft > 0 ? `recharging ${this.cooldownLeft.toFixed(1)}s` : 'ready (V)';
  }

  /** Is our own ship up in the air in someone's ROOM? (HUD banner) */
  get liftingUs() {
    return this.rooms.some((r) => r.lifts.some((l) => l.isMe && l.phase !== 'down'));
  }

  fire() {
    if (!this.ready) return false;
    this.cooldownLeft = this.params.cooldown;
    this.#start(this.ship, 'local');
    this.onFire?.();
    return true;
  }

  /** Someone else's Polar Tang (visuals; the lift can catch our ship). */
  startRemote(ship, owner) {
    sfx.play('magic', ship?.position);
    this.#start(ship, owner);
  }

  #start(ship, owner) {
    const light = new THREE.PointLight(0x9fe0ff, 0, 160, 1.2);
    this.scene.add(light);
    const center = ship.position.clone().setY(0);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 64, 24, 0, Math.PI * 2, 0, Math.PI / 2), roomMaterial());
    dome.position.copy(center);
    dome.renderOrder = 5;
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.97, 1.0, 128).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({
      color: PALE, transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, toneMapped: false,
    }));
    ring.position.copy(center).setY(0.6);
    ring.renderOrder = 6;
    this.scene.add(dome, ring);
    this.rooms.push({ ship, owner, phase: 'expand', t: 0, center, dome, ring, light, lifts: [] });
  }

  #dispose(r) {
    for (const m of [r.dome, r.ring]) { this.scene.remove(m); m.geometry.dispose(); m.material.dispose(); }
    this.scene.remove(r.light);
    for (const l of r.lifts) if (l.phase !== 'down') this.#land(r, l, false);
  }

  /** Who the ROOM catches: our ship (someone else's ROOM) and, on the host, bots. */
  #catch(r) {
    const p = this.params;
    const ownerId = r.owner === 'local' ? this.localId : r.owner;
    const inside = (s) => s.visible && s.health > 0 && !((s.depth ?? 0) > 4)
      && Math.hypot(s.position.x - r.center.x, s.position.z - r.center.z) <= p.radius;
    const liftTime = p.rise + p.hold + Math.sqrt((2 * p.height) / p.gravity) + 0.2;
    if (r.owner !== 'local' && inside(this.ship) && !(this.ship.air > 1)) {
      this.controller.lift?.(liftTime);
      r.lifts.push({ isMe: true, ship: this.ship, controller: this.controller, phase: 'up', t: 0, y: 0, vy: 0, spin: Math.random() < 0.5 ? -1 : 1 });
      this.onHit?.(r.owner);
    }
    for (const t of this.extraTargets?.() ?? []) {
      if (t.id === ownerId || t.ship === r.ship || t.sinking || !inside(t.ship)) continue;
      t.controller?.lift?.(liftTime);
      r.lifts.push({ bot: t, ship: t.ship, controller: t.controller, phase: 'up', t: 0, y: 0, vy: 0, spin: Math.random() < 0.5 ? -1 : 1 });
    }
  }

  /** Splashdown: a big splash and the damage (applied by whoever owns that ship). */
  #land(r, l, hurt = true) {
    const p = this.params;
    l.phase = 'down';
    l.ship.air = 0;
    l.ship.divePitch = l.ship.def?.submarine ? l.ship.divePitch : 0;
    l.ship.float.initialised = false;
    if (l.controller) { l.controller.frozen = Math.min(l.controller.frozen, 0.35); }
    if (!hurt) return;
    const at = l.ship.position.clone().setY(0);
    this.effects.splash?.(at, 3.2);
    for (let k = 0; k < 20; k++) {
      this.effects.spawn({
        pos: at.clone().add(new THREE.Vector3((Math.random() - 0.5) * 16, 1, (Math.random() - 0.5) * 16)),
        vel: new THREE.Vector3((Math.random() - 0.5) * 10, 8 + Math.random() * 10, (Math.random() - 0.5) * 10),
        life: 1.3, size0: 2.5, size1: 6, color: this.effects.splashColor ?? 0xdff4ff, opacity: 0.75, gravity: 12, drag: 0.4,
      });
    }
    const ownerId = r.owner === 'local' ? this.localId : r.owner;
    if (l.isMe) {
      this.ship.damage(p.damage, 'room', at.clone().setY(3));
      this.onLand?.(p.damage);
    } else if (l.bot) {
      l.bot.damage(p.damage, 'room', at.clone().setY(3), ownerId);
    }
  }

  /** Move one lifted ship along rise -> hold -> fall. */
  #fly(r, l, dt, time) {
    const p = this.params;
    l.t += dt;
    if (l.phase === 'up') {
      const k = Math.min(1, l.t / p.rise);
      l.y = p.height * (1 - (1 - k) ** 3);
      if (k >= 1) { l.phase = 'hold'; l.t = 0; }
    } else if (l.phase === 'hold') {
      l.y = p.height + Math.sin(l.t * 6) * 0.25;
      if (l.t >= p.hold) { l.phase = 'fall'; l.t = 0; l.vy = 0; }
    } else if (l.phase === 'fall') {
      l.vy -= p.gravity * dt;
      l.y += l.vy * dt;
      if (l.y <= 0) { this.#land(r, l); return; }
    }
    l.ship.air = Math.max(0, l.y);
    // helpless in the air: a slow tumble while up, nose dropping on the way down
    if (!l.ship.def?.submarine) l.ship.divePitch = l.phase === 'fall' ? Math.max(-0.3, l.vy * 0.012) : Math.sin(time * 2.2 + l.spin) * 0.08 * Math.min(1, l.y / 6);
    if (Math.random() < dt * 18) { // water streaming off the hull, blue sparkles under it
      const s = l.ship.position.clone().setY(l.y + 1);
      this.effects.spawn({ pos: s.clone().add(new THREE.Vector3((Math.random() - 0.5) * 8, 0, (Math.random() - 0.5) * 8)),
        vel: new THREE.Vector3(0, -6, 0), life: 0.9, size0: 1.2, size1: 2.5, color: 0xeef8ff, opacity: 0.6, gravity: 9.8, drag: 0.3 });
      this.effects.spawn({ pos: s.clone().add(new THREE.Vector3((Math.random() - 0.5) * 10, -1, (Math.random() - 0.5) * 10)),
        vel: new THREE.Vector3(0, 1.5, 0), life: 0.6, size0: 0.9, size1: 0.2, texture: this.effects.tex.flash, additive: true, color: 0x9fe0ff, opacity: 0.9 });
    }
  }

  update(dt, time = performance.now() / 1000) {
    this.cooldownLeft = Math.max(0, this.cooldownLeft - dt);
    const p = this.params;
    for (let i = this.rooms.length - 1; i >= 0; i--) {
      const r = this.rooms[i];
      r.t += dt;
      let size = p.radius, fade = 1;
      if (r.phase === 'expand') {
        const k = Math.min(1, r.t / p.expand);
        size = Math.max(2, p.radius * (1 - (1 - k) ** 2.5));
        if (r.t >= p.expand + p.delay) { r.phase = 'grip'; r.t = 0; this.#catch(r); }
      } else if (r.phase === 'grip') {
        for (const l of r.lifts) if (l.phase !== 'down') this.#fly(r, l, dt, time);
        const busy = r.lifts.some((l) => l.phase !== 'down');
        const minShow = p.rise + p.hold + 0.5; // keep the ROOM up a moment even with nobody inside
        if (!busy && r.t >= (r.lifts.length ? 0 : minShow)) { r.phase = 'fade'; r.t = 0; }
      } else {
        fade = Math.max(0, 1 - r.t / p.linger);
        if (fade <= 0) { this.#dispose(r); this.rooms.splice(i, 1); continue; }
      }
      r.dome.scale.set(size, size * 0.6, size);
      r.dome.material.uniforms.uFade.value = fade;
      r.dome.material.uniforms.uTime.value = time;
      r.ring.scale.setScalar(size);
      r.ring.material.opacity = 0.9 * fade;
      r.light.position.copy(r.center).setY(14);
      r.light.intensity = 30 * fade;
    }
  }

  reset() {
    for (const r of this.rooms) this.#dispose(r);
    this.rooms.length = 0;
    this.cooldownLeft = 0;
  }
}
