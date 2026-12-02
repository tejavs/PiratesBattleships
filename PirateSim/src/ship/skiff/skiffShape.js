// The Ember Skiff: a one-man race boat. A long, narrow banana hull whose bow sweeps up into a point,
// twin engine drums at the stern. +Z bow, waterline y = 0.
import * as THREE from 'three';

const ss = THREE.MathUtils.smoothstep;

export const HL = 4.8;           // hull runs z = -4.8 .. +4.8 (a 9.6 m boat)
export const MAX_BEAM = 1.05;
export const DECK_Y = 0.42;

export const halfBeam = (s) => (s >= 0
  ? MAX_BEAM * Math.pow(Math.max(0, 1 - s ** 1.5), 0.62)
  : MAX_BEAM * (1 - 0.42 * s ** 4));
/** The keel rises toward the bow, so the hull curves up like a banana. */
export const keelDepth = (s) => 0.62 * (1 - 0.35 * Math.min(1, Math.abs(s)) ** 2) - 1.35 * Math.max(0, s - 0.25) ** 2;
export const mainDeck = () => DECK_Y;
/** Low sides aft, sweeping up into the bow tip. */
export const gunwale = (s) => 0.82 + 2.1 * Math.max(0, s) ** 2.6 + 0.12 * ss(-s, 0.7, 1);
export const floorAt = () => DECK_Y;

/** Half-width at station s, height y: round bottom, slightly flared sides. */
export function halfWidth(s, y) {
  const d = keelDepth(s);
  const t = (y + d) / Math.max(gunwale(s) + d, 0.01);
  const f = t <= 0.55 ? Math.pow(Math.sin((Math.max(t, 0) / 0.55) * Math.PI * 0.5), 0.55) : 1 + 0.04 * (t - 0.55);
  return halfBeam(s) * Math.max(f, 0);
}

export const SKIFF_SHAPE = { HL, halfWidth, keelDepth, mainDeck, gunwale };

/**
 * The boat is modelled at a comfortable working size (the functions above) and then built at
 * K x that size (buildSkiff puts it in a scaled group), so the captain - kept at his full 1.85 m -
 * stands tall on a small, slim board of a boat (~6 m), like the reference. The hull description
 * the game uses (floating, hits, collisions, camera) is in those final, scaled metres.
 */
export const K = 0.62;

export const SKIFF_HULL = {
  halfLength: HL * K,  // ~3 m: a 6 m boat
  beam: 1.25,          // half beam, includes the engine pods
  height: 5.4,
  engineX: 0.72,       // engine nozzles either side of the centreline (FlameBoost puffs)
  halfWidth: (s, y) => Math.max(K * halfWidth(s, (y ?? DECK_Y * K) / K), s < -0.45 ? 1.2 : 0), // engines count as hull
  floor: () => DECK_Y * K,
  gunwale: (s) => K * gunwale(s),
};
