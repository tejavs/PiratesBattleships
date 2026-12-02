import * as THREE from 'three';
import {
  HL, AFT_START, AFT_RAISE, FORE_START, FORE_RAISE, mainDeck, gunwale, floorAt, halfWidth, WARDEN_SHAPE, WARDEN_HULL,
} from './wardenShape.js';
import { createWardenMaterials } from './wardenMaterials.js';
import { makeLoft } from '../loft.js';
import {
  RopeBuilder, squareSail, patchSail, createFlag, createCannon, createWheel, createLantern, createAnchor, spar,
} from '../parts.js';
import { mergeStatic } from '../mergeStatic.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);

/**
 * Build the Iron Admiral into `ship` (a PirateShip), following ArtSource/warden/atlas.png:
 * a navy-blue hull with two tan gun strips of round ports and a white wale, white rails and a
 * white balustrade round the stern castle, a white scroll figurehead over blue waves, arched
 * stern windows, three masts of white sails (anchor emblem courses, blue-striped tops), jibs
 * on the bowsprit - and the Bow Battery: three heavy chasers side by side on the forecastle.
 */
export function buildWarden(ship) {
  const m = createWardenMaterials(ship.renderer);
  const sm = ship.mats;
  const L = makeLoft(WARDEN_SHAPE);
  const { SIDES } = L;
  const body = ship.body;
  const parts = ship.parts;
  ship.hull = WARDEN_HULL;
  const ropes = new RopeBuilder();
  const add = (obj, name) => { if (name) obj.name = name; body.add(obj); return obj; };
  const mesh = (g, mat, name) => add(new THREE.Mesh(g, mat), name);
  const md = mainDeck;

  // ---- hull: blue planking (darker below the waterline), tan gun strips, white wale + cap
  mesh(L.hull({ tileU: 7, tileV: 1.4, colorAt: (s, y) => (y < 0.15 ? [0.5, 0.55, 0.62] : [1, 1, 1]) }), m.hull, 'hull');
  mesh(L.band((s) => md(s) - 1.75, (s) => md(s) - 1.05, 5.2, -0.96, 0.8), m.ports, 'gun_strip_lower');
  mesh(L.band((s) => md(s) - 0.75, (s) => md(s) - 0.25, 3, -1, 0.93), m.white, 'wale');
  mesh(L.band((s) => md(s) + 0.2, (s) => md(s) + 0.9, 5.2, AFT_START + 0.02, FORE_START - 0.02, { transom: false }), m.ports, 'gun_strip_upper');
  mesh(L.band((s) => gunwale(s) - 0.22, (s) => gunwale(s) + 0.02, 3, -1, 0.97), m.white, 'cap_rail');
  // white balustrade (stern trim panel) round the stern castle
  mesh(L.band((s) => md(s) + AFT_RAISE - 0.1, (s) => gunwale(s) - 0.22, 4.4, -1, AFT_START - 0.03), m.sternTrim, 'castle_trim');

  // ---- decks + castle walls
  mesh(L.deck(AFT_START - 0.01, FORE_START + 0.01, md, 60, 4), m.deck, 'main_deck');
  mesh(L.deck(-1, AFT_START, (s) => md(s) + AFT_RAISE, 24, 4), m.deck, 'castle_deck');
  mesh(L.deck(FORE_START, 0.97, (s) => md(s) + FORE_RAISE, 20, 4, 0.12), m.deck, 'forecastle_deck');
  mesh(L.bulkhead(AFT_START, md(AFT_START), md(AFT_START) + AFT_RAISE, 3), m.cabinWall, 'castle_wall');
  mesh(L.bulkhead(FORE_START, md(FORE_START), md(FORE_START) + FORE_RAISE, 3), m.wall, 'forecastle_wall');

  // castle front: the white arched-window gallery with doors either side
  const qz = AFT_START * HL + 0.06, qy = md(AFT_START);
  const gal = mesh(new THREE.PlaneGeometry(3.4, 2.2), m.cabinWindows, 'castle_gallery');
  gal.position.set(0, qy + 1.25, qz);
  for (const x of [-2.6, 2.6]) {
    const door = mesh(new THREE.PlaneGeometry(1.0, 1.6), m.door, 'cabin_door');
    door.position.set(x, qy + 0.8, qz);
  }

  // ---- stern: arched windows across the transom, quarter windows, lanterns
  const gS = gunwale(-1), yTop = gS - 0.35, yBot = md(-1) - 0.2;
  const wT = halfWidth(-1, (yTop + yBot) / 2) * 2;
  const transom = mesh(new THREE.PlaneGeometry(wT * 0.92, yTop - yBot), m.cabinWindows, 'stern_windows');
  transom.position.set(0, (yTop + yBot) / 2, -HL - 0.08);
  transom.rotation.y = Math.PI;
  for (const sd of SIDES) {
    for (const s of [-0.9, -0.8, -0.7]) {
      const p = L.onHull(s, md(s) + 1.3, sd, 0.06);
      const w = mesh(new THREE.PlaneGeometry(0.7, 0.9), m.window, 'quarter_window');
      w.position.copy(p.pos);
      w.rotation.y = p.yaw + Math.PI / 2;
    }
  }
  const lanterns = add(new THREE.Group(), 'lanterns');
  for (const sd of SIDES) {
    const l = createLantern(sm, sd > 0 ? 'lantern_port' : 'lantern_starboard');
    l.scale.setScalar(1.6);
    l.position.set(sd * (halfWidth(-1, gS) - 0.35), gS + 0.85, -HL + 0.25);
    lanterns.add(l);
    parts.lanterns.push(l);
  }

  // ---- bow: white scroll figurehead (atlas card) on both cheeks, white stem, anchors
  for (const sd of SIDES) {
    const f = mesh(new THREE.PlaneGeometry(5.6, 4.46), m.figurehead, 'figurehead');
    const p = L.onHull(0.9, md(0.9) + 0.4, sd, 0.12);
    f.position.copy(p.pos);
    f.rotation.y = p.yaw + Math.PI / 2;
    if (sd < 0) f.scale.x = -1; // the scroll curls forward on both sides
    const a = createAnchor(sm);
    const q = L.onHull(0.74, md(0.74) - 0.2, sd, 0.25);
    a.position.copy(q.pos);
    a.rotation.y = q.yaw;
    a.scale.setScalar(1.3);
    add(a);
  }
  const stem = [];
  for (let k = 0; k <= 12; k++) {
    const t = k / 12;
    stem.push(V(0, -1.6 + t * (md(1) + FORE_RAISE + 1.6 + 1.2), HL + 0.15 + Math.sin(t * Math.PI * 0.5) * 2.2));
  }
  mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(stem), 24, 0.22, 8), m.white, 'stem');
  const scroll = new THREE.TorusGeometry(0.55, 0.16, 8, 20, Math.PI * 1.5);
  const sc = mesh(scroll, m.white, 'stem_scroll');
  sc.position.copy(stem[12]).add(V(0, -0.45, -0.2));
  sc.rotation.y = Math.PI / 2;

  // ---- the Bow Battery: three heavy chasers on a raised platform on the forecastle
  const fy = md(0.78) + FORE_RAISE;
  const plat = mesh(new THREE.BoxGeometry(5.2, 0.6, 3.2), m.navy, 'battery_platform');
  plat.position.set(0, fy + 0.3, HL * 0.76);
  const platTop = mesh(new THREE.BoxGeometry(5.3, 0.1, 3.3), m.white, 'battery_platform_trim');
  platTop.position.set(0, fy + 0.62, HL * 0.76);
  const battery = add(new THREE.Group(), 'bow_battery');
  parts.bowBattery = [];
  for (const [i, x] of [-1.6, 0, 1.6].entries()) {
    const g = new THREE.Group();
    g.name = `bow_chaser_${i}`;
    g.position.set(x, fy + 0.62, HL * 0.7);
    g.rotation.y = -Math.PI / 2; // cannon barrel +X -> ship +Z
    g.scale.setScalar(1.55);
    const c = createCannon(sm, `bow_chaser_gun_${i}`);
    c.userData.barrel.rotation.z = 0.08; // a touch of elevation
    g.add(c);
    battery.add(g);
    parts.bowBattery.push({ group: g, base: g.position.clone(), muzzle: c.userData.muzzle, kick: 0 });
  }

  // ---- deckhouse amidships (the white structure on the blueprint's top view)
  const dh = mesh(new THREE.BoxGeometry(3.6, 1.6, 4.2), m.cabinWall, 'deckhouse');
  dh.position.set(0, md(-0.15) + 0.8, -2.6);
  const dhRoof = mesh(new THREE.BoxGeometry(3.9, 0.14, 4.5), m.white, 'deckhouse_roof');
  dhRoof.position.set(0, md(-0.15) + 1.66, -2.6);

  // ---- masts, yards, sails, flags
  const masts = add(new THREE.Group(), 'masts');
  const flags = add(new THREE.Group(), 'flags');
  const MASTS = [
    { name: 'foremast', z: 5.6, top: 26, top1: 13.2, yards: [
      { y: 12.6, w: 14, top: 13.2, bot: 14.2, h: 6.2, mat: m.sailEmblem },
      { y: 18.8, w: 10.5, top: 9.8, bot: 11.6, h: 5.2, mat: m.sailStripe },
      { y: 23.4, w: 6.5, top: 6.0, bot: 7.6, h: 3.4, mat: m.sailPlain }] },
    { name: 'mainmast', z: -1.6, top: 30, top1: 14.6, yards: [
      { y: 14.2, w: 17, top: 16, bot: 17, h: 7.8, mat: m.sailEmblem },
      { y: 21.4, w: 12.5, top: 11.8, bot: 13.6, h: 5.8, mat: m.sailStripe },
      { y: 26.6, w: 8, top: 7.4, bot: 9.2, h: 4.0, mat: m.sailPlain }] },
    { name: 'mizzenmast', z: -9.4, top: 24, top1: 15.2, yards: [
      { y: 14.8, w: 10.5, top: 9.8, bot: 11, h: 5.6, mat: m.sailPlain },
      { y: 20.0, w: 7.5, top: 7.0, bot: 8.2, h: 4.2, mat: m.sailStripe }] },
  ];
  const addFlag = (pos, w, h, name) => {
    const pivot = new THREE.Group();
    pivot.name = `${name}_pivot`;
    pivot.position.copy(pos);
    pivot.rotation.y = -Math.PI / 2;
    const flag = createFlag(w, h, m.flag, name);
    pivot.add(flag);
    flags.add(pivot);
    parts.flags.push({ pivot, mesh: flag });
  };
  for (const cfg of MASTS) {
    const s = cfg.z / HL;
    const base = floorAt(s) - 0.2;
    masts.add(spar(V(0, base, cfg.z), V(0, cfg.top, cfg.z), 0.46, 0.17, m.mast, cfg.name));
    // fighting top: white platform with an iron hoop
    const top = new THREE.Mesh(new THREE.CylinderGeometry(1.35, 1.2, 0.25, 18), m.white);
    top.position.set(0, cfg.top1, cfg.z);
    const hoop = new THREE.Mesh(new THREE.TorusGeometry(1.35, 0.06, 6, 24), m.iron);
    hoop.rotation.x = Math.PI / 2;
    hoop.position.set(0, cfg.top1 + 0.45, cfg.z);
    masts.add(top, hoop);
    for (const [i, y] of cfg.yards.entries()) {
      const brace = new THREE.Group();
      brace.name = `${cfg.name}_yard${i}`;
      brace.position.set(0, y.y, cfg.z);
      brace.add(spar(V(0, 0, 0.42), V(y.w / 2, 0, 0.42), 0.17, 0.08, m.mast, 'yard_p'));
      brace.add(spar(V(0, 0, 0.42), V(-y.w / 2, 0, 0.42), 0.17, 0.08, m.mast, 'yard_s'));
      const rig = new THREE.Group();
      rig.position.set(0, 0.05, 0.58);
      const canvas = squareSail(y.top, y.bot, y.h, i === 0 ? 1.6 : 1.2, y.mat, `${cfg.name}_sail${i}`);
      rig.add(canvas);
      if (y.mat === m.sailEmblem) { // lettering: second face so it reads correctly from behind too
        const back = new THREE.Mesh(canvas.geometry, m.sailEmblemBack);
        back.name = `${cfg.name}_sail${i}_back`;
        rig.add(back);
      }
      brace.add(rig);
      const lifts = new RopeBuilder();
      for (const sd of SIDES) lifts.add(V(sd * y.w / 2, 0, 0.42), V(0, Math.min(2.6, cfg.top - y.y - 0.2), 0), 0.03);
      brace.add(lifts.build(sm.rope, 'lifts'));
      masts.add(brace);
      parts.braces.push(brace);
      parts.sails.push({ rig, mesh: canvas });
    }
    // shrouds with ratlines down to the rails
    const shroudTop = cfg.yards[0].y + 0.6;
    for (const sd of SIDES) {
      const tops = [], foots = [];
      for (const o of [-2.2, -1.4, -0.6, 0.2]) {
        const zz = cfg.z + o, s2 = zz / HL, gy = gunwale(s2);
        foots.push(V(sd * (halfWidth(s2, gy) + 0.1), gy, zz));
        tops.push(V(sd * 0.9, shroudTop, cfg.z + o * 0.25));
      }
      for (let k = 0; k < tops.length; k++) {
        ropes.add(foots[k], tops[k], 0.045);
        if (k > 0) ropes.ratlines(foots[k - 1], tops[k - 1], foots[k], tops[k]);
      }
      const bz = Math.max(cfg.z - 7, -HL + 0.6), bs = bz / HL;
      ropes.add(V(sd * 0.15, cfg.top - 1, cfg.z), V(sd * halfWidth(bs, gunwale(bs)), gunwale(bs), bz), 0.035);
    }
    masts.add(spar(V(0, cfg.top - 0.2, cfg.z), V(0, cfg.top + 1.6, cfg.z), 0.07, 0.05, m.mast, `${cfg.name}_flagpole`));
    addFlag(V(0, cfg.top + 1.55, cfg.z + 0.05), cfg.name === 'mainmast' ? 3.4 : 2.6, cfg.name === 'mainmast' ? 2.6 : 2.0, `${cfg.name}_flag`);
    const head = new THREE.Object3D();
    head.name = `${cfg.name}_masthead`;
    head.position.set(0, cfg.top + 1.7, cfg.z);
    body.add(head);
    parts.mastheads.push(head);
  }

  // ---- bowsprit + two jibs
  const fore = MASTS[0], main = MASTS[1], miz = MASTS[2];
  const spritBase = V(0, md(0.9) + FORE_RAISE + 0.3, HL * 0.86);
  const spritTip = V(0, md(1) + FORE_RAISE + 4.2, HL + 11);
  masts.add(spar(spritBase, spritTip, 0.3, 0.12, m.mast, 'bowsprit'));
  const along = (t) => spritBase.clone().lerp(spritTip, t);
  const jibs = [
    { head: V(0, fore.top - 3, fore.z + 0.3), tack: along(0.95), clew: V(0, md(0.7) + FORE_RAISE + 2.4, HL * 0.82) },
    { head: V(0, fore.yards[1].y + 0.4, fore.z + 0.3), tack: along(0.6), clew: V(0, md(0.6) + FORE_RAISE + 1.8, HL * 0.66) },
  ];
  for (const [i, j] of jibs.entries()) {
    const jib = patchSail(j.head, j.head, j.clew, j.tack, V(1, 0, 0), 0.9, m.sailPlain, `jib${i}`);
    const rig = new THREE.Group();
    rig.name = `jib${i}_rig`;
    rig.add(jib);
    masts.add(rig);
    parts.sails.push({ rig, mesh: jib, uniform: true }); // furls toward its head
    ropes.add(j.head, j.tack, 0.04);
  }
  ropes.add(V(0, main.top - 1, main.z), V(0, fore.yards[1].y + 0.5, fore.z), 0.045);
  ropes.add(V(0, main.yards[0].y + 0.6, main.z), V(0, md(0.3) + 0.6, fore.z - 0.6), 0.05);
  ropes.add(V(0, miz.top - 1, miz.z), V(0, main.yards[0].y + 1.5, main.z), 0.04);

  // ---- broadside cannons behind the upper gun strip
  const guns = add(new THREE.Group(), 'cannons');
  for (const sd of SIDES) {
    const sideName = sd > 0 ? 'port' : 'starboard';
    [-0.4, -0.25, -0.1, 0.05, 0.2, 0.35].forEach((s, i) => {
      const y = md(s);
      const p = L.onHull(s, y + 0.6, sd, 0);
      const c = createCannon(sm, `cannon_${sideName}_${i}`);
      c.position.set(p.pos.x - sd * 1.2, y, p.pos.z);
      c.rotation.y = p.yaw;
      Object.assign(c.userData, { side: sideName, index: i, recoil: 0 });
      guns.add(c);
      parts.cannons[sideName].push(c);
    });
  }

  // ---- white rails with posts along the bulwarks and across the stern
  for (const sd of SIDES) {
    const pts = [];
    for (let i = 0; i <= 80; i++) {
      const s = -1 + (1.95 * i) / 80;
      const x = sd * (halfWidth(s, gunwale(s)) - 0.05);
      pts.push(V(x, gunwale(s) + 0.45, s * HL));
      if (i % 2 === 0) {
        const post = mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.45, 6), m.white, 'rail_post');
        post.position.set(x, gunwale(s) + 0.22, s * HL);
      }
    }
    mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 160, 0.07, 6), m.white, 'rail');
  }
  const sternRail = mesh(new THREE.BoxGeometry(halfWidth(-1, gS) * 2, 0.12, 0.12), m.white, 'rail_stern');
  sternRail.position.set(0, gS + 0.45, -HL);

  // ---- helm + rudder
  const helm = createWheel(sm);
  helm.position.set(0, floorAt(-0.61), AFT_START * HL - 1.6);
  add(helm);
  parts.wheel = helm.userData.wheel;
  const rudder = new THREE.Group();
  rudder.name = 'rudder';
  rudder.position.set(0, 0, -HL - 0.05);
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.3, 4.8, 1.5), m.navy);
  blade.position.set(0, -0.4, -0.7);
  rudder.add(blade);
  add(rudder);
  parts.rudder = rudder;

  body.add(ropes.build(sm.rope, 'rigging'));
  body.traverse((o) => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; } });
  const dynamic = new Set([
    ...parts.braces, ...parts.flags.map((f) => f.pivot), ...parts.cannons.port, ...parts.cannons.starboard,
    ...parts.bowBattery.map((b) => b.group), ...parts.sails.filter((s) => s.uniform).map((s) => s.rig),
    parts.wheel, rudder,
  ]);
  ship.mergeStats = mergeStatic(body, dynamic);
}
