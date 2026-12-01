// The Perfume Viper: a broad, high-sided red galleon with a sweeping bow, a palace deck house
// amidships and side paddle wheels. +Z bow, waterline y = 0.
import * as THREE from 'three';

const ss = THREE.MathUtils.smoothstep;

export const HL = 15;            // hull runs z = -15 .. +15
export const MAX_BEAM = 5.3;
export const AFT_START = -0.6;   // stern castle behind this station
export const AFT_RAISE = 2.6;
export const FORE_START = 0.66;  // forecastle ahead of this
export const FORE_RAISE = 1.1;
export const BULWARK = 1.1;

export const halfBeam = (s) => (s >= 0
  ? MAX_BEAM * Math.pow(Math.max(0, 1 - s ** 2.2), 0.55)
  : MAX_BEAM * (1 - 0.22 * s ** 4));
export const keelDepth = (s) => 2.8 * (1 - 0.5 * Math.abs(s) ** 3);
/** the deck sweeps up toward the bow like the atlas hull panel */
export const mainDeck = (s) => 2.4 + 0.5 * s * s + 1.4 * Math.max(0, s) ** 3;
export const raise = (s) => AFT_RAISE * (1 - ss(s, AFT_START - 0.03, AFT_START + 0.03))
  + FORE_RAISE * ss(s, FORE_START - 0.03, FORE_START + 0.03);
export const gunwale = (s) => mainDeck(s) + BULWARK + raise(s);
export const floorAt = (s) => (s < AFT_START ? mainDeck(s) + AFT_RAISE : s > FORE_START ? mainDeck(s) + FORE_RAISE : mainDeck(s));

/** Half-width at station s, height y: round bilge, mild tumblehome. */
export function halfWidth(s, y) {
  const d = keelDepth(s);
  const t = (y + d) / (mainDeck(s) + BULWARK + d);
  let f;
  if (t <= 0.5) f = Math.pow(Math.sin((Math.max(t, 0) / 0.5) * Math.PI * 0.5), 0.6);
  else if (t <= 1) f = 1 - 0.1 * ss(t, 0.5, 1);
  else f = 0.9 - 0.05 * (t - 1);
  return halfBeam(s) * Math.max(f, 0);
}

export const VIPER_SHAPE = { HL, halfWidth, keelDepth, mainDeck, gunwale };

export const VIPER_HULL = {
  halfLength: HL,
  beam: 4.4,
  height: 30,
  halfWidth: (s, y) => halfWidth(s, y ?? mainDeck(s)),
  floor: floorAt,
  gunwale,
};
