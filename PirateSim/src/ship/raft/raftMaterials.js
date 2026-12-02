import * as THREE from 'three';

// Textures cut from ArtSource/raft/atlas.png by tools/build_raft_textures.py
const base = import.meta.env.BASE_URL + 'textures/raft/';
let shared = null;

/** Coffin Boat materials (boat, throne, sail, candles, rider), shared by every one in the scene. */
export function createRaftMaterials(renderer) {
  return (shared ??= build(renderer));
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
  const woodHull = tex('wood.webp', { repeat: [1, 3] });
  woodHull.rotation = Math.PI / 2; // the grain runs along the boat
  const wood = tex('wood.webp');
  const gold = tex('gold.webp', { repeat: [2, 1] });
  const velvet = tex('velvet.webp');
  return {
    hull: std({ name: 'raft_hull', map: woodHull, color: 0xb8b8b8, emissive: 0x15171a, emissiveIntensity: 1, roughness: 0.85, side: THREE.DoubleSide }),
    wood: std({ name: 'raft_wood', map: wood, color: 0xb0b0b0, emissive: 0x15171a, emissiveIntensity: 1, roughness: 0.85 }),
    gold: std({ name: 'raft_gold', map: gold, emissiveMap: gold, emissive: 0xffffff, emissiveIntensity: 0.15, metalness: 0.75, roughness: 0.35 }),
    velvet: std({ name: 'raft_velvet', map: velvet, emissive: 0x2a0610, emissiveIntensity: 0.6, roughness: 1 }),
    sail: std({ name: 'raft_sail', map: tex('canvas.webp', { repeat: [3, 2] }), color: 0x777777, emissive: 0x101010, emissiveIntensity: 1, roughness: 1, side: THREE.DoubleSide }),
    wax: lit('raft_wax', 0xe9ead9, { roughness: 0.5, emissiveIntensity: 0.35 }),
    flameMap: tex('flame.webp', { wrap: false }),
    // rider (original): silver hair, charcoal long coat lined with burgundy velvet, black leather
    skin: lit('raft_skin', 0xd2a582, { roughness: 0.6 }),
    hair: lit('raft_hair', 0xd8dade, { roughness: 0.5, emissiveIntensity: 0.35 }),
    eyes: new THREE.MeshBasicMaterial({ name: 'raft_eyes', color: 0x10141a }),
    coat: lit('raft_coat', 0x2c2f36, { roughness: 0.75, side: THREE.DoubleSide }),
    lining: std({ name: 'raft_lining', map: velvet, emissive: 0x3a0812, emissiveIntensity: 0.6, roughness: 1, side: THREE.DoubleSide }),
    shirt: lit('raft_shirt', 0xa8a398, { roughness: 0.8 }),
    leather: std({ name: 'raft_leather', map: tex('leather.webp'), color: 0x9a9a9a, emissive: 0x0c0c0c, emissiveIntensity: 1, roughness: 0.45 }),
    blade: std({ name: 'raft_blade', color: 0x16171b, metalness: 0.8, roughness: 0.28, emissive: 0x08090c, emissiveIntensity: 1 }),
    grip: lit('raft_grip', 0xe6e4dc, { roughness: 0.7 }),
    gem: lit('raft_gem', 0x2747e8, { roughness: 0.2, metalness: 0.3, emissiveIntensity: 0.5 }),
    steel: std({ name: 'raft_steel', color: 0xc8ccd2, metalness: 0.85, roughness: 0.25, emissive: 0x30343a, emissiveIntensity: 0.6 }),
  };
}
