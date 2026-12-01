// The Queen's Melody: a long, straight-sided galleon with a stepped forecastle and a tall
// pink-iced stern castle. +Z bow, waterline y = 0.
import * as THREE from 'three';

const ss = THREE.MathUtils.smoothstep;

export const HL = 17;            // hull runs z = -17 .. +17
export const MAX_BEAM = 5.4;
export const AFT_START = -0.45;  // stern castle behind this station
export const AFT_RAISE = 2.8;
export const FORE_START = 0.56;  // forecastle ahead of this
export const FORE_RAISE = 1.3;
export const BULWARK = 1.0;

export const halfBeam = (s) => (s >= 0
  ? MAX_BEAM * Math.pow(Math.max(0, 1 - s ** 4), 0.38)   // broad, rounded bow (front view reference)
  : MAX_BEAM * (1 - 0.28 * s ** 4));
export const keelDepth = (s) => 2.6 * (1 - 0.5 * Math.abs(s) ** 3);
export const mainDeck = (s) => 3.3 + 0.4 * s * s + 0.6 * Math.max(0, s) ** 3;
export const raise = (s) => AFT_RAISE * (1 - ss(s, AFT_START - 0.03, AFT_START + 0.03))
  + FORE_RAISE * ss(s, FORE_START - 0.03, FORE_START + 0.03);
export const gunwale = (s) => mainDeck(s) + BULWARK + raise(s);
export const floorAt = (s) => (s < AFT_START ? mainDeck(s) + AFT_RAISE : s > FORE_START ? mainDeck(s) + FORE_RAISE : mainDeck(s));

/** Half-width at station s, height y: round bilge, nearly straight sides above it. */
export function halfWidth(s, y) {
  const d = keelDepth(s);
  const t = (y + d) / (mainDeck(s) + BULWARK + d);
  let f;
  if (t <= 0.42) f = Math.pow(Math.sin((Math.max(t, 0) / 0.42) * Math.PI * 0.5), 0.6);
  else if (t <= 1) f = 1 - 0.05 * ss(t, 0.42, 1);
  else f = 0.95 - 0.03 * (t - 1);
  return halfBeam(s) * Math.max(f, 0);
}

export const MELODY_SHAPE = { HL, halfWidth, keelDepth, mainDeck, gunwale };

export const MELODY_HULL = {
  halfLength: HL,
  beam: 4.6,
  height: 32,
  halfWidth: (s, y) => halfWidth(s, y ?? mainDeck(s)),
  floor: floorAt,
  gunwale,
};
