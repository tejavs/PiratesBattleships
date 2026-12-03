import * as THREE from 'three';
import { sfx } from '../audio/Sfx.js';
import { Line2 } from 'three/addons/lines/Line2.js';
import { LineGeometry } from 'three/addons/lines/LineGeometry.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';

const RED = new THREE.Color('#ff1a24');
const DEEP = new THREE.Color('#7a0008');
const UP = new THREE.Vector3(0, 1, 0);

/** Jagged path a -> b (midpoint displacement). */
function jagged(a, b, depth, rough) {
  let pts = [a.clone(), b.clone()];
  for (let d = 0; d < depth; d++) {
    const next = [pts[0]];
    for (let i = 0; i < pts.length - 1; i++) {
      const p = pts[i], q = pts[i + 1], len = p.distanceTo(q);
      const mid = p.clone().lerp(q, 0.4 + Math.random() * 0.2);
      mid.x += (Math.random() - 0.5) * len * rough;
      mid.y += (Math.random() - 0.5) * len * rough;
      mid.z += (Math.random() - 0.5) * len * rough;
      next.push(mid, q);
    }
    pts = next;
  }
  return pts;
}

/** Fresnel shell: faint red body, strong red rim (a translucent dome of will). */
function domeMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { uColor: { value: RED.clone() }, uDeep: { value: DEEP.clone() }, uFade: { value: 1 }, uTime: { value: 0 } },
    vertexShader: /* glsl */`
      varying vec3 vN; varying vec3 vV; varying vec3 vP;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vP = position;
        vN = normalize(mat3(modelMatrix) * normal);
        vV = normalize(cameraPosition - wp.xyz);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uColor; uniform vec3 uDeep; uniform float uFade; uniform float uTime;
      varying vec3 vN; varying vec3 vV; varying vec3 vP;
      void main() {
        float rim = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.2);
        // dark veins crawling over the shell
        float veins = smoothstep(0.82, 1.0, sin(vP.x * 9.0 + uTime * 6.0) * sin(vP.y * 11.0 - uTime * 4.0) * sin(vP.z * 7.0 + uTime * 5.0) * 0.5 + 0.5);
        vec3 col = mix(uColor, uDeep, veins * 0.8);
        float a = (0.1 + 0.7 * rim + 0.25 * veins) * uFade;
        gl_FragColor = vec4(col * (0.7 + rim), a);
      }`,
  });
}

/**
 * Dread Aura (Red Tempest): press V, the ship charges up wrapped in a red aura, then a
 * translucent red dome bursts outward with red-and-black lightning crackling on its front.
 * Every ship the front passes is stunned (no steering, guns or specials) for a few seconds and
 * takes a little damage; the sea monster is stunned too. Timed: the cooldown restarts after
 * every use. Also plays other players' blasts (startRemote) - which can stun our ship.
 */
export class DreadAura {
  constructor({ scene, ship, controller, effects, fish }) {
    Object.assign(this, { scene, ship, controller, effects, fish });
    this.params = {
      cooldown: 20,     // seconds, restarts after every use
      charge: 0.9,      // aura build-up before the burst
      expand: 0.9,      // seconds for the dome to reach full size
      radius: 100,      // metres
      stun: 4,          // seconds a ship (or the monster) is knocked out
      damage: 15,       // % hull per ship
    };
    this.label = "Dread Aura";
    this.cooldownLeft = 0;
    this.blasts = [];          // { ship, owner, phase, t, center, dome, ring, ring2, light, hit:Set }
    this.bolts = [];           // { group, age, life }
    this.resolution = new THREE.Vector2(window.innerWidth, window.innerHeight);
    this.onFire = null;        // () => void                multiplayer
    this.onHit = null;         // (owner) => void           our ship stunned by someone's aura
    this.extraTargets = null;  // () => bots (multiplayer host)
    this.localId = 'local';
    this.stunnedShips = null;  // () => [PirateShip] other stunned ships to crackle (multiplayer)
    window.addEventListener('keydown', (e) => {
      if (e.code === 'KeyV' && !e.repeat && !(e.target instanceof HTMLInputElement) && this.ready) { sfx.play('magic'); this.fire(); }
    });
    window.addEventListener('resize', () => this.resolution.set(window.innerWidth, window.innerHeight));
  }

  get available() {
    return !!this.ship.def?.dreadAura;
  }

  get active() {
    return this.blasts.find((b) => b.ship === this.ship && b.owner === 'local');
  }

  get ready() {
    return this.available && this.cooldownLeft <= 0 && !this.active && this.controller.enabled && !this.ship.wrecked;
  }

  /** HUD text for the ability row. */
  get statusText() {
    const a = this.active;
    if (a) return a.phase === 'charge' ? 'gathering will...' : 'RELEASED!';
    return this.cooldownLeft > 0 ? `recharging ${this.cooldownLeft.toFixed(1)}s` : 'ready (V)';
  }

  fire() {
    if (!this.ready) return false;
    this.cooldownLeft = this.params.cooldown;
    this.#start(this.ship, 'local');
    this.onFire?.();
    return true;
  }

  /** Someone else's Red Tempest (visuals; the blast can stun our ship). */
  startRemote(ship, owner) {
    sfx.play('magic', ship?.position);
    this.#start(ship, owner);
  }

  #start(ship, owner) {
    const light = new THREE.PointLight(0xff2020, 0, 120, 1.2);
    this.scene.add(light);
    this.blasts.push({ ship, owner, phase: 'charge', t: 0, center: null, light, hit: new Set() });
  }

  // ------------------------------------------------------------------ visuals
  /** A crackle of lightning: red glow + black core, alternating, short-lived. */
  #bolt(a, b, black = Math.random() < 0.5, width = 1) {
    const mats = black
      ? [new LineMaterial({ color: 0x120004, linewidth: 4 * width, transparent: true, opacity: 0.95, depthWrite: false })]
      : [new LineMaterial({ color: RED, linewidth: 9 * width, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }),
        new LineMaterial({ color: 0xffb0b0, linewidth: 2 * width, transparent: true, opacity: 1, depthWrite: false, toneMapped: false })];
    const g = new THREE.Group();
    const flat = jagged(a, b, 5, 0.42).flatMap((p) => [p.x, p.y, p.z]);
    for (const m of mats) {
      m.resolution.copy(this.resolution);
      const geo = new LineGeometry();
      geo.setPositions(flat);
      const line = new Line2(geo, m);
      line.frustumCulled = false;
      g.add(line);
    }
    this.scene.add(g);
    this.bolts.push({ group: g, age: 0, life: 0.12 + Math.random() * 0.16 });
  }

  /** Crackles + dark-red sparks round a ship (charging, or stunned). */
  #crackle(ship, rate, dt, size = 1) {
    const L = ship.hull?.halfLength ?? 12;
    const h = ship.hull?.height ?? 20;
    if (Math.random() < rate * dt) {
      const f = new THREE.Vector3(Math.sin(ship.rotation.y), 0, Math.cos(ship.rotation.y));
      const a = ship.position.clone().addScaledVector(f, (Math.random() - 0.5) * 1.6 * L).setY(2 + Math.random() * h * 0.5);
      const b = a.clone().add(new THREE.Vector3((Math.random() - 0.5) * 14, (Math.random() - 0.3) * 10, (Math.random() - 0.5) * 14).multiplyScalar(size));
      this.#bolt(a, b, undefined, 0.7);
    }
    if (Math.random() < rate * 1.5 * dt) {
      this.effects.spawn({
        pos: ship.position.clone().add(new THREE.Vector3((Math.random() - 0.5) * 10, 2 + Math.random() * 8, (Math.random() - 0.5) * 10)),
        vel: new THREE.Vector3(0, 3 + Math.random() * 3, 0), life: 0.8, size0: 1.5 * size, size1: 4 * size,
        texture: this.effects.tex.flash, additive: Math.random() < 0.6, color: Math.random() < 0.5 ? 0xff2030 : 0x300006, opacity: 0.7, drag: 1,
      });
    }
  }

  #makeDome(b) {
    b.dome = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2), domeMaterial());
    b.dome.position.copy(b.center);
    b.dome.renderOrder = 5;
    const ringMat = (color, opacity, blending) => new THREE.MeshBasicMaterial({
      color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide, blending, toneMapped: false,
    });
    b.ring = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.0, 96).rotateX(-Math.PI / 2), ringMat(RED, 0.8, THREE.AdditiveBlending));
    b.ring2 = new THREE.Mesh(new THREE.RingGeometry(0.8, 0.9, 96).rotateX(-Math.PI / 2), ringMat(0x0a0002, 0.6, THREE.NormalBlending));
    for (const r of [b.ring, b.ring2]) { r.position.copy(b.center).setY(0.6); r.renderOrder = 6; }
    this.scene.add(b.dome, b.ring, b.ring2);
  }

  #disposeDome(b) {
    for (const m of [b.dome, b.ring, b.ring2]) {
      if (!m) continue;
      this.scene.remove(m);
      m.geometry.dispose();
      m.material.dispose();
    }
    b.dome = b.ring = b.ring2 = null;
  }

  // ------------------------------------------------------------------ hits
  #applyFront(b, r) {
    const p = this.params;
    const ownerId = b.owner === 'local' ? this.localId : b.owner;
    const within = (pos) => Math.hypot(pos.x - b.center.x, pos.z - b.center.z) <= r;
    // our own ship (someone else's aura)
    if (b.owner !== 'local' && !b.hit.has('me') && this.ship.visible && this.ship.health > 0 && within(this.ship.position)) {
      b.hit.add('me');
      this.controller.stun(p.stun);
      this.ship.damage(p.damage, 'aura', this.ship.position.clone().setY(4));
      this.onHit?.(b.owner);
    }
    // bots (multiplayer host)
    for (const t of this.extraTargets?.() ?? []) {
      if (t.id === ownerId || t.ship === b.ship || b.hit.has(t.id) || t.sinking || !t.ship.visible) continue;
      if (within(t.ship.position)) {
        b.hit.add(t.id);
        t.stun(p.stun);
        t.damage(p.damage, 'aura', t.ship.position.clone().setY(4), ownerId);
      }
    }
    // the sea monster (our own blast)
    const m = this.fish?.monster;
    if (b.owner === 'local' && !b.hit.has('monster') && m?.active && !m.dead && m.state !== 'warn') {
      if ([...m.centers.filter((_, j) => j % 4 === 0), m.head.position].some(within)) {
        b.hit.add('monster');
        m.stun?.(p.stun);
        this.fish.onMessage?.('The sea monster is overwhelmed by the Dread Aura!');
      }
    }
  }

  // ------------------------------------------------------------------ per frame
  update(dt, time = performance.now() / 1000) {
    this.cooldownLeft = Math.max(0, this.cooldownLeft - dt);
    const p = this.params;
    for (let i = this.blasts.length - 1; i >= 0; i--) {
      const b = this.blasts[i];
      b.t += dt;
      if (b.phase === 'charge') {
        const k = Math.min(1, b.t / p.charge);
        this.#crackle(b.ship, 10 + 30 * k, dt, 0.6 + 0.6 * k);
        b.light.position.copy(b.ship.position).setY(8);
        b.light.intensity = 40 * k * (0.7 + 0.3 * Math.random());
        if (k >= 1) {
          b.phase = 'blast'; b.t = 0;
          b.center = b.ship.position.clone().setY(0);
          this.#makeDome(b);
          this.effects.splash?.(b.center.clone(), 3);
        }
      } else if (b.phase === 'blast') {
        const k = Math.min(1, b.t / p.expand);
        const r = Math.max(2, p.radius * (1 - (1 - k) ** 2.2));
        const fade = 1 - Math.max(0, (b.t - p.expand * 0.6) / (p.expand * 0.9));
        b.dome.scale.set(r, r * 0.55, r);
        b.dome.material.uniforms.uFade.value = Math.max(0, fade);
        b.dome.material.uniforms.uTime.value = time;
        b.ring.scale.setScalar(r);
        b.ring.material.opacity = 0.85 * Math.max(0, fade);
        b.ring2.scale.setScalar(r * 0.97);
        b.ring2.material.opacity = 0.6 * Math.max(0, fade);
        b.light.position.copy(b.center).setY(10);
        b.light.intensity = 90 * Math.max(0, fade);
        // red and black lightning dancing on the front of the dome
        if (fade > 0.05) {
          const n = Math.random() < dt * 40 ? 2 : Math.random() < dt * 40 ? 1 : 0;
          for (let j = 0; j < n; j++) {
            const a = Math.random() * Math.PI * 2;
            const top = b.center.clone().add(new THREE.Vector3(Math.cos(a) * r * 0.6, r * 0.55 * (0.4 + Math.random() * 0.5), Math.sin(a) * r * 0.6));
            const bot = b.center.clone().add(new THREE.Vector3(Math.cos(a + 0.15) * r, 0.5, Math.sin(a + 0.15) * r));
            this.#bolt(top, bot, j % 2 === 1, 1.2);
          }
          if (Math.random() < dt * 30) { // spray thrown up where the front skims the sea
            const a = Math.random() * Math.PI * 2;
            this.effects.spawn({
              pos: b.center.clone().add(new THREE.Vector3(Math.cos(a) * r, 0.4, Math.sin(a) * r)),
              vel: new THREE.Vector3(Math.cos(a) * 8, 5 + Math.random() * 5, Math.sin(a) * 8), life: 1, size0: 2, size1: 6,
              color: Math.random() < 0.5 ? 0x5a0a10 : this.effects.splashColor, opacity: 0.6, gravity: 9.8, drag: 0.6,
            });
          }
        }
        this.#applyFront(b, r);
        if (b.t >= p.expand * 1.5) {
          this.#disposeDome(b);
          this.scene.remove(b.light);
          this.blasts.splice(i, 1);
        }
      }
    }
    // stunned ships crackle with dark red sparks
    if (this.controller.frozen > 0 && this.controller.frozenBy === 'aura') this.#crackle(this.ship, 6, dt, 0.5);
    for (const s of this.stunnedShips?.() ?? []) this.#crackle(s, 6, dt, 0.5);
    // lightning lifetimes
    for (let i = this.bolts.length - 1; i >= 0; i--) {
      const bo = this.bolts[i];
      bo.age += dt;
      const flick = bo.age / bo.life;
      bo.group.visible = Math.random() > 0.15;
      bo.group.children.forEach((l) => { l.material.opacity = Math.max(0, 1 - flick) * (l.material.blending === THREE.AdditiveBlending ? 0.8 : 1); });
      if (bo.age >= bo.life) {
        this.scene.remove(bo.group);
        bo.group.children.forEach((l) => { l.geometry.dispose(); l.material.dispose(); });
        this.bolts.splice(i, 1);
      }
    }
  }

  reset() {
    for (const b of this.blasts) { this.#disposeDome(b); this.scene.remove(b.light); }
    this.blasts.length = 0;
    this.cooldownLeft = 0;
  }
}

