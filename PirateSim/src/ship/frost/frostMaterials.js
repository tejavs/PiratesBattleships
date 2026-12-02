import * as THREE from 'three';

// Textures cut from ArtSource/frost/atlas.png by tools/build_frost_textures.py
const base = import.meta.env.BASE_URL + 'textures/frost/';
let shared = null;

/** Frost Cycle materials (bicycle, rider, ice), shared by every Frost Cycle in the scene. */
export function createFrostMaterials(renderer) {
  return (shared ??= build(renderer));
}

function build(renderer) {
  const loader = new THREE.TextureLoader();
  const aniso = renderer.capabilities.getMaxAnisotropy();
  const tex = (file, { wrap = false, repeat = null, srgb = true } = {}) => {
    const t = loader.load(base + file);
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = wrap ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
    if (repeat) t.repeat.set(...repeat);
    t.anisotropy = aniso;
    return t;
  };
  const std = (o) => new THREE.MeshStandardMaterial({ roughness: 0.6, ...o });
  // flat stylized colours, lightly self-lit so they read in any weather
  const lit = (name, color, o = {}) => std({ name, color, emissive: color, emissiveIntensity: 0.28, ...o });
  const frameMap = tex('frame.webp', { wrap: true, repeat: [3, 1] });
  return {
    // bicycle
    frame: std({ name: 'frost_frame', map: frameMap, emissiveMap: frameMap, emissive: 0xffffff, emissiveIntensity: 0.25, metalness: 0.45, roughness: 0.32 }),
    chrome: std({ name: 'frost_chrome', color: 0xd9dee4, metalness: 0.65, roughness: 0.22, emissive: 0x2a3038, emissiveIntensity: 0.6 }),
    tyre: std({ name: 'frost_tyre', color: 0x141416, roughness: 0.85 }),
    rubber: std({ name: 'frost_grip', color: 0x1c1c1e, roughness: 0.8 }),
    saddle: std({ name: 'frost_saddle', map: tex('saddle.webp', { wrap: true }), color: 0x777777, roughness: 0.45 }),
    chain: std({ name: 'frost_chain', color: 0x6c7078, metalness: 0.7, roughness: 0.35 }),
    chainring: std({ name: 'frost_chainring', map: tex('chainring.webp'), alphaTest: 0.35, side: THREE.DoubleSide, metalness: 0.6, roughness: 0.3, emissive: 0x303438, emissiveIntensity: 0.5 }),
    badge: lit('frost_badge', 0xd4a640, { metalness: 0.6, roughness: 0.3 }),
    // rider
    skin: lit('rider_skin', 0xb98a66, { roughness: 0.65 }),
    hair: lit('rider_hair', 0x121014, { roughness: 0.85 }),
    beanie: lit('rider_beanie', 0x8a929c, { roughness: 0.95 }),
    lens: new THREE.MeshStandardMaterial({ name: 'rider_lens', color: 0xf2c63a, emissive: 0x6a4c08, emissiveIntensity: 0.6, metalness: 0.3, roughness: 0.15, transparent: true, opacity: 0.85 }),
    rim: lit('rider_glasses_rim', 0x1b1b1b, { metalness: 0.5, roughness: 0.3 }),
    coat: lit('rider_coat', 0x4c5648, { roughness: 0.85, side: THREE.DoubleSide }),
    fur: lit('rider_fur', 0x8c8478, { roughness: 1, flatShading: true }),
    shirt: lit('rider_shirt', 0xeeeee8, { roughness: 0.8 }),
    trousers: lit('rider_trousers', 0x1f2330, { roughness: 0.85 }),
    gloves: lit('rider_gloves', 0x6a4426, { roughness: 0.6 }),
    boots: lit('rider_boots', 0x17130f, { roughness: 0.55 }),
    // ice
    icePath: new THREE.MeshStandardMaterial({
      name: 'frost_ice_path', map: tex('ice_path.webp', { wrap: true }), color: 0xe4f6ff,
      emissive: 0x3d8fe0, emissiveIntensity: 0.38, roughness: 0.1, metalness: 0.05,
      transparent: true, vertexColors: true, depthWrite: false, side: THREE.DoubleSide,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    }),
    spikes: [tex('ice_spikes.webp'), tex('ice_spikes_b.webp')].map((map, i) => new THREE.MeshStandardMaterial({
      name: `frost_ice_spikes_${i}`, map, emissiveMap: map, emissive: 0x9ad8ff, emissiveIntensity: 0.55,
      transparent: true, alphaTest: 0.08, depthWrite: false, side: THREE.DoubleSide, roughness: 0.15,
    })),
  };
}
