import * as THREE from 'three';

// Procedural creature models for the Fish Storm. Each fish faces local +Z.
const base = import.meta.env.BASE_URL + 'textures/fish/';

export function createFishMaterials(renderer) {
  const loader = new THREE.TextureLoader();
  const aniso = renderer.capabilities.getMaxAnisotropy();
  const tex = (f, repeatV = 1) => {
    const t = loader.load(base + f);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(1, repeatV);
    t.anisotropy = aniso;
    return t;
  };
  return {
    koi: new THREE.MeshStandardMaterial({ map: tex('koi.webp'), roughness: 0.35, vertexColors: true }),
    koiFin: new THREE.MeshStandardMaterial({ color: 0xffb27a, roughness: 0.4, transparent: true, opacity: 0.85, side: THREE.DoubleSide }),
    shark: new THREE.MeshStandardMaterial({ map: tex('shark.webp'), roughness: 0.6, vertexColors: true }),
    sharkFin: new THREE.MeshStandardMaterial({ color: 0x6f7b86, roughness: 0.6, side: THREE.DoubleSide }),
    puffer: new THREE.MeshStandardMaterial({ map: tex('puffer.webp'), roughness: 0.45, emissive: 0x3aff6a, emissiveIntensity: 0.18 }),
    spike: new THREE.MeshStandardMaterial({ color: 0x5a2a70, roughness: 0.5 }),
    eye: new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.2 }),
    tooth: new THREE.MeshStandardMaterial({ color: 0xf4f0e2, roughness: 0.4 }),
    eel: new THREE.MeshStandardMaterial({ map: tex('eel.webp', 6), roughness: 0.4, vertexColors: true, emissive: 0x0a2a22 }),
    eelEye: new THREE.MeshStandardMaterial({ color: 0xffe14a, emissive: 0xffc000, emissiveIntensity: 2.5 }),
    eelFin: new THREE.MeshStandardMaterial({ color: 0x2f8f7a, roughness: 0.5, side: THREE.DoubleSide, transparent: true, opacity: 0.9 }),
    warn: new THREE.MeshBasicMaterial({ color: 0xff3355, transparent: true, opacity: 0.6, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }),
  };
}

/** Streamlined lathe body along +Z (tail at z = 0, nose at z = length) with top/belly vertex colours. */
function fishBody(length, radius, top, belly, shape = (t) => Math.sin(Math.PI * Math.pow(t, 0.7)) ** 0.8) {
  const pts = [];
  for (let i = 0; i <= 20; i++) {
    const t = i / 20;
    pts.push(new THREE.Vector2(Math.max(radius * shape(t), 0.001), t * length));
  }
  const g = new THREE.LatheGeometry(pts, 18);
  g.rotateX(Math.PI / 2); // lathe axis Y -> Z
  const pos = g.attributes.position;
  const col = new Float32Array(pos.count * 3);
  const a = new THREE.Color(top), b = new THREE.Color(belly), c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    c.copy(b).lerp(a, THREE.MathUtils.smoothstep(y, -radius * 0.3, radius * 0.3));
    col.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

function tri(a, b, c) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([...a, ...b, ...c], 3));
  g.computeVertexNormals();
  return g;
}

function eyes(group, mats, z, y, x, r) {
  for (const s of [1, -1]) {
    const e = new THREE.Mesh(new THREE.SphereGeometry(r, 8, 6), mats.eye);
    e.position.set(s * x, y, z);
    group.add(e);
  }
}

/** Koi: harmless (mostly) — orange and white, flowing fins. ~1.4 m (a big one). */
export function createKoi(mats) {
  const g = new THREE.Group();
  g.name = 'koi';
  const L = 1.4, R = 0.22;
  g.add(new THREE.Mesh(fishBody(L, R, 0xffffff, 0xffffff), mats.koi));
  g.add(new THREE.Mesh(tri([0, 0, 0.05], [0, 0.35, -0.35], [0, -0.35, -0.35]), mats.koiFin)); // tail
  g.add(new THREE.Mesh(tri([0, R * 0.9, 0.9], [0, R * 1.6, 0.6], [0, R * 0.9, 0.35]), mats.koiFin)); // dorsal
  eyes(g, mats, L * 0.88, R * 0.25, R * 0.55, 0.035);
  g.userData = { kind: 'koi', radius: 0.3, length: L };
  return g;
}

/** Shark: heavy hitter. ~3.4 m, grey back, white belly, tall dorsal fin. */
export function createShark(mats) {
  const g = new THREE.Group();
  g.name = 'shark';
  const L = 3.4, R = 0.45;
  g.add(new THREE.Mesh(fishBody(L, R, 0xffffff, 0xf4f1ea,
    (t) => Math.sin(Math.PI * Math.pow(t, 0.62)) ** 0.7), mats.shark));
  g.add(new THREE.Mesh(tri([0, 0, 0.15], [0, 0.95, -0.55], [0, 0.05, -0.1]), mats.sharkFin));   // upper tail lobe
  g.add(new THREE.Mesh(tri([0, 0, 0.15], [0, -0.55, -0.35], [0, 0.05, -0.1]), mats.sharkFin)); // lower lobe
  g.add(new THREE.Mesh(tri([0, R * 0.8, 2.1], [0, R * 0.8 + 0.75, 1.45], [0, R * 0.8, 1.2]), mats.sharkFin)); // dorsal
  for (const s of [1, -1]) {
    g.add(new THREE.Mesh(tri([s * R * 0.7, -R * 0.4, 2.3], [s * (R + 0.6), -R * 0.8, 1.7], [s * R * 0.7, -R * 0.4, 1.7]), mats.sharkFin));
  }
  eyes(g, mats, L * 0.86, R * 0.2, R * 0.5, 0.05);
  // a row of teeth under the snout
  for (let i = -3; i <= 3; i++) {
    const t = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.09, 4), mats.tooth);
    t.position.set(i * 0.05, -R * 0.35, L * 0.84 - Math.abs(i) * 0.02);
    t.rotation.x = Math.PI;
    g.add(t);
  }
  g.userData = { kind: 'shark', radius: 0.6, length: L };
  return g;
}

/** Pufferfish: poisonous — puffed, spiky, faint toxic glow. ~1 m across. */
export function createPuffer(mats) {
  const g = new THREE.Group();
  g.name = 'pufferfish';
  const R = 0.5;
  const body = new THREE.Mesh(new THREE.SphereGeometry(R, 20, 14), mats.puffer);
  body.scale.set(1, 0.92, 1.1);
  g.add(body);
  const spikeGeo = new THREE.ConeGeometry(0.045, 0.2, 5);
  const n = 46;
  for (let i = 0; i < n; i++) { // fibonacci sphere distribution
    const y = 1 - (2 * (i + 0.5)) / n;
    const r = Math.sqrt(1 - y * y);
    const a = i * 2.399963;
    const dir = new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r);
    const sp = new THREE.Mesh(spikeGeo, mats.spike);
    sp.position.copy(dir).multiplyScalar(R * 1.02);
    sp.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    g.add(sp);
  }
  g.add(new THREE.Mesh(tri([0, 0, -R * 0.9], [0, 0.25, -R - 0.3], [0, -0.25, -R - 0.3]), mats.spike));
  eyes(g, mats, R * 0.75, R * 0.35, R * 0.45, 0.07);
  g.userData = { kind: 'poison', radius: 0.6, length: 1 };
  return g;
}
