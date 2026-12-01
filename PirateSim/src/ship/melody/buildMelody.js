import * as THREE from 'three';
import {
  HL, AFT_START, AFT_RAISE, FORE_START, FORE_RAISE, mainDeck, gunwale, floorAt, halfWidth, MELODY_SHAPE, MELODY_HULL,
} from './melodyShape.js';
import { createMelodyMaterials } from './melodyMaterials.js';
import { makeLoft } from '../loft.js';
import {
  RopeBuilder, squareSail, createFlag, createCannon, createWheel, createLantern, spar,
} from '../parts.js';
import { mergeStatic } from '../mergeStatic.js';
import { buildFigurehead, buildCrown, buildCandyCane, buildStickBundle } from './melodyBow.js';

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

/**
 * Build the Queen's Melody into `ship` (a PirateShip): a long cake of a galleon.
 * Chocolate keel, a chocolate-zebra swirl band, cream-puff scallops, a magenta gun deck, and
 * dripping frosting along the top - golden caramel forward, pink icing on the tall stern castle.
 * The face figurehead at the bow, a candle-lit birthday cake, candy cane and wafer
 * sticks on the forecastle, an ice-cream cone on the stern castle, three masts with the queen's
 * Jolly Roger sail, polka-dot candy sails and pink striped sails, and pudding caps on the masts.
 */
export function buildMelody(ship) {
  const m = createMelodyMaterials(ship.renderer);
  const sm = ship.mats;
  const L = makeLoft(MELODY_SHAPE);
  const { SIDES } = L;
  const body = ship.body;
  const parts = ship.parts;
  ship.hull = MELODY_HULL;
  const ropes = new RopeBuilder();
  const add = (obj, name) => { if (name) obj.name = name; body.add(obj); return obj; };
  const mesh = (g, mat, name) => add(new THREE.Mesh(g, mat), name);
  const md = mainDeck;

  // ---- hull: chocolate below, then the painted cake layers up the side
  mesh(L.hull({ tileU: 12, tileV: 1.1, colorAt: (s, y) => (y < 0.05 ? [0.7, 0.6, 0.6] : [1, 1, 1]) }), m.chocolate, 'hull');
  mesh(L.band((s) => md(s) - 3.25, (s) => md(s) - 2.55, 8.6, -1, 0.97), m.zebra, 'band_zebra');
  mesh(L.band((s) => md(s) - 2.55, (s) => md(s) - 2.47, 3, -1, 0.97), m.gold, 'line_gold_1');
  mesh(L.band((s) => md(s) - 2.47, (s) => md(s) - 1.55, 8.2, -1, 0.97), m.scallops, 'band_scallops');
  mesh(L.band((s) => md(s) - 1.55, (s) => md(s) - 1.47, 3, -1, 0.97), m.gold, 'line_gold_2');
  mesh(L.band((s) => md(s) - 1.47, (s) => md(s) - 0.4, 9.2, -1, 0.97), m.gunports, 'band_gunports');
  mesh(L.band((s) => md(s) - 0.4, (s) => md(s) - 0.32, 3, -1, 0.97), m.gold, 'line_gold_3');
  // dripping frosting along the top: the castles get plain orange planking under the drips
  const dripTop = (s) => gunwale(s);
  const dripBot = (s) => Math.max(md(s) - 0.32, gunwale(s) - 1.55);
  mesh(L.band((s) => md(s) - 0.32, (s) => Math.max(md(s) - 0.31, dripBot(s)), 3, -1, 0.97), m.orange, 'castle_planks');
  mesh(L.band(dripBot, dripTop, 2.4, 0.0, 0.72, { transom: false }), m.dripGold, 'frosting_caramel');
  // the bow is wrapped in a white cake tier (dots and strawberries) under the big cake
  mesh(L.band((s) => md(s) - 0.32, dripTop, 5.5, 0.72, 0.985, { transom: false }), m.cakeWall, 'bow_cake_wall');
  mesh(L.band(dripBot, dripTop, 8, -1, 0.0), m.dripPink, 'frosting_pink');
  // a thick frosting rim along the top edge
  for (const sd of SIDES) {
    for (const [s0, s1, mat] of [[-1, 0.02, m.icingPink], [0.0, 0.72, m.gold], [0.72, 0.985, m.cream]]) {
      const pts = [];
      for (let i = 0; i <= 60; i++) {
        const s = s0 + ((s1 - s0) * i) / 60;
        pts.push(V(sd * (halfWidth(s, gunwale(s)) + 0.02), gunwale(s) + 0.08, s * HL));
      }
      mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 120, 0.17, 8), mat, 'frosting_rim');
    }
  }
  const gS = gunwale(-1), wS = halfWidth(-1, gS);
  const sternRim = mesh(new THREE.CapsuleGeometry(0.17, wS * 2, 4, 8).rotateZ(Math.PI / 2), m.icingPink, 'frosting_rim_stern');
  sternRim.position.set(0, gS + 0.08, -HL);

  // ---- decks + castle walls
  mesh(L.deck(AFT_START - 0.01, FORE_START + 0.01, md, 60, 4), m.deck, 'main_deck');
  mesh(L.deck(-1, AFT_START, (s) => md(s) + AFT_RAISE, 24, 4), m.deck, 'castle_deck');
  mesh(L.deck(FORE_START, 0.97, (s) => md(s) + FORE_RAISE, 20, 4, 0.12), m.deck, 'forecastle_deck');
  mesh(L.bulkhead(AFT_START, md(AFT_START), md(AFT_START) + AFT_RAISE, 2.2), m.wafer, 'castle_wall');
  mesh(L.bulkhead(FORE_START, md(FORE_START), md(FORE_START) + FORE_RAISE, 2.2), m.wafer, 'forecastle_wall');
  const banner = mesh(new THREE.PlaneGeometry(6.4, 1.6), m.banner, 'banner_queen');
  banner.position.set(0, md(AFT_START) + AFT_RAISE * 0.55, AFT_START * HL + 0.08);

  // ---- stern: wafer transom with the crowned face, rudder, lanterns
  const transom = mesh(new THREE.PlaneGeometry(wS * 1.6, 2.6), m.wafer, 'transom_wafer');
  transom.position.set(0, gS - 1.6, -HL - 0.06);
  transom.rotation.y = Math.PI;
  const face = mesh(new THREE.PlaneGeometry(3.2, 3.2), m.faceCrown, 'stern_face');
  face.position.set(0, gS - 1.7, -HL - 0.14);
  face.rotation.y = Math.PI;
  const lanterns = add(new THREE.Group(), 'lanterns');
  for (const sd of SIDES) {
    const l = createLantern(sm, sd > 0 ? 'lantern_port' : 'lantern_starboard');
    l.scale.setScalar(1.5);
    l.position.set(sd * (wS - 0.4), gS + 0.9, -HL + 0.3);
    lanterns.add(l);
    parts.lanterns.push(l);
  }
  const rudder = new THREE.Group();
  rudder.name = 'rudder';
  rudder.position.set(0, 0, -HL - 0.05);
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.3, 4.4, 1.6), m.wafer);
  blade.position.set(0, -0.6, -0.75);
  rudder.add(blade);
  add(rudder);
  parts.rudder = rudder;

  // ---- sweets on the stern castle: a big ice-cream cone and wafer sticks
  const castleFloor = floorAt(-0.8);
  const cone = new THREE.Group();
  cone.name = 'ice_cream_cone';
  const coneBody = new THREE.Mesh(new THREE.ConeGeometry(1.05, 4.6, 18, 1, true).rotateX(Math.PI), m.wafer);
  coneBody.position.y = 2.3;
  const scoop = new THREE.Mesh(new THREE.SphereGeometry(1.2, 18, 12), m.scoop);
  scoop.position.y = 4.75;
  const scoop2 = new THREE.Mesh(new THREE.SphereGeometry(0.95, 16, 10), m.cream);
  scoop2.position.y = 5.9;
  cone.add(coneBody, scoop, scoop2);
  cone.position.set(-2.6, castleFloor - 0.6, -13.2);
  cone.rotation.set(0.25, 0, 0.3);
  add(cone);
  const waferSticks = (x, y, z, n, tilt) => {
    for (let i = 0; i < n; i++) {
      const st = mesh(new THREE.BoxGeometry(0.42, 3.4 + i * 0.5, 0.42), m.waferStick, 'wafer_stick');
      st.position.set(x + i * 0.55, y + 1.7 + i * 0.25, z + (i % 2) * 0.4);
      st.rotation.set(tilt * (i % 2 ? 1 : -1), 0, tilt * (i - 1));
    }
  };
  waferSticks(1.6, castleFloor, -12.4, 3, 0.18);

  // ---- forecastle: a big birthday cake topped with a crown, a candy cane, sweet sticks
  const cz = 11.6, cy = floorAt(cz / HL);
  const cake = new THREE.Group();
  cake.name = 'birthday_cake';
  cake.position.set(0, cy, cz);
  const tiers = [[3.5, 1.7, m.cakeBase], [2.85, 1.35, m.cakeWhite], [2.2, 1.2, m.cakeWhite], [1.55, 1.05, m.cakeWhite]];
  let ty = 0;
  for (const [i, [r, h, mat]] of tiers.entries()) {
    const tier = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 40, 1, true), mat);
    tier.position.y = ty + h / 2;
    const top = new THREE.Mesh(new THREE.CylinderGeometry(r + 0.08, r + 0.08, 0.2, 40), m.cream);
    top.position.y = ty + h;
    cake.add(tier, top);
    // candles + strawberries round each ledge
    const next = tiers[i + 1]?.[0] ?? r * 0.35;
    const rr = (r + next) / 2;
    const n = 7 + i * 2;
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2 + i * 0.4;
      const c = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.75, 6), m.candle);
      c.position.set(Math.cos(a) * rr, ty + h + 0.45, Math.sin(a) * rr);
      const f = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.34, 6), m.flame);
      f.position.set(c.position.x, c.position.y + 0.55, c.position.z);
      const berry = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), m.scoop);
      const b2 = a + Math.PI / n;
      berry.position.set(Math.cos(b2) * rr, ty + h + 0.2, Math.sin(b2) * rr);
      cake.add(c, f, berry);
    }
    ty += h + 0.1;
  }
  const cakeCrown = buildCrown(1.15);
  cakeCrown.position.y = ty;
  cake.add(cakeCrown);
  add(cake);
  const cane = buildCandyCane(5.6, 0.8, 0.26);
  cane.position.set(-3.1, cy, cz - 2.2);
  cane.rotation.set(0, -0.6, 0.1);
  add(cane);
  const sticks = buildStickBundle(m.wafer);
  sticks.position.set(1.9, cy, cz - 2.6);
  sticks.rotation.y = 0.3;
  add(sticks);

  // ---- the face figurehead jutting from the bow, waffle diamonds down the stem
  const fig = buildFigurehead();
  fig.position.set(0, md(1) + 1.4, HL + 1.0);
  fig.rotation.x = 0.08;
  fig.scale.setScalar(1.15);
  add(fig);
  for (const [y, z] of [[md(1) - 1.2, HL + 0.2], [md(1) - 2.9, HL - 0.15]]) {
    const d = mesh(new THREE.BoxGeometry(1.7, 1.7, 0.3), m.wafer, 'stem_wafer');
    d.position.set(0, y, z);
    d.rotation.z = Math.PI / 4;
  }
  const bowTip = V(0, gunwale(0.97) + 0.4, HL * 0.97);

  // ---- masts, yards, candy sails, pudding caps, flags
  const masts = add(new THREE.Group(), 'masts');
  const flags = add(new THREE.Group(), 'flags');
  const MASTS = [
    { name: 'foremast', z: 8.6, top: 26.5, yards: [
      { y: 14.4, w: 15, top: 14, bot: 15, h: 9.6, mat: m.sailQueen },
      { y: 20.4, w: 13, top: 12.4, bot: 13, h: 3.6, mat: m.banner },        // the big queen sail
      { y: 24.4, w: 8, top: 7.4, bot: 8, h: 2.8, mat: m.sailMaroon }] },
    { name: 'mainmast', z: 0.2, top: 29.5, yards: [
      { y: 16.6, w: 15.5, top: 14.6, bot: 15.5, h: 12.6, mat: m.sailDots },
      { y: 23.6, w: 11, top: 10.4, bot: 11, h: 5.2, mat: m.sailDotsSmall },
      { y: 27.4, w: 7, top: 6.6, bot: 7, h: 2.2, mat: m.sailMaroon }] },
    { name: 'mizzenmast', z: -9.6, top: 27, yards: [
      { y: 18.2, w: 12, top: 11.4, bot: 12, h: 10.6, mat: m.sailStripes },
      { y: 24.0, w: 9, top: 8.4, bot: 9, h: 4.6, mat: m.sailPink }] },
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
  const flanGeo = new THREE.LatheGeometry([[0, 0], [1.0, 0], [0.95, 0.2], [0.72, 0.95], [0.5, 1.05], [0, 1.08]]
    .map(([x, y]) => new THREE.Vector2(x, y)), 20);
  const capGeo = new THREE.LatheGeometry([[0, 0], [0.62, 0], [0.55, 0.12], [0.3, 0.22], [0, 0.24]].map(([x, y]) => new THREE.Vector2(x, y)), 20);
  for (const cfg of MASTS) {
    const s = cfg.z / HL;
    const baseY = floorAt(s) - 0.2;
    masts.add(spar(V(0, baseY, cfg.z), V(0, cfg.top, cfg.z), 0.5, 0.2, m.mast, cfg.name));
    // a pudding fighting top just above the course yard, and a little purple cap at the masthead
    const top = new THREE.Group();
    const flan = new THREE.Mesh(flanGeo, m.flanBody);
    const caramel = new THREE.Mesh(capGeo, m.caramel);
    caramel.position.y = 0.9;
    const puff = new THREE.Mesh(new THREE.TorusGeometry(1.0, 0.16, 6, 20), m.cream);
    puff.rotation.x = Math.PI / 2;
    top.add(flan, caramel, puff);
    top.position.set(0, cfg.yards[0].y + 1.1, cfg.z);
    top.scale.setScalar(1.25);
    masts.add(top);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.38, 12, 8), m.mastCap);
    cap.position.set(0, cfg.top, cfg.z);
    masts.add(cap);
    for (const [i, y] of cfg.yards.entries()) {
      const brace = new THREE.Group();
      brace.name = `${cfg.name}_yard${i}`;
      brace.position.set(0, y.y, cfg.z);
      brace.add(spar(V(0, 0, 0.42), V(y.w / 2, 0, 0.42), 0.17, 0.08, m.mast, 'yard_p'));
      brace.add(spar(V(0, 0, 0.42), V(-y.w / 2, 0, 0.42), 0.17, 0.08, m.mast, 'yard_s'));
      const rig = new THREE.Group();
      rig.position.set(0, 0.05, 0.58);
      const canvas = squareSail(y.top, y.bot, y.h, i === 0 ? 1.5 : 1.0, y.mat, `${cfg.name}_sail${i}`);
      rig.add(canvas);
      brace.add(rig);
      const lifts = new RopeBuilder();
      for (const sd of SIDES) lifts.add(V(sd * y.w / 2, 0, 0.42), V(0, Math.min(2.6, cfg.top - y.y - 0.2), 0), 0.03);
      brace.add(lifts.build(sm.rope, 'lifts'));
      masts.add(brace);
      parts.braces.push(brace);
      parts.sails.push({ rig, mesh: canvas });
    }
    // rope-ladder shrouds (painted net cards) down to the frosting rim
    for (const sd of SIDES) {
      const zA = cfg.z - 2.4, zB = cfg.z + 0.4, sA = zA / HL, sB = zB / HL;
      const a = V(sd * (halfWidth(sA, gunwale(sA)) + 0.05), gunwale(sA), zA);
      const b = V(sd * (halfWidth(sB, gunwale(sB)) + 0.05), gunwale(sB), zB);
      const topY = cfg.yards[0].y + 0.6;
      const c = V(sd * 0.5, topY, cfg.z - 0.35), d = V(sd * 0.5, topY, cfg.z + 0.35);
      const card = mesh(quad(a, b, c, d), m.ropeLadder, 'shroud_ladder');
      card.renderOrder = 1;
      ropes.add(a, c, 0.045);
      ropes.add(b, d, 0.045);
    }
    masts.add(spar(V(0, cfg.top, cfg.z), V(0, cfg.top + 1.7, cfg.z), 0.07, 0.05, m.mast, `${cfg.name}_flagpole`));
    addFlag(V(0, cfg.top + 1.65, cfg.z + 0.05), 1.9, 3.4, `${cfg.name}_flag`);
    const head = new THREE.Object3D();
    head.name = `${cfg.name}_masthead`;
    head.position.set(0, cfg.top + 1.8, cfg.z);
    body.add(head);
    parts.mastheads.push(head);
  }
  const [fore, main, miz] = MASTS;
  ropes.add(V(0, fore.top - 1, fore.z), bowTip, 0.05);                          // forestay to the bow
  ropes.add(V(0, main.top - 1, main.z), V(0, fore.yards[1].y + 0.6, fore.z), 0.045);
  ropes.add(V(0, miz.top - 1, miz.z), V(0, main.yards[0].y + 1.5, main.z), 0.04);

  // ---- broadside cannons on the main deck (5 a side)
  const guns = add(new THREE.Group(), 'cannons');
  for (const sd of SIDES) {
    const sideName = sd > 0 ? 'port' : 'starboard';
    [-0.36, -0.16, 0.04, 0.24, 0.44].forEach((s, i) => {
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

  // ---- helm on the stern castle
  const helm = createWheel(sm);
  helm.position.set(0, floorAt(-0.6), -8.4);
  add(helm);
  parts.wheel = helm.userData.wheel;

  body.add(ropes.build(sm.rope, 'rigging'));
  body.traverse((o) => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; } });
  const dynamic = new Set([...parts.braces, ...parts.flags.map((f) => f.pivot), ...parts.cannons.port, ...parts.cannons.starboard, parts.wheel, rudder]);
  ship.mergeStats = mergeStatic(body, dynamic);
}
