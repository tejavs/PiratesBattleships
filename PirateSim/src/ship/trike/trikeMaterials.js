import * as THREE from 'three';

// Textures cut from ArtSource/trike/atlas.png by tools/build_trike_textures.py
const base = import.meta.env.BASE_URL + 'textures/trike/';
let shared = null;

/** Smoke Trike materials (trike, rider, smoke, spray), shared by every Smoke Trike in the scene. */
export function createTrikeMaterials(renderer) {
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
  const std = (o) => new THREE.MeshStandardMaterial({ roughness: 0.7, ...o });
  const lit = (name, color, o = {}) => std({ name, color, emissive: color, emissiveIntensity: 0.25, ...o });
  const paintMap = tex('paint.webp', { repeat: [2, 2] });
  const tread = tex('tread.webp', { repeat: [6, 1] });
  return {
    // trike: scratched, salt-crusted matte military green; corroded steel; knobby treads
    paint: std({ name: 'trike_paint', map: paintMap, emissiveMap: paintMap, emissive: 0xffffff, emissiveIntensity: 0.18, roughness: 0.75, metalness: 0.2, side: THREE.DoubleSide }), // double-sided: open fenders
    paintDark: std({ name: 'trike_paint_dark', map: paintMap, color: 0x8a9a8c, roughness: 0.8, metalness: 0.2 }),
    rust: std({ name: 'trike_rust', map: tex('rust.webp', { repeat: [1, 2] }), roughness: 0.8, metalness: 0.35 }),
    steel: std({ name: 'trike_steel', color: 0x9a9890, metalness: 0.6, roughness: 0.45, emissive: 0x202020, emissiveIntensity: 0.6 }),
    darkSteel: std({ name: 'trike_dark_steel', color: 0x3a3a38, metalness: 0.55, roughness: 0.5 }),
    tyre: std({ name: 'trike_tyre', map: tread, color: 0xb0b0b0, roughness: 0.9 }),
    tyreSide: std({ name: 'trike_tyre_side', color: 0x1a1a1a, roughness: 0.9 }),
    leather: std({ name: 'trike_leather', color: 0x5d3a28, roughness: 0.55 }),
    lamp: new THREE.MeshStandardMaterial({ name: 'trike_lamp', color: 0xfff2c8, emissive: 0xffd98a, emissiveIntensity: 1.2 }),
    number: new THREE.MeshStandardMaterial({ name: 'trike_number', map: tex('number.webp', { wrap: false }), transparent: true, alphaTest: 0.2, roughness: 0.8, side: THREE.DoubleSide }),
    // rider (original): grey slicked hair, white canvas jacket with a dark green fur collar
    skin: lit('trike_rider_skin', 0xc9946e, { roughness: 0.65 }),
    hair: lit('trike_rider_hair', 0xb9bcbf, { roughness: 0.6 }),
    stubble: lit('trike_rider_stubble', 0x8f8a86, { roughness: 0.9 }),
    jacket: std({ name: 'trike_rider_jacket', map: tex('canvas.webp', { repeat: [2, 1] }), color: 0xf4f2ec, emissive: 0xeeeeea, emissiveIntensity: 0.18, roughness: 0.85, side: THREE.DoubleSide }),
    trim: lit('trike_rider_trim', 0x1e2a44, { roughness: 0.6 }),
    fur: std({ name: 'trike_rider_fur', map: tex('fur.webp'), color: 0x6f9688, emissive: 0x16352c, emissiveIntensity: 0.5, roughness: 1, flatShading: true }),
    tank: lit('trike_rider_tank', 0x2e3134, { roughness: 0.85 }),
    trousers: lit('trike_rider_trousers', 0x24304a, { roughness: 0.85 }),
    gloves: lit('trike_rider_gloves', 0x121214, { roughness: 0.5 }),
    boots: lit('trike_rider_boots', 0x18140f, { roughness: 0.55 }),
    smokeMap: tex('smoke.webp', { wrap: false }),
  };
}
