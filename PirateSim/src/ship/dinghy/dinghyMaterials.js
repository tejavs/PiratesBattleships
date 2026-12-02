import * as THREE from 'three';

// Textures cut from ArtSource/dinghy/atlas.png by tools/build_dinghy_textures.py
const base = import.meta.env.BASE_URL + 'textures/dinghy/';
let shared = null;

/** Driftwood Dinghy materials (boat, cargo, rower, spray), shared by every dinghy in the scene. */
export function createDinghyMaterials(renderer) {
  return (shared ??= build(renderer));
}

/** A white-and-navy striped knit (the rower's shirt), drawn in code. */
function stripes() {
  const c = document.createElement('canvas');
  c.width = 8; c.height = 64;
  const g = c.getContext('2d');
  for (let i = 0; i < 8; i++) {
    g.fillStyle = i % 2 ? '#22305a' : '#efeee8';
    g.fillRect(0, i * 8, 8, i % 2 ? 4 : 12);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(1, 2);
  return t;
}

function build(renderer) {
  const loader = new THREE.TextureLoader();
  const aniso = renderer.capabilities.getMaxAnisotropy();
  const tex = (file, { wrap = true, repeat = null } = {}) => {
    const t = loader.load(base + file);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = wrap ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
    if (repeat) t.repeat.set(...repeat);
    t.anisotropy = aniso;
    return t;
  };
  const std = (o) => new THREE.MeshStandardMaterial({ roughness: 0.8, ...o });
  const lit = (name, color, o = {}) => std({ name, color, emissive: color, emissiveIntensity: 0.25, ...o });
  const oakHull = tex('oak.webp', { repeat: [3, 4] });
  const oak = tex('oak.webp', { repeat: [1, 1] });
  const canvas = tex('canvas.webp', { repeat: [2, 2] });
  return {
    // boat: weathered, salt-stained oak (double-sided: the hull is one shell, planked inside and out)
    hull: std({ name: 'dinghy_hull', map: oakHull, emissiveMap: oakHull, emissive: 0xffffff, emissiveIntensity: 0.12, roughness: 0.85, side: THREE.DoubleSide }),
    wood: std({ name: 'dinghy_wood', map: oak, emissiveMap: oak, emissive: 0xffffff, emissiveIntensity: 0.12, roughness: 0.85 }),
    woodDark: std({ name: 'dinghy_wood_dark', map: oak, color: 0x9a8f84, roughness: 0.9 }),
    iron: std({ name: 'dinghy_iron', color: 0x6a4630, metalness: 0.5, roughness: 0.7 }),        // rusted barrel hoops
    rope: lit('dinghy_rope', 0xa88f62, { roughness: 1 }),
    canvas: std({ name: 'dinghy_canvas', map: canvas, color: 0xd8d0bc, roughness: 1 }),
    // rower (original): straw sun hat with a navy band, striped knit shirt, rolled khaki trousers
    straw: std({ name: 'dinghy_straw', map: tex('straw.webp', { repeat: [3, 1] }), emissive: 0x3a2c12, emissiveIntensity: 0.4, roughness: 0.95, side: THREE.DoubleSide }),
    band: lit('dinghy_hat_band', 0x1f2b4d, { roughness: 0.7 }),
    skin: lit('dinghy_skin', 0xc98e62, { roughness: 0.6 }),
    hair: lit('dinghy_hair', 0x3b2716, { roughness: 0.7 }),
    eyes: new THREE.MeshBasicMaterial({ name: 'dinghy_eyes', color: 0x1a120c }),
    shirt: std({ name: 'dinghy_shirt', map: stripes(), emissive: 0x404040, emissiveIntensity: 0.3, roughness: 0.85 }),
    trousers: std({ name: 'dinghy_trousers', map: canvas, color: 0xb89a6a, emissive: 0x2c2214, emissiveIntensity: 0.5, roughness: 0.95 }),
    scarf: lit('dinghy_scarf', 0xd8762a, { roughness: 0.8 }),
    sandals: lit('dinghy_sandals', 0x5a3a20, { roughness: 0.7 }),
    sprayMap: tex('spray.webp', { wrap: false }),
  };
}
