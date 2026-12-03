import { quality } from '../ui/Quality.js';
import * as THREE from 'three';

const MAX_DROPS = 12000;

/**
 * Rain streaks in a box that travels with the camera. Each drop is a short line
 * segment; all motion happens in the vertex shader, so it costs almost nothing on the CPU.
 */
export class Rain extends THREE.LineSegments {
  constructor() {
    const seed = new Float32Array(MAX_DROPS * 2 * 3);
    const tip = new Float32Array(MAX_DROPS * 2);
    const hue = new Float32Array(MAX_DROPS * 2);
    for (let i = 0; i < MAX_DROPS; i++) {
      const x = Math.random(), y = Math.random(), z = Math.random(), h = Math.random();
      for (let k = 0; k < 2; k++) {
        seed.set([x, y, z], (i * 2 + k) * 3);
        tip[i * 2 + k] = k; // 0 = head, 1 = tail
        hue[i * 2 + k] = h; // picks one of three palette colours
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MAX_DROPS * 2 * 3), 3));
    geo.setAttribute('seed', new THREE.BufferAttribute(seed, 3));
    geo.setAttribute('tip', new THREE.BufferAttribute(tip, 1));
    geo.setAttribute('hue', new THREE.BufferAttribute(hue, 1));

    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        uTime: { value: 0 },
        uCam: { value: new THREE.Vector3() },
        uBox: { value: new THREE.Vector3(120, 70, 120) },
        uVel: { value: new THREE.Vector3(3, -22, 2) },
        uLen: { value: 1.3 },
        uOpacity: { value: 0.35 },
        uColA: { value: new THREE.Color(0.75, 0.8, 0.88) },
        uColB: { value: new THREE.Color(0.75, 0.8, 0.88) },
        uColC: { value: new THREE.Color(0.75, 0.8, 0.88) },
        uFlash: { value: 0 },
      },
      vertexShader: /* glsl */ `
        attribute vec3 seed;
        attribute float tip;
        attribute float hue;
        uniform float uTime, uLen;
        uniform vec3 uCam, uBox, uVel, uColA, uColB, uColC;
        varying float vTip;
        varying vec3 vCol;
        void main() {
          vec3 lo = uCam - uBox * 0.5;
          vec3 p = seed * uBox + uVel * uTime;
          p = mod(p - lo, uBox) + lo;                 // wrap inside the box around the camera
          p -= normalize(uVel) * uLen * tip;          // tail trails behind the head
          vTip = tip;
          vCol = hue < 0.34 ? uColA : (hue < 0.67 ? uColB : uColC);
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform float uOpacity, uFlash;
        varying float vTip;
        varying vec3 vCol;
        void main() {
          vec3 c = mix(vCol, vec3(1.0, 0.75, 0.95), uFlash * 0.6);
          gl_FragColor = vec4(c, clamp(uOpacity * (1.0 - 0.8 * vTip), 0.0, 1.0));
        }`,
    });
    super(geo, mat);
    this.name = 'rain';
    this.frustumCulled = false;
    this.setIntensity(0);
  }

  /** {colors: [3 css colours], fall: m/s, length: m, opacity: multiplier} */
  setStyle(style) {
    const u = this.material.uniforms;
    [u.uColA, u.uColB, u.uColC].forEach((c, i) => c.value.set(style.colors[i]));
    this.fall = style.fall;
    this.opacityScale = style.opacity;
    u.uLen.value = style.length;
  }

  setIntensity(v) {
    this.intensity = v;
    this.visible = v > 0.02;
    this.geometry.setDrawRange(0, Math.floor(MAX_DROPS * v * quality.settings.rain) * 2); // graphics quality
  }

  /** wind: world vector the rain is blown along (m/s). flash: 0..1 lightning brightness. */
  update(time, camera, wind, flash = 0) {
    const u = this.material.uniforms;
    u.uTime.value = time;
    u.uCam.value.copy(camera.position);
    u.uVel.value.set(wind.x, -(this.fall ?? 22), wind.z);
    u.uOpacity.value = (0.22 + 0.25 * this.intensity) * (this.opacityScale ?? 1) + 0.5 * flash;
    u.uFlash.value = flash;
  }
}
