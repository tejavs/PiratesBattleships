import * as THREE from 'three';
import {
  HL, AFT_START, AFT_RAISE, FORE_START, FORE_RAISE, mainDeck, gunwale, floorAt, halfWidth, VIPER_SHAPE, VIPER_HULL,
} from './viperShape.js';
import { createViperMaterials } from './viperMaterials.js';
import { makeLoft } from '../loft.js';
import {
  RopeBuilder, squareSail, createFlag, createCannon, createWheel, createLantern, spar,
} from '../parts.js';
import { mergeStatic } from '../mergeStatic.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);

/** A flat panel whose texture repeats every `tile` metres across (1 = stretch once). */
function panel(w, h, tileW = 0) {
  const g = new THREE.PlaneGeometry(w, h);
  if (tileW) {
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * (w / tileW));
  }
  return g;
}

/**
 * Build the Perfume Viper into `ship` (a PirateShip): a red galleon with a gallery of arched
 * windows along its sides, a palace deck house crowned by a red tiled dome and gold cupola,
 * paddle wheels in serpent-crested housings, red serpent sails, a dragon-serpent figurehead and a
 * palace stern castle. The two serpents that pull it are added by PirateShip (serpents.js).
 */
export function buildViper(ship) {
  const m = createViperMaterials(ship.renderer);
  const sm = ship.mats;
  const L = makeLoft(VIPER_SHAPE);
  const { SIDES } = L;
  const body = ship.body;
  const parts = ship.parts;
  ship.hull = VIPER_HULL;
  const ropes = new RopeBuilder();
  const add = (obj, name) => { if (name) obj.name = name; body.add(obj); return obj; };
  const mesh = (g, mat, name) => add(new THREE.Mesh(g, mat), name);
  const md = mainDeck;

  // ---- hull: dark planks with red strakes, a gallery of arched windows, studded black wale
  mesh(L.hull({ tileU: 8, tileV: 3.5, colorAt: (s, y) => (y < 0.1 ? [0.6, 0.55, 0.55] : [1, 1, 1]) }), m.hull, 'hull');
  mesh(L.band((s) => md(s) - 2.2, (s) => md(s) - 0.12, 5, -1, FORE_START - 0.04), m.windows, 'window_gallery');
  mesh(L.band((s) => gunwale(s) - 0.44, (s) => gunwale(s) - 0.08, 2, -1, 0.97), m.studs, 'band_studs');
  mesh(L.band((s) => md(s) - 2.36, (s) => md(s) - 2.2, 3, -1, FORE_START - 0.04), m.gold, 'wale_gold');
  mesh(L.band((s) => gunwale(s) - 0.56, (s) => gunwale(s) - 0.44, 3, -1, 0.97), m.gold, 'wale_gold_top');
  // serpent medallions on the bow
  for (const sd of SIDES) {
    const p = L.onHull(0.72, md(0.72) - 0.6, sd, 0.1);
    const med = mesh(new THREE.PlaneGeometry(2.3, 2.3), m.medallion, 'bow_medallion');
    med.position.copy(p.pos);
    med.rotation.y = p.yaw + Math.PI / 2;
  }

  // ---- decks + castle walls
  mesh(L.deck(AFT_START - 0.01, FORE_START + 0.01, md, 60, 3), m.deck, 'main_deck');
  mesh(L.deck(-1, AFT_START, (s) => md(s) + AFT_RAISE, 24, 3), m.deck, 'castle_deck');
  mesh(L.deck(FORE_START, 0.96, (s) => md(s) + FORE_RAISE, 20, 3, 0.12), m.deck, 'forecastle_deck');
  mesh(L.bulkhead(AFT_START, md(AFT_START), md(AFT_START) + AFT_RAISE), m.castle, 'castle_wall');
  mesh(L.bulkhead(FORE_START, md(FORE_START), md(FORE_START) + FORE_RAISE, 3), m.wall, 'forecastle_wall');

  // ---- palace stern: gallery on the transom and the quarters
  const gS = gunwale(-1), yTop = gS - 0.1, yBot = md(-1) - 1.4;
  const wT = halfWidth(-1, (yTop + yBot) / 2) * 2;
  const gallery = mesh(new THREE.PlaneGeometry(wT, yTop - yBot), m.castle, 'stern_gallery');
  gallery.position.set(0, (yTop + yBot) / 2, -HL - 0.08);
  gallery.rotation.y = Math.PI;
  for (const sd of SIDES) {
    const p = L.onHull(-0.83, md(-0.83) + 1.5, sd, 0.08);
    const q = mesh(new THREE.PlaneGeometry(4.2, 3.6), m.castle, 'quarter_gallery');
    q.position.copy(p.pos);
    q.rotation.y = p.yaw + Math.PI / 2;
  }
  const lanterns = add(new THREE.Group(), 'lanterns');
  for (const sd of SIDES) {
    const l = createLantern(sm, sd > 0 ? 'lantern_port' : 'lantern_starboard');
    l.scale.setScalar(1.6);
    l.position.set(sd * (halfWidth(-1, gS) - 0.35), gS + 0.9, -HL + 0.25);
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 1.0, 8), m.gold);
    post.position.set(l.position.x, gS + 0.4, l.position.z);
    lanterns.add(l, post);
    parts.lanterns.push(l);
  }

  // ---- the palace deck house amidships, crowned with a tiled dome and a gold cupola
  const PZ0 = -7.6, PZ1 = -0.7, PW = 3.3, PY = 2.3, PH = 4.4;
  const PZ = (PZ0 + PZ1) / 2, PL = PZ1 - PZ0;
  const palace = add(new THREE.Group(), 'palace');
  for (const sd of SIDES) {
    const wall = new THREE.Mesh(panel(PL, PH, PL / 2), m.palace);
    wall.position.set(sd * PW, PY + PH / 2, PZ);
    wall.rotation.y = sd * Math.PI / 2;
    palace.add(wall);
  }
  for (const [z, ry] of [[PZ1, 0], [PZ0, Math.PI]]) {
    const wall = new THREE.Mesh(panel(PW * 2, PH, PW), m.palace);
    wall.position.set(0, PY + PH / 2, z);
    wall.rotation.y = ry;
    palace.add(wall);
  }
  // battlements around the roof edge
  const BH = 0.85, bt = BH * (588 / 172);
  for (const sd of SIDES) {
    const b = new THREE.Mesh(panel(PL + 0.2, BH, bt), m.battlement);
    b.position.set(sd * (PW + 0.05), PY + PH + BH / 2, PZ);
    b.rotation.y = sd * Math.PI / 2;
    palace.add(b);
  }
  for (const [z, ry] of [[PZ1 + 0.05, 0], [PZ0 - 0.05, Math.PI]]) {
    const b = new THREE.Mesh(panel(PW * 2 + 0.2, BH, bt), m.battlement);
    b.position.set(0, PY + PH + BH / 2, z);
    b.rotation.y = ry;
    palace.add(b);
  }
  const cornice = new THREE.Mesh(new THREE.BoxGeometry(PW * 2 + 0.4, 0.18, PL + 0.4), m.gold);
  cornice.position.set(0, PY + PH, PZ);
  const roofDeck = new THREE.Mesh(new THREE.PlaneGeometry(PW * 2, PL), m.roof);
  roofDeck.rotation.x = -Math.PI / 2;
  roofDeck.position.set(0, PY + PH + 0.1, PZ);
  palace.add(cornice, roofDeck);
  // dome: red tiles with gold ribs, on a gold ring
  const DR = 2.9, DH = 2.7, DY = PY + PH + 0.1;
  const prof = [];
  for (let i = 0; i <= 16; i++) {
    const t = i / 16, a = t * Math.PI / 2;
    prof.push(new THREE.Vector2(Math.max(1.05, DR * Math.cos(a) ** 0.85), DH * Math.sin(a)));
  }
  const dome = new THREE.Mesh(new THREE.LatheGeometry(prof, 36), m.dome);
  dome.position.set(0, DY, PZ);
  palace.add(dome);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(DR + 0.05, 0.14, 8, 40), m.gold);
  ring.rotation.x = Math.PI / 2;
  ring.position.set(0, DY + 0.05, PZ);
  palace.add(ring);
  for (let k = 0; k < 12; k++) { // gold ribs over the tiles
    const a = (k / 12) * Math.PI * 2;
    const pts = prof.map((p) => V(Math.cos(a) * (p.x + 0.04), DY + p.y, PZ + Math.sin(a) * (p.x + 0.04)));
    palace.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, 0.05, 4), m.gold));
  }
  // cupola: drum with windows (the palace texture), gold bell, spire
  const cy = DY + DH - 0.05;
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 1.0, 16, 1, true), m.palace);
  drum.position.set(0, cy + 0.5, PZ);
  const bell = new THREE.Mesh(new THREE.LatheGeometry([[1.3, 0], [1.25, 0.25], [1.0, 0.6], [0.55, 1.0], [0.25, 1.35], [0.12, 1.5]]
    .map(([x, y]) => new THREE.Vector2(x, y)), 20), m.gold);
  bell.position.set(0, cy + 1.0, PZ);
  const spire = new THREE.Mesh(new THREE.ConeGeometry(0.12, 1.4, 8), m.gold);
  spire.position.set(0, cy + 3.15, PZ);
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), m.gold);
  knob.position.set(0, cy + 2.5, PZ);
  palace.add(drum, bell, spire, knob);

  // ---- paddle wheels in red housings crested with the serpent medallion
  const WZ = (PZ0 + PZ1) / 2, WY = 1.0, WR = 2.6, WW = 1.3;
  const ws = WZ / HL;
  parts.paddleWheels = [];
  for (const sd of SIDES) {
    const cx = sd * (halfWidth(ws, WY + 1.5) + WW / 2 + 0.25);
    // the wheel: two rims, spokes, a hub and paddle boards (axle = local z, spun by PirateShip)
    const wheel = new THREE.Group();
    wheel.name = `paddle_wheel_${sd > 0 ? 0 : 1}`;
    for (const z of [-WW / 2, WW / 2]) {
      const rim = new THREE.Mesh(new THREE.TorusGeometry(WR - 0.15, 0.09, 6, 32), m.red);
      rim.position.z = z;
      wheel.add(rim);
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2;
        const spoke = new THREE.Mesh(new THREE.BoxGeometry(WR - 0.2, 0.12, 0.1), m.darkWood);
        spoke.position.set(Math.cos(a) * (WR - 0.2) / 2, Math.sin(a) * (WR - 0.2) / 2, z);
        spoke.rotation.z = a;
        wheel.add(spoke);
      }
    }
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2;
      const board = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.1, WW + 0.1), m.paddle);
      board.position.set(Math.cos(a) * (WR - 0.45), Math.sin(a) * (WR - 0.45), 0);
      board.rotation.z = a;
      wheel.add(board);
    }
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, WW + 0.5, 12), m.iron);
    hub.rotation.x = Math.PI / 2;
    wheel.add(hub);
    wheel.position.set(cx, WY, WZ);
    wheel.rotation.y = -Math.PI / 2; // axle across the ship; spinning about local z rolls it forward
    add(wheel);
    parts.paddleWheels.push(wheel);
    // housing over the top half, flat outer face with the medallion
    const HR = WR + 0.3;
    const hood = new THREE.Mesh(new THREE.CylinderGeometry(HR, HR, WW + 0.3, 28, 1, true, 0, Math.PI), m.red);
    hood.rotation.z = Math.PI / 2;
    hood.position.set(cx, WY, WZ);
    add(hood, 'wheel_housing');
    const face = new THREE.Mesh(new THREE.CircleGeometry(HR, 28, 0, Math.PI), m.wall);
    face.position.set(cx + sd * (WW / 2 + 0.16), WY, WZ);
    face.rotation.y = sd * Math.PI / 2;
    add(face, 'wheel_housing_face');
    const trim = new THREE.Mesh(new THREE.TorusGeometry(HR, 0.1, 6, 28, Math.PI), m.gold);
    trim.position.copy(face.position);
    trim.rotation.y = sd * Math.PI / 2;
    add(trim, 'wheel_housing_trim');
    const med = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 2.4), m.medallion);
    med.position.set(cx + sd * (WW / 2 + 0.2), WY + 1.35, WZ);
    med.rotation.y = sd * Math.PI / 2;
    add(med, 'wheel_medallion');
  }
  ship.wheelRadius = WR;

  // ---- dragon-serpent figurehead (one double-sided card: faces the bow from either side)
  const fig = mesh(new THREE.PlaneGeometry(3.4, 5.5), m.figurehead, 'figurehead');
  fig.position.set(0, gunwale(0.97) + 1.4, HL * 0.99);
  fig.rotation.y = Math.PI / 2;

  // ---- masts, yards, red serpent sails, flags
  const masts = add(new THREE.Group(), 'masts');
  const flags = add(new THREE.Group(), 'flags');
  const MASTS = [
    { name: 'foremast', z: 8.6, top: 21, yards: [
      { y: 10.4, w: 12, top: 11, bot: 12, h: 3.8, mat: m.sailPlainWide },
      { y: 17.4, w: 9, top: 8.4, bot: 9.4, h: 6.2, mat: m.sailserpentSmall }] },
    { name: 'mainmast', z: 1.6, top: 29, yards: [
      { y: 17.6, w: 16, top: 15, bot: 16, h: 13, mat: m.sailserpent },
      { y: 25.2, w: 10.5, top: 9.6, bot: 10.6, h: 5.6, mat: m.sailKanji }] },
    { name: 'mizzenmast', z: -12.2, top: 22, yards: [
      { y: 15.4, w: 10, top: 9.2, bot: 10, h: 6, mat: m.sailPlain }] },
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
    for (const y of [base + 1.2, (base + cfg.top) / 2, cfg.top - 3]) { // gold bands
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.06, 6, 16), m.gold);
      band.rotation.x = Math.PI / 2;
      band.position.set(0, y, cfg.z);
      masts.add(band);
    }
    for (const [i, y] of cfg.yards.entries()) {
      const brace = new THREE.Group();
      brace.name = `${cfg.name}_yard${i}`;
      brace.position.set(0, y.y, cfg.z);
      brace.add(spar(V(0, 0, 0.42), V(y.w / 2, 0, 0.42), 0.17, 0.08, m.mast, 'yard_p'));
      brace.add(spar(V(0, 0, 0.42), V(-y.w / 2, 0, 0.42), 0.17, 0.08, m.mast, 'yard_s'));
      const rig = new THREE.Group();
      rig.position.set(0, 0.05, 0.58);
      const canvas = squareSail(y.top, y.bot, y.h, i === 0 ? 1.5 : 1.1, y.mat, `${cfg.name}_sail${i}`);
      rig.add(canvas);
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
    }
    masts.add(spar(V(0, cfg.top - 0.2, cfg.z), V(0, cfg.top + 1.6, cfg.z), 0.07, 0.05, m.mast, `${cfg.name}_flagpole`));
    const big = cfg.name === 'mainmast';
    addFlag(V(0, cfg.top + 1.55, cfg.z + 0.05), big ? 3.8 : 2.8, big ? 2.5 : 1.85, `${cfg.name}_flag`);
    const head = new THREE.Object3D();
    head.name = `${cfg.name}_masthead`;
    head.position.set(0, cfg.top + 1.7, cfg.z);
    body.add(head);
    parts.mastheads.push(head);
  }
  const [fore, main, miz] = MASTS;
  ropes.add(V(0, fore.top - 1, fore.z), V(0, gunwale(0.98) + 0.4, HL * 0.97), 0.05);      // forestay
  ropes.add(V(0, main.top - 1, main.z), V(0, fore.yards[1].y + 0.5, fore.z), 0.045);
  ropes.add(V(0, miz.top - 1, miz.z), V(0, main.yards[0].y + 1.5, main.z), 0.04);

  // ---- broadside cannons on the main deck, ahead of the palace
  const guns = add(new THREE.Group(), 'cannons');
  for (const sd of SIDES) {
    const sideName = sd > 0 ? 'port' : 'starboard';
    [0.08, 0.2, 0.32, 0.44].forEach((s, i) => {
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
      const s = -1 + (1.96 * i) / 80;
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
  helm.position.set(0, floorAt(-0.68), -10.0);
  add(helm);
  parts.wheel = helm.userData.wheel;
  const rudder = new THREE.Group();
  rudder.name = 'rudder';
  rudder.position.set(0, 0, -HL - 0.05);
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.3, 4.8, 1.5), m.wall);
  blade.position.set(0, -0.4, -0.7);
  rudder.add(blade);
  add(rudder);
  parts.rudder = rudder;

  body.add(ropes.build(sm.rope, 'rigging'));
  body.traverse((o) => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; } });
  const dynamic = new Set([...parts.braces, ...parts.flags.map((f) => f.pivot), ...parts.cannons.port, ...parts.cannons.starboard,
    ...parts.paddleWheels, parts.wheel, rudder]);
  ship.mergeStats = mergeStatic(body, dynamic);
}
