// Hull dimensions in metres. Ship-local axes: +Z = bow (forward), +Y = up,
// +X = port (left), -X = starboard (right). Waterline is y = 0.
import { MathUtils } from 'three';

export const HALF_LENGTH = 15;   // hull runs z = -15 (stern) .. +15 (bow)
export const MAX_HALF_BEAM = 4.2;

export const QUARTERDECK_START = -0.5; // in s units (s = z / HALF_LENGTH)
export const FORECASTLE_START = 0.63;
export const QUARTERDECK_RAISE = 1.8;
export const FORECASTLE_RAISE = 1.2;
export const BULWARK = 1.3;

const ss = MathUtils.smoothstep;

export const sOf = (z) => z / HALF_LENGTH;

/** Max half-width of the hull at station s. */
export function halfBeam(s) {
  if (s >= 0) return MAX_HALF_BEAM * Math.pow(Math.max(0, 1 - Math.pow(s, 2.2)), 0.55);
  return MAX_HALF_BEAM * (1 - 0.32 * s ** 4);
}

/** Depth of the keel below the waterline. The bow stem curves up. */
export function keelDepth(s) {
  return s >= 0 ? 2.4 * (1 - 0.85 * s ** 3) : 2.4 * (1 - 0.15 * s ** 4);
}

/** Height of the main (weather) deck. */
export const mainDeck = (s) => 1.6 + 0.55 * s * s + 0.6 * Math.max(s, 0) ** 3; // sweeps up at the bow

export function castleRaise(s) {
  return QUARTERDECK_RAISE * (1 - ss(s, QUARTERDECK_START - 0.03, QUARTERDECK_START + 0.03))
       + FORECASTLE_RAISE * ss(s, FORECASTLE_START - 0.03, FORECASTLE_START + 0.03);
}

/** Top of the hull side (bulwark rail). */
export const gunwale = (s) => mainDeck(s) + BULWARK + castleRaise(s);

/** Floor height you would stand on at station s. */
export function floorAt(s) {
  if (s < QUARTERDECK_START) return mainDeck(s) + QUARTERDECK_RAISE;
  if (s > FORECASTLE_START) return mainDeck(s) + FORECASTLE_RAISE;
  return mainDeck(s);
}

/** Hull half-width at station s and height y (outer skin). */
export function hullX(s, y) {
  const d = keelDepth(s);
  const top = mainDeck(s) + BULWARK;
  const t = (y + d) / (top + d);
  let f;
  if (t <= 0.55) f = Math.pow(Math.sin((t / 0.55) * Math.PI * 0.5), 0.7);
  else if (t <= 1) f = 1 - 0.1 * ss(t, 0.55, 1);
  else f = 0.9 - 0.06 * (t - 1);           // castle walls keep tumbling home
  return halfBeam(s) * Math.max(f, 0);
}
