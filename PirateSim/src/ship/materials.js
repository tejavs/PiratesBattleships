import * as THREE from 'three';

// Textures cut from ArtSource/tempest by tools/build_tempest_textures.py
const base = import.meta.env.BASE_URL + 'textures/tempest/';

/** All ship materials (Red Hair style), created once and shared. */
let shared = null;

/** Materials are shared by every ship in the scene (one set of textures on the GPU). */
export function createShipMaterials(renderer) {
  return (shared ??= buildShipMaterials(renderer));
}

function buildShipMaterials(renderer) {
  const loader = new THREE.TextureLoader();
  const aniso = renderer.capabilities.getMaxAnisotropy();
  // One image per file, shared by every material that uses it (no duplicates in the GLB export).
  // Each material gets its own clone (own repeat/wrap); all clones refresh once the image arrives.
  const loaded = new Map();
  const tex = (file, { wrapU = false, wrapV = false, repeat } = {}) => {
    if (!loaded.has(file)) {
      const entry = { clones: [] };
      entry.base = loader.load(base + file, () => entry.clones.forEach((c) => (c.needsUpdate = true)));
      loaded.set(file, entry);
    }
    const entry = loaded.get(file);
    const t = entry.base.clone();
    entry.clones.push(t);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = wrapU ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
    t.wrapT = wrapV ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
    if (repeat) t.repeat.set(...repeat);
    t.anisotropy = aniso;
    return t;
  };
  const std = (o) => new THREE.MeshStandardMaterial({ roughness: 0.8, ...o });
  // painted cut-outs (sails, flags, carvings): alpha-tested, visible from both sides
  const card = (name, file, o = {}) => std({
    name, map: tex(file), alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.9, ...o,
  });
  // canvas glows faintly when lit from behind
  const canvas = (name, file) => {
    const map = tex(file);
    return std({
      name, map, emissiveMap: map, emissive: 0xffffff, emissiveIntensity: 0.3,
      alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.95,
    });
  };

  return {
    hull: std({ name: 'hull_planks', map: tex('planks.webp', { wrapU: true, wrapV: true }), vertexColors: true, side: THREE.DoubleSide }),
    deck: std({ name: 'deck_planks', map: tex('deck_planks.webp', { wrapU: true, wrapV: true }), side: THREE.DoubleSide, roughness: 0.85 }),
    bandSwirl: std({ name: 'band_swirl', map: tex('band_swirl.webp', { wrapU: true }), roughness: 0.6, side: THREE.DoubleSide }),
    bandSwirlThin: std({ name: 'band_swirl_thin', map: tex('band_swirl_thin.webp', { wrapU: true }), roughness: 0.6, side: THREE.DoubleSide }),
    bandRed: std({ name: 'band_red', map: tex('band_red.webp', { wrapU: true }), roughness: 0.6, side: THREE.DoubleSide }),
    bandGold: std({ name: 'band_gold', map: tex('band_gold.webp', { wrapU: true }), roughness: 0.5, metalness: 0.3, side: THREE.DoubleSide }),

    honeyWood: std({ name: 'honey_wood', map: tex('planks.webp', { wrapU: true, wrapV: true, repeat: [0.4, 0.4] }) }),
    darkWood: std({ name: 'dark_wood', color: 0x5a3a22 }),
    mastLower: std({ name: 'mast_lower', map: tex('mast_lower.webp') }),
    mastUpper: std({ name: 'mast_upper', map: tex('mast_upper.webp') }),
    mastWood: std({ name: 'mast_wood', color: 0xb57a3e }),
    redPaint: std({ name: 'red_paint', color: 0xb3241c, roughness: 0.55 }),
    whitePaint: std({ name: 'white_paint', color: 0xf1e8d6, roughness: 0.6 }),
    cream: std({ name: 'cream_carving', color: 0xf0d58c, roughness: 0.5 }),
    gold: std({ name: 'gold_trim', color: 0xd9a23a, metalness: 0.8, roughness: 0.35 }),
    iron: std({ name: 'iron', color: 0x2a2a2e, metalness: 0.6, roughness: 0.45 }),
    rope: std({ name: 'rope', color: 0xa8875a, roughness: 1 }),

    sailEmblem: canvas('sail_jolly_roger', 'sail_jolly.webp'),
    sailStriped: canvas('sail_striped', 'sail_striped.webp'),
    sailStripedB: canvas('sail_striped_b', 'sail_striped_b.webp'),
    sailPlain: canvas('sail_plain', 'sail_plain.webp'),
    sailPlainB: canvas('sail_plain_b', 'sail_plain_b.webp'),

    flag: card('flag_jolly_roger', 'flag_jolly.webp'),
    flagStripes: card('flag_stripes', 'flag_stripes.webp'),
    flagSwallow: card('flag_swallowtail', 'flag_swallowtail.webp'),

    figurehead: card('figurehead_dragon', 'figurehead.webp', { roughness: 0.6 }),
    medallion: card('gold_medallion', 'gold_medallion.webp', { metalness: 0.5, roughness: 0.4 }),
    goldScroll: card('gold_scroll', 'gold_scroll.webp', { metalness: 0.5, roughness: 0.4 }),
    windowArch: card('window_arch', 'window_arch.webp', { emissive: 0x4a6a8a, emissiveIntensity: 0.25 }),
    windowWide: card('window_wide', 'window_wide.webp', { emissive: 0x4a6a8a, emissiveIntensity: 0.25 }),
    porthole: card('porthole', 'porthole.webp', { emissive: 0x4a6a8a, emissiveIntensity: 0.2 }),
    gunport: std({ name: 'gunport', map: tex('gunport.webp'), roughness: 0.7 }),
    grate: std({ name: 'grate', map: tex('grate.webp') }),
    barrel: std({ name: 'barrel', map: tex('barrel.webp', { wrapU: true, repeat: [2, 1] }) }),
    crate: std({ name: 'crate', map: tex('crate.webp') }),
    cannonBarrel: std({ name: 'cannon_barrel', map: tex('cannon_barrel.webp', { wrapU: true }), metalness: 0.5, roughness: 0.45 }),
    carriage: std({ name: 'cannon_carriage', map: tex('planks.webp', { wrapU: true, wrapV: true, repeat: [0.25, 0.25] }) }),
    palmLeaf: card('palm_leaf', 'palm_leaf.webp', { roughness: 0.8 }),
    palmTrunk: std({ name: 'palm_trunk', color: 0x8a6a42, roughness: 0.95 }),

    glass: std({ name: 'lantern_glass', color: 0xffd9a0, emissive: 0xffa040, emissiveIntensity: 2.2 }),
  };
}
