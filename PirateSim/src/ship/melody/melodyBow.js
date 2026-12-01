// The Queen's Melody bow pieces in 3D: the face
// figurehead, gold crowns, a candy cane and the sweet sticks on the forecastle.
import * as THREE from 'three';

let mats = null;

/** Diagonal two-colour stripes (candy cane, hat band, striped stick) as a canvas texture. */
function stripes(a, b, n = 10, diagonal = 1) {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = a;
  g.fillRect(0, 0, 256, 256);
  g.fillStyle = b;
  const w = 256 / n;
  for (let i = -n; i < n * 2; i += 2) {
    g.beginPath();
    g.moveTo(i * w, 0);
    g.lineTo((i + 1) * w, 0);
    g.lineTo((i + 1) * w + diagonal * 256, 256);
    g.lineTo(i * w + diagonal * 256, 256);
    g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

function materials() {
  if (mats) return mats;
  const toon = (color, o = {}) => new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.18, roughness: 0.5, ...o });
  const caneTex = stripes('#fff4f8', '#c8285e', 8, 0.6);
  caneTex.repeat.set(6, 1);
  const hatTex = stripes('#9af0d0', '#2aa886', 14, 0);
  const stickTex = stripes('#f4f8ff', '#5a8ad8', 6, 0.5);
  stickTex.repeat.set(4, 1);
  mats = {
    face: toon(0x86d4ec),
    mouth: toon(0x5a1c12, { emissiveIntensity: 0.05 }),
    lips: toon(0x2fbfa6),
    tongue: toon(0x6fe0c8),
    nose: toon(0x2fa890),
    eyeWhite: toon(0xffffff, { emissiveIntensity: 0.3 }),
    pupil: new THREE.MeshBasicMaterial({ color: 0x1c0c08 }),
    freckle: toon(0x5a3a9a, { emissiveIntensity: 0 }),
    hat: new THREE.MeshStandardMaterial({ map: hatTex, emissiveMap: hatTex, emissive: 0xffffff, emissiveIntensity: 0.18, roughness: 0.5, side: THREE.DoubleSide }),
    hatBand: toon(0x1d7a64),
    gold: new THREE.MeshStandardMaterial({ color: 0xf0c040, emissive: 0x6a4808, emissiveIntensity: 0.4, metalness: 0.6, roughness: 0.3 }),
    velvet: toon(0xa8123a),
    jewel: toon(0x40c8ff, { emissiveIntensity: 0.5 }),
    green: toon(0x9a5ae0),
    orange: toon(0x5ab8f0),
    ruff: toon(0xfdf6ea, { emissiveIntensity: 0.3 }),
    cane: new THREE.MeshStandardMaterial({ map: caneTex, emissiveMap: caneTex, emissive: 0xffffff, emissiveIntensity: 0.2, roughness: 0.35 }),
    stick: new THREE.MeshStandardMaterial({ map: stickTex, emissiveMap: stickTex, emissive: 0xffffff, emissiveIntensity: 0.2, roughness: 0.35 }),
    chocolate: toon(0x4a2214, { emissiveIntensity: 0.05, roughness: 0.3 }),
    biscuit: toon(0xe0b070),
  };
  return mats;
}

const blob = (parent, mat, [sx, sy, sz], [x, y, z], r = 1, seg = 20) => {
  const b = new THREE.Mesh(new THREE.SphereGeometry(r, seg, Math.round(seg * 0.7)), mat);
  b.scale.set(sx, sy, sz);
  b.position.set(x, y, z);
  parent.add(b);
  return b;
};

/** A gold crown: band, five spikes with pearls, red velvet cap, a jewel in front. Base at y = 0. */
export function buildCrown(radius = 1) {
  const m = materials();
  const g = new THREE.Group();
  g.name = 'crown';
  const band = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius * 0.95, radius * 0.55, 28, 1, true), m.gold);
  band.material = m.gold;
  band.position.y = radius * 0.27;
  const rim = new THREE.Mesh(new THREE.TorusGeometry(radius, radius * 0.08, 8, 28), m.gold);
  rim.rotation.x = Math.PI / 2;
  const cap = blob(g, m.velvet, [radius * 0.9, radius * 0.75, radius * 0.9], [0, radius * 0.5, 0]);
  cap.material = m.velvet;
  g.add(band, rim);
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2;
    const spike = new THREE.Mesh(new THREE.ConeGeometry(radius * 0.22, radius * 0.75, 8), m.gold);
    spike.position.set(Math.sin(a) * radius * 0.95, radius * 0.9, Math.cos(a) * radius * 0.95);
    const pearl = blob(g, m.gold, [1, 1, 1], [spike.position.x, radius * 1.32, spike.position.z], radius * 0.12, 10);
    g.add(spike, pearl);
  }
  blob(g, m.jewel, [1, 1, 0.6], [0, radius * 0.28, radius * 1.0], radius * 0.16, 10);
  const top = blob(g, m.gold, [1, 1, 1], [0, radius * 1.32, 0], radius * 0.16, 10);
  top.material = m.gold;
  return g;
}

/**
 * The Queen's Melody face figurehead, facing +Z: round sky-blue face with a huge open smile, teal lips,
 * a teal pointed nose, round eyes and freckles; a mint striped hat with a gold crown on top; a
 * collar of purple and sky-blue petals and a white ruff behind. About 5.5 m across.
 */
export function buildFigurehead() {
  const m = materials();
  const head = new THREE.Group();
  head.name = 'figurehead';
  blob(head, m.face, [1.75, 1.6, 1.25], [0, 0, 0]);                       // round face
  // a huge half-moon grin: dark mouth (lower half of an ellipsoid, flat on top) with pink lips round it
  const MW = 1.2, MH = 0.85, MY = -0.25;
  const mouth = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 14, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), m.mouth);
  mouth.scale.set(MW, MH, 0.5);
  mouth.position.set(0, MY, 1.02);
  head.add(mouth);
  const lipPts = [];
  for (let i = 0; i <= 24; i++) { // the grin: flat top lip, round bottom lip
    const a = Math.PI + (i / 24) * Math.PI;
    lipPts.push(new THREE.Vector3(Math.cos(a) * MW, MY + Math.sin(a) * MH, 1.2 + Math.sin(i / 24 * Math.PI) * 0.15));
  }
  lipPts.push(new THREE.Vector3(0, MY + 0.08, 1.32));
  const lips = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(lipPts, true), 64, 0.13, 8, true), m.lips);
  head.add(lips);
  blob(head, m.tongue, [0.7, 0.22, 0.3], [0, MY - MH * 0.72, 1.18]);
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.9, 12), m.nose);
  nose.rotation.x = Math.PI / 2;
  nose.position.set(0, 0.2, 1.55);
  head.add(nose);
  for (const s of [1, -1]) {
    blob(head, m.eyeWhite, [0.28, 0.3, 0.14], [s * 0.62, 0.6, 1.08]);
    blob(head, m.pupil, [0.13, 0.15, 0.08], [s * 0.6, 0.6, 1.2]);
    for (const [fx, fy] of [[0.95, 0.05], [1.12, -0.1], [0.95, -0.22]]) blob(head, m.freckle, [0.07, 0.07, 0.04], [s * fx, fy, 0.95], 1, 8);
  }
  // mint striped hat, tilted back, with a crown
  const hat = new THREE.Group();
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(2.7, 2.9, 0.4, 36), m.hat);
  brim.scale.z = 0.85;
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1.55, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2), m.hat);
  dome.position.y = 0.15;
  const band = new THREE.Mesh(new THREE.CylinderGeometry(1.58, 1.62, 0.35, 28, 1, true), m.hatBand);
  band.position.y = 0.32;
  hat.add(brim, dome, band);
  const crown = buildCrown(0.75);
  crown.position.y = 1.45;
  hat.add(crown);
  hat.position.set(0, 1.3, -0.15);
  hat.rotation.x = -0.22;
  head.add(hat);
  // collar of petals round the lower face, white ruff behind
  for (let k = 0; k < 9; k++) {
    const a = Math.PI * (1.08 + (0.84 * k) / 8);          // under the face, side to side
    const p = blob(head, k % 2 ? m.orange : m.green, [0.62, 0.5, 0.32], [Math.cos(a) * 1.9, Math.sin(a) * 1.75, 0.35]);
    p.rotation.z = a;
  }
  for (let k = 0; k < 14; k++) {
    const a = (k / 14) * Math.PI * 2;
    blob(head, m.ruff, [0.75, 0.75, 0.5], [Math.cos(a) * 2.05, Math.sin(a) * 1.9 - 0.2, -0.45]);
  }
  return head;
}

/** A 3D candy cane: a striped tube up `h` metres with a hook of radius `r` at the top. */
export function buildCandyCane(h = 5, r = 0.75, thick = 0.24) {
  const m = materials();
  const pts = [new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, h * 0.5, 0), new THREE.Vector3(0, h, 0)];
  for (let i = 1; i <= 8; i++) {
    const a = (i / 8) * Math.PI;
    pts.push(new THREE.Vector3(r - Math.cos(a) * r, h + Math.sin(a) * r, 0));
  }
  pts.push(new THREE.Vector3(2 * r, h - 0.6, 0));
  const g = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 64, thick, 12), m.cane);
  g.name = 'candy_cane';
  return g;
}

/** Chocolate-dipped biscuit sticks, a blue-and-white striped stick and a wafer sandwich. */
export function buildStickBundle(waferMat) {
  const m = materials();
  const g = new THREE.Group();
  g.name = 'sweet_sticks';
  for (const [x, z, h, tilt] of [[0, 0, 4.6, 0.08], [0.5, 0.3, 4.2, -0.05]]) { // chocolate sticks
    const s = new THREE.Group();
    const choc = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, h * 0.75, 10), m.chocolate);
    choc.position.y = h * 0.625;
    const bis = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, h * 0.25, 10), m.biscuit);
    bis.position.y = h * 0.125;
    s.add(choc, bis);
    s.position.set(x, 0, z);
    s.rotation.z = tilt;
    g.add(s);
  }
  const striped = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 4.8, 14), m.stick); // blue-white stick
  striped.position.set(1.3, 2.4, -0.1);
  striped.rotation.z = -0.12;
  g.add(striped);
  const wafer = new THREE.Group();                                          // wafer sandwich
  const slab = new THREE.Mesh(new THREE.BoxGeometry(1.5, 2.4, 0.22), waferMat);
  const slab2 = slab.clone();
  slab.position.z = 0.22;
  slab2.position.z = -0.22;
  const cream = new THREE.Mesh(new THREE.BoxGeometry(1.4, 2.3, 0.24), materials().ruff);
  wafer.add(slab, slab2, cream);
  wafer.position.set(2.5, 1.5, 0);
  wafer.rotation.z = -0.3;
  g.add(wafer);
  return g;
}
