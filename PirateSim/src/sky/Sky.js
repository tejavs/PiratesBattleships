import * as THREE from 'three';
import skyCommon from './sky_common.glsl?raw';

const DAY = {
  zenith: new THREE.Color().setRGB(0.03, 0.13, 0.46),
  horizon: new THREE.Color().setRGB(0.40, 0.56, 0.76),
  sun: new THREE.Color().setRGB(3.2, 3.05, 2.8),
};
const SUNSET = {
  zenith: new THREE.Color().setRGB(0.10, 0.14, 0.32),
  horizon: new THREE.Color().setRGB(0.95, 0.50, 0.26),
  sun: new THREE.Color().setRGB(2.6, 1.3, 0.55),
};

/**
 * Procedural sky dome + the scene's sun/ambient lights. Its uniforms are shared
 * with the ocean material so reflections always match.
 */
export class Sky extends THREE.Group {
  constructor() {
    super();
    this.params = { elevation: 18, azimuth: 215, cloudCover: 0.45, storm: 0 };

    this.uniforms = {
      uSunDir: { value: new THREE.Vector3(0, 1, 0) },
      uSunColor: { value: new THREE.Color() },
      uZenith: { value: new THREE.Color() },
      uHorizon: { value: new THREE.Color() },
      uCloudCover: { value: this.params.cloudCover },
      uTime: { value: 0 },
      uStorm: { value: 0 },
      uFlash: { value: new THREE.Color(0, 0, 0) },
      uFlashDir: { value: new THREE.Vector3(0, 1, 0) },
      uCloudA: { value: new THREE.Color(0.1, 0.115, 0.14) },
      uCloudB: { value: new THREE.Color(0.065, 0.075, 0.095) },
    };
    // weather palette, blended in by params.storm (set by weather/Storm.js)
    this.weather = {
      zenith: new THREE.Color(0.03, 0.035, 0.05), horizon: new THREE.Color(0.12, 0.14, 0.17),
      sunScale: 0.15, cloudCover: 0.97,
    };

    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(30000, 48, 24),
      new THREE.ShaderMaterial({
        uniforms: this.uniforms,
        side: THREE.BackSide,
        depthWrite: false,
        vertexShader: /* glsl */ `
          varying vec3 vDir;
          void main() {
            vDir = normalize(position);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }`,
        fragmentShader: skyCommon + /* glsl */ `
          varying vec3 vDir;
          void main() {
            vec3 dir = normalize(vDir);
            vec3 col = skyColor(dir, true);
            float sd = dot(dir, uSunDir);
            col += uSunColor * smoothstep(0.99955, 0.9998, sd) * 12.0 * (1.0 - uStorm);
            gl_FragColor = vec4(col, 1.0);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
      }),
    );
    dome.renderOrder = -1;
    dome.frustumCulled = false;
    this.dome = dome;
    this.add(dome);

    // Lights for regular (Standard/Physical) materials — the future ship, barrels, etc.
    this.sunLight = new THREE.DirectionalLight(0xffffff, 1);
    this.hemiLight = new THREE.HemisphereLight(0xffffff, 0x0a2a3a, 1);
    this.add(this.sunLight, this.sunLight.target, this.hemiLight);

    this.updateSun();
  }

  updateSun() {
    const { elevation, azimuth, cloudCover } = this.params;
    const el = THREE.MathUtils.degToRad(elevation);
    const az = THREE.MathUtils.degToRad(azimuth);
    const dir = this.uniforms.uSunDir.value.set(
      Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az),
    ).normalize();

    const t = THREE.MathUtils.smoothstep(elevation, 0, 25);
    const u = this.uniforms;
    u.uZenith.value.copy(SUNSET.zenith).lerp(DAY.zenith, t);
    u.uHorizon.value.copy(SUNSET.horizon).lerp(DAY.horizon, t);
    u.uSunColor.value.copy(SUNSET.sun).lerp(DAY.sun, t);
    // weather: blend toward the preset's sky and close up the clouds
    const st = this.params.storm;
    const w = this.weather;
    u.uZenith.value.lerp(w.zenith, st * 0.92);
    u.uHorizon.value.lerp(w.horizon, st * 0.9);
    const sunScale = 1 - (1 - w.sunScale) * st;
    u.uCloudCover.value = cloudCover + (w.cloudCover - cloudCover) * st;
    u.uStorm.value = st;

    this.sunLight.color.copy(u.uSunColor.value).multiplyScalar(1 / 3.2);
    this.sunLight.intensity = 2.5 * THREE.MathUtils.clamp(elevation / 10, 0, 1) * sunScale;
    u.uSunColor.value.multiplyScalar(sunScale);
    this.sunLight.position.copy(dir).multiplyScalar(1000);
    this.hemiLight.color.copy(u.uZenith.value).lerp(u.uHorizon.value, 0.5);
    this.hemiLight.intensity = (0.4 + 0.8 * t) * (1 - 0.35 * st) + 0.5 * st;
    this.hemiBase = { intensity: this.hemiLight.intensity, color: this.hemiLight.color.clone() };
  }

  update(camera, time) {
    this.uniforms.uTime.value = time;
    this.dome.position.copy(camera.position);
    // keep the sun light centred on the camera (useful once shadows are added)
    this.sunLight.target.position.copy(camera.position);
    this.sunLight.position.copy(this.uniforms.uSunDir.value).multiplyScalar(1000).add(camera.position);
  }
}
