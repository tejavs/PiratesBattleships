import * as THREE from 'three';
import { Rain } from './Rain.js';
import { Bolt, LIGHTNING_PINK } from './Lightning.js';
import { StormAudio } from './StormAudio.js';
import { WEATHER, WEATHER_ORDER, CALM } from './presets.js';

const CALM_HAZE = 0.00018;
const col = (c) => (Array.isArray(c) ? new THREE.Color().setRGB(...c) : new THREE.Color(c));

/**
 * Weather system. Presets (weather/presets.js): clear skies, thunderstorm, cotton candy storm.
 * Storms bring their own sky, clouds, sea colour/feel, rain and pink lightning; some strikes
 * hit the ship's mastheads and damage it. The cotton candy storm also halves the ship's speed.
 */
export class Storm {
  constructor({ scene, sky, ocean, waves, ship, effects, camera, renderer, controller, fish }) {
    Object.assign(this, { scene, sky, ocean, waves, ship, effects, camera, controller, fish });
    this.params = {
      weather: 'thunder',     // key of WEATHER
      intensity: 0.85,        // 0 = calm, 1 = full preset
      strikesPerMinute: 9,    // at full intensity
      shipStrikeChance: 0.25, // fraction of strikes that hit the ship
      damage: 3,              // % hull lost per hit
      sound: true,
    };
    this.rain = new Rain();
    scene.add(this.rain);
    this.audio = new StormAudio();
    this.bolts = [];
    this.flash = 0;           // 0..1 current lightning brightness (for HUD screen flash)
    this.nextStrike = 4;
    this.resolution = new THREE.Vector2();
    renderer.getSize(this.resolution);

    scene.fog = new THREE.FogExp2(0x000000, 0);
    this.onStrike = null; // optional callback({ hitShip, point })
    this.setPreset(this.params.weather);
  }

  get preset() {
    return WEATHER[this.params.weather];
  }

  get label() {
    return this.params.intensity > 0 ? this.preset.label : WEATHER.clear.label;
  }

  /** Switch weather template: 'clear' | 'thunder' | 'candy'. */
  setPreset(name) {
    const w = WEATHER[name];
    if (!w) return;
    this.params.weather = name;
    this.params.strikesPerMinute = w.lightningPerMinute;
    const sw = this.sky.weather, u = this.sky.uniforms;
    sw.zenith.copy(col(w.sky.zenith));
    sw.horizon.copy(col(w.sky.horizon));
    sw.sunScale = w.sky.sunScale;
    sw.cloudCover = w.sky.cloudCover;
    u.uCloudA.value.copy(col(w.sky.cloudA));
    u.uCloudB.value.copy(col(w.sky.cloudB));
    this.rain.setStyle(w.rain);
    this.effects.splashColor.set(w.splash);
    this.setIntensity(w.intensity);
  }

  /** T key: clear -> thunderstorm -> cotton candy -> clear. Returns the new label. */
  cycle() {
    const i = WEATHER_ORDER.indexOf(this.params.weather);
    this.setPreset(WEATHER_ORDER[(i + 1) % WEATHER_ORDER.length]);
    return this.label;
  }

  /** Blend 0..1 between calm conditions and the current preset. */
  setIntensity(v) {
    const p = this.params, w = this.preset;
    p.intensity = v;
    this.sky.params.storm = v;
    this.sky.updateSun();

    const wp = this.waves.params;
    wp.chopBoost = w.waves.chop * v;
    wp.lengthBoost = w.waves.length * v;
    wp.speed = THREE.MathUtils.lerp(1, w.waves.speed, v);
    this.waves.rebuild();
    this.ocean.syncWaves();

    // sea colour and feel
    const ou = this.ocean.material.uniforms;
    ou.uDeepColor.value.copy(col(CALM.deep)).lerp(col(w.water.deep), v);
    ou.uScatterColor.value.copy(col(CALM.scatter)).lerp(col(w.water.scatter), v);
    ou.uFoamColor.value.copy(col(CALM.foam)).lerp(col(w.water.foam), v);
    ou.uDetailStrength.value = THREE.MathUtils.lerp(CALM.ripples, w.water.ripples, v);
    ou.uReflectivity.value = THREE.MathUtils.lerp(CALM.reflect, w.water.reflect, v);
    ou.uGloss.value = THREE.MathUtils.lerp(CALM.gloss, w.water.gloss, v);
    ou.uFoamThreshold.value = THREE.MathUtils.lerp(CALM.foamCoverage, w.water.foamCoverage, v);
    ou.uFogDensity.value = CALM_HAZE + w.haze * v;

    this.scene.fog.color.copy(this.sky.uniforms.uHorizon.value);
    this.scene.fog.density = w.fog * v * v;
    this.rain.setIntensity(v);
    this.audio.setRain(v);
    // sailing through slime is slow
    if (this.controller) this.controller.params.speedFactor = v > 0 ? w.shipSpeed : 1;
    // fish storm creatures
    this.fish?.setActive(!!w.fish && v > 0, v);
  }

  setSound(on) {
    this.params.sound = on;
    this.audio.setEnabled(on);
  }

  setResolution(w, h) {
    this.resolution.set(w, h);
    for (const b of this.bolts) for (const m of b.materials) m.resolution.set(w, h);
  }

  /** Fire a lightning strike now. hitShip = aim it at one of the ship's mastheads. */
  strike(hitShip = false) {
    const ship = this.ship;
    let bottom;
    if (hitShip && (ship.depth ?? 0) > 3) hitShip = false; // a submerged sub can't be struck
    if (hitShip && ship.health > 0) {
      const heads = ship.parts.mastheads;
      bottom = heads[Math.floor(Math.random() * heads.length)].getWorldPosition(new THREE.Vector3());
    } else {
      hitShip = false;
      const a = Math.random() * Math.PI * 2;
      const d = 70 + Math.random() * 650;
      const x = ship.position.x + Math.cos(a) * d, z = ship.position.z + Math.sin(a) * d;
      bottom = new THREE.Vector3(x, this.waves.getHeight(x, z, this.time ?? 0), z);
    }
    const top = bottom.clone().add(new THREE.Vector3((Math.random() - 0.5) * 160, 0, (Math.random() - 0.5) * 160));
    top.y = 380 + Math.random() * 120;

    const bolt = new Bolt(top, bottom, this.resolution);
    this.scene.add(bolt);
    this.bolts.push(bolt);
    this.audio.thunder(this.camera.position.distanceTo(bottom));

    if (hitShip) {
      this.#sparks(bottom);
      ship.damage(this.params.damage, 'lightning', bottom);
    } else {
      this.effects.splash(bottom, 1.6);
    }
    this.onStrike?.({ hitShip, point: bottom });
    return bolt;
  }

  #sparks(at) {
    const fx = this.effects;
    for (let i = 0; i < 40; i++) {
      const v = new THREE.Vector3(Math.random() - 0.5, Math.random() * 0.8, Math.random() - 0.5).multiplyScalar(14);
      fx.spawn({
        pos: at, vel: v, life: 0.5 + Math.random() * 0.7, size0: 0.5, size1: 0.1,
        texture: fx.tex.flash, additive: true, color: i % 3 ? LIGHTNING_PINK : 0xffffff, gravity: 9.8, drag: 0.6,
      });
    }
    fx.spawn({ pos: at, vel: new THREE.Vector3(), life: 0.3, size0: 6, size1: 12, texture: fx.tex.flash, additive: true, color: LIGHTNING_PINK, drag: 0 });
    for (let i = 0; i < 6; i++) {
      fx.spawn({
        pos: at, vel: new THREE.Vector3((Math.random() - 0.5) * 2, 1.5, (Math.random() - 0.5) * 2),
        life: 3, size0: 1, size1: 5, color: 0x4a4048, opacity: 0.7, drag: 1, gravity: -0.5, windFactor: 1,
      });
    }
  }

  update(dt, time) {
    this.time = time;
    const p = this.params;

    // --- schedule strikes
    if (p.intensity >= 0.25 && p.strikesPerMinute > 0) {
      this.nextStrike -= dt;
      if (this.nextStrike <= 0) {
        this.strike(Math.random() < p.shipStrikeChance);
        const mean = 60 / (p.strikesPerMinute * p.intensity);
        this.nextStrike = mean * (0.35 + Math.random() * 1.3);
      }
    }

    // --- animate bolts, find the brightest flash
    let flash = 0;
    const flashDir = this.sky.uniforms.uFlashDir.value;
    for (let i = this.bolts.length - 1; i >= 0; i--) {
      const b = this.bolts[i];
      if (!b.update(dt, this.camera.position)) {
        this.scene.remove(b);
        b.dispose();
        this.bolts.splice(i, 1);
        continue;
      }
      const dist = this.camera.position.distanceTo(b.bottom);
      const f = b.level * (0.35 + 0.65 * Math.exp(-dist / 500));
      if (f > flash) {
        flash = f;
        flashDir.subVectors(b.top, this.camera.position).normalize();
      }
    }
    this.flash = flash;

    // --- light the world pink while a bolt is lit
    const u = this.sky.uniforms;
    u.uFlash.value.copy(LIGHTNING_PINK).multiplyScalar(flash * 0.8);
    const hemi = this.sky.hemiLight, base = this.sky.hemiBase;
    hemi.intensity = base.intensity + flash * 1.8;
    hemi.color.copy(base.color).lerp(LIGHTNING_PINK, Math.min(1, flash * 0.8));
    this.scene.fog.color.copy(u.uHorizon.value).lerp(LIGHTNING_PINK, flash * 0.35);

    // --- rain follows the camera, slanted by the wind
    const a = THREE.MathUtils.degToRad(this.waves.params.windDirection);
    const wind = new THREE.Vector3(Math.cos(a), 0, Math.sin(a)).multiplyScalar(4 + 5 * p.intensity);
    this.rain.update(time, this.camera, wind, flash);
  }
}
