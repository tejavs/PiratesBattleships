import * as THREE from 'three';

// Textures cut from ArtSource/requiem by tools/build_requiem_textures.py
const base = import.meta.env.BASE_URL + 'textures/requiem/';
let shared = null;

/** Black Requiem materials, shared by every one in the scene. */
export function createRequiemMaterials(renderer) {
  return (shared ??= build(renderer));
}

/** Log end grain: pale beige growth rings, a dark heart and split cracks (canvas). */
function endGrain() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#e2c48c';
  g.beginPath(); g.arc(128, 128, 128, 0, Math.PI * 2); g.fill();
  for (let r = 120; r > 8; r -= 11 + Math.random() * 5) {
    g.strokeStyle = r > 110 ? '#8a5a2c' : '#b8925a';
    g.lineWidth = r > 110 ? 10 : 3 + Math.random() * 2;
    g.beginPath(); g.arc(128 + Math.random() * 3, 128 + Math.random() * 3, r, 0, Math.PI * 2); g.stroke();
  }
  g.strokeStyle = '#6a4220';
  g.lineWidth = 3;
  for (let k = 0; k < 5; k++) { // radial cracks
    const a = Math.random() * Math.PI * 2;
    g.beginPath(); g.moveTo(128 + Math.cos(a) * 20, 128 + Math.sin(a) * 20);
    g.lineTo(128 + Math.cos(a + 0.05) * (60 + Math.random() * 50), 128 + Math.sin(a + 0.05) * (60 + Math.random() * 50)); g.stroke();
  }
  g.fillStyle = '#7a5228';
  g.beginPath(); g.arc(128, 128, 9, 0, Math.PI * 2); g.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** The stern of the cabin: navy planks, a row of blue windows, gold medallion and white swirls. */
function sternFace() {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#1d2342';
  g.fillRect(0, 0, 512, 256);
  g.strokeStyle = 'rgba(0,0,0,0.35)';
  g.lineWidth = 2;
  for (let y = 18; y < 256; y += 22) { g.beginPath(); g.moveTo(0, y); g.lineTo(512, y); g.stroke(); }
  // white swirls + gold medallion along the top
  g.strokeStyle = '#f2efe6';
  g.lineWidth = 7;
  for (const s of [-1, 1]) {
    g.beginPath();
    g.arc(256 + s * 62, 44, 18, s > 0 ? Math.PI : 0, s > 0 ? Math.PI * 2.6 : -Math.PI * 1.6, s < 0);
    g.stroke();
  }
  g.fillStyle = '#e8b840';
  g.beginPath(); g.arc(256, 42, 20, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#b07818';
  for (let k = 0; k < 8; k++) { g.beginPath(); g.arc(256 + Math.cos(k * 0.785) * 11, 42 + Math.sin(k * 0.785) * 11, 4, 0, Math.PI * 2); g.fill(); }
  // windows: pale blue panes in gold-edged dark frames
  for (let i = 0; i < 5; i++) {
    const x = 66 + i * 80;
    g.fillStyle = '#0c1024';
    g.fillRect(x - 4, 92, 58, 102);
    g.fillStyle = '#7ec8f0';
    g.fillRect(x, 96, 50, 94);
    g.fillStyle = '#b8e4ff';
    g.fillRect(x + 4, 100, 18, 40);
    g.strokeStyle = '#0c1024';
    g.lineWidth = 5;
    g.beginPath(); g.moveTo(x + 25, 96); g.lineTo(x + 25, 190); g.moveTo(x, 143); g.lineTo(x + 50, 143); g.stroke();
  }
  // gold studded band along the bottom
  g.fillStyle = '#c89a3a';
  g.fillRect(0, 214, 512, 22);
  g.fillStyle = '#fff0b0';
  for (let x = 8; x < 512; x += 16) { g.beginPath(); g.arc(x, 225, 4, 0, Math.PI * 2); g.fill(); }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function build(renderer) {
  const loader = new THREE.TextureLoader();
  const aniso = renderer.capabilities.getMaxAnisotropy();
  const loaded = new Map();
  const tex = (file, wrap = false, repeat = null) => {
    if (!loaded.has(file)) {
      const entry = { clones: [] };
      entry.base = loader.load(base + file, () => entry.clones.forEach((c) => (c.needsUpdate = true)));
      loaded.set(file, entry);
    }
    const e = loaded.get(file);
    const t = e.base.clone();
    e.clones.push(t);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = wrap ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
    if (repeat) t.repeat.set(...repeat);
    t.anisotropy = aniso;
    return t;
  };
  // cartoon look: a little self-light so the dark navy paint doesn't drown in shadow
  const std = (o) => new THREE.MeshStandardMaterial({ roughness: 0.7, ...o });
  const lit = (name, file, o = {}) => {
    const map = tex(file, o.wrap ?? false, o.repeat);
    return std({ name, map, emissiveMap: map, emissive: 0xffffff, emissiveIntensity: o.glow ?? 0.15, side: THREE.DoubleSide, ...o.extra });
  };
  const card = (name, file, o = {}) => {
    const map = tex(file, o.wrap ?? false, o.repeat);
    return std({ name, map, emissiveMap: map, emissive: 0xffffff, emissiveIntensity: o.glow ?? 0.18, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.8, ...o.extra });
  };
  const grain = endGrain();
  const stern = sternFace();
  const toon = (name, color, glow = 0.15, o = {}) => std({ name, color, emissive: color, emissiveIntensity: glow, side: THREE.DoubleSide, ...o });

  return {
    planks: lit('requiem_planks', 'hull_planks.webp', { wrap: true }),
    trimGold: lit('requiem_trim_gold', 'trim_gold.webp', { wrap: true, glow: 0.25 }),
    deck: lit('requiem_deck', 'deck.webp', { wrap: true, glow: 0.2 }),
    rail: card('requiem_rail', 'rail.webp', { wrap: true }),
    bark: lit('requiem_bark', 'log_bark.webp', { wrap: true, repeat: [3, 3], glow: 0.3 }),
    endGrain: std({ name: 'requiem_end_grain', map: grain, emissiveMap: grain, emissive: 0xffffff, emissiveIntensity: 0.15, roughness: 0.9 }),
    port: card('requiem_port', 'port.webp'),
    quarter: card('requiem_quarter', 'quarter.webp'),
    cabinWall: card('requiem_cabin', 'cabin.webp'),
    sternFace: std({ name: 'requiem_stern_face', map: stern, emissiveMap: stern, emissive: 0xffffff, emissiveIntensity: 0.2, side: THREE.DoubleSide }),
    sailTop: card('requiem_sail_top', 'sail_top.webp'),
    sailRequiem: card('requiem_sail_requiem', 'sail_requiem.webp'),
    sailJolly: card('requiem_sail_jolly', 'sail_jolly.webp'),
    sailBottom: card('requiem_sail_bottom', 'sail_bottom.webp'),
    lateenYellow: card('requiem_lateen_yellow', 'lateen_yellow.webp', { glow: 0.25 }),
    lateenBlack: card('requiem_lateen_black', 'lateen_black.webp'),
    ropeLadder: card('requiem_rope_ladder', 'rope_ladder.webp', { extra: { roughness: 1 } }),
    mast: lit('requiem_mast', 'mast.webp', { wrap: true, repeat: [1, 3] }),
    flag: card('requiem_flag', 'flag.webp'),
    navy: toon('requiem_navy', 0x1c2340, 0.12),
    white: toon('requiem_white', 0xf0ece2, 0.22, { roughness: 0.5 }),
    red: toon('requiem_red', 0x9a1820, 0.15, { roughness: 0.5 }),
    gold: std({ name: 'requiem_gold', color: 0xe8b840, emissive: 0x6a4808, emissiveIntensity: 0.4, metalness: 0.55, roughness: 0.35 }),
    yard: toon('requiem_yard', 0x8a5a56, 0.12),
    rope: toon('requiem_rope', 0xc9a66b, 0.15, { roughness: 0.95 }),
    bone: toon('requiem_bone', 0xf4f0e6, 0.28, { roughness: 0.45 }),
    socket: new THREE.MeshBasicMaterial({ name: 'requiem_socket', color: 0x14141c }),
    horn: toon('requiem_horn', 0x56565e, 0.12, { roughness: 0.4 }),
    steel: std({ name: 'requiem_steel', color: 0xe4e8ee, emissive: 0x8a929c, emissiveIntensity: 0.5, metalness: 0.4, roughness: 0.3 }),
    grip: toon('requiem_grip', 0x6a1a1c, 0.1),
  };
}
