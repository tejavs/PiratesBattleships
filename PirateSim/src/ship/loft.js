import * as THREE from 'three';

/**
 * Generic hull lofting for procedural ships. Give it a shape:
 *   { HL, halfWidth(s, y), keelDepth(s), mainDeck(s), gunwale(s) }   (s = z / HL, -1 stern .. +1 bow)
 * and get back builders for the hull shell, painted bands, decks, bulkheads and hull-side placement.
 * Ship-local metres: +Z bow, +X port, waterline y = 0.
 */
export function makeLoft(shape) {
  const { HL, halfWidth, keelDepth, gunwale } = shape;
  const SIDES = [1, -1];

  const geo = (pos, uv, idx, col) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    if (col) g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  };

  /** Hull shell. colorAt(s, y) -> [r,g,b] tint (<= 1); uv tiles every tileU m along, tileV m up. */
  function hull({ stations = 140, ringN = 28, colorAt = () => [1, 1, 1], tileU = 6, tileV = 2 } = {}) {
    const pos = [], uv = [], col = [], idx = [];
    const ring = (s) => {
      const d = keelDepth(s), g = gunwale(s);
      return Array.from({ length: ringN + 1 }, (_, k) => {
        const t = k / ringN;
        return -d + (g + d) * (t < 0.5 ? t * t * 2 : t);
      });
    };
    for (const side of SIDES) {
      const start = pos.length / 3;
      for (let i = 0; i <= stations; i++) {
        const s = -1 + (2 * i) / stations;
        for (const y of ring(s)) {
          pos.push(side * halfWidth(s, y), y, s * HL);
          uv.push((s * HL) / tileU, y / tileV);
          col.push(...colorAt(s, y));
        }
      }
      for (let i = 0; i < stations; i++) {
        for (let j = 0; j < ringN; j++) {
          const a = start + i * (ringN + 1) + j, b = a + ringN + 1;
          if (side > 0) idx.push(a, b, a + 1, a + 1, b, b + 1);
          else idx.push(a, a + 1, b, a + 1, b + 1, b);
        }
      }
    }
    const start = pos.length / 3;
    const r = ring(-1);
    for (const y of r) {
      for (const side of SIDES) {
        const x = side * halfWidth(-1, y);
        pos.push(x, y, -HL);
        uv.push(x / tileU, y / tileV);
        col.push(...colorAt(-1, y));
      }
    }
    for (let j = 0; j < r.length - 1; j++) {
      const a = start + j * 2;
      idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
    return geo(pos, uv, idx, col);
  }

  /** Painted band hugging the hull between y0(s)..y1(s); `tile` = metres per texture repeat. */
  function band(y0, y1, tile, sFrom = -1, sTo = 0.97, { transom = true, out = 0.03 } = {}) {
    const pos = [], uv = [], idx = [];
    const rows = 3, stations = 120;
    for (const side of SIDES) {
      const start = pos.length / 3;
      for (let i = 0; i <= stations; i++) {
        const s = sFrom + ((sTo - sFrom) * i) / stations;
        const a = y0(s), b = y1(s);
        for (let r = 0; r <= rows; r++) {
          const y = a + ((b - a) * r) / rows;
          pos.push(side * (halfWidth(s, y) + out), y, s * HL);
          uv.push(((side > 0 ? -1 : 1) * s * HL) / tile, r / rows);
        }
      }
      for (let i = 0; i < stations; i++) {
        for (let r = 0; r < rows; r++) {
          const a = start + i * (rows + 1) + r, b = a + rows + 1;
          if (side > 0) idx.push(a, b, a + 1, a + 1, b, b + 1);
          else idx.push(a, a + 1, b, a + 1, b + 1, b);
        }
      }
    }
    if (transom && sFrom <= -1) {
      const start = pos.length / 3;
      const a = y0(-1), b = y1(-1);
      for (let r = 0; r <= rows; r++) {
        const y = a + ((b - a) * r) / rows;
        const w = halfWidth(-1, y) + out;
        pos.push(w, y, -HL - out, -w, y, -HL - out);
        uv.push(0, r / rows, (2 * w) / tile, r / rows);
      }
      for (let r = 0; r < rows; r++) {
        const a2 = start + r * 2;
        idx.push(a2, a2 + 2, a2 + 1, a2 + 1, a2 + 2, a2 + 3);
      }
    }
    return geo(pos, uv, idx);
  }

  function deck(s0, s1, yOf, steps = 40, tile = 4, inset = 0.14) {
    const pos = [], uv = [], idx = [];
    for (let i = 0; i <= steps; i++) {
      const s = s0 + ((s1 - s0) * i) / steps;
      const y = yOf(s), z = s * HL;
      const hw = Math.max(halfWidth(s, y) - inset, 0.01);
      pos.push(-hw, y, z, hw, y, z);
      uv.push(z / tile, -hw / tile, z / tile, hw / tile);
      if (i < steps) idx.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3);
    }
    return geo(pos, uv, idx);
  }

  /** Wall across the ship at station s from y0 to y1. uvTile: metres per repeat (0 = stretch 0..1). */
  function bulkhead(s, y0, y1, uvTile = 0) {
    const z = s * HL;
    const w0 = halfWidth(s, y0) - 0.12, w1 = halfWidth(s, y1) - 0.12;
    const W = Math.max(w0, w1);
    const u = (x) => (uvTile ? x / uvTile : (x + W) / (2 * W));
    const v = (y) => (uvTile ? y / uvTile : (y - y0) / (y1 - y0));
    return geo([-w0, y0, z, w0, y0, z, -w1, y1, z, w1, y1, z],
      [u(-w0), v(y0), u(w0), v(y0), u(-w1), v(y1), u(w1), v(y1)], [0, 1, 2, 2, 1, 3]);
  }

  /** Point on the hull skin at (s, y), `out` metres outward, + yaw whose local +X faces outward. */
  function onHull(s, y, side, out = 0.05) {
    const hx = halfWidth(s, y);
    const slope = (halfWidth(s + 0.01, y) - halfWidth(s - 0.01, y)) / (0.02 * HL);
    return { pos: new THREE.Vector3(side * (hx + out), y, s * HL), yaw: side > 0 ? Math.atan(slope) : Math.PI - Math.atan(slope) };
  }

  return { hull, band, deck, bulkhead, onHull, SIDES };
}
