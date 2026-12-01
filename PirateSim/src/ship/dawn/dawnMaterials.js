import * as THREE from 'three';

// Textures cut from ArtSource/dawn by tools/build_dawn_textures.py
const base = import.meta.env.BASE_URL + 'textures/dawn/';
let shared = null;

/** Dawn materials, shared by every Dawn in the scene. */
export function createDawnMaterials(renderer) {
  return (shared ??= build(renderer));
}

function build(renderer) {
  const loader = new THREE.TextureLoader();
  const aniso = renderer.capabilities.getMaxAnisotropy();
  const loaded = new Map();
  const tex = (file, { wrap = false, repeat } = {}) => {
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
  const std = (o) => new THREE.MeshStandardMaterial({ roughness: 0.8, ...o });
  const card = (name, file, o = {}) => std({ name, map: tex(file), alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.85, ...o });
  const canvas = (name, file) => {
    const map = tex(file);
    return std({ name, map, emissiveMap: map, emissive: 0xffffff, emissiveIntensity: 0.3, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.95 });
  };

  return {
    hull: std({ name: 'dawn_hull', map: tex('planks.webp', { wrap: true }), vertexColors: true, side: THREE.DoubleSide }),
    planks: std({ name: 'dawn_planks', map: tex('planks.webp', { wrap: true }), side: THREE.DoubleSide }),
    grass: std({ name: 'dawn_lawn', map: tex('grass.webp', { wrap: true }), roughness: 1, side: THREE.DoubleSide }),
    bandPorts: std({ name: 'dawn_porthole_band', map: tex('band_portholes.webp', { wrap: true }), roughness: 0.55, side: THREE.DoubleSide }),
    blackBand: std({ name: 'dawn_black_band', map: tex('black_band.webp', { wrap: true }), roughness: 0.5, metalness: 0.2, side: THREE.DoubleSide }),
    redPlain: std({ name: 'dawn_red', map: tex('red_plain.webp', { wrap: true }), roughness: 0.6, side: THREE.DoubleSide }),
    bowPanel: std({ name: 'dawn_bow_panel', map: tex('bow_panel.webp'), roughness: 0.6, side: THREE.DoubleSide }),
    white: std({ name: 'dawn_white', color: 0xf4eee0, roughness: 0.55, side: THREE.DoubleSide }),
    cream: std({ name: 'dawn_cream', color: 0xf4efe2, roughness: 0.6 }),
    black: std({ name: 'dawn_black', color: 0x1e1e22, roughness: 0.5 }),
    gold: std({ name: 'dawn_gold', color: 0xe0a83a, metalness: 0.6, roughness: 0.35 }),
    iron: std({ name: 'dawn_iron', color: 0x34343a, metalness: 0.7, roughness: 0.4 }),
    cabinUpper: std({ name: 'dawn_cabin_upper', map: tex('cabin_upper.webp'), emissive: 0x200804, emissiveIntensity: 0.3 }),
    cabinRight: std({ name: 'dawn_cabin_right', map: tex('cabin_right.webp'), emissive: 0x200804, emissiveIntensity: 0.3 }),
    woodWall: std({ name: 'dawn_wood_wall', map: tex('wood_wall.webp'), side: THREE.DoubleSide }),
    drum: std({ name: 'dawn_drum', map: tex('drum.webp', { wrap: true, repeat: [3, 1] }), emissive: 0x101820, emissiveIntensity: 0.3 }),
    railing: std({ name: 'dawn_railing', map: tex('railing.webp', { wrap: true }), alphaTest: 0.4, side: THREE.DoubleSide }),
    mast: std({ name: 'dawn_mast', map: tex('mast.webp') }),
    mastLight: std({ name: 'dawn_mast_light', map: tex('mast_light.webp') }),
    dome: std({ name: 'dawn_dome', map: tex('dome.webp'), roughness: 0.4, side: THREE.DoubleSide }),
    emblem: card('dawn_emblem_one', 'emblem_one.webp', { roughness: 0.5 }),
    lionBack: card('dawn_lion_back', 'lion_back.webp', { roughness: 0.6 }),
    mane: std({ name: 'dawn_mane', color: 0xf07a1e, roughness: 0.6 }),
    ropeLadder: card('dawn_rope_ladder', 'rope_ladder.webp', { roughness: 1 }),
    bush: card('dawn_bush', 'bush.webp'),
    palm: card('dawn_palm', 'palm.webp'),
    sailJolly: canvas('dawn_sail_jolly', 'sail_jolly.webp'),
    sailStripes: canvas('dawn_sail_stripes', 'sail_stripes.webp'),
    sailPlain: canvas('dawn_sail_plain', 'sail_plain.webp'),
    sailBone: canvas('dawn_sail_bone', 'sail_bone.webp'),
    flag: std({ name: 'dawn_flag', map: tex('flag_jolly.webp'), side: THREE.DoubleSide, roughness: 0.9 }),
    window: std({ name: 'dawn_window', color: 0x203040, emissive: 0x4a6a8a, emissiveIntensity: 0.4 }),
  };
}
