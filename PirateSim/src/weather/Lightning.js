import * as THREE from 'three';
import { Line2 } from 'three/addons/lines/Line2.js';
import { LineGeometry } from 'three/addons/lines/LineGeometry.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';

export const LIGHTNING_PINK = new THREE.Color('#ff3fd2');
const GLOW = new THREE.Color('#ff1fb4');
const CORE = new THREE.Color('#ffa6ef');

/** Jagged path from a to b by recursive midpoint displacement. */
function jagged(a, b, depth, roughness) {
  let pts = [a.clone(), b.clone()];
  for (let d = 0; d < depth; d++) {
    const next = [pts[0]];
    for (let i = 0; i < pts.length - 1; i++) {
      const p = pts[i], q = pts[i + 1];
      const len = p.distanceTo(q);
      const mid = p.clone().lerp(q, 0.4 + Math.random() * 0.2);
      mid.x += (Math.random() - 0.5) * len * roughness;
      mid.z += (Math.random() - 0.5) * len * roughness;
      mid.y += (Math.random() - 0.5) * len * roughness * 0.3;
      next.push(mid, q);
    }
    pts = next;
  }
  return pts;
}

/**
 * One lightning strike: a pink glowing main channel plus a few forks, a strobing
 * lifetime and a pink point light at the bottom of the bolt.
 */
export class Bolt extends THREE.Group {
  constructor(top, bottom, resolution) {
    super();
    this.name = 'lightning_bolt';
    this.age = 0;
    this.life = 0.55 + Math.random() * 0.25;
    // strobe pattern: real strikes flicker as the channel re-fires
    this.strobe = [1, 0.25, 0.95, 0.15, 0.75, 0.3, 0.5, 0];

    const glowMat = new LineMaterial({
      color: GLOW, linewidth: 12, transparent: true, opacity: 0.85,
      blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
    });
    const coreMat = new LineMaterial({
      color: CORE, linewidth: 3, transparent: true, opacity: 1, depthWrite: false, toneMapped: false,
    });
    const thinGlow = glowMat.clone();
    thinGlow.linewidth = 5;
    const thinCore = coreMat.clone();
    thinCore.linewidth = 1.5;
    this.materials = [glowMat, coreMat, thinGlow, thinCore];
    for (const m of this.materials) m.resolution.copy(resolution);

    const addLine = (pts, glow, core) => {
      const flat = pts.flatMap((p) => [p.x, p.y, p.z]);
      for (const mat of [glow, core]) {
        const g = new LineGeometry();
        g.setPositions(flat);
        const line = new Line2(g, mat);
        line.computeLineDistances();
        line.frustumCulled = false;
        this.add(line);
      }
    };

    const main = jagged(top, bottom, 7, 0.45);
    addLine(main, glowMat, coreMat);
    // forks branching off the upper two thirds
    const forks = 3 + Math.floor(Math.random() * 4);
    for (let i = 0; i < forks; i++) {
      const start = main[Math.floor(Math.random() * main.length * 0.66)];
      const drop = 30 + Math.random() * 90;
      const end = start.clone().add(new THREE.Vector3((Math.random() - 0.5) * drop, -drop, (Math.random() - 0.5) * drop));
      addLine(jagged(start, end, 4, 0.5), thinGlow, thinCore);
    }

    this.light = new THREE.PointLight(LIGHTNING_PINK, 0, 0, 0);
    this.light.position.copy(bottom).lerp(top, 0.15);
    this.add(this.light);
    this.top = top;
    this.bottom = bottom;
  }

  /** 0..1 brightness right now (also drives sky flash). */
  get level() {
    const t = this.age / this.life;
    if (t >= 1) return 0;
    const i = Math.floor(t * this.strobe.length);
    return this.strobe[i];
  }

  update(dt, cameraPos) {
    this.age += dt;
    const k = this.level;
    this.materials[0].opacity = 0.85 * k;
    this.materials[2].opacity = 0.7 * k;
    this.materials[1].opacity = k;
    this.materials[3].opacity = k;
    const dist = cameraPos.distanceTo(this.bottom);
    this.light.intensity = 9 * k * Math.exp(-dist / 260);
    return this.age < this.life;
  }

  dispose() {
    this.traverse((o) => o.geometry?.dispose());
    for (const m of this.materials) m.dispose();
  }
}
