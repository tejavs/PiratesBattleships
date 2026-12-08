import * as THREE from 'three';

/**
 * Sabaody's bubbles: soap-film spheres that well up from the mangrove roots, wobble as they rise
 * and pop near the canopy. One instanced mesh; a thin-film shader gives the rainbow rim.
 *
 * emitters: [{ x, y, z }] in world space (root tips); count scales with the quality level.
 */
const vert = /* glsl */ `
  attribute float aPhase;
  varying vec3 vN; varying vec3 vView; varying float vPhase;
  void main() {
    vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
    vN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
    vView = cameraPosition - wp.xyz;
    vPhase = aPhase;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }`;
const frag = /* glsl */ `
  uniform float uTime;
  varying vec3 vN; varying vec3 vView; varying float vPhase;
  void main() {
    vec3 n = normalize(vN), v = normalize(vView);
    float ndv = abs(dot(n, v));
    float rim = pow(1.0 - ndv, 2.2);
    // thin-film interference: hue shifts with view angle and a slow swirl
    float h = (1.0 - ndv) * 2.6 + vPhase * 6.2831 + uTime * 0.3 + n.y * 1.5;
    vec3 film = 0.55 + 0.45 * cos(h + vec3(0.0, 2.1, 4.2));
    float spec = pow(max(dot(reflect(-v, n), normalize(vec3(0.4, 0.9, 0.2))), 0.0), 60.0);
    vec3 col = mix(vec3(0.9, 0.97, 1.0), film, 0.75) * (0.35 + rim) + spec * 1.5;
    float a = clamp(0.12 + rim * 0.85 + spec, 0.0, 0.95);
    gl_FragColor = vec4(col, a);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

export class Bubbles extends THREE.InstancedMesh {
  constructor(emitters, { count = 400, top = 70 } = {}) {
    const geo = new THREE.SphereGeometry(1, 16, 12);
    const phase = new Float32Array(count);
    for (let i = 0; i < count; i++) phase[i] = Math.random();
    geo.setAttribute('aPhase', new THREE.InstancedBufferAttribute(phase, 1));
    const mat = new THREE.ShaderMaterial({
      vertexShader: vert, fragmentShader: frag, uniforms: { uTime: { value: 0 } },
      transparent: true, depthWrite: false, side: THREE.FrontSide,
    });
    super(geo, mat, count);
    this.name = 'sabaody-bubbles';
    this.frustumCulled = false;
    this.emitters = emitters;
    this.top = top;
    this.max = count;
    this.active = count;
    this.p = Array.from({ length: count }, () => this.#spawn({}, true));
    this._m = new THREE.Matrix4();
    this._q = new THREE.Quaternion();
    this._s = new THREE.Vector3();
    this._p = new THREE.Vector3();
  }

  /** How many bubbles to draw (quality level). */
  setDensity(f) { this.active = Math.max(20, Math.round(this.max * f)); this.count = this.active; }

  #spawn(b, anywhere = false) {
    const e = this.emitters[(Math.random() * this.emitters.length) | 0];
    b.x = e.x + (Math.random() - 0.5) * 6;
    b.z = e.z + (Math.random() - 0.5) * 6;
    b.y = anywhere ? e.y + Math.random() * this.top : e.y;
    b.base = e.y;
    // mostly small, a few big ones you could almost sit in
    const big = Math.random() < 0.06;
    b.r = big ? 3 + Math.random() * 3 : 0.6 + Math.random() * 1.8;
    b.vy = (big ? 0.8 : 1.4) + Math.random() * 1.6;
    b.drift = Math.random() * Math.PI * 2;
    b.wob = Math.random() * 10;
    b.life = this.top * (0.5 + Math.random() * 0.5); // pops somewhere on the way up
    b.grow = anywhere ? 1 : 0;
    return b;
  }

  update(dt, time) {
    this.material.uniforms.uTime.value = time;
    const { _m, _q, _s, _p } = this;
    for (let i = 0; i < this.active; i++) {
      const b = this.p[i];
      b.y += b.vy * dt;
      b.x += Math.cos(b.drift + time * 0.2) * dt * 0.8;
      b.z += Math.sin(b.drift + time * 0.2) * dt * 0.8;
      b.grow = Math.min(1, b.grow + dt * 1.5);
      if (b.y - b.base > b.life) this.#spawn(b);
      const w = Math.sin(time * 3 + b.wob) * 0.06; // soap-film wobble
      const r = b.r * b.grow;
      _s.set(r * (1 + w), r * (1 - w), r * (1 + w));
      _m.compose(_p.set(b.x, b.y + Math.sin(time + b.wob) * 0.4, b.z), _q, _s);
      this.setMatrixAt(i, _m);
    }
    this.instanceMatrix.needsUpdate = true;
  }
}
