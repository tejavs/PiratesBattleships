// The Dawn's hull: short, round and chubby. Ship-local metres, +Z bow, +X port, waterline y = 0.
import * as THREE from 'three';

const ss = THREE.MathUtils.smoothstep;

export const HL = 12;            // half length: hull runs z = -12 .. +12
export const MAX_BEAM = 5.0;     // half beam
export const AFT_START = -0.48;  // raised aft deck behind this station
export const AFT_RAISE = 1.7;
export const FORE_START = 0.62;  // raised foredeck (under the lion) ahead of this
export const FORE_RAISE = 1.0;
export const BULWARK = 1.1;

export const halfBeam = (s) => (s >= 0
  ? MAX_BEAM * Math.pow(Math.max(0, 1 - s ** 3), 0.45)   // blunt, round bow
  : MAX_BEAM * (1 - 0.32 * s ** 4));                       // wide, rounded stern
export const keelDepth = (s) => 2.3 * (1 - 0.55 * Math.abs(s) ** 2.5);
export const mainDeck = (s) => 3.4 + 0.7 * s * s;  // high, round freeboard: wood below, red above
export const raise = (s) => AFT_RAISE * (1 - ss(s, AFT_START - 0.03, AFT_START + 0.03))
  + FORE_RAISE * ss(s, FORE_START - 0.03, FORE_START + 0.03);
export const gunwale = (s) => mainDeck(s) + BULWARK + raise(s);
export const floorAt = (s) => (s < AFT_START ? mainDeck(s) + AFT_RAISE : s > FORE_START ? mainDeck(s) + FORE_RAISE : mainDeck(s));

/** Hull half-width at station s, height y. Round bilge, slight tumblehome at the top. */
export function halfWidth(s, y) {
  const d = keelDepth(s);
  const t = (y + d) / (mainDeck(s) + BULWARK + d);
  let f;
  if (t <= 0.55) f = Math.pow(Math.sin((Math.max(t, 0) / 0.55) * Math.PI * 0.5), 0.55);
  else if (t <= 1) f = 1 - 0.08 * ss(t, 0.55, 1);
  else f = 0.92 - 0.05 * (t - 1);
  return halfBeam(s) * Math.max(f, 0);
}

/** Hull description used by hits, fish landing, buoyancy (see shipTypes.js RED_FORCE_HULL). */
export const DAWN_HULL = {
  halfLength: HL,
  beam: 4.0,
  height: 27,
  halfWidth: (s, y) => halfWidth(s, y ?? mainDeck(s)),
  floor: floorAt,
  gunwale,
};
