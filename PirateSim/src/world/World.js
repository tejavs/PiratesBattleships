import { Sabaody } from './sabaody/Sabaody.js';
import { LittleGarden } from './littlegarden/LittleGarden.js';
import { Water7 } from './water7/Water7.js';

/**
 * Free-roam islands. Built lazily the first time free roam starts (keeps the title screen and
 * battles light), shown only in free roam.
 *
 * An island provides: name, group, update(dt, time), colliders [{x,z,r}], heightAt(x,z),
 * placeAt(x,z), docks [...]. Add the next island to `build()`.
 */
export class World {
  constructor(scene, { quality } = {}) {
    this.scene = scene;
    this.quality = quality;
    this.islands = [];
    this.active = false;
    this.place = null;
    this.onEvent = null; // (kind, text, worldPos, strength, island) => void: eruptions, clashes...
  }

  build() {
    if (this.islands.length) return;
    this.islands.push(new Sabaody({ bubbleCount: 1400 }), new LittleGarden(), new Water7());
    for (const isl of this.islands) isl.onEvent = (kind, text, pos, strength) => this.onEvent?.(kind, text, pos, strength, isl);
    for (const isl of this.islands) { isl.group.visible = false; this.scene.add(isl.group); }
    this.applyQuality();
  }

  applyQuality() {
    const f = { low: 0.35, medium: 0.6, high: 1 }[this.quality?.level] ?? 0.6;
    for (const isl of this.islands) isl.bubbles?.setDensity(f);
  }

  setActive(on) {
    if (on) this.build();
    this.active = on;
    for (const isl of this.islands) isl.group.visible = on;
  }

  /** Static ship colliders of every island (empty outside free roam). */
  colliders() {
    if (!this.active) return [];
    return this.islands.flatMap((i) => i.colliders);
  }

  heightAt(x, z) {
    for (const i of this.islands) { const h = i.heightAt(x, z); if (h != null) return h; }
    return null;
  }

  /** Water surface height for swimmers: an island's own canals/ramps, else the sea (0) wherever there's no land. */
  waterLevel(x, z) {
    for (const i of this.islands) { const v = i.waterLevel?.(x, z); if (v !== undefined) return v; }
    return this.heightAt(x, z) == null ? 0 : null;
  }

  /** Where the point is ("Bubble Archipelago · Grove 13 · ..."), or null at open sea. */
  placeAt(x, z) {
    for (const i of this.islands) {
      const d = Math.hypot(x - i.center.x, z - i.center.y);
      if (d < (i.radius ?? 600)) return i.placeAt(x, z) ? `${i.name} · ${i.placeAt(x, z)}` : i.name;
    }
    return null;
  }

  /** Nearest island: { island, distance, bearing } for a HUD pointer. */
  nearest(x, z) {
    let best = null;
    for (const i of this.islands) {
      const d = Math.hypot(i.center.x - x, i.center.y - z);
      if (!best || d < best.distance) best = { island: i, distance: d, bearing: Math.atan2(i.center.x - x, i.center.y - z) };
    }
    return best;
  }

  update(dt, time) {
    if (!this.active) return;
    for (const i of this.islands) i.update(dt, time);
  }
}
