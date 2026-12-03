import GUI from 'lil-gui';
import { exportShipGLB } from '../ship/exportShip.js';

/** Developer tweak panel. */
export function createGui({ waves, ocean, sky, rig, buoys, ship, controller, storm, fish, shipSong, repair }) {
  const gui = new GUI({ title: 'Ocean settings' });
  const u = ocean.material.uniforms;

  const fw = gui.addFolder('Waves');
  const rebuild = () => { waves.rebuild(); ocean.syncWaves(); };
  fw.add(waves.params, 'windDirection', 0, 360, 1).name('wind direction').onChange(rebuild);
  fw.add(waves.params, 'wavelength', 10, 250, 1).name('wavelength (m)').onChange(rebuild);
  fw.add(waves.params, 'choppiness', 0, 1, 0.01).onChange(rebuild);
  fw.add(waves.params, 'spread', 0, 90, 1).name('direction spread').onChange(rebuild);
  fw.add(waves.params, 'speed', 0, 3, 0.01).onChange(rebuild);
  fw.add(waves.params, 'seed', 1, 100, 1).onChange(rebuild);

  const fwater = gui.addFolder('Water');
  const colors = { deep: '#' + u.uDeepColor.value.getHexString(), scatter: '#' + u.uScatterColor.value.getHexString() };
  fwater.addColor(colors, 'deep').name('deep colour').onChange((v) => u.uDeepColor.value.set(v));
  fwater.addColor(colors, 'scatter').name('scatter colour').onChange((v) => u.uScatterColor.value.set(v));
  fwater.add(u.uDetailStrength, 'value', 0, 1.5, 0.01).name('ripples');
  fwater.add(u.uFoamAmount, 'value', 0, 1, 0.01).name('foam amount');
  fwater.add(u.uFoamThreshold, 'value', 0.0, 1.2, 0.01).name('foam coverage');
  fwater.add(u.uFogDensity, 'value', 0, 0.001, 0.00001).name('haze');

  const fs = gui.addFolder('Sky');
  const upd = () => sky.updateSun();
  fs.add(sky.params, 'elevation', 1, 85, 0.5).name('sun elevation').onChange(upd);
  fs.add(sky.params, 'azimuth', 0, 360, 1).name('sun azimuth').onChange(upd);
  fs.add(sky.params, 'cloudCover', 0, 1, 0.01).name('clouds').onChange(upd);

  const fc = gui.addFolder('Camera');
  fc.add(rig, 'moveSpeed', 2, 200, 1).name('move speed (m/s)');
  fc.add(rig.camera, 'fov', 30, 100, 1).onChange(() => rig.camera.updateProjectionMatrix());

  if (ship && controller) {
    const fship = gui.addFolder('Ship');
    const p = controller.params;
    const st = {
      status: '',
      export: async () => {
        statusCtrl.setValue('exporting…');
        try { statusCtrl.setValue(await exportShipGLB(ship)); }
        catch (e) { console.error(e); statusCtrl.setValue('export failed (see console)'); }
      },
    };
    fship.add(p, 'maxSpeed', 2, 20, 0.5).name('max speed (m/s)');
    fship.add(p, 'turnRate', 3, 40, 1).name('turn rate (°/s)');
    fship.add(p, 'turnResponse', 0.5, 6, 0.1).name('turn response');
    fship.add(p, 'accel', 0.1, 2, 0.05).name('acceleration');
    fship.add(p, 'windStrength', 0, 1.5, 0.01).name('wind strength');
    fship.add(p, 'reloadTime', 0.5, 15, 0.5).name('reload time (s)');
    fship.add(rig, 'followTurn').name('camera turns with ship');
    if (repair) fship.add(repair, 'freeRate', ['off', 'slow', 'normal', 'fast']).name('crew repairs (free roam)');
    if (shipSong) {
      fship.add(shipSong, 'enabled').name("Queen's Melody notes").onChange((v) => { if (!v) shipSong.clear(); });
      fship.add(shipSong, 'sound').name("Queen's Melody singing");
      fship.add(shipSong, 'volume', 0, 1, 0.05).name('singing volume');
    }
    // dev only: writes the ship to Art/models (needs the Vite dev server)
    let statusCtrl = null;
    if (import.meta.env.DEV) {
      fship.add(st, 'export').name('Export ship .glb');
      statusCtrl = fship.add(st, 'status').name('export status').disable();
    }
    fship.close();
  }

  if (storm) {
    const fwx = gui.addFolder('Weather');
    const sp = storm.params;
    const w = {
      strikeShip: () => storm.strike(true),
      strikeSea: () => storm.strike(false),
      repair: () => ship.repair(),
    };
    fwx.add(sp, 'weather', { 'Clear skies': 'clear', Thunderstorm: 'thunder', 'Cotton Candy Storm': 'candy', 'Fish Storm': 'fish' })
      .name('weather (T)').onChange((v) => storm.setPreset(v)).listen();
    fwx.add(sp, 'intensity', 0, 1, 0.01).name('intensity').onChange((v) => storm.setIntensity(v)).listen();
    fwx.add(sp, 'strikesPerMinute', 0, 40, 1).name('lightning / min').listen();
    fwx.add(sp, 'shipStrikeChance', 0, 1, 0.01).name('chance to hit ship');
    fwx.add(sp, 'damage', 0, 25, 1).name('damage per hit (%)');
    fwx.add(sp, 'sound').name('thunder & rain sound').onChange((v) => storm.setSound(v));
    fwx.add(w, 'strikeShip').name('⚡ Strike the ship now');
    fwx.add(w, 'strikeSea').name('⚡ Strike the sea now');
    fwx.add(w, 'repair').name('Repair hull');
  }

  if (fish) {
    const ff = gui.addFolder('Fish Storm');
    const fp = fish.params;
    const act = {
      koi: () => fish.drop('koi', true),
      shark: () => fish.drop('shark', true),
      poison: () => fish.drop('poison', true),
      burst: () => fish.burst(20),
      monster: () => fish.summonMonster(),
      cure: () => fish.curePoison(),
      clear: () => fish.clear(),
      revive: () => fish.reviveMonster(),
      kill: () => { if (fish.monster.damage(1e9)) fish.monsterTimer = fp.monsterRespawn; },
    };
    const fr = ff.addFolder('Falling fish');
    fr.add(fp, 'fishPerMinute', 0, 240, 1).name('fish / min');
    fr.add(fp, 'shipTargetChance', 0, 1, 0.01).name('chance to land on deck');
    fr.add(fp, 'koiWeight', 0, 10, 0.5).name('koi (weight)');
    fr.add(fp, 'sharkWeight', 0, 10, 0.5).name('sharks (weight)');
    fr.add(fp, 'poisonWeight', 0, 10, 0.5).name('pufferfish (weight)');
    fr.add(fp, 'koiDamage', 0, 10, 0.5).name('koi damage %');
    fr.add(fp, 'sharkDamage', 0, 25, 0.5).name('shark damage %');
    fr.add(fp, 'poisonImpact', 0, 10, 0.5).name('pufferfish hit %');
    fr.add(fp, 'poisonDps', 0, 5, 0.1).name('poison % / second');
    fr.add(fp, 'poisonDuration', 0, 30, 0.5).name('poison duration (s)');
    fr.add(act, 'koi').name('Drop koi on deck');
    fr.add(act, 'shark').name('Drop shark on deck');
    fr.add(act, 'poison').name('Drop pufferfish on deck');
    fr.add(act, 'burst').name('Fish burst x20 (B)');
    fr.add(act, 'cure').name('Cure poison');
    fr.add(act, 'clear').name('Remove all fish');
    const fm = ff.addFolder('Sea monster');
    fm.add(fp, 'monster').name('attacks enabled');
    fm.add(fp, 'monsterMinInterval', 5, 120, 1).name('min seconds between');
    fm.add(fp, 'monsterMaxInterval', 5, 180, 1).name('max seconds between');
    fm.add(fp, 'monsterRadius', 4, 40, 1).name('splash radius (m)');
    fm.add(fp, 'monsterDamage', 0, 60, 1).name('max damage %');
    fm.add(fp, 'monsterSpread', 0, 60, 1).name('aim spread (m)');
    fm.add(fp, 'monsterWarning', 0.5, 8, 0.5).name('warning time (s)');
    fm.add(fp, 'monsterHealth', 10, 1000, 10).name('max health');
    fm.add(fp, 'cannonDamage', 1, 100, 1).name('cannonball damage');
    fm.add(fp, 'monsterRespawn', 5, 600, 5).name('respawn after slain (s)');
    fm.add(fish.monster, 'health', 0, 1000, 1).name('current health').listen().disable();
    fm.add(act, 'monster').name('Summon sea monster (M)');
    fm.add(act, 'revive').name('Revive / heal monster');
    fm.add(act, 'kill').name('Kill monster (test)');
    ff.close();
  }

  if (import.meta.env.DEV) {
    const fd = gui.addFolder('Debug');
    fd.add(buoys, 'visible').name('floating test crates');
    fd.close();
  }
  for (const f of [fw, fwater, fs, fc]) f.close(); // keep the panel short; Ship stays open
  // public builds: a collapsed "Settings" tab, so the game isn't half hidden behind sliders
  if (!import.meta.env.DEV) {
    gui.title('⚙ Settings');
    gui.close();
  }

  return gui;
}
