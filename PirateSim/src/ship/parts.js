import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const UP = new THREE.Vector3(0, 1, 0);

// ------------------------------------------------------------------ ropes
/** Collects rope segments and merges them into one mesh (cheap to draw). */
export class RopeBuilder {
  constructor() { this.geos = []; }

  add(a, b, radius = 0.035, radial = 5) {
    const dir = new THREE.Vector3().subVectors(b, a);
    const len = dir.length();
    if (len < 1e-3) return;
    const g = new THREE.CylinderGeometry(radius, radius, len, radial, 1, true);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, dir.normalize()));
    g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
    g.deleteAttribute('uv');
    this.geos.push(g);
  }

  /** Rope ladder rungs between two parallel lines (a0->a1) and (b0->b1). */
  ratlines(a0, a1, b0, b1, spacing = 0.45) {
    const n = Math.floor(a0.distanceTo(a1) / spacing);
    for (let i = 1; i < n; i++) {
      const t = i / n;
      this.add(a0.clone().lerp(a1, t), b0.clone().lerp(b1, t), 0.02, 3);
    }
  }

  build(material, name = 'rigging') {
    const m = new THREE.Mesh(mergeGeometries(this.geos), material);
    m.name = name;
    return m;
  }
}

// ------------------------------------------------------------------ sails
/**
 * Square sail hanging from a yard. Origin = centre of the yard, sail hangs down (-Y)
 * and billows forward (+Z). Scale the mesh in Y to furl it up to the yard.
 */
export function squareSail(topW, botW, height, billow, material, name) {
  const sx = 16, sy = 12;
  const g = new THREE.PlaneGeometry(1, 1, sx, sy);
  const p = g.attributes.position;
  const uv = g.attributes.uv;
  const weights = new Float32Array(p.count);
  for (let i = 0; i < p.count; i++) {
    const u = uv.getX(i), v = uv.getY(i); // v = 1 at top
    const w = THREE.MathUtils.lerp(botW, topW, v);
    p.setXYZ(i, (u - 0.5) * w, -(1 - v) * height, 0);
    weights[i] = Math.pow(Math.sin(Math.PI * u), 0.85) * Math.sin(Math.PI * (1 - v) * 0.7) / 0.81;
  }
  return finishSail(g, weights, new THREE.Vector3(0, 0, 1), billow, material, name);
}

/**
 * Fore-and-aft sail from 4 corners (pass the same point twice for a triangle).
 * Corners: a=head/throat, b=peak/tack, c=clew, d=tack. Billows along `bulgeDir`.
 */
export function patchSail(a, b, c, d, bulgeDir, billow, material, name) {
  const n = 12;
  const g = new THREE.PlaneGeometry(1, 1, n, n);
  const p = g.attributes.position;
  const uv = g.attributes.uv;
  const weights = new Float32Array(p.count);
  const top = new THREE.Vector3(), bot = new THREE.Vector3(), q = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    const u = uv.getX(i), v = uv.getY(i);
    top.lerpVectors(a, b, u);
    bot.lerpVectors(d, c, u);
    q.lerpVectors(bot, top, v).sub(a); // local to the head corner (furl pivot)
    p.setXYZ(i, q.x, q.y, q.z);
    weights[i] = Math.sin(Math.PI * u) * Math.sin(Math.PI * v);
  }
  const mesh = finishSail(g, weights, bulgeDir.clone().normalize(), billow, material, name);
  mesh.position.copy(a);
  return mesh;
}

function finishSail(g, weights, dir, billow, material, name) {
  const mesh = new THREE.Mesh(g, material);
  mesh.name = name;
  mesh.userData.sail = {
    base: Float32Array.from(g.attributes.position.array),
    weights, dir, billow, phase: Math.random() * 10,
  };
  applySailShape(mesh, 0, 1);
  return mesh;
}

/** Animate the sail's belly. `fill` 0..1 = how much wind is in it. */
export function applySailShape(mesh, time, fill) {
  const { base, weights, dir, billow, phase } = mesh.userData.sail;
  const p = mesh.geometry.attributes.position;
  const breathe = 1 + 0.05 * Math.sin(time * 1.3 + phase) + 0.02 * Math.sin(time * 3.7 + phase * 2);
  const b = billow * fill * breathe;
  const uv = mesh.geometry.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const w = weights[i];
    // small ripple travelling across the loose bottom edge
    const flutter = (1 - uv.getY(i)) ** 3 * 0.06 * Math.sin(time * 5 + uv.getX(i) * 9 + phase);
    const k = w * b + flutter;
    p.setXYZ(i, base[i * 3] + dir.x * k, base[i * 3 + 1] + dir.y * k, base[i * 3 + 2] + dir.z * k);
  }
  p.needsUpdate = true;
  mesh.geometry.computeVertexNormals();
}

// ------------------------------------------------------------------ flag
/** Jolly Roger. Origin = top of the hoist (pole side); flies along local +X. */
export function createFlag(width, height, material, name) {
  const g = new THREE.PlaneGeometry(width, height, 24, 14);
  g.translate(width / 2, -height / 2, 0);
  const mesh = new THREE.Mesh(g, material);
  mesh.name = name;
  mesh.userData.flag = { base: Float32Array.from(g.attributes.position.array), width, phase: Math.random() * 6 };
  return mesh;
}

export function animateFlag(mesh, time, wind = 1) {
  const { base, width, phase } = mesh.userData.flag;
  const p = mesh.geometry.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = base[i * 3], y = base[i * 3 + 1];
    const t = x / width;
    const amp = (0.08 + 0.32 * t) * wind;
    const z = amp * Math.sin(x * 1.6 - time * 6 + phase) + amp * 0.35 * Math.sin(x * 3.1 + y * 1.2 - time * 9);
    const droop = (1 - wind) * t * t * 0.8;
    p.setXYZ(i, x * (1 - 0.04 * wind) , y - droop, z);
  }
  p.needsUpdate = true;
  mesh.geometry.computeVertexNormals();
}

// ------------------------------------------------------------------ cannon
const barrelProfile = [
  [0, -0.5], [0.12, -0.5], [0.16, -0.44], [0.12, -0.38], [0.27, -0.33], [0.28, -0.1],
  [0.25, -0.05], [0.26, 0.0], [0.24, 0.05], [0.2, 1.3], [0.22, 1.35], [0.2, 1.45],
  [0.19, 1.6], [0.23, 1.65], [0.23, 1.75], [0.12, 1.75], [0.12, 1.2],
].map(([r, y]) => new THREE.Vector2(r, y));

/**
 * Cannon on a wooden carriage, pointing along local +X.
 * Children: `barrel` (pivot at trunnions, rotate z to elevate), `muzzle` (Object3D at
 * the tip, use for smoke/flash/cannonball spawn), `carriage` (slide back for recoil).
 */
export function createCannon(mats, name) {
  const cannon = new THREE.Group();
  cannon.name = name;

  const carriage = new THREE.Group();
  carriage.name = 'carriage';
  cannon.add(carriage);
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.32, 0.8), mats.carriage);
  body.position.y = 0.3;
  carriage.add(body);
  for (const sx of [-0.4, 0.4]) {
    for (const sz of [-0.42, 0.42]) {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.08, 12), mats.iron);
      wheel.rotation.x = Math.PI / 2;
      wheel.position.set(sx, 0.17, sz);
      carriage.add(wheel);
    }
  }

  const barrel = new THREE.Group();
  barrel.name = 'barrel';
  barrel.position.set(0.1, 0.62, 0);
  carriage.add(barrel);
  const tube = new THREE.Mesh(new THREE.LatheGeometry(barrelProfile, 16), mats.cannonBarrel);
  tube.rotation.z = -Math.PI / 2; // lathe axis Y -> X
  barrel.add(tube);
  const trunnion = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.7, 8), mats.iron);
  trunnion.rotation.x = Math.PI / 2;
  barrel.add(trunnion);

  const muzzle = new THREE.Object3D();
  muzzle.name = 'muzzle';
  muzzle.position.set(1.8, 0, 0);
  barrel.add(muzzle);

  cannon.userData.muzzle = muzzle;
  cannon.userData.barrel = barrel;
  cannon.userData.carriage = carriage;
  return cannon;
}

/** Square iron-framed gun port, facing local +X (painted texture from the reference atlas). */
export function createGunport(mats) {
  const g = new THREE.Group();
  g.name = 'gunport';
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.78, 0.78), mats.gunport);
  plate.rotation.y = Math.PI / 2; // face +X
  plate.position.x = 0.04;
  g.add(plate);
  return g;
}

// ------------------------------------------------------------------ helm
/** Ship's wheel facing local +Z. Rotate `wheel.rotation.z` to steer. */
export function createWheel(mats) {
  const stand = new THREE.Group();
  stand.name = 'helm';
  for (const x of [-0.35, 0.35]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.3, 0.18), mats.redPaint);
    post.position.set(x, 0.65, -0.15);
    stand.add(post);
  }
  const axle = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.16, 0.5), mats.honeyWood);
  axle.position.set(0, 1.25, -0.15);
  stand.add(axle);

  const wheel = new THREE.Group();
  wheel.name = 'wheel';
  wheel.position.set(0, 1.25, 0.18);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.06, 8, 32), mats.honeyWood);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.2, 12), mats.gold);
  hub.rotation.x = Math.PI / 2;
  wheel.add(rim, hub);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const spoke = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 1.0, 6), mats.mastWood);
    spoke.position.set(Math.cos(a) * 0.5, Math.sin(a) * 0.5, 0);
    spoke.rotation.z = a - Math.PI / 2;
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.03, 0.24, 6), mats.mastWood);
    handle.position.set(Math.cos(a) * 0.92, Math.sin(a) * 0.92, 0);
    handle.rotation.z = a - Math.PI / 2;
    wheel.add(spoke, handle);
  }
  stand.add(wheel);
  stand.userData.wheel = wheel;
  return stand;
}

// ------------------------------------------------------------------ props
export function createLantern(mats, name) {
  const g = new THREE.Group();
  g.name = name;
  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.3, 6), mats.iron);
  cap.position.y = 0.55;
  const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.16, 0.5, 6), mats.glass);
  glass.position.y = 0.2;
  const bottom = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.12, 0.1, 6), mats.iron);
  bottom.position.y = -0.08;
  g.add(cap, glass, bottom);
  return g;
}

export function createBarrel(mats) {
  const g = new THREE.Group();
  g.name = 'barrel_prop';
  const pts = [];
  for (let i = 0; i <= 8; i++) {
    const t = i / 8;
    pts.push(new THREE.Vector2(0.3 + 0.06 * Math.sin(Math.PI * t), t * 0.9));
  }
  pts.unshift(new THREE.Vector2(0, 0));
  pts.push(new THREE.Vector2(0, 0.9));
  g.add(new THREE.Mesh(new THREE.LatheGeometry(pts, 16), mats.barrel));
  return g;
}

export function createCrate(mats, size = 0.8) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(size, size, size), mats.crate);
  m.name = 'crate';
  m.position.y = size / 2;
  const g = new THREE.Group();
  g.add(m);
  return g;
}

export function createCapstan(mats) {
  const g = new THREE.Group();
  g.name = 'capstan';
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.45, 1.0, 10), mats.honeyWood);
  drum.position.y = 0.5;
  const top = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.15, 10), mats.redPaint);
  top.position.y = 1.0;
  g.add(drum, top);
  for (let i = 0; i < 4; i++) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.08, 0.08), mats.mastWood);
    bar.position.y = 0.95;
    bar.rotation.y = (i / 4) * Math.PI;
    g.add(bar);
  }
  return g;
}

/** Simple anchor; origin at the ring (top of shank), hangs down. */
export function createAnchor(mats) {
  const g = new THREE.Group();
  g.name = 'anchor';
  const shank = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 2.0, 8), mats.iron);
  shank.position.y = -1.0;
  const stock = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.6, 8), mats.darkWood);
  stock.rotation.z = Math.PI / 2;
  stock.position.y = -0.25;
  const arms = new THREE.Mesh(new THREE.TorusGeometry(0.6, 0.07, 6, 16, Math.PI), mats.iron);
  arms.rotation.z = Math.PI;
  arms.rotation.y = Math.PI / 2;
  arms.position.y = -1.45;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.03, 6, 12), mats.iron);
  g.add(shank, stock, arms, ring);
  for (const sx of [-1, 1]) {
    const fluke = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.35, 4), mats.iron);
    fluke.position.set(0, -1.45, sx * 0.6);
    fluke.rotation.x = sx * -Math.PI * 0.1;
    g.add(fluke);
  }
  return g;
}

/** Spar (mast section, yard, boom) between two points. */
export function spar(a, b, r0, r1, material, name) {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length();
  const g = new THREE.CylinderGeometry(r1, r0, len, 10);
  const m = new THREE.Mesh(g, material);
  m.quaternion.setFromUnitVectors(UP, dir.normalize());
  m.position.copy(a).add(b).multiplyScalar(0.5);
  m.name = name;
  return m;
}

// ------------------------------------------------------------------ Red Hair style pieces
/**
 * Dragon figurehead: the painted cut-out stacked into thin layers so it has thickness.
 * Origin = bottom of the neck (where it joins the stem); the head points along local +Z.
 */
export function createFigurehead(mats, height = 7.2, thickness = 0.7, layers = 7) {
  const g = new THREE.Group();
  g.name = 'figurehead';
  const width = height * (630 / 840);
  const geo = new THREE.PlaneGeometry(width, height);
  // the neck's base sits ~72% across the image: put that point at the origin
  geo.translate(width * (0.72 - 0.5) * -1, height / 2, 0);
  for (let i = 0; i < layers; i++) {
    const m = new THREE.Mesh(geo, mats.figurehead);
    m.rotation.y = Math.PI / 2; // image's left edge (the snout) -> +Z
    m.position.x = (i / (layers - 1) - 0.5) * thickness;
    g.add(m);
  }
  // 3D horns sweeping out of the head, so the silhouette reads from the front too
  const headZ = (0.72 - 0.42) * width, headY = 0.8 * height;
  for (const side of [1, -1]) {
    const horn = new THREE.Group();
    horn.position.set(side * thickness * 0.45, headY, headZ);
    let p = new THREE.Vector3();
    const segs = 5;
    for (let i = 0; i < segs; i++) {
      const t = (i + 1) / segs;
      const q = new THREE.Vector3(side * (0.25 + 1.0 * t), 0.15 + 0.9 * t * t, -0.25 * t);
      const r0 = 0.24 * (1 - i / segs) + 0.03, r1 = 0.24 * (1 - t) + 0.02;
      horn.add(spar(p, q, r0, r1, mats.whitePaint, 'horn'));
      p = q;
    }
    g.add(horn);
  }
  return g;
}

/** Cream crescent scroll that curls on the bow (a stylized carved horn). */
export function createCrescent(mats, radius = 1.5) {
  const g = new THREE.Group();
  g.name = 'bow_crescent';
  const arc = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.26, 10, 32, Math.PI * 1.15), mats.cream);
  arc.rotation.z = -Math.PI * 0.6;
  const tip = new THREE.Mesh(new THREE.SphereGeometry(0.3, 12, 10), mats.cream);
  tip.position.set(Math.cos(-Math.PI * 0.6) * radius, Math.sin(-Math.PI * 0.6) * radius, 0);
  g.add(arc, tip);
  return g;
}

/** Potted palm tree (the reference ship carries a few on deck). */
export function createPalm(mats, height = 3.6, seed = 1) {
  let r = seed * 9301 + 49297;
  const rand = () => ((r = (r * 9301 + 49297) % 233280) / 233280);
  const g = new THREE.Group();
  g.name = 'palm';
  const pot = createBarrel(mats);
  pot.scale.set(1.05, 0.75, 1.05);
  g.add(pot);
  // gently curved trunk out of ringed segments
  const lean = new THREE.Vector3((rand() - 0.5) * 0.6, 1, (rand() - 0.5) * 0.6).normalize();
  let p = new THREE.Vector3(0, 0.6, 0);
  const segs = 7;
  for (let i = 0; i < segs; i++) {
    const t = (i + 1) / segs;
    const dir = lean.clone().lerp(new THREE.Vector3(lean.x * 2, 1, lean.z * 2).normalize(), t);
    const q = p.clone().addScaledVector(dir, height / segs);
    g.add(spar(p, q, 0.16 - i * 0.012, 0.13 - i * 0.012, mats.palmTrunk, 'palm_trunk'));
    p = q;
  }
  // fronds: bent planes radiating from the crown
  const n = 9;
  for (let i = 0; i < n; i++) {
    const L = 2.2 + rand() * 0.8;
    const geo = new THREE.PlaneGeometry(L, 0.75, 10, 1);
    geo.translate(L / 2, 0, 0);
    const pa = geo.attributes.position;
    for (let k = 0; k < pa.count; k++) {
      const x = pa.getX(k);
      pa.setY(k, pa.getY(k) * (1 - 0.4 * (x / L)));
      pa.setZ(k, -((x / L) ** 2) * L * 0.55); // droop
    }
    geo.rotateX(-Math.PI / 2);            // lay the frond flat; droop now points down
    geo.rotateZ(0.2 + rand() * 0.4);      // tilt it up from the crown
    geo.computeVertexNormals();
    const leaf = new THREE.Mesh(geo, mats.palmLeaf);
    const pivot = new THREE.Group();
    pivot.position.copy(p);
    pivot.rotation.y = (i / n) * Math.PI * 2 + rand() * 0.3;
    pivot.add(leaf);
    g.add(pivot);
  }
  return g;
}
