import * as THREE from 'three';
import {
  HL, AFT_START, AFT_RAISE, FORE_START, FORE_RAISE, LOG, mainDeck, gunwale, floorAt, halfWidth, REQUIEM_SHAPE, REQUIEM_HULL,
} from './requiemShape.js';
import { createRequiemMaterials } from './requiemMaterials.js';
import { makeLoft } from '../loft.js';
import { RopeBuilder, squareSail, createFlag, createCannon, createWheel, createLantern, spar } from '../parts.js';
import { mergeStatic } from '../mergeStatic.js';
import { buildSkullFigurehead, buildCollar } from './requiemBow.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);

/** Textured quad from 4 corners (a, b bottom; c, d top). */
function quad(a, b, c, d) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([...a.toArray(), ...b.toArray(), ...c.toArray(), ...d.toArray()], 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 1, 1], 2));
  g.setIndex([0, 1, 2, 2, 1, 3]);
  g.computeVertexNormals();
  return g;
}

/** Wavy cabin top edge: high at the corners, dipping, a rounded crest in the middle (u = -1..1). */
const cabinTop = (u) => 0.75 * Math.abs(u) ** 3 - 0.2 * Math.abs(u) + 0.35 * Math.exp(-((u / 0.22) ** 2));

/**
 * Build the Black Requiem into `ship` (a PirateShip): the dread pirate's ship. A short, tubby
 * navy-blue hull with white wales and gold scroll trim, floating between two giant logs lashed
 * on with rope (the guns fire out of square ports in the logs, the log ends show their growth
 * rings). A horned skull biting two katanas glares from the bow over white-and-red collar arcs.
 * Aft, a tall navy cabin with a wavy white-trimmed roof, blue stern windows and lanterns on its
 * corners. Three masts of ragged black sails - BLACK BEARD and the three-skull Jolly Roger - on
 * pinkish yards with gold crow's-nest cups, and yellow lateen sails over the cabin.
 */
export function buildRequiem(ship) {
  const m = createRequiemMaterials(ship.renderer);
  const sm = ship.mats;
  const L = makeLoft(REQUIEM_SHAPE);
  const { SIDES } = L;
  const body = ship.body;
  const parts = ship.parts;
  ship.hull = REQUIEM_HULL;
  const ropes = new RopeBuilder();
  const add = (obj, name) => { if (name) obj.name = name; body.add(obj); return obj; };
  const mesh = (g, mat, name) => add(new THREE.Mesh(g, mat), name);
  const md = mainDeck;

  // ---- hull: navy planking, a white wale, gold scroll trim under a white-capped bulwark
  mesh(L.hull({ tileU: 6, tileV: 2.2 }), m.planks, 'hull');
  mesh(L.band((s) => md(s) - 1.25, (s) => md(s) - 0.85, 3, -1, 0.97), m.white, 'wale_white');
  mesh(L.band((s) => md(s) - 0.85, (s) => md(s) - 0.45, 4.5, -1, 0.97), m.trimGold, 'trim_gold');
  mesh(L.band((s) => -0.4, (s) => 0.15, 3, -1, 0.97), m.white, 'boot_white');    // white boot-top at the waterline
  // the bow armour: white plating with a gold band, under the skull
  mesh(L.band((s) => md(s) - 0.45, (s) => gunwale(s), 3, 0.8, 0.985, { transom: false }), m.white, 'bow_white');
  mesh(L.band((s) => md(s) + 0.1, (s) => md(s) + 0.55, 3, 0.8, 0.985, { transom: false, out: 0.06 }), m.trimGold, 'bow_gold');
  for (const sd of SIDES) { // white cap rail along the top edge
    const pts = [];
    for (let i = 0; i <= 60; i++) {
      const s = -1 + (1.97 * i) / 60;
      pts.push(V(sd * (halfWidth(s, gunwale(s)) + 0.02), gunwale(s) + 0.06, s * HL));
    }
    mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 120, 0.14, 8), m.white, 'cap_rail');
  }
  // a red sash with gold edges down the stem
  const sashH = gunwale(0.99) + 0.4;
  const sash = mesh(new THREE.BoxGeometry(0.9, sashH, 0.25), m.red, 'stem_sash');
  sash.position.set(0, sashH / 2 - 0.3, HL + 0.05);
  for (const sx of [-0.5, 0.5]) {
    const edge = mesh(new THREE.BoxGeometry(0.12, sashH, 0.28), m.gold, 'stem_sash_edge');
    edge.position.set(sx, sashH / 2 - 0.3, HL + 0.05);
  }

  // ---- decks, castle walls, balustrades
  mesh(L.deck(AFT_START - 0.01, FORE_START + 0.01, md, 50, 4), m.deck, 'main_deck');
  mesh(L.deck(-1, AFT_START, (s) => md(s) + AFT_RAISE, 20, 4), m.deck, 'castle_deck');
  mesh(L.deck(FORE_START, 0.97, (s) => md(s) + FORE_RAISE, 16, 4, 0.12), m.deck, 'forecastle_deck');
  mesh(L.bulkhead(FORE_START, md(FORE_START), md(FORE_START) + FORE_RAISE, 2.2), m.navy, 'forecastle_wall');
  const foreRail = mesh(new THREE.PlaneGeometry(2 * halfWidth(FORE_START, gunwale(FORE_START)) - 0.6, 0.9), m.rail, 'forecastle_rail');
  foreRail.position.set(0, md(FORE_START) + FORE_RAISE + 0.45, FORE_START * HL - 0.05);

  // ---- the logs: giant lashed outriggers with end grain, rope bindings and gun ports
  const logLen = LOG.z1 - LOG.z0, logZ = (LOG.z0 + LOG.z1) / 2;
  const logs = add(new THREE.Group(), 'logs');
  const portZ = [-8.4, -4.4, -0.4, 3.6, 7.6];
  for (const sd of SIDES) {
    const log = new THREE.Mesh(new THREE.CylinderGeometry(LOG.r, LOG.r, logLen, 32, 1, true).rotateX(Math.PI / 2), m.bark);
    log.position.set(sd * LOG.x, LOG.y, logZ);
    logs.add(log);
    for (const z of [LOG.z0, LOG.z1]) {
      const end = new THREE.Mesh(new THREE.CircleGeometry(LOG.r, 32), m.endGrain);
      end.position.set(sd * LOG.x, LOG.y, z);
      end.rotation.y = z > logZ ? 0 : Math.PI;
      end.rotation.z = Math.random() * 6;
      logs.add(end);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(LOG.r, 0.12, 6, 32), m.bark);
      rim.position.copy(end.position);
      logs.add(rim);
    }
    for (const zc of [LOG.z0 + logLen * 0.27, LOG.z1 - logLen * 0.2]) { // rope bindings, three turns each
      for (let k = -1; k <= 1; k++) {
        const t = new THREE.Mesh(new THREE.TorusGeometry(LOG.r + 0.1, 0.14, 6, 36), m.rope);
        t.position.set(sd * LOG.x, LOG.y, zc + k * 0.32);
        logs.add(t);
      }
    }
    for (const z of portZ) { // square red gun ports on the outboard side
      const port = new THREE.Mesh(new THREE.PlaneGeometry(1.45, 1.45), m.port);
      const a = 0.3; // a little above the middle of the log
      port.position.set(sd * (LOG.x + Math.cos(a) * (LOG.r + 0.04)), LOG.y + Math.sin(a) * (LOG.r + 0.04), z);
      port.rotation.set(0, sd * Math.PI / 2, 0);
      port.rotateX(-a);
      logs.add(port);
    }
    // beams lashing the logs to the hull
    for (const z of [-6.5, 2.5, 9]) {
      const s = z / HL;
      const inner = halfWidth(s, md(s) - 0.8) - 0.3;
      const beam = new THREE.Mesh(new THREE.BoxGeometry(LOG.x - inner, 0.55, 0.7), m.yard);
      beam.position.set(sd * (inner + LOG.x) / 2, LOG.y + LOG.r - 0.15, z);
      logs.add(beam);
    }
  }

  // ---- broadside guns run out through the log ports (5 a side)
  const guns = add(new THREE.Group(), 'cannons');
  for (const sd of SIDES) {
    const sideName = sd > 0 ? 'port' : 'starboard';
    portZ.forEach((z, i) => {
      const c = createCannon(sm, `cannon_${sideName}_${i}`);
      c.position.set(sd * (LOG.x + LOG.r - 1.75), LOG.y + Math.sin(0.3) * LOG.r - 0.62, z);
      c.rotation.y = sd > 0 ? 0 : Math.PI;
      Object.assign(c.userData, { side: sideName, index: i, recoil: 0 });
      guns.add(c);
      parts.cannons[sideName].push(c);
    });
  }

  // ---- the stern cabin: navy walls, white trim, wavy roof, blue stern windows, lanterns
  const cz0 = -HL + 0.4, cz1 = AFT_START * HL - 0.6;           // aft .. forward end
  const cBase = floorAt(-0.75);
  const cW = halfWidth(-0.75, gunwale(-0.75)) - 0.15;          // half width
  const cH = 3.0;
  const cabin = add(new THREE.Group(), 'stern_cabin');
  // the outline shared by the stern and front walls: straight sides, wavy top
  const shape = new THREE.Shape();
  shape.moveTo(-cW, 0);
  shape.lineTo(cW, 0);
  for (let i = 0; i <= 32; i++) { const u = 1 - (2 * i) / 32; shape.lineTo(u * cW, cH + cabinTop(u)); }
  shape.lineTo(-cW, 0);
  const wallGeo = new THREE.ShapeGeometry(shape, 12);
  { // uv by bounds so the stern face texture fills the wall
    const pos = wallGeo.attributes.position, uv = wallGeo.attributes.uv;
    const top = cH + cabinTop(1);
    for (let i = 0; i < pos.count; i++) uv.setXY(i, (pos.getX(i) + cW) / (2 * cW), pos.getY(i) / top);
  }
  const stern = new THREE.Mesh(wallGeo, m.sternFace);
  stern.position.set(0, cBase, cz0);
  stern.rotation.y = Math.PI;
  const front = new THREE.Mesh(wallGeo, m.navy);
  front.position.set(0, cBase, cz1);
  cabin.add(stern, front);
  const door = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 2.1), m.red);
  door.position.set(0, cBase + 1.05, cz1 + 0.03);
  const doorFrame = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.08, 6, 20, Math.PI), m.gold);
  doorFrame.position.set(0, cBase + 2.1, cz1 + 0.04);
  cabin.add(door, doorFrame);
  for (const sd of SIDES) { // side walls: the painted cabin wall card over navy
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(cz1 - cz0, cH + cabinTop(1)), m.navy);
    wall.position.set(sd * cW, cBase + (cH + cabinTop(1)) / 2, (cz0 + cz1) / 2);
    wall.rotation.y = sd * Math.PI / 2;
    const card = new THREE.Mesh(new THREE.PlaneGeometry(cz1 - cz0 - 0.2, cH - 0.2), m.cabinWall);
    card.position.set(sd * (cW + 0.03), cBase + (cH - 0.2) / 2 + 0.05, (cz0 + cz1) / 2);
    card.rotation.y = sd * Math.PI / 2;
    cabin.add(wall, card);
  }
  // roof: a grid following the wavy top across, flat fore-and-aft, slightly overhanging
  {
    const nu = 32, nz = 6, pos = [], uv = [], idx = [];
    for (let j = 0; j <= nz; j++) {
      const z = cz0 - 0.3 + ((cz1 - cz0 + 0.6) * j) / nz;
      for (let i = 0; i <= nu; i++) {
        const u = -1 + (2 * i) / nu;
        pos.push(u * (cW + 0.3), cBase + cH + cabinTop(u) + 0.05, z);
        uv.push(u * 2, z / 3);
      }
    }
    for (let j = 0; j < nz; j++) {
      for (let i = 0; i < nu; i++) {
        const a = j * (nu + 1) + i, b = a + nu + 1;
        idx.push(a, a + 1, b, a + 1, b + 1, b);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    cabin.add(new THREE.Mesh(g, m.navy));
    // thick white trim round the roof edges and the wall corners
    for (const z of [cz0 - 0.3, cz1 + 0.3]) {
      const pts = [];
      for (let i = 0; i <= 32; i++) { const u = -1 + (2 * i) / 32; pts.push(V(u * (cW + 0.3), cBase + cH + cabinTop(u) + 0.08, z)); }
      cabin.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 64, 0.2, 8), m.white));
    }
    for (const sd of SIDES) {
      const yTop = cBase + cH + cabinTop(1) + 0.08;
      cabin.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.LineCurve3(V(sd * (cW + 0.3), yTop, cz0 - 0.3), V(sd * (cW + 0.3), yTop, cz1 + 0.3)), 4, 0.2, 8), m.white));
      for (const z of [cz0, cz1]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.4, cH + cabinTop(1), 0.4), m.white);
        post.position.set(sd * cW, cBase + (cH + cabinTop(1)) / 2, z);
        cabin.add(post);
      }
      // gold studded band along the bottom of the walls
      const band = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.35, cz1 - cz0), m.gold);
      band.position.set(sd * (cW + 0.06), cBase + 0.25, (cz0 + cz1) / 2);
      cabin.add(band);
    }
  }
  // lanterns on posts at the roof corners
  const lanterns = add(new THREE.Group(), 'lanterns');
  for (const sd of SIDES) {
    for (const z of [cz0, cz1]) {
      const yTop = cBase + cH + cabinTop(1);
      lanterns.add(spar(V(sd * cW, yTop, z), V(sd * cW, yTop + 1.4, z), 0.07, 0.06, m.socket, 'lantern_post'));
      const l = createLantern(sm, sd > 0 ? 'lantern_port' : 'lantern_starboard');
      l.scale.setScalar(1.6);
      l.position.set(sd * cW, yTop + 1.4, z);
      lanterns.add(l);
      parts.lanterns.push(l);
    }
  }
  const rudder = new THREE.Group();
  rudder.name = 'rudder';
  rudder.position.set(0, 0, -HL - 0.05);
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.3, 4.0, 1.5), m.navy);
  blade.position.set(0, -0.6, -0.7);
  rudder.add(blade);
  add(rudder);
  parts.rudder = rudder;

  // ---- the skull figurehead and its collar
  const fig = buildSkullFigurehead(m);
  fig.position.set(0, gunwale(1) + 1.7, HL + 0.35);
  fig.scale.setScalar(1.45);
  add(fig);
  add(buildCollar(m, { HL, y0: gunwale(0.97) + 0.3, halfWidthAt: (s) => halfWidth(s, gunwale(s)) }));
  const bowTip = V(0, gunwale(0.97) + 0.4, HL * 0.97);

  // ---- masts: black square sails on pinkish yards, gold crow's-nest cups, flags
  const masts = add(new THREE.Group(), 'masts');
  const flags = add(new THREE.Group(), 'flags');
  const MASTS = [
    { name: 'foremast', z: 7.6, top: 23, yards: [
      { y: 14.2, w: 12.5, top: 12, bot: 12.5, h: 5.0, mat: m.sailBottom },
      { y: 19.0, w: 11.5, top: 11, bot: 11.5, h: 4.4, mat: m.sailRequiem },
      { y: 22.0, w: 7, top: 6.6, bot: 7, h: 2.6, mat: m.sailTop }] },
    { name: 'mainmast', z: 1.2, top: 28, yards: [
      { y: 13.0, w: 13.5, top: 13, bot: 13.5, h: 4.6, mat: m.sailBottom },
      { y: 19.2, w: 14.5, top: 14, bot: 14.5, h: 5.8, mat: m.sailJolly },
      { y: 23.8, w: 12, top: 11.5, bot: 12, h: 4.2, mat: m.sailRequiem },
      { y: 27.0, w: 7.5, top: 7, bot: 7.5, h: 2.8, mat: m.sailTop }] },
    { name: 'mizzenmast', z: -4.8, top: 22, yards: [
      { y: 13.6, w: 11.5, top: 11, bot: 11.5, h: 4.6, mat: m.sailBottom },
      { y: 18.2, w: 10, top: 9.5, bot: 10, h: 4.0, mat: m.sailBottom },
      { y: 21.2, w: 6.5, top: 6, bot: 6.5, h: 2.4, mat: m.sailTop }] },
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
  const cupGeo = new THREE.LatheGeometry([[0.35, 0], [1.0, 0.05], [1.15, 0.7], [1.25, 0.95], [1.1, 0.98]].map(([x, y]) => new THREE.Vector2(x, y)), 20);
  const cupRim = new THREE.TorusGeometry(1.2, 0.09, 6, 24).rotateX(Math.PI / 2);
  const crowsNest = (y, z, scale) => {
    const cup = new THREE.Mesh(cupGeo, m.gold);
    const rim = new THREE.Mesh(cupRim, m.red);
    rim.position.y = 0.95;
    const g = new THREE.Group();
    g.add(cup, rim);
    g.position.set(0, y, z);
    g.scale.setScalar(scale);
    masts.add(g);
  };
  const yardRings = (brace, w) => { // dark rings banding the pink yards, like the reference
    for (let x = -w / 2 + 0.4; x < w / 2; x += 1.1) {
      const r = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.14, 8).rotateZ(Math.PI / 2), m.navy);
      r.position.set(x, 0, 0.42);
      brace.add(r);
    }
  };
  for (const cfg of MASTS) {
    const s = cfg.z / HL;
    const baseY = floorAt(s) - 0.2;
    masts.add(spar(V(0, baseY, cfg.z), V(0, cfg.top, cfg.z), 0.5, 0.22, m.mast, cfg.name));
    crowsNest(cfg.yards[0].y + 0.9, cfg.z, 1.0);
    crowsNest(cfg.yards[cfg.yards.length - 2].y + 0.7, cfg.z, 0.75);
    for (const [i, y] of cfg.yards.entries()) {
      const brace = new THREE.Group();
      brace.name = `${cfg.name}_yard${i}`;
      brace.position.set(0, y.y, cfg.z);
      brace.add(spar(V(0, 0, 0.42), V(y.w / 2, 0, 0.42), 0.17, 0.09, m.yard, 'yard_p'));
      brace.add(spar(V(0, 0, 0.42), V(-y.w / 2, 0, 0.42), 0.17, 0.09, m.yard, 'yard_s'));
      yardRings(brace, y.w);
      const rig = new THREE.Group();
      rig.position.set(0, 0.05, 0.58);
      const canvas = squareSail(y.top, y.bot, y.h, i === 0 ? 1.4 : 1.0, y.mat, `${cfg.name}_sail${i}`);
      rig.add(canvas);
      brace.add(rig);
      const lifts = new RopeBuilder();
      for (const sd of SIDES) lifts.add(V(sd * y.w / 2, 0, 0.42), V(0, Math.min(2.4, cfg.top - y.y - 0.2), 0), 0.03);
      brace.add(lifts.build(sm.rope, 'lifts'));
      masts.add(brace);
      parts.braces.push(brace);
      parts.sails.push({ rig, mesh: canvas });
    }
    // rope-ladder shrouds down to the cap rail
    for (const sd of SIDES) {
      const zA = cfg.z - 2.2, zB = cfg.z + 0.4, sA = zA / HL, sB = zB / HL;
      const a = V(sd * (halfWidth(sA, gunwale(sA)) + 0.05), gunwale(sA), zA);
      const b = V(sd * (halfWidth(sB, gunwale(sB)) + 0.05), gunwale(sB), zB);
      const topY = cfg.yards[0].y + 0.6;
      const c = V(sd * 0.5, topY, cfg.z - 0.35), d = V(sd * 0.5, topY, cfg.z + 0.35);
      const card = mesh(quad(a, b, c, d), m.ropeLadder, 'shroud_ladder');
      card.renderOrder = 1;
      ropes.add(a, c, 0.045);
      ropes.add(b, d, 0.045);
    }
    masts.add(spar(V(0, cfg.top, cfg.z), V(0, cfg.top + 1.8, cfg.z), 0.08, 0.05, m.yard, `${cfg.name}_flagpole`));
    addFlag(V(0, cfg.top + 1.75, cfg.z + 0.05), 2.0, 3.6, `${cfg.name}_flag`);
    const head = new THREE.Object3D();
    head.name = `${cfg.name}_masthead`;
    head.position.set(0, cfg.top + 1.9, cfg.z);
    body.add(head);
    parts.mastheads.push(head);
  }
  // a short mast on the cabin roof with two yellow lateen sails (and a black one under them)
  const roofY = cBase + cH + cabinTop(0);
  const sz = (cz0 + cz1) / 2 + 0.8;
  masts.add(spar(V(0, roofY - 0.2, sz), V(0, roofY + 10.5, sz), 0.3, 0.15, m.mast, 'jiggermast'));
  crowsNest(roofY + 6.4, sz, 0.7);
  for (const [y, h, w, mat] of [[roofY + 5.9, 5.2, 2.7, m.lateenBlack], [roofY + 10.3, 3.9, 2.2, m.lateenYellow]]) {
    const brace = new THREE.Group();
    brace.name = 'jigger_lateen';
    brace.position.set(0, y - h / 2, sz);
    const card = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    card.rotation.y = -Math.PI / 2;      // in the centre plane, the pole on the texture's right = at the mast
    card.position.z = -w / 2 + 0.15;
    brace.add(card);
    masts.add(brace);
  }
  addFlag(V(0, roofY + 10.4, sz + 0.05), 1.6, 2.8, 'jigger_flag');

  const [fore, main, miz] = MASTS;
  ropes.add(V(0, fore.top - 1, fore.z), bowTip, 0.05);                          // forestay
  ropes.add(V(0, main.top - 1, main.z), V(0, fore.yards[1].y + 0.6, fore.z), 0.045);
  ropes.add(V(0, miz.top - 1, miz.z), V(0, main.yards[1].y + 1.2, main.z), 0.04);
  ropes.add(V(0, roofY + 9.5, sz), V(0, miz.yards[1].y + 0.6, miz.z), 0.035);

  // ---- helm in front of the cabin
  const helm = createWheel(sm);
  helm.position.set(0, md(-0.47), cz1 + 1.6);
  add(helm);
  parts.wheel = helm.userData.wheel;

  body.add(ropes.build(sm.rope, 'rigging'));
  body.traverse((o) => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; } });
  const dynamic = new Set([...parts.braces, ...parts.flags.map((f) => f.pivot), ...parts.cannons.port, ...parts.cannons.starboard, parts.wheel, rudder]);
  ship.mergeStats = mergeStatic(body, dynamic);
}
