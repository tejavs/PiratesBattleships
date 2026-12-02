import * as THREE from 'three';

export const NUM_WAVES = 8;
const G = 9.81;
const TAU = Math.PI * 2;

function mulberry32(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * A set of Gerstner waves. The exact same math runs on the GPU (ocean.vert.glsl)
 * and here on the CPU, so gameplay objects (ships, barrels, the camera) can query
 * the water surface: getHeight(), getNormal().
 */
export class WaveField {
  constructor(params = {}) {
    this.params = {
      windDirection: 35,   // degrees, direction waves travel toward
      wavelength: 90,      // metres, longest wave
      choppiness: 0.72,    // total steepness 0..1 (above ~0.9 waves start to loop)
      spread: 40,          // degrees of directional spread
      speed: 1.0,          // time multiplier
      seed: 7,
      chopBoost: 0,        // set by the weather: added steepness (negative = smoother)
      lengthBoost: 0,      // set by the weather: wavelength stretch (0.3 = 30% longer)
      calm: 1,             // 0..1 scales the whole sea down (race mode: small boats on a calmer sea)
      ...params,
    };
    this.waves = [];
    this.uniform = Array.from({ length: NUM_WAVES }, () => new THREE.Vector4());
    this.maxHeight = 1;
    this.rebuild();
  }

  rebuild() {
    const p = this.params;
    const rand = mulberry32(p.seed);
    const base = THREE.MathUtils.degToRad(p.windDirection);
    const spread = THREE.MathUtils.degToRad(p.spread);

    const weights = [];
    for (let i = 0; i < NUM_WAVES; i++) weights.push(0.7 + rand() * 0.6);
    const wsum = weights.reduce((a, b) => a + b, 0);

    this.waves.length = 0;
    this.maxHeight = 0;
    for (let i = 0; i < NUM_WAVES; i++) {
      const L = p.wavelength * (1 + p.lengthBoost) * (0.6 + 0.4 * p.calm) * Math.pow(0.68, i);
      const ang = base + (rand() * 2 - 1) * spread * (i === 0 ? 0.25 : 1);
      const dx = Math.cos(ang);
      const dz = Math.sin(ang);
      const chop = THREE.MathUtils.clamp((p.choppiness + p.chopBoost) * p.calm, 0.05, 0.95);
      const s = (chop * weights[i]) / wsum;
      const k = TAU / L;
      this.waves.push({ dx, dz, s, L, k, c: Math.sqrt(G / k), a: s / k });
      this.uniform[i].set(dx, dz, s, L);
      this.maxHeight += s / k;
    }
  }

  /** Gerstner displacement of the undisturbed grid point (x, z) at time t. */
  displacement(x, z, t, out = new THREE.Vector3()) {
    out.set(0, 0, 0);
    const time = t * this.params.speed;
    for (const w of this.waves) {
      const f = w.k * (w.dx * x + w.dz * z - w.c * time);
      const cf = Math.cos(f);
      out.x += w.dx * w.a * cf;
      out.y += w.a * Math.sin(f);
      out.z += w.dz * w.a * cf;
    }
    return out;
  }

  /**
   * Water height at world position (x, z). Gerstner waves move points sideways,
   * so we iterate to find the grid point that ends up at (x, z).
   */
  getHeight(x, z, t) {
    const d = _tmp;
    let qx = x, qz = z;
    for (let i = 0; i < 4; i++) {
      this.displacement(qx, qz, t, d);
      qx = x - d.x;
      qz = z - d.z;
    }
    return this.displacement(qx, qz, t, d).y;
  }

  /** Approximate surface normal at world (x, z) via central differences. */
  getNormal(x, z, t, out = new THREE.Vector3(), eps = 0.5) {
    const hL = this.getHeight(x - eps, z, t);
    const hR = this.getHeight(x + eps, z, t);
    const hD = this.getHeight(x, z - eps, t);
    const hU = this.getHeight(x, z + eps, t);
    return out.set(hL - hR, 2 * eps, hD - hU).normalize();
  }
}

const _tmp = new THREE.Vector3();
