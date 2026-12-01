import * as THREE from 'three';
import vert from './shaders/ocean.vert.glsl?raw';
import frag from './shaders/ocean.frag.glsl?raw';
import skyCommon from '../sky/sky_common.glsl?raw';

/**
 * Builds a square grid whose vertices are packed densely near the centre and
 * spread out toward the edges. The grid follows the camera, so detail is always
 * where you are looking and the sea reaches the horizon.
 */
function buildOceanGeometry(resolution, radius, centerDensity) {
  const n = resolution + 1;
  const pos = new Float32Array(n * n * 3);
  const warp = (u) => u * (centerDensity + (1 - centerDensity) * Math.abs(u) ** 3) * radius;
  let o = 0;
  for (let j = 0; j < n; j++) {
    const z = warp(-1 + (2 * j) / resolution);
    for (let i = 0; i < n; i++) {
      pos[o++] = warp(-1 + (2 * i) / resolution);
      pos[o++] = 0;
      pos[o++] = z;
    }
  }
  const idx = new Uint32Array(resolution * resolution * 6);
  o = 0;
  for (let j = 0; j < resolution; j++) {
    for (let i = 0; i < resolution; i++) {
      const a = j * n + i, b = a + 1, c = a + n, d = c + 1;
      idx[o++] = a; idx[o++] = c; idx[o++] = b;
      idx[o++] = b; idx[o++] = c; idx[o++] = d;
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  return g;
}

export class Ocean extends THREE.Mesh {
  /**
   * @param {import('./WaveField.js').WaveField} waves
   * @param {object} sky  shared sky uniforms (see Sky.js)
   */
  constructor(waves, sky, renderer) {
    const resolution = 512;
    const radius = 15000;
    const centerDensity = 0.012;
    const geometry = buildOceanGeometry(resolution, radius, centerDensity);

    const loader = new THREE.TextureLoader();
    const aniso = renderer.capabilities.getMaxAnisotropy();
    const loadTex = (url) => {
      const t = loader.load(url);
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.anisotropy = aniso;
      t.colorSpace = THREE.NoColorSpace;
      return t;
    };

    const uniforms = {
      ...sky.uniforms, // shared objects: changing the sky updates the ocean too
      uWaves: { value: waves.uniform },
      uSpeed: { value: waves.params.speed },
      uMaxHeight: { value: waves.maxHeight },
      uWindDir: { value: new THREE.Vector2(1, 0) },
      uNormalMap: { value: loadTex(import.meta.env.BASE_URL + 'textures/water_normal.webp') },
      uFoamMap: { value: loadTex(import.meta.env.BASE_URL + 'textures/foam.webp') },
      uDeepColor: { value: new THREE.Color('#04283d') },
      uScatterColor: { value: new THREE.Color('#2bb3a0') },
      uDetailStrength: { value: 0.45 },
      uFoamAmount: { value: 0.85 },
      uFoamThreshold: { value: 0.55 },
      uFogDensity: { value: 0.00018 },
      uFoamColor: { value: new THREE.Color().setRGB(0.92, 0.96, 0.97) },
      uReflectivity: { value: 1 },
      uGloss: { value: 0 },
    };

    const material = new THREE.ShaderMaterial({
      uniforms,
      vertexShader: vert,
      fragmentShader: skyCommon + '\n' + frag,
    });

    super(geometry, material);
    this.frustumCulled = false; // vertices are displaced on the GPU
    this.waves = waves;
    // snap the grid in steps of whole centre cells so the tessellation doesn't swim
    this.snap = ((2 / resolution) * centerDensity * radius) * 8;
    this.syncWaves();
  }

  /** Call after changing waves.params + waves.rebuild(). */
  syncWaves() {
    const u = this.material.uniforms;
    u.uSpeed.value = this.waves.params.speed;
    u.uMaxHeight.value = this.waves.maxHeight;
    const a = THREE.MathUtils.degToRad(this.waves.params.windDirection);
    u.uWindDir.value.set(Math.cos(a), Math.sin(a));
  }

  update(camera) {
    const s = this.snap;
    this.position.set(Math.round(camera.position.x / s) * s, 0, Math.round(camera.position.z / s) * s);
  }
}
