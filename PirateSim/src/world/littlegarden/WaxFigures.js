import * as THREE from 'three';

/**
 * The three captives stuck on top of Mr. 3's candle cake, half coated in wax:
 *   'swordsman' – short green hair, white shirt, dark-green belly band, black trousers; a wide
 *                 stance with a sword in each hand thrust out and a third held in the teeth.
 *   'navigator' – orange bob, white-and-blue top, short skirt; one arm up shielding her face.
 *   'princess'  – long light-blue hair in a high ponytail, pale top, dark trousers; arms half raised.
 * Human scale (about 1.8 m), origin between the feet, facing +Z.
 */
const m = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, ...o });
const cyl = (r0, r1, h, mat, n = 10) => new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, h, n), mat);
const ball = (r, mat, n = 12) => new THREE.Mesh(new THREE.SphereGeometry(r, n, Math.max(6, n - 4)), mat);
const box = (w, h, d, mat) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
const at = (o, x, y, z) => { o.position.set(x, y, z); return o; };

const LOOKS = {
  swordsman: { hair: 0x3f9a4a, top: 0xf2f0ea, band: 0x2f5a32, bottom: 0x1c1c22, shoes: 0x2a2018, skin: 0xd6a27a },
  navigator: { hair: 0xf08a2a, top: 0xf4f4f4, stripe: 0x3a6ac0, bottom: 0x3a6ac0, shoes: 0x7a4a2a, skin: 0xf0c4a0 },
  princess: { hair: 0x7ec8e8, top: 0xf2e8d4, bottom: 0x2a3550, shoes: 0x5a3a2a, skin: 0xf2c8a6 },
};

function sword(handle = 0x222222) {
  const s = new THREE.Group();
  const steel = m(0xdfe4ea, { metalness: 0.9, roughness: 0.2 });
  s.add(at(cyl(0.022, 0.022, 0.22, m(handle), 6), 0, 0, 0));            // grip, centred on the hand
  s.add(at(cyl(0.05, 0.05, 0.015, m(0xc9a040, { metalness: 0.8 }), 10), 0, -0.12, 0)); // guard
  s.add(at(box(0.012, 0.95, 0.035, steel), 0, -0.6, 0));                // blade runs on along -Y
  return s;
}

export function waxFigure(kind) {
  const L = LOOKS[kind];
  const M = {
    skin: m(L.skin), hair: m(L.hair, { roughness: 0.9 }), top: m(L.top), bottom: m(L.bottom), shoes: m(L.shoes),
    band: m(L.band ?? L.top), stripe: m(L.stripe ?? L.top), dark: m(0x15100c),
    wax: m(0xfffbf0, { roughness: 0.25, transparent: true, opacity: 0.6, depthWrite: false }),
  };
  const g = new THREE.Group();
  const wide = kind === 'swordsman' ? 0.32 : 0.06;

  // legs
  for (const sx of [-1, 1]) {
    const leg = at(new THREE.Group(), sx * 0.1, 0.92, 0);
    leg.rotation.z = sx * wide;
    const skirt = kind === 'navigator';
    leg.add(at(cyl(0.075, 0.06, 0.82, skirt ? M.skin : M.bottom), 0, -0.42, 0));
    leg.add(at(box(0.11, 0.08, 0.24, M.shoes), 0, -0.86, 0.05));
    g.add(leg);
  }
  // torso
  if (kind === 'navigator') {
    g.add(at(cyl(0.15, 0.25, 0.3, M.bottom, 14), 0, 0.88, 0)); // skirt
    g.add(at(cyl(0.15, 0.14, 0.45, M.top, 14), 0, 1.22, 0));
    for (const y of [1.12, 1.24, 1.36]) g.add(at(cyl(0.152, 0.152, 0.03, M.stripe, 14), 0, y, 0));
  } else {
    g.add(at(cyl(0.15, 0.13, 0.18, M.bottom, 14), 0, 0.98, 0)); // hips
    g.add(at(cyl(kind === 'swordsman' ? 0.18 : 0.15, 0.15, 0.48, M.top, 14), 0, 1.3, 0));
    if (kind === 'swordsman') g.add(at(cyl(0.158, 0.158, 0.16, M.band, 14), 0, 1.1, 0)); // belly band
  }
  // head and hair
  g.add(at(cyl(0.045, 0.05, 0.1, M.skin), 0, 1.57, 0));
  g.add(at(ball(0.115, M.skin), 0, 1.7, 0.01));
  for (const sx of [-1, 1]) g.add(at(ball(0.016, M.dark, 6), sx * 0.04, 1.72, 0.11));
  const cap = ball(0.122, M.hair); cap.scale.set(1, kind === 'swordsman' ? 0.62 : 0.75, 1); g.add(at(cap, 0, 1.75, -0.01));
  if (kind === 'swordsman') for (let i = 0; i < 6; i++) { // short spiky crop
    const sp = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.09, 5), M.hair);
    const a = (i / 6) * Math.PI * 2; sp.position.set(Math.cos(a) * 0.07, 1.83, Math.sin(a) * 0.07); sp.rotation.set(Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5); g.add(sp);
  }
  if (kind === 'navigator') { const bob = cyl(0.13, 0.15, 0.2, M.hair, 14); g.add(at(bob, 0, 1.64, -0.02)); }
  if (kind === 'princess') {
    g.add(at(ball(0.05, M.hair, 8), 0, 1.86, -0.08)); // tie
    const tail = cyl(0.06, 0.03, 0.75, M.hair, 8); tail.rotation.x = 0.18; g.add(at(tail, 0, 1.5, -0.18));
  }

  // arms: shoulder pivots, the arm hangs along -Y; rotation.z swings it out, rotation.x forward
  const arms = [];
  for (const sx of [-1, 1]) {
    const sh = at(new THREE.Group(), sx * 0.21, 1.48, 0);
    const bare = kind !== 'swordsman';
    sh.add(at(cyl(0.05, 0.045, 0.3, bare ? M.skin : M.top), 0, -0.15, 0));
    sh.add(at(cyl(0.045, 0.04, 0.28, M.skin), 0, -0.43, 0));
    const hand = at(new THREE.Group(), 0, -0.6, 0);
    hand.add(ball(0.045, M.skin, 8));
    sh.add(hand);
    g.add(sh);
    arms.push({ sh, hand, sx });
  }
  if (kind === 'swordsman') {
    // battle stance: both arms out and forward, blades carrying on past the fists
    for (const { sh, hand, sx } of arms) { sh.rotation.set(-1.25, 0, sx * 0.55); hand.rotation.x = -1.0; hand.add(sword(sx < 0 ? 0x2a2a2a : 0xe8e8e8)); }
    const bite = sword(0x8a1a1a); bite.rotation.z = Math.PI / 2; // third sword held in the teeth, blade to his left
    g.add(at(bite, 0.12, 1.66, 0.13));
    const kerchief = box(0.1, 0.05, 0.06, M.dark); g.add(at(kerchief, -0.27, 1.38, 0)); // knotted round the arm
  } else if (kind === 'navigator') {
    arms[0].sh.rotation.set(-2.3, 0, -0.35); // shielding her face from the wax
    arms[1].sh.rotation.set(-0.4, 0, 0.35);
  } else {
    arms[0].sh.rotation.set(-1.0, 0, -0.5);
    arms[1].sh.rotation.set(-1.0, 0, 0.5);
  }

  // the wax creeping up: a glossy shell round the legs and drips on the shoulders and head
  const shell = cyl(0.26, 0.34, 0.85, M.wax, 16); g.add(at(shell, 0, 0.42, 0));
  for (const [x, y, z, s] of [[0.2, 1.47, 0.02, 0.06], [-0.18, 1.48, -0.03, 0.05], [0.03, 1.84, 0.02, 0.07], [0, 1.3, 0.16, 0.05]]) {
    const d = ball(s, M.wax, 8); d.scale.y = 1.6; g.add(at(d, x, y, z));
  }
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return g;
}
