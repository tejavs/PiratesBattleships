import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/**
 * Merge every static mesh under `root` into one mesh per material, to cut draw calls
 * (a ship is hundreds of small parts). Meshes under any object in `dynamic` (yards, flags,
 * cannons, wheel, rudder...) are left alone so they can still move.
 */
export function mergeStatic(root, dynamic) {
  root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const groups = new Map();
  const merged = [];

  root.traverse((o) => {
    if (!o.isMesh || Array.isArray(o.material) || o === root) return;
    for (let p = o; p && p !== root; p = p.parent) if (dynamic.has(p)) return;
    merged.push(o);
  });

  for (const o of merged) {
    const mat = o.material;
    let g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld));
    // every geometry in a group needs the same attributes
    const keep = ['position', 'normal', 'uv', ...(mat.vertexColors ? ['color'] : [])];
    for (const name of Object.keys(g.attributes)) if (!keep.includes(name)) g.deleteAttribute(name);
    const n = g.attributes.position.count;
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(n * 2), 2));
    if (mat.vertexColors && !g.attributes.color) g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(n * 3).fill(1), 3));
    g.morphAttributes = {};
    if (!groups.has(mat)) groups.set(mat, []);
    groups.get(mat).push(g);
  }

  for (const o of merged) o.removeFromParent();
  for (const [mat, geos] of groups) {
    const mesh = new THREE.Mesh(mergeGeometries(geos), mat);
    mesh.name = `static_${mat.name || 'mesh'}`;
    mesh.castShadow = mesh.receiveShadow = true;
    root.add(mesh);
    geos.forEach((g) => g.dispose());
  }
  return { mergedMeshes: merged.length, drawGroups: groups.size };
}
