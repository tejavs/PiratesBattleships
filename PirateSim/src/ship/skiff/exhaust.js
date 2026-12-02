import * as THREE from 'three';

/**
 * Engine fire for the Ember Skiff: a teardrop flame plume (lathe mesh) drawn with a small
 * shader - scrolling 3D noise for licking tongues of fire, a white-hot core fading through
 * yellow and orange to dark red at the ragged tip, soft edges (so it reads as a volume from any
 * side), and a wobble that whips the tip about. Additive, so it glows over the sea and sky.
 * Plus ember sparks spat out behind the nozzles.
 *
 * Geometry: base (the nozzle) at y = 0, tip at y = 1; the caller turns +Y to point aft.
 */

const NOISE = /* glsl */`
  float hash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float vnoise(vec3 x) {
    vec3 i = floor(x), f = fract(x);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(hash(i + vec3(0,0,0)), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
               mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
  }
  float fbm(vec3 p) { return 0.55 * vnoise(p) + 0.3 * vnoise(p * 2.1 + 7.3) + 0.15 * vnoise(p * 4.3 + 2.1); }`;

let plumeGeo = null;
/** Teardrop profile: fat just behind the nozzle, tapering to a point. */
export function plumeGeometry() {
  if (plumeGeo) return plumeGeo;
  const pts = [];
  const N = 18;
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const r = 0.5 * Math.pow(1 - t, 0.7) * (1 + 0.4 * Math.sin(Math.PI * Math.min(1, t * 1.6)));
    pts.push(new THREE.Vector2(Math.max(r, 0.001), t));
  }
  plumeGeo = new THREE.LatheGeometry(pts, 20);
  return plumeGeo;
}

/** A flame material. core: the white-hot inner plume (hotter colours, harder falloff). */
export function exhaustMaterial({ core = false } = {}) {
  return new THREE.ShaderMaterial({
    name: core ? 'skiff_exhaust_core' : 'skiff_exhaust',
    uniforms: {
      uTime: { value: 0 },
      uPower: { value: 1 },      // 0..~2.5 throttle (+ boost): brighter and hotter
      uSeed: { value: Math.random() * 100 },
      uCore: { value: core ? 1 : 0 },
    },
    vertexShader: /* glsl */`
      uniform float uTime, uSeed, uPower;
      varying float vT;
      varying vec3 vLocal, vN, vView;
      void main() {
        float t = uv.y;
        vec3 p = position;
        // whip the plume: more toward the tip, faster with power
        float w = t * t * (0.18 + 0.06 * uPower);
        p.x += sin(t * 7.0 - uTime * 21.0 + uSeed) * w;
        p.z += cos(t * 6.0 - uTime * 17.0 + uSeed * 1.7) * w;
        vT = t;
        vLocal = position * vec3(2.2, 1.0, 2.2);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        vN = normalize(normalMatrix * normal);
        vView = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */`
      uniform float uTime, uSeed, uPower, uCore;
      varying float vT;
      varying vec3 vLocal, vN, vView;
      ${NOISE}
      void main() {
        float t = vT;
        float n = fbm(vec3(vLocal.x * 2.5, vLocal.y * 3.2 - uTime * (6.0 + 2.0 * uPower), vLocal.z * 2.5 + uSeed));
        // heat: hottest at the nozzle, broken up by the noise into tongues
        float heat = pow(1.0 - t, 1.4) * (0.35 + 1.0 * n) + 0.25 * uCore;
        heat *= 0.8 + 0.2 * uPower;
        vec3 deep = vec3(0.55, 0.06, 0.02);
        vec3 orange = vec3(1.0, 0.38, 0.05);
        vec3 yellow = vec3(1.0, 0.78, 0.25);
        vec3 white = vec3(1.0, 0.97, 0.85);
        vec3 col = mix(deep, orange, smoothstep(0.12, 0.45, heat));
        col = mix(col, yellow, smoothstep(0.45, 0.75, heat));
        col = mix(col, white, smoothstep(0.9, 1.2, heat));
        // soft, volumetric edges + a ragged, flickering tip
        float facing = abs(dot(normalize(vN), normalize(vView)));
        float a = smoothstep(0.0, uCore > 0.5 ? 0.7 : 0.45, facing);
        a *= 1.0 - smoothstep(0.35 + 0.4 * n, 0.75 + 0.3 * n, t);
        a *= smoothstep(0.0, 0.06, t);
        a *= smoothstep(0.06, 0.3, heat);
        // additive: keep it under 1 so the plume keeps its colour instead of blowing out to white
        gl_FragColor = vec4(col * a * (uCore > 0.5 ? 0.75 : 0.55), a);
      }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
}

let sparkTex = null;
function sparkTexture() {
  if (sparkTex) return sparkTex;
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(16, 16, 0, 16, 16, 16);
  g.addColorStop(0, 'rgba(255,250,220,1)');
  g.addColorStop(0.35, 'rgba(255,170,60,0.9)');
  g.addColorStop(1, 'rgba(255,60,0,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, 32, 32);
  sparkTex = new THREE.CanvasTexture(c);
  return sparkTex;
}

/**
 * Embers spat out of the nozzles, in the boat's own space (the boat runs away from them, so they
 * trail behind). nozzles: [Vector3] in the parent's space. Returns { points, update(dt, power) }.
 */
export function createEmbers(nozzles, count = 48) {
  const pos = new Float32Array(count * 3);
  const col = new Float32Array(count * 3);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const mat = new THREE.PointsMaterial({
    name: 'skiff_embers', size: 0.28, map: sparkTexture(), vertexColors: true,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const points = new THREE.Points(geo, mat);
  points.name = 'embers';
  points.frustumCulled = false;
  const ps = Array.from({ length: count }, () => ({ life: 0, max: 1, v: new THREE.Vector3(), p: new THREE.Vector3() }));
  let acc = 0, k = 0;
  const update = (dt, power) => {
    acc += dt * (14 + power * 40);            // sparks per second grow with the throttle
    while (acc >= 1) {
      acc -= 1;
      const e = ps[k = (k + 1) % count];
      const n = nozzles[k % nozzles.length];
      e.p.copy(n);
      e.v.set((Math.random() - 0.5) * 1.6, 0.6 + Math.random() * 1.8, -(3 + Math.random() * 4 + power * 3));
      e.max = e.life = 0.4 + Math.random() * 0.6;
    }
    for (let i = 0; i < count; i++) {
      const e = ps[i];
      if (e.life > 0) {
        e.life -= dt;
        e.v.y -= 2.5 * dt;
        e.p.addScaledVector(e.v, dt);
      }
      const f = Math.max(0, e.life / e.max);
      pos[i * 3] = e.p.x; pos[i * 3 + 1] = e.life > 0 ? e.p.y : -999; pos[i * 3 + 2] = e.p.z;
      col[i * 3] = f; col[i * 3 + 1] = f * f * 0.7; col[i * 3 + 2] = f * f * f * 0.3;
    }
    geo.attributes.position.needsUpdate = true;
    geo.attributes.color.needsUpdate = true;
  };
  return { points, update };
}
