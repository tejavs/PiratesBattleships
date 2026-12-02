import * as THREE from 'three';

// Textures cut from ArtSource/warden by tools/build_warden_textures.py
const base = import.meta.env.BASE_URL + 'textures/warden/';
let shared = null;

/** Iron Admiral materials, shared by every Iron Admiral in the scene. */
export function createWardenMaterials(renderer) {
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
  // painted wood: lift the atlas's dark navy toward the blueprint's brighter blue
  const paint = (name, file, o = {}) => { const map = tex(file, true); return std({ name, map, emissiveMap: map, emissive: 0xffffff, emissiveIntensity: 0.28, side: THREE.DoubleSide, ...o }); };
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
    hull: paint('warden_hull', 'planks_blue.webp', { vertexColors: true, color: 0xc8dcff }),
    ports: paint('warden_ports', 'band_ports.webp'),
    deck: std({ name: 'warden_deck', map: tex('deck_planks.webp', true), side: THREE.DoubleSide }),
    wall: paint('warden_wall', 'planks_blue.webp'),
    cabinWall: std({ name: 'warden_cabin_wall', map: tex('cabin_wall.webp', true), side: THREE.DoubleSide }),
    cabinWindows: std({ name: 'warden_cabin_windows', map: tex('cabin_windows.webp'), emissive: 0x1a2a50, emissiveIntensity: 0.25, side: THREE.DoubleSide }),
    sternTrim: std({ name: 'warden_stern_trim', map: tex('stern_trim.webp', true), side: THREE.DoubleSide }),
    window: std({ name: 'warden_window', map: tex('window.webp'), emissive: 0x203860, emissiveIntensity: 0.3 }),
    door: std({ name: 'warden_door', map: tex('door.webp') }),
    figurehead: card('warden_figurehead', 'figurehead.webp', { roughness: 0.55, emissive: 0x2a3040 }),
    white: std({ name: 'warden_white', color: 0xeef0f2, roughness: 0.55 }),
    navy: std({ name: 'warden_navy', color: 0x163a78, roughness: 0.6 }),
    iron: std({ name: 'warden_iron', color: 0x3a3e44, metalness: 0.7, roughness: 0.35 }),
    gunmetal: std({ name: 'warden_gunmetal', color: 0x24272c, metalness: 0.75, roughness: 0.3 }),
    sailEmblem: canvas('warden_sail_emblem', 'sail_emblem.webp', THREE.FrontSide),
    sailEmblemBack: canvas('warden_sail_emblem_back', 'sail_emblem.webp', THREE.BackSide, true),
    sailStripe: canvas('warden_sail_stripe', 'sail_stripe.webp'),
    sailPlain: canvas('warden_sail_plain', 'sail_plain.webp'),
    flag: card('warden_flag', 'flag.webp'),
    mast: std({ name: 'warden_mast', map: tex('mast.webp', true, [1, 3]), roughness: 0.75 }),
  };
}
