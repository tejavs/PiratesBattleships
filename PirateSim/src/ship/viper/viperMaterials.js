import * as THREE from 'three';

// Textures cut from ArtSource/viper by tools/build_viper_textures.py
const base = import.meta.env.BASE_URL + 'textures/viper/';
let shared = null;

/** Perfume Viper materials, shared by every Viper in the scene. */
export function createViperMaterials(renderer) {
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
  const std = (o) => new THREE.MeshStandardMaterial({ roughness: 0.8, ...o });
  const card = (name, file, o = {}) => std({ name, map: tex(file), alphaTest: 0.45, side: THREE.DoubleSide, ...o });
  const canvas = (name, file) => {
    const map = tex(file);
    return std({ name, map, emissiveMap: map, emissive: 0xffffff, emissiveIntensity: 0.2, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.95 });
  };

  return {
    hull: std({ name: 'viper_hull', map: tex('hull_planks.webp', true), vertexColors: true, side: THREE.DoubleSide }),
    windows: std({ name: 'viper_hull_windows', map: tex('hull_windows.webp', true), side: THREE.DoubleSide }),
    studs: std({ name: 'viper_band_studs', map: tex('band_studs.webp', true), roughness: 0.6, side: THREE.DoubleSide }),
    deck: std({ name: 'viper_deck', map: tex('deck_planks.webp', true), side: THREE.DoubleSide }),
    wall: std({ name: 'viper_wall', map: tex('hull_planks.webp', true), side: THREE.DoubleSide }),
    palace: std({ name: 'viper_palace', map: tex('palace_front.webp', true, [1, 1]), emissive: 0x2a0a04, emissiveIntensity: 0.25 }),
    castle: std({ name: 'viper_castle', map: tex('castle_side.webp'), side: THREE.DoubleSide, emissive: 0x2a0a04, emissiveIntensity: 0.25 }),
    battlement: std({ name: 'viper_battlement', map: tex('battlement.webp', true), side: THREE.DoubleSide }),
    roof: std({ name: 'viper_roof', map: tex('roof_tiles.webp', true), roughness: 0.6, side: THREE.DoubleSide }),
    dome: std({ name: 'viper_dome', map: tex('dome.webp', true, [6, 1]), roughness: 0.55, side: THREE.DoubleSide }),
    medallion: card('viper_medallion', 'medallion.webp', { roughness: 0.5, metalness: 0.2 }),
    figurehead: card('viper_figurehead', 'figurehead.webp', { roughness: 0.6 }),
    gold: std({ name: 'viper_gold', color: 0xe0b040, metalness: 0.65, roughness: 0.35 }),
    red: std({ name: 'viper_red', color: 0xb42222, roughness: 0.6 }),
    darkWood: std({ name: 'viper_dark_wood', color: 0x2c2422, roughness: 0.9 }),
    paddle: std({ name: 'viper_paddle', color: 0x6a4a30, roughness: 0.85 }),
    iron: std({ name: 'viper_iron', color: 0x2a2a2e, metalness: 0.6, roughness: 0.45 }),
    sailserpent: canvas('viper_sail_serpent', 'sail_serpent.webp'),
    sailserpentSmall: canvas('viper_sail_serpent_small', 'sail_serpent_small.webp'),
    sailKanji: canvas('viper_sail_kanji', 'sail_kanji.webp'),
    sailPlain: canvas('viper_sail_plain', 'sail_plain.webp'),
    sailPlainWide: canvas('viper_sail_plain_wide', 'sail_plain_wide.webp'),
    flag: card('viper_flag', 'flag_serpent.webp'),
    mast: std({ name: 'viper_mast', color: 0x7a5232, roughness: 0.75 }),
  };
}
