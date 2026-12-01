import * as THREE from 'three';

// Textures cut from ArtSource/sovereign by tools/build_sovereign_textures.py
const base = import.meta.env.BASE_URL + 'textures/sovereign/';
let shared = null;

/** Crimson Sovereign materials, shared by every Crimson Sovereign in the scene. */
export function createSovereignMaterials(renderer) {
  return (shared ??= build(renderer));
}

function build(renderer) {
  const loader = new THREE.TextureLoader();
  const aniso = renderer.capabilities.getMaxAnisotropy();
  const loaded = new Map();
  const tex = (file, wrap = false) => {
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
    t.anisotropy = aniso;
    return t;
  };
  const std = (o) => new THREE.MeshStandardMaterial({ roughness: 0.8, ...o });
  const card = (name, file, o = {}) => std({ name, map: tex(file), alphaTest: 0.45, side: THREE.DoubleSide, ...o });
  const canvas = (name, file, side = THREE.DoubleSide, mirror = false) => {
    const map = tex(file);
    if (mirror) { // un-mirror lettering seen from the back of the sail
      map.wrapS = THREE.RepeatWrapping;
      map.repeat.x = -1;
      map.offset.x = 1;
    }
    return std({ name, map, emissiveMap: map, emissive: 0xffffff, emissiveIntensity: 0.22, side, roughness: 0.95 });
  };

  return {
    hull: std({ name: 'sovereign_hull', map: tex('planks_red.webp', true), vertexColors: true, side: THREE.DoubleSide }),
    deck: std({ name: 'sovereign_deck', map: tex('deck_planks.webp', true), side: THREE.DoubleSide }),
    wall: std({ name: 'sovereign_wall', map: tex('planks_red.webp', true), side: THREE.DoubleSide }),
    bandGold: std({ name: 'sovereign_band_gold', map: tex('band_gold.webp', true), roughness: 0.5, metalness: 0.3, side: THREE.DoubleSide }),
    bandGoldB: std({ name: 'sovereign_band_gold_b', map: tex('band_gold_b.webp', true), roughness: 0.5, metalness: 0.3, side: THREE.DoubleSide }),
    gold: std({ name: 'sovereign_gold', color: 0xd8a640, metalness: 0.65, roughness: 0.35 }),
    rib: std({ name: 'sovereign_rib', color: 0x4c1a16, roughness: 0.75 }),
    dark: std({ name: 'sovereign_dark', color: 0x120806, roughness: 1, side: THREE.DoubleSide }),
    crimson: std({ name: 'sovereign_crimson', color: 0x8e1a26, roughness: 0.5, metalness: 0.2 }),
    gunport: std({ name: 'sovereign_gunport', map: tex('gunport.webp'), roughness: 0.6 }),
    stern: std({ name: 'sovereign_stern_gallery', map: tex('stern_gallery.webp'), emissive: 0x3a2008, emissiveIntensity: 0.3, side: THREE.DoubleSide }),
    wheelPlaque: std({ name: 'sovereign_wheel_plaque', map: tex('wheel_plaque.webp') }),
    anchorPlaque: std({ name: 'sovereign_anchor_plaque', map: tex('anchor_plaque.webp') }),
    mermaid: card('sovereign_mermaid', 'mermaid.webp', { metalness: 0.3, roughness: 0.45 }),
    egg: std({ name: 'sovereign_egg', map: tex('egg.webp'), roughness: 0.4 }),
    sailCrown: canvas('sovereign_sail_crown', 'sail_crown.webp', THREE.FrontSide),
    sailCrownBack: canvas('sovereign_sail_crown_back', 'sail_crown.webp', THREE.BackSide, true),
    sailSkull: canvas('sovereign_sail_skull', 'sail_skull.webp'),
    sailPlain: canvas('sovereign_sail_plain', 'sail_plain.webp'),
    flag: card('sovereign_flag', 'flag_crown.webp'),
    mast: std({ name: 'sovereign_mast', color: 0x7a4c2a, roughness: 0.75 }),
    topWood: std({ name: 'sovereign_top_wood', map: tex('deck_planks.webp', true) }),
  };
}
