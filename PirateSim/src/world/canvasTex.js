import * as THREE from 'three';

/** Small procedural textures drawn on a canvas (no files to ship). Cached by key. */
const cache = new Map();

function make(key, w, h, draw, { repeat = [1, 1], srgb = true } = {}) {
  if (cache.has(key)) return cache.get(key);
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(...repeat);
  t.anisotropy = 4;
  cache.set(key, t);
  return t;
}

// seeded random so textures look the same every load
function rng(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

/** Pale teal mangrove bark: long vertical fibres with darker grooves. */
export const barkTexture = () => make('bark', 256, 512, (g, w, h) => {
  const r = rng(7);
  g.fillStyle = '#9fd3c4'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 140; i++) {
    const x = r() * w, wd = 2 + r() * 10, l = 0.35 + r() * 0.5;
    g.fillStyle = `rgba(${60 + r() * 40},${120 + r() * 50},${110 + r() * 40},${0.15 + r() * 0.35})`;
    g.fillRect(x, r() * h, wd, h * l);
  }
  for (let i = 0; i < 26; i++) { // deep grooves
    const x = r() * w;
    g.strokeStyle = 'rgba(40,90,85,0.55)'; g.lineWidth = 2 + r() * 3;
    g.beginPath(); g.moveTo(x, 0);
    for (let y = 0; y <= h; y += 32) g.lineTo(x + Math.sin(y * 0.02 + i) * 6, y);
    g.stroke();
  }
}, { repeat: [6, 3] });

/** Bright cartoon grass with a few light flecks. */
export const grassTexture = () => make('grass', 256, 256, (g, w, h) => {
  const r = rng(3);
  g.fillStyle = '#5fc23d'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 900; i++) {
    g.fillStyle = r() < 0.5 ? 'rgba(140,220,80,0.5)' : 'rgba(40,140,40,0.45)';
    g.fillRect(r() * w, r() * h, 2, 3 + r() * 4);
  }
}, { repeat: [10, 10] });

/** Weathered planks for piers and bridges. */
export const plankTexture = () => make('plank', 256, 256, (g, w, h) => {
  const r = rng(11);
  const n = 8;
  for (let i = 0; i < n; i++) {
    const c = 120 + r() * 40;
    g.fillStyle = `rgb(${c},${c * 0.68},${c * 0.42})`;
    g.fillRect(0, (i * h) / n, w, h / n);
    g.fillStyle = 'rgba(50,30,15,0.7)'; g.fillRect(0, (i * h) / n, w, 2);
    for (let k = 0; k < 6; k++) { g.fillStyle = 'rgba(70,40,20,0.25)'; g.fillRect(r() * w, (i * h) / n + r() * (h / n), 30 + r() * 60, 1); }
  }
}, { repeat: [1, 4] });

/** Moss-stained stone blocks (bar tower, auction house base). */
export const stoneTexture = () => make('stone', 256, 256, (g, w, h) => {
  const r = rng(19);
  g.fillStyle = '#6d6a62'; g.fillRect(0, 0, w, h);
  const rows = 8;
  for (let y = 0; y < rows; y++) {
    const off = (y % 2) * 24;
    for (let x = -off; x < w; x += 48) {
      const c = 175 + r() * 45;
      g.fillStyle = `rgb(${c},${c * 0.96},${c * 0.88})`;
      g.fillRect(x + 2, (y * h) / rows + 2, 44, h / rows - 4);
      if (r() < 0.3) { g.fillStyle = 'rgba(90,150,60,0.45)'; g.fillRect(x + 2, (y * h) / rows + 2, 20 + r() * 24, 8 + r() * 12); }
    }
  }
}, { repeat: [4, 2] });

/** Vertical stripes in alternating colours (awnings, tents). */
export const stripeTexture = (a, b, n = 8) => make(`stripe-${a}-${b}-${n}`, 256, 16, (g, w, h) => {
  for (let i = 0; i < n; i++) { g.fillStyle = i % 2 ? b : a; g.fillRect((i * w) / n, 0, w / n + 1, h); }
});

/** Polka dots on a base colour (stall counter, stage arches). */
export const dotTexture = (base, dot, repeat = [4, 1]) => make(`dot-${base}-${dot}`, 128, 128, (g, w, h) => {
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  g.fillStyle = dot;
  for (const [x, y] of [[32, 32], [96, 96], [96, 32], [32, 96]]) { g.beginPath(); g.arc(x, y, 18, 0, Math.PI * 2); g.fill(); }
}, { repeat });

/** Painted sign: text on a coloured board. Not cached (each sign is unique). */
export function signTexture(text, { bg = '#c8894e', fg = '#4a2410', w = 512, h = 128, font = 'bold 64px Georgia, serif', border = '#6b3b18' } = {}) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  g.fillStyle = bg; g.fillRect(0, 0, w, h);
  g.strokeStyle = border; g.lineWidth = 10; g.strokeRect(5, 5, w - 10, h - 10);
  g.fillStyle = fg; g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle';
  let size = parseInt(font.match(/(\d+)px/)[1], 10);
  while (g.measureText(text).width > w - 40 && size > 12) { size -= 2; g.font = font.replace(/\d+px/, `${size}px`); }
  g.fillText(text, w / 2, h / 2 + 4);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
