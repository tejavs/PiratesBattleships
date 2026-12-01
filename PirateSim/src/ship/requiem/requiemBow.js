// The Black Requiem's bow pieces, modelled in 3D from the references: the horned skull
// figurehead biting two crossed swords, and the white-and-red collar arcs round the bow.
import * as THREE from 'three';

const V = (x, y, z) => new THREE.Vector3(x, y, z);

/** A tube along `pts` whose radius runs r0 -> r1 (-> r0 again if `both`). */
export function taperTube(pts, r0, r1, mat, { segs = 48, radial = 10, both = false } = {}) {
  const curve = new THREE.CatmullRomCurve3(pts);
  const g = new THREE.TubeGeometry(curve, segs, 1, radial, false);
  const pos = g.attributes.position;
  const p = new THREE.Vector3();
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const k = both ? 1 - Math.abs(t * 2 - 1) : t;
    const r = r0 + (r1 - r0) * (both ? 1 - k : k);
    const c = curve.getPointAt(t);
    for (let j = 0; j <= radial; j++) {
      const idx = i * (radial + 1) + j;
      p.fromBufferAttribute(pos, idx).sub(c).multiplyScalar(r).add(c);
      pos.setXYZ(idx, p.x, p.y, p.z);
    }
  }
  g.computeVertexNormals();
  return new THREE.Mesh(g, mat);
}

function blob(parent, mat, [sx, sy, sz], [x, y, z], seg = 20) {
  const b = new THREE.Mesh(new THREE.SphereGeometry(1, seg, Math.round(seg * 0.7)), mat);
  b.scale.set(sx, sy, sz);
  b.position.set(x, y, z);
  parent.add(b);
  return b;
}

/** A katana along +X: blade, gold guard, dark red wrapped grip and pommel. Origin at the guard. */
function katana(m, blade = 3.2) {
  const g = new THREE.Group();
  const b = new THREE.Mesh(new THREE.BoxGeometry(blade, 0.1, 0.26), m.steel);
  b.position.x = -blade / 2;
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.4, 4).rotateZ(Math.PI / 2), m.steel);
  tip.scale.z = 0.4;
  tip.position.x = -blade - 0.18;
  const guard = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.1, 16).rotateZ(Math.PI / 2), m.gold);
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 1.1, 10).rotateZ(Math.PI / 2), m.grip);
  grip.position.x = 0.6;
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), m.gold);
  cap.position.x = 1.2;
  g.add(b, tip, guard, grip, cap);
  for (let k = 0; k < 4; k++) { // the criss-cross wrap
    const w = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.035, 5, 10).rotateY(Math.PI / 2), m.gold);
    w.position.x = 0.2 + k * 0.26;
    g.add(w);
  }
  return g;
}

/**
 * The figurehead, facing +Z: a big white skull with angry slanted eye sockets, a grin of square
 * teeth biting two crossed katanas (hilts sticking out to both sides), framed by a white
 * crescent of horn with grey horns inside it, rising to points above the skull. About 5 m across.
 */
export function buildSkullFigurehead(m) {
  const head = new THREE.Group();
  head.name = 'figurehead';
  blob(head, m.bone, [1.35, 1.25, 1.2], [0, 0.35, 0]);                       // cranium
  blob(head, m.bone, [1.05, 0.6, 0.95], [0, -0.62, 0.12]);                   // jaw / cheekbones
  for (const s of [1, -1]) {
    const eye = blob(head, m.socket, [0.42, 0.26, 0.2], [s * 0.5, 0.28, 1.0], 14); // angry slanted sockets
    eye.rotation.z = s * 0.38;
    const glint = blob(head, m.bone, [0.07, 0.07, 0.05], [s * 0.42, 0.25, 1.16], 8);
    glint.material = m.bone;
    blob(head, m.socket, [0.09, 0.13, 0.08], [s * 0.09, -0.12, 1.14], 8);      // nose holes
    const brow = blob(head, m.bone, [0.55, 0.12, 0.25], [s * 0.5, 0.58, 0.98], 12); // heavy brow ridge
    brow.rotation.z = s * 0.38;
  }
  // the grin: a dark slot with square teeth
  const mouth = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.34, 0.2), m.socket);
  mouth.position.set(0, -0.62, 0.98);
  head.add(mouth);
  for (let i = 0; i < 6; i++) {
    for (const [y, h] of [[-0.5, 0.13], [-0.74, 0.12]]) {
      const t = new THREE.Mesh(new THREE.BoxGeometry(0.17, h, 0.14), m.bone);
      t.position.set(-0.5 + i * 0.2, y, 1.05);
      head.add(t);
    }
  }
  // two katanas clenched in the teeth, crossing behind them
  for (const s of [1, -1]) {
    const k = katana(m);
    k.position.set(s * 1.55, -0.55 - s * 0.12, 0.7);
    k.rotation.set(0, s > 0 ? 0.25 : Math.PI - 0.25, s * 0.12);
    head.add(k);
  }
  // the horned crescent behind the skull: white outer rim, grey horns inside, points up
  const arc = (R, a0, a1, y0, z) => {
    const pts = [];
    for (let i = 0; i <= 24; i++) {
      const a = a0 + (a1 - a0) * (i / 24);
      pts.push(V(Math.cos(a) * R, y0 + Math.sin(a) * R * 1.02, z));
    }
    return pts;
  };
  const deg = Math.PI / 180;
  head.add(taperTube(arc(2.15, 58 * deg, -238 * deg, 0.2, -0.55), 0.1, 0.42, m.white, { both: true }));
  head.add(taperTube(arc(1.75, 64 * deg, -244 * deg, 0.35, -0.35), 0.06, 0.28, m.horn, { both: true }));
  return head;
}

/**
 * The white collar arcs sweeping from under the skull down and back round both bows, each with a
 * red stripe along it, and a red-and-gold sash down the stem. `y0` is the height under the skull.
 */
export function buildCollar(m, { HL, y0, halfWidthAt }) {
  const g = new THREE.Group();
  g.name = 'bow_collar';
  for (const s of [1, -1]) {
    const path = (lift, out) => [
      V(s * 0.3, y0 + lift, HL + 0.55 + out),
      V(s * 2.0, y0 - 0.5 + lift, HL - 0.15 + out),
      V(s * (halfWidthAt(0.86) + 0.3 + out), y0 - 1.25 + lift, HL * 0.86),
      V(s * (halfWidthAt(0.7) + 0.35 + out), y0 - 1.7 + lift, HL * 0.7),
    ];
    g.add(taperTube(path(0, 0), 0.42, 0.3, m.white, { segs: 40 }));
    g.add(taperTube(path(0.2, 0.18), 0.2, 0.14, m.red, { segs: 40 }));
    g.add(taperTube(path(-0.36, 0.1), 0.12, 0.09, m.gold, { segs: 40 }));
  }
  return g;
}
