import * as THREE from 'three';

// Textures cut from ArtSource/skiff by tools/build_skiff_textures.py
const base = import.meta.env.BASE_URL + 'textures/skiff/';
let shared = null;

/** Ember Skiff materials, shared by every skiff in the scene. */
export function createSkiffMaterials(renderer) {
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
  const std = (o) => new THREE.MeshStandardMaterial({ roughness: 0.7, ...o });
  // bright anime paint: a little self-light so the yellow/red read in any weather
  const paint = (name, file, o = {}) => { const map = tex(file, true); return std({ name, map, emissiveMap: map, emissive: 0xffffff, emissiveIntensity: 0.25, side: THREE.DoubleSide, ...o }); };

  return {
    hullRed: paint('skiff_hull_red', 'hull_red.webp'),
    hullYellow: paint('skiff_hull_yellow', 'hull_yellow.webp'),
    deck: std({ name: 'skiff_deck', map: tex('deck.webp', true), side: THREE.DoubleSide }),
    mast: std({ name: 'skiff_mast', map: tex('mast.webp', true, [1, 2]) }),
    sail: std({ name: 'skiff_sail', map: tex('sail.webp'), emissiveMap: tex('sail.webp'), emissive: 0xffffff, emissiveIntensity: 0.22, side: THREE.DoubleSide, roughness: 0.95 }),
    flag: std({ name: 'skiff_flag', map: tex('flag.webp'), alphaTest: 0.4, side: THREE.DoubleSide }),
    steel: std({ name: 'skiff_steel', color: 0x9aa0a8, metalness: 0.8, roughness: 0.32 }),
    darkSteel: std({ name: 'skiff_dark_steel', color: 0x34383e, metalness: 0.75, roughness: 0.4 }),
    bolt: std({ name: 'skiff_bolt', color: 0xc8ccd2, metalness: 0.9, roughness: 0.25 }),
    copper: std({ name: 'skiff_copper', color: 0xb06a36, metalness: 0.7, roughness: 0.4 }),
    glow: new THREE.MeshBasicMaterial({ name: 'skiff_nozzle_glow', color: 0xffa040 }),
    flame: new THREE.MeshBasicMaterial({ name: 'skiff_flame', map: tex('flame.webp'), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }),
    flameB: new THREE.MeshBasicMaterial({ name: 'skiff_flame_b', map: tex('flame_b.webp'), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }),
    // the captain (no textures: flat anime colours, lightly self-lit so he reads in shadow)
    skin: std({ name: 'captain_skin', color: 0xe8b48a, emissive: 0xe8b48a, emissiveIntensity: 0.3, roughness: 0.65 }),
    hair: std({ name: 'captain_hair', color: 0x16130f, emissive: 0x16130f, emissiveIntensity: 0.3, roughness: 0.8 }),
    hat: std({ name: 'captain_hat', color: 0xe8701e, emissive: 0xe8701e, emissiveIntensity: 0.3, roughness: 0.6 }),
    hatBand: std({ name: 'captain_hat_band', color: 0x7a3a1a, emissive: 0x7a3a1a, emissiveIntensity: 0.3, roughness: 0.6 }),
    badge: std({ name: 'captain_badge', color: 0x4aa8e8, emissive: 0x4aa8e8, emissiveIntensity: 0.3, metalness: 0.4, roughness: 0.3 }),
    shorts: std({ name: 'captain_shorts', color: 0x1c1d22, emissive: 0x1c1d22, emissiveIntensity: 0.3, roughness: 0.85 }),
    belt: std({ name: 'captain_belt', color: 0xd2862a, emissive: 0xd2862a, emissiveIntensity: 0.3, roughness: 0.5, metalness: 0.2 }),
    boots: std({ name: 'captain_boots', color: 0x15120f, emissive: 0x15120f, emissiveIntensity: 0.3, roughness: 0.6 }),
    beads: std({ name: 'captain_beads', color: 0xb8141a, emissive: 0xb8141a, emissiveIntensity: 0.3, roughness: 0.35 }),
  };
}
