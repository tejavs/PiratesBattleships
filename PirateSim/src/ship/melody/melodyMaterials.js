import * as THREE from 'three';

// Textures cut from ArtSource/melody by tools/build_melody_textures.py
const base = import.meta.env.BASE_URL + 'textures/melody/';
let shared = null;

/** Queen's Melody materials, shared by every one in the scene. */
export function createMelodyMaterials(renderer) {
  return (shared ??= build(renderer));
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
  // cartoon look: a little self-light so the pastel paint doesn't go muddy in shadow
  const std = (o) => new THREE.MeshStandardMaterial({ roughness: 0.7, ...o });
  const lit = (name, file, o = {}) => {
    const map = tex(file, o.wrap ?? false, o.repeat);
    return std({ name, map, emissiveMap: map, emissive: 0xffffff, emissiveIntensity: 0.18, side: THREE.DoubleSide, ...o.extra });
  };
  const card = (name, file, o = {}) => std({
    name, map: tex(file), emissiveMap: tex(file), emissive: 0xffffff, emissiveIntensity: 0.2, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.6, ...o,
  });

  return {
    chocolate: std({ name: 'melody_chocolate', map: tex('chocolate.webp', true), vertexColors: true, roughness: 0.55, side: THREE.DoubleSide }),
    zebra: lit('melody_zebra', 'zebra.webp', { wrap: true }),
    scallops: lit('melody_scallops', 'scallops.webp', { wrap: true }),
    gunports: lit('melody_gunports', 'gunports.webp', { wrap: true }),
    dripGold: lit('melody_drip_gold', 'drip_gold.webp', { wrap: true }),
    dripPink: lit('melody_drip_pink', 'drip_pink.webp', { wrap: true }),
    orange: std({ name: 'melody_orange', color: 0xe9792a, emissive: 0x6a2a08, emissiveIntensity: 0.25, roughness: 0.6, side: THREE.DoubleSide }),
    gold: std({ name: 'melody_gold', color: 0xe8b84a, metalness: 0.5, roughness: 0.35 }),
    deck: lit('melody_deck', 'deck.webp', { wrap: true }),
    wafer: lit('melody_wafer', 'wafer.webp', { wrap: true }),
    waferStick: lit('melody_wafer_stick', 'wafer_stick.webp'),
    cakeBase: lit('melody_cake_base', 'cake_tier_base.webp', { wrap: true, repeat: [3, 1] }),
    cakeWhite: lit('melody_cake_white', 'cake_tier_white.webp', { wrap: true, repeat: [3, 1] }),
    cakeWall: lit('melody_cake_wall', 'cake_tier_white.webp', { wrap: true }),
    cream: std({ name: 'melody_cream', color: 0xfbf3e2, emissive: 0xfff4e0, emissiveIntensity: 0.25, roughness: 0.5 }),
    icingPink: std({ name: 'melody_icing_pink', color: 0xffc8dc, emissive: 0xffb0cc, emissiveIntensity: 0.25, roughness: 0.4 }),
    flanBody: std({ name: 'melody_flan', color: 0xf4c43c, emissive: 0xa06810, emissiveIntensity: 0.25, roughness: 0.35 }),
    caramel: std({ name: 'melody_caramel', color: 0x4a2214, roughness: 0.25 }),
    candle: std({ name: 'melody_candle', color: 0xff9ec4, emissive: 0xff7ab0, emissiveIntensity: 0.2 }),
    flame: new THREE.MeshBasicMaterial({ name: 'melody_flame', color: 0xffc24a, toneMapped: false }),
    scoop: std({ name: 'melody_scoop', color: 0xff9ec8, emissive: 0xff80b4, emissiveIntensity: 0.25, roughness: 0.5 }),
    mast: std({ name: 'melody_mast', color: 0x8a5a34, roughness: 0.75 }),
    mastCap: std({ name: 'melody_mast_cap', color: 0x5a2a6a, roughness: 0.5 }),
    sailQueen: card('melody_sail_queen', 'sail_queen.webp', { roughness: 0.95 }),
    sailMaroon: card('melody_sail_maroon', 'sail_maroon.webp', { roughness: 0.95 }),
    sailDots: card('melody_sail_dots', 'sail_dots.webp', { roughness: 0.95 }),
    sailDotsSmall: card('melody_sail_dots_small', 'sail_dots_small.webp', { roughness: 0.95 }),
    sailPink: card('melody_sail_pink', 'sail_pink.webp', { roughness: 0.95 }),
    sailStripes: card('melody_sail_stripes', 'sail_pink_stripes.webp', { roughness: 0.95 }),
    sailTri: card('melody_sail_tri', 'sail_tri.webp', { roughness: 0.95 }),
    banner: card('melody_banner', 'banner_queen.webp'),
    ropeLadder: card('melody_rope_ladder', 'rope_ladder.webp', { roughness: 1 }),
    figurehead: card('melody_figurehead', 'figurehead.webp'),
    faceCrown: card('melody_face_crown', 'face_crown.webp'),
    crown: card('melody_crown', 'crown.webp', { metalness: 0.3, roughness: 0.4 }),
    candyCane: card('melody_candy_cane', 'candy_cane.webp'),
    cone: lit('melody_cone', 'cone.webp'),
    flag: card('melody_flag', 'jolly.webp'),
  };
}
