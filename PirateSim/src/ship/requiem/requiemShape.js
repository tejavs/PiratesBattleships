// The Black Requiem (the dread pirate's ship): a short, tubby navy-blue hull with a tall stern cabin,
// riding between two huge lashed logs that float alongside like outriggers. +Z bow, waterline y = 0.
import * as THREE from 'three';

const ss = THREE.MathUtils.smoothstep;

export const HL = 14;             // hull runs z = -14 .. +14
export const MAX_BEAM = 4.4;      // half beam of the hull itself
export const AFT_START = -0.5;    // stern castle (the cabin sits on it) behind this station
export const AFT_RAISE = 2.4;
export const FORE_START = 0.62;   // a low forecastle under the skull figurehead
export const FORE_RAISE = 0.9;
export const BULWARK = 0.9;

// the two logs: centre x = ±LOG_X, axis along z, half the log above the water
export const LOG = { x: 6.5, y: 0.7, r: 2.3, z0: -11.5, z1: 12.5 };

export const halfBeam = (s) => (s >= 0
  ? MAX_BEAM * Math.pow(Math.max(0, 1 - s ** 3), 0.45)   // a round, bluff bow
  : MAX_BEAM * (1 - 0.18 * s ** 4));                       // broad stern for the cabin
export const keelDepth = (s) => 2.4 * (1 - 0.45 * Math.abs(s) ** 3);
export const mainDeck = (s) => 3.0 + 0.35 * s * s + 0.5 * Math.max(0, s) ** 3;
export const raise = (s) => AFT_RAISE * (1 - ss(s, AFT_START - 0.03, AFT_START + 0.03))
  + FORE_RAISE * ss(s, FORE_START - 0.03, FORE_START + 0.03);
export const gunwale = (s) => mainDeck(s) + BULWARK + raise(s);
export const floorAt = (s) => (s < AFT_START ? mainDeck(s) + AFT_RAISE : s > FORE_START ? mainDeck(s) + FORE_RAISE : mainDeck(s));

/** Half-width of the hull at station s, height y: round bilge, slight tumblehome. */
export function halfWidth(s, y) {
  const d = keelDepth(s);
  const t = (y + d) / (mainDeck(s) + BULWARK + d);
  let f;
  if (t <= 0.45) f = Math.pow(Math.sin((Math.max(t, 0) / 0.45) * Math.PI * 0.5), 0.6);
  else if (t <= 1) f = 1 - 0.06 * ss(t, 0.45, 1);
  else f = 0.94 - 0.03 * (t - 1);
  return halfBeam(s) * Math.max(f, 0);
}

export const REQUIEM_SHAPE = { HL, halfWidth, keelDepth, mainDeck, gunwale };

/** Gameplay hull: the logs count as part of the ship (cannonballs hit them, ships bump them). */
export const REQUIEM_HULL = {
  halfLength: HL,
  beam: LOG.x + LOG.r * 0.75,       // collision capsule / buoyancy sample width (includes the logs)
  height: 30,
  halfWidth: (s, y) => {
    const yy = y ?? mainDeck(s);
    const z = s * HL;
    const onLog = z > LOG.z0 && z < LOG.z1 && yy < LOG.y + LOG.r;
    return onLog ? LOG.x + LOG.r : halfWidth(s, yy);
  },
  floor: floorAt,
  gunwale,
};
