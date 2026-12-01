// The Crimson Sovereign: a big, deep galleon with a towering stern castle. +Z bow, waterline y = 0.
import * as THREE from 'three';

const ss = THREE.MathUtils.smoothstep;

export const HL = 16;            // hull runs z = -16 .. +16
export const MAX_BEAM = 5.0;
export const AFT_START = -0.55;  // stern castle behind this station
export const AFT_RAISE = 3.0;
export const FORE_START = 0.6;   // forecastle (inside the gold bow cage) ahead of this
export const FORE_RAISE = 1.4;
export const BULWARK = 1.2;

export const halfBeam = (s) => (s >= 0
  ? MAX_BEAM * Math.pow(Math.max(0, 1 - s ** 2.4), 0.5)
  : MAX_BEAM * (1 - 0.25 * s ** 4));
export const keelDepth = (s) => 3.0 * (1 - 0.5 * Math.abs(s) ** 3);
export const mainDeck = (s) => 2.6 + 0.8 * s * s;
export const raise = (s) => AFT_RAISE * (1 - ss(s, AFT_START - 0.03, AFT_START + 0.03))
  + FORE_RAISE * ss(s, FORE_START - 0.03, FORE_START + 0.03);
export const gunwale = (s) => mainDeck(s) + BULWARK + raise(s);
export const floorAt = (s) => (s < AFT_START ? mainDeck(s) + AFT_RAISE : s > FORE_START ? mainDeck(s) + FORE_RAISE : mainDeck(s));

/** Half-width at station s, height y: full round bilge, strong galleon tumblehome up top. */
export function halfWidth(s, y) {
  const d = keelDepth(s);
  const t = (y + d) / (mainDeck(s) + BULWARK + d);
  let f;
  if (t <= 0.5) f = Math.pow(Math.sin((Math.max(t, 0) / 0.5) * Math.PI * 0.5), 0.6);
  else if (t <= 1) f = 1 - 0.14 * ss(t, 0.5, 1);
  else f = 0.86 - 0.06 * (t - 1);
  return halfBeam(s) * Math.max(f, 0);
}

export const SOVEREIGN_SHAPE = { HL, halfWidth, keelDepth, mainDeck, gunwale };

export const SOVEREIGN_HULL = {
  halfLength: HL,
  beam: 4.2,
  height: 33,
  halfWidth: (s, y) => halfWidth(s, y ?? mainDeck(s)),
  floor: floorAt,
  gunwale,
};
