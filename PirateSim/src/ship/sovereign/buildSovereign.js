import * as THREE from 'three';
import {
  HL, AFT_START, AFT_RAISE, FORE_START, FORE_RAISE, mainDeck, gunwale, floorAt, halfWidth, SOVEREIGN_SHAPE, SOVEREIGN_HULL,
} from './sovereignShape.js';
import { createSovereignMaterials } from './sovereignMaterials.js';
import { makeLoft } from '../loft.js';
import {
  RopeBuilder, squareSail, createFlag, createCannon, createWheel, createLantern, spar,
} from '../parts.js';
import { mergeStatic } from '../mergeStatic.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const UP = new THREE.Vector3(0, 1, 0);

/**
 * Build the Crimson Sovereign into `ship` (a PirateShip): a deep maroon galleon with gold ribs and
 * trim, an open gold cage at the bow holding a giant bow cannon and a golden mermaid, three
 * masts of crimson sails (a crowned skull), barrel tops, a polka-dot egg on deck
 * and a gilded stern gallery.
 */
export function buildSovereign(ship) {
  const m = createSovereignMaterials(ship.renderer);
  const sm = ship.mats;
  const L = makeLoft(SOVEREIGN_SHAPE);
  const { SIDES } = L;
  const body = ship.body;
  const parts = ship.parts;
  ship.hull = SOVEREIGN_HULL;
  const ropes = new RopeBuilder();
  const add = (obj, name) => { if (name) obj.name = name; body.add(obj); return obj; };
  const mesh = (g, mat, name) => add(new THREE.Mesh(g, mat), name);
  const md = mainDeck;

  // ---- hull: dark keel, and painted near-black where the bow cage shows the interior
  mesh(L.hull({
    tileU: 5, tileV: 1.6,
    colorAt: (s, y) => (y < 0.2 ? [0.45, 0.4, 0.4] : s > FORE_START - 0.02 && y > -0.6 ? [0.18, 0.14, 0.14] : [1, 1, 1]),
  }), m.hull, 'hull');
  mesh(L.band((s) => gunwale(s) - 0.4, (s) => gunwale(s) - 0.06, 4.2, -1, FORE_START + 0.02), m.bandGold, 'band_ornament');
  mesh(L.band((s) => md(s) - 0.26, (s) => md(s) - 0.06, 3, -1, FORE_START + 0.02), m.gold, 'wale_upper');
  mesh(L.band((s) => md(s) - 1.75, (s) => md(s) - 1.58, 3, -1, FORE_START + 0.02), m.gold, 'wale_lower');
  mesh(L.band((s) => md(s) + 1.45, (s) => md(s) + 1.75, 4.2, -1, AFT_START - 0.04, { transom: false }), m.bandGoldB, 'castle_band');

  // vertical rib frames down the hull sides
  for (const sd of SIDES) {
    for (let s = -0.93; s <= FORE_START - 0.04; s += 0.085) {
      const pts = [];
      for (let k = 0; k <= 10; k++) {
        const y = -1.9 + ((gunwale(s) - 0.45 + 1.9) * k) / 10;
        pts.push(V(sd * (halfWidth(s, y) + 0.08), y, s * HL));
      }
      mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, 0.1, 5), m.rib, 'rib');
    }
  }
  // square gold-framed gunports along the lower deck
  for (const sd of SIDES) {
    for (const s of [-0.47, -0.36, -0.25, -0.05, 0.06, 0.17, 0.33, 0.44]) {
      const p = L.onHull(s, md(s) - 0.95, sd, 0.06);
      const g = mesh(new THREE.PlaneGeometry(0.85, 0.85), m.gunport, 'gunport');
      g.position.copy(p.pos);
      g.rotation.y = p.yaw + Math.PI / 2;
    }
  }

  // ---- decks + castle walls
  mesh(L.deck(AFT_START - 0.01, FORE_START + 0.01, md, 60, 4), m.deck, 'main_deck');
  mesh(L.deck(-1, AFT_START, (s) => md(s) + AFT_RAISE, 24, 4), m.deck, 'castle_deck');
  mesh(L.deck(FORE_START, 0.95, (s) => md(s) + FORE_RAISE, 20, 4, 0.12), m.deck, 'forecastle_deck');
  mesh(L.bulkhead(AFT_START, md(AFT_START), md(AFT_START) + AFT_RAISE, 3), m.wall, 'castle_wall');
  mesh(L.bulkhead(FORE_START, md(FORE_START), md(FORE_START) + FORE_RAISE, 3), m.wall, 'forecastle_wall');
  const qz = AFT_START * HL + 0.05, qy = md(AFT_START);
  const plaque = mesh(new THREE.PlaneGeometry(1.5, 1.5), m.wheelPlaque, 'wheel_plaque');
  plaque.position.set(0, qy + 1.9, qz);
  for (const x of [-2.4, 2.4]) {
    const door = mesh(new THREE.BoxGeometry(1.0, 1.7, 0.08), m.dark, 'cabin_door');
    door.position.set(x, qy + 0.85, qz);
    const frame = mesh(new THREE.BoxGeometry(1.2, 1.9, 0.05), m.gold, 'door_frame');
    frame.position.set(x, qy + 0.95, qz - 0.02);
  }

  // ---- gilded stern: gallery of arched windows across the transom and on the quarters
  const gS = gunwale(-1), yTop = gS - 0.25, yBot = md(-1) + 0.75;
  const wT = halfWidth(-1, (yTop + yBot) / 2) * 2;
  const gallery = mesh(new THREE.PlaneGeometry(wT, yTop - yBot), m.stern, 'stern_gallery');
  gallery.position.set(0, (yTop + yBot) / 2, -HL - 0.09);
  gallery.rotation.y = Math.PI;
  for (const sd of SIDES) {
    const p = L.onHull(-0.82, md(-0.82) + 1.9, sd, 0.08);
    const q = mesh(new THREE.PlaneGeometry(4.6, 2.0), m.stern, 'quarter_gallery');
    q.position.copy(p.pos);
    q.rotation.y = p.yaw + Math.PI / 2;
  }
  const lanterns = add(new THREE.Group(), 'lanterns');
  for (const sd of SIDES) {
    const l = createLantern(sm, sd > 0 ? 'lantern_port' : 'lantern_starboard');
    l.scale.setScalar(1.7);
    l.position.set(sd * (halfWidth(-1, gS) - 0.35), gS + 0.9, -HL + 0.25);
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 1.0, 8), m.gold);
    post.position.set(l.position.x, gS + 0.4, l.position.z);
    lanterns.add(l, post);
    parts.lanterns.push(l);
  }

  // ---- gold bow cage: curved bars over a dark interior, with a heavy stem post
  const C = V(0, 2.2, HL * 0.74);
  const R = V(halfWidth(0.62, md(0.62) + 0.5) + 0.4, 3.45, HL * 0.36);
  const onCage = (lat, lon, k = 1) => V(R.x * k * Math.cos(lat) * Math.sin(lon), R.y * k * Math.sin(lat), R.z * k * Math.cos(lat) * Math.cos(lon)).add(C);
  const D = Math.PI / 180;
  const bar = (fn, n, radius, name) => {
    const pts = Array.from({ length: n + 1 }, (_, i) => fn(i / n));
    mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), n * 3, radius, 6), m.gold, name);
  };
  for (const lon of [-90, -68, -45, -22, 0, 22, 45, 68, 90]) {
    bar((t) => onCage((-60 + 135 * t) * D, lon * D), 14, lon === 0 ? 0.24 : 0.15, 'cage_rib');
  }
  for (const lat of [-38, -14, 10, 34, 56, 74]) {
    bar((t) => onCage(lat * D, (-90 + 180 * t) * D), 18, 0.14, 'cage_ring');
  }
  const shell = mesh(new THREE.SphereGeometry(1, 28, 16, 0, Math.PI, 15 * D, 135 * D), m.dark, 'cage_interior');
  shell.scale.set(R.x - 0.18, R.y - 0.18, R.z - 0.18);
  shell.position.copy(C);

  // giant bow cannon pointing forward and up, held by two golden mermaids
  const bow = add(new THREE.Group(), 'bow_cannon');
  bow.position.set(0, md(0.7) + FORE_RAISE + 1.1, HL * 0.64);
  const dir = V(0, Math.sin(20 * D), Math.cos(20 * D));
  bow.quaternion.setFromUnitVectors(UP, dir);
  bow.scale.setScalar(1.55); // the giant bow gun juts well past the cage
  const prof = [[0, -0.6], [0.45, -0.6], [0.6, -0.4], [0.62, 0.2], [0.55, 0.4], [0.5, 5.6], [0.62, 5.8], [0.62, 6.4], [0.42, 6.4], [0.42, 5.0]]
    .map(([r, y]) => new THREE.Vector2(r, y));
  bow.add(new THREE.Mesh(new THREE.LatheGeometry(prof, 24), m.crimson));
  for (const y of [0.0, 1.6, 3.4, 5.9]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(y > 5 ? 0.64 : 0.6, 0.09, 8, 24), m.gold);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = y;
    bow.add(ring);
  }
  const bowMuzzle = new THREE.Object3D();
  bowMuzzle.name = 'bow_cannon_muzzle';
  bowMuzzle.position.y = 6.6;
  bow.add(bowMuzzle);
  parts.bowCannon = { group: bow, base: bow.position.clone(), axis: dir.clone(), muzzle: bowMuzzle, kick: 0 };
  const bowMount = mesh(new THREE.BoxGeometry(2.2, 1.2, 3.0), m.gold, 'bow_cannon_mount');
  bowMount.position.set(0, md(0.7) + FORE_RAISE + 0.5, HL * 0.64 - 0.3);
  for (const sd of SIDES) {
    const mer = mesh(new THREE.PlaneGeometry(4.3, 6.15), m.mermaid, 'mermaid');
    mer.position.set(sd * 1.15, md(0.8) + FORE_RAISE + 2.3, HL * 0.8);
    mer.rotation.y = sd > 0 ? Math.PI / 2 : -Math.PI / 2;
  }

  // ---- masts, yards, crimson sails, barrel tops, flags
  const masts = add(new THREE.Group(), 'masts');
  const flags = add(new THREE.Group(), 'flags');
  const MASTS = [
    { name: 'foremast', z: 7.2, top: 27, barrel: 14.25, yards: [
      { y: 13.6, w: 15, top: 14.2, bot: 15.2, h: 6.4, mat: m.sailCrown },
      { y: 20.0, w: 11.5, top: 10.8, bot: 12.6, h: 5.4, mat: m.sailSkull },
      { y: 24.6, w: 7, top: 6.4, bot: 8.2, h: 3.6, mat: m.sailPlain }] },
    { name: 'mainmast', z: -1.0, top: 31, barrel: 16.0, yards: [
      { y: 15.2, w: 18, top: 17, bot: 18, h: 8.2, mat: m.sailPlain },
      { y: 22.6, w: 13.5, top: 12.6, bot: 14.6, h: 6.0, mat: m.sailPlain },
      { y: 28.0, w: 8.5, top: 7.8, bot: 9.8, h: 4.2, mat: m.sailPlain }] },
    { name: 'mizzenmast', z: -11.0, top: 25, barrel: null, yards: [
      { y: 15.6, w: 11, top: 10.2, bot: 11.4, h: 6.0, mat: m.sailPlain },
      { y: 21.0, w: 8, top: 7.4, bot: 8.6, h: 4.5, mat: m.sailPlain }] },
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
    masts.add(spar(V(0, base, cfg.z), V(0, cfg.top, cfg.z), 0.48, 0.18, m.mast, cfg.name));
    if (cfg.barrel) {
      const top = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.35, 1.1, 18, 1, true), m.topWood);
      top.position.set(0, cfg.barrel, cfg.z);
      const floor = new THREE.Mesh(new THREE.CircleGeometry(1.5, 18), m.topWood);
      floor.rotation.x = -Math.PI / 2;
      floor.position.set(0, cfg.barrel - 0.5, cfg.z);
      const hoop = new THREE.Mesh(new THREE.TorusGeometry(1.6, 0.07, 6, 24), m.gold);
      hoop.rotation.x = Math.PI / 2;
      hoop.position.set(0, cfg.barrel + 0.55, cfg.z);
      masts.add(top, floor, hoop);
    }
    for (const [i, y] of cfg.yards.entries()) {
      const brace = new THREE.Group();
      brace.name = `${cfg.name}_yard${i}`;
      brace.position.set(0, y.y, cfg.z);
      brace.add(spar(V(0, 0, 0.42), V(y.w / 2, 0, 0.42), 0.18, 0.09, m.mast, 'yard_p'));
      brace.add(spar(V(0, 0, 0.42), V(-y.w / 2, 0, 0.42), 0.18, 0.09, m.mast, 'yard_s'));
      const rig = new THREE.Group();
      rig.position.set(0, 0.05, 0.58);
      const canvas = squareSail(y.top, y.bot, y.h, i === 0 ? 1.6 : 1.2, y.mat, `${cfg.name}_sail${i}`);
      rig.add(canvas);
      if (y.mat === m.sailCrown) { // lettering: second face so it reads correctly from behind too
        const back = new THREE.Mesh(canvas.geometry, m.sailCrownBack);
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
      for (const o of [-2.4, -1.5, -0.6, 0.3]) {
        const zz = cfg.z + o, ss = zz / HL, gy = gunwale(ss);
        foots.push(V(sd * (halfWidth(ss, gy) + 0.1), gy, zz));
        tops.push(V(sd * 0.95, shroudTop, cfg.z + o * 0.25));
      }
      for (let k = 0; k < tops.length; k++) {
        ropes.add(foots[k], tops[k], 0.045);
        if (k > 0) ropes.ratlines(foots[k - 1], tops[k - 1], foots[k], tops[k]);
      }
      const bz = Math.max(cfg.z - 7, -HL + 0.6), bs = bz / HL;
      ropes.add(V(sd * 0.15, cfg.top - 1, cfg.z), V(sd * halfWidth(bs, gunwale(bs)), gunwale(bs), bz), 0.035);
    }
    masts.add(spar(V(0, cfg.top - 0.2, cfg.z), V(0, cfg.top + 1.6, cfg.z), 0.07, 0.05, m.mast, `${cfg.name}_flagpole`));
    addFlag(V(0, cfg.top + 1.55, cfg.z + 0.05), cfg.name === 'mainmast' ? 3.6 : 2.7, cfg.name === 'mainmast' ? 2.4 : 1.8, `${cfg.name}_flag`);
    const head = new THREE.Object3D();
    head.name = `${cfg.name}_masthead`;
    head.position.set(0, cfg.top + 1.7, cfg.z);
    body.add(head);
    parts.mastheads.push(head);
  }
  const [fore, main, miz] = MASTS;
  ropes.add(V(0, fore.top - 1, fore.z), V(0, C.y + R.y * 0.9, C.z + R.z * 0.45), 0.05);       // forestay into the cage
  ropes.add(V(0, fore.yards[0].y + 0.6, fore.z), V(0, C.y + R.y * 0.6, C.z + R.z * 0.8), 0.05);
  ropes.add(V(0, main.top - 1, main.z), V(0, fore.yards[1].y + 0.5, fore.z), 0.045);
  ropes.add(V(0, main.yards[0].y + 0.6, main.z), V(0, md(0.4) + 0.6, fore.z - 0.6), 0.05);
  ropes.add(V(0, miz.top - 1, miz.z), V(0, main.yards[0].y + 1.5, main.z), 0.04);

  // ---- polka-dot egg dome on the main deck
  const egg = mesh(new THREE.SphereGeometry(2.4, 28, 18), m.egg, 'egg_dome');
  egg.scale.set(1, 1.3, 1);
  egg.position.set(0, md(-0.33) + 2.0, -5.3);

  // ---- broadside cannons on the main deck
  const guns = add(new THREE.Group(), 'cannons');
  for (const sd of SIDES) {
    const sideName = sd > 0 ? 'port' : 'starboard';
    [-0.42, -0.27, -0.12, 0.03, 0.18, 0.33].forEach((s, i) => {
      const y = md(s);
      const p = L.onHull(s, y + 0.62, sd, 0);
      const c = createCannon(sm, `cannon_${sideName}_${i}`);
      c.position.set(p.pos.x - sd * 1.2, y, p.pos.z);
      c.rotation.y = p.yaw;
      Object.assign(c.userData, { side: sideName, index: i, recoil: 0 });
      guns.add(c);
      parts.cannons[sideName].push(c);
    });
  }

  // ---- gold rails along the bulwarks and across the stern
  for (const sd of SIDES) {
    const pts = [];
    for (let i = 0; i <= 80; i++) {
      const s = -1 + ((FORE_START + 0.06 + 1) * i) / 80;
      const x = sd * (halfWidth(s, gunwale(s)) - 0.05);
      pts.push(V(x, gunwale(s) + 0.5, s * HL));
      if (i % 2 === 0) {
        const post = mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.5, 6), m.gold, 'rail_post');
        post.position.set(x, gunwale(s) + 0.25, s * HL);
      }
    }
    mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 160, 0.08, 6), m.gold, 'rail');
  }
  const sternRail = mesh(new THREE.BoxGeometry(halfWidth(-1, gS) * 2, 0.14, 0.14), m.gold, 'rail_stern');
  sternRail.position.set(0, gS + 0.5, -HL);

  // ---- helm + rudder
  const helm = createWheel(sm);
  helm.position.set(0, floorAt(-0.6), -9.7);
  add(helm);
  parts.wheel = helm.userData.wheel;
  const rudder = new THREE.Group();
  rudder.name = 'rudder';
  rudder.position.set(0, 0, -HL - 0.05);
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.3, 5.2, 1.6), m.wall);
  blade.position.set(0, -0.4, -0.75);
  rudder.add(blade);
  add(rudder);
  parts.rudder = rudder;

  body.add(ropes.build(sm.rope, 'rigging'));
  body.traverse((o) => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; } });
  const dynamic = new Set([...parts.braces, ...parts.flags.map((f) => f.pivot), ...parts.cannons.port, ...parts.cannons.starboard, parts.wheel, rudder, bow]);
  ship.mergeStats = mergeStatic(body, dynamic);
}
