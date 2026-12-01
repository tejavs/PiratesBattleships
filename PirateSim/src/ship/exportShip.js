import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';

/**
 * Export the ship (without the wave bobbing) as a binary glTF.
 * In dev it is written straight to Art/models/pirate_ship.glb via the Vite plugin;
 * otherwise the browser downloads it.
 */
export async function exportShipGLB(ship, fileName = 'pirate_ship.glb') {
  const model = ship.body.clone(true);
  model.name = 'PirateShip';
  model.position.set(0, 0, 0);
  model.rotation.set(0, 0, 0);
  model.updateMatrixWorld(true);

  const glb = await new GLTFExporter().parseAsync(model, { binary: true });

  if (import.meta.env.DEV) {
    const res = await fetch(`/__save-model?name=${encodeURIComponent(fileName)}`, { method: 'POST', body: glb });
    if (res.ok) return `Saved Art/models/${fileName} (${(glb.byteLength / 1048576).toFixed(1)} MB)`;
  }
  const url = URL.createObjectURL(new Blob([glb], { type: 'model/gltf-binary' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: fileName });
  a.click();
  URL.revokeObjectURL(url);
  return `Downloaded ${fileName}`;
}
