import * as THREE from 'three';
import { HL, K, DECK_Y, gunwale, halfWidth, SKIFF_SHAPE, SKIFF_HULL } from './skiffShape.js';
import { createSkiffMaterials } from './skiffMaterials.js';
import { buildCaptain } from './captain.js';
import { plumeGeometry, exhaustMaterial, createEmbers } from './exhaust.js';
import { makeLoft } from '../loft.js';
import { RopeBuilder, squareSail, createFlag, spar } from '../parts.js';
import { mergeStatic } from '../mergeStatic.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);

/**
 * Build the Ember Skiff into `ship` (a PirateShip), following ArtSource/skiff/atlas.png: a long,
 * narrow banana hull - bright yellow above, red below - sweeping up into a pointed bow; a small
 * wooden deck with a seat; one wooden mast with a single big white sail on a yard and a boom, rope
 * stays and a little pirate flag; two big dark-steel engine drums on outriggers at the stern with
 * bolted rings, spinning fans and fire roaring out of their nozzles; and its captain standing at
 * the mast. No cannons: it's built for racing.
 *
 * ship.parts.animate(dt, time) runs every frame (PirateShip.update): fans, flames, captain.
 */
export function buildSkiff(ship) {
  const m = createSkiffMaterials(ship.renderer);
  const sm = ship.mats;
  const L = makeLoft(SKIFF_SHAPE);
  const { SIDES } = L;
  const body = ship.body;
  const parts = ship.parts;
  ship.hull = SKIFF_HULL;
  const ropes = new RopeBuilder();
  // the boat is built in its working units inside a group scaled by K (see skiffShape.js);
  // the captain goes straight on the body so he keeps his full size
  const boat = new THREE.Group();
  boat.name = 'boat';
  boat.scale.setScalar(K);
  body.add(boat);
  const add = (obj, name) => { if (name) obj.name = name; boat.add(obj); return obj; };
  const mesh = (g, mat, name) => add(new THREE.Mesh(g, mat), name);
  const yb = (s) => 0.12 + 0.95 * Math.max(0, s - 0.2) ** 1.6; // the red/yellow line climbs into the bow

  // ---- hull: red shell, yellow upper band, a steel rub strip and cap
  mesh(L.hull({ stations: 120, ringN: 24, tileU: 2.4, tileV: 0.5 }), m.hullRed, 'hull');
  mesh(L.band(yb, (s) => gunwale(s) - 0.02, 2.4, -1, 0.985, { out: 0.02 }), m.hullYellow, 'hull_yellow');
  mesh(L.band((s) => yb(s) - 0.03, (s) => yb(s) + 0.05, 1, -1, 0.9, { out: 0.04 }), m.steel, 'rub_strip');
  mesh(L.deck(-0.97, 0.45, () => DECK_Y, 30, 1.6, 0.08), m.deck, 'deck');
  mesh(L.bulkhead(0.45, DECK_Y, gunwale(0.45) - 0.05, 1.2), m.deck, 'fore_bulkhead');
  for (const sd of SIDES) { // steel brackets along the sides, like the atlas's hull straps
    for (const s of [-0.75, -0.35, 0.05]) {
      const p = L.onHull(s, 0.55, sd, 0.03);
      const strap = mesh(new THREE.BoxGeometry(0.04, 0.5, 0.22), m.steel, 'strap');
      strap.position.copy(p.pos);
      strap.rotation.y = p.yaw;
    }
  }

  // ---- seat + footrest
  const seat = mesh(new THREE.BoxGeometry(0.9, 0.12, 0.55), m.deck, 'seat');
  seat.position.set(0, DECK_Y + 0.45, -2.75);
  const seatBack = mesh(new THREE.BoxGeometry(0.9, 0.55, 0.1), m.deck, 'seat_back');
  seatBack.position.set(0, DECK_Y + 0.75, -3.0);
  for (const sx of [-0.38, 0.38]) {
    const leg = mesh(new THREE.BoxGeometry(0.08, 0.45, 0.08), m.darkSteel, 'seat_leg');
    leg.position.set(sx, DECK_Y + 0.22, -2.75);
  }

  // ---- twin engine drums on outriggers at the stern (fans spin, nozzles flame)
  const engines = add(new THREE.Group(), 'engines');
  parts.fans = [];
  parts.flames = [];
  const fireMats = { outer: exhaustMaterial(), core: exhaustMaterial({ core: true }) }; // per skiff: own throttle
  const nozzles = [];
  const EZ = -3.35, EX = 1.18, EY = 0.42, ER = 0.56, ELEN = 1.9; // pods tucked in close to the hull
  for (const sd of SIDES) {
    const e = new THREE.Group();
    e.name = sd > 0 ? 'engine_port' : 'engine_starboard';
    e.position.set(sd * EX, EY, EZ);
    engines.add(e);
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(ER, ER * 0.92, ELEN, 22, 1, true), m.darkSteel);
    drum.rotation.x = Math.PI / 2;
    e.add(drum);
    for (const z of [-0.8, -0.25, 0.3, 0.85]) { // bolted steel hoops
      const ring = new THREE.Mesh(new THREE.TorusGeometry(ER + 0.03, 0.05, 6, 24), z === 0.85 ? m.copper : m.steel);
      ring.position.z = z;
      e.add(ring);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const bolt = new THREE.Mesh(new THREE.SphereGeometry(0.035, 6, 4), m.bolt);
        bolt.position.set(Math.cos(a) * (ER + 0.07), Math.sin(a) * (ER + 0.07), z);
        e.add(bolt);
      }
    }
    const cap = new THREE.Mesh(new THREE.CircleGeometry(ER * 0.98, 22), m.steel); // front cap with a hub
    cap.position.z = ELEN / 2;
    e.add(cap);
    const hub = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 8), m.bolt);
    hub.position.z = ELEN / 2;
    hub.scale.z = 0.6;
    e.add(hub);
    const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(ER * 0.72, ER * 0.9, 0.35, 20, 1, true), m.steel);
    nozzle.rotation.x = Math.PI / 2;
    nozzle.position.z = -ELEN / 2 - 0.15;
    e.add(nozzle);
    const glow = new THREE.Mesh(new THREE.CircleGeometry(ER * 0.7, 20), m.glow);
    glow.rotation.y = Math.PI;
    glow.position.z = -ELEN / 2 - 0.05;
    e.add(glow);
    // fan inside the nozzle (its own mesh so it can spin)
    const fan = new THREE.Group();
    fan.name = 'fan';
    fan.position.z = -ELEN / 2 + 0.1;
    for (let i = 0; i < 6; i++) {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.1, ER * 1.25, 0.03), m.darkSteel);
      blade.rotation.z = (i / 6) * Math.PI;
      blade.rotation.y = 0.35;
      fan.add(blade);
    }
    e.add(fan);
    parts.fans.push(fan);
    // fire out of the nozzle: a shader flame plume with a white-hot core (exhaust.js), scaled by
    // the throttle every frame. The plume's tip is +Y; the group turns +Y to -Z (aft).
    const fire = new THREE.Group();
    fire.name = 'exhaust';
    fire.position.set(sd * EX, EY, EZ - ELEN / 2 - 0.12);
    fire.rotation.x = -Math.PI / 2;
    const outer = new THREE.Mesh(plumeGeometry(), fireMats.outer);
    outer.scale.set(ER * 1.7, 1, ER * 1.7);
    const core = new THREE.Mesh(plumeGeometry(), fireMats.core);
    core.scale.set(ER * 0.95, 0.5, ER * 0.95);
    for (const f of [outer, core]) { f.renderOrder = 2; f.castShadow = false; fire.add(f); }
    engines.add(fire);
    parts.flames.push({ group: fire, sd });
    nozzles.push(new THREE.Vector3(sd * EX, EY, EZ - ELEN / 2 - 0.3));
    // outrigger struts from the hull
    for (const z of [-0.55, 0.55]) {
      const zz = EZ + z, s = zz / HL;
      const from = V(sd * (halfWidth(s, 0.5) - 0.05), 0.5, zz);
      const strut = spar(from, V(sd * (EX - ER * 0.7), EY + 0.15, zz), 0.09, 0.08, m.steel, 'strut');
      engines.add(strut);
    }
  }

  // ---- mast, yard + boom, the big white sail, stays, flag
  const MZ = -0.55, TOP = 7.8;
  const masts = add(new THREE.Group(), 'masts');
  masts.add(spar(V(0, DECK_Y - 0.1, MZ), V(0, TOP, MZ), 0.13, 0.07, m.mast, 'mast'));
  const brace = new THREE.Group();
  brace.name = 'yard';
  brace.position.set(0, 7.0, MZ);
  brace.add(spar(V(-2.3, 0, 0.18), V(2.3, 0, 0.18), 0.07, 0.07, m.mast, 'yard_spar'));
  brace.add(spar(V(-2.0, -5.0, 0.22), V(2.0, -5.0, 0.22), 0.06, 0.06, m.mast, 'boom'));
  const rig = new THREE.Group();
  rig.position.set(0, 0.05, 0.26);
  const sail = squareSail(4.4, 4.0, 5.0, 0.9, m.sail, 'sail');
  rig.add(sail);
  brace.add(rig);
  const lifts = new RopeBuilder();
  for (const sd of SIDES) lifts.add(V(sd * 2.2, 0, 0.18), V(0, 0.7, 0), 0.02);
  brace.add(lifts.build(sm.rope, 'lifts'));
  masts.add(brace);
  parts.braces.push(brace);
  parts.sails.push({ rig, mesh: sail });
  // stays: to the bow tip, the stern, and both sides
  ropes.add(V(0, TOP - 0.4, MZ), V(0, gunwale(0.96) - 0.1, HL * 0.96), 0.025);
  ropes.add(V(0, TOP - 0.4, MZ), V(0, gunwale(-1), -HL + 0.2), 0.025);
  for (const sd of SIDES) ropes.add(V(sd * 0.05, TOP - 1.2, MZ), V(sd * (halfWidth(-0.15, 0.8) - 0.02), gunwale(-0.15), -0.7), 0.02);
  const flags = add(new THREE.Group(), 'flags');
  masts.add(spar(V(0, TOP - 0.1, MZ), V(0, TOP + 0.9, MZ), 0.035, 0.03, m.mast, 'flagpole'));
  const pivot = new THREE.Group();
  pivot.name = 'flag_pivot';
  pivot.position.set(0, TOP + 0.85, MZ + 0.03);
  pivot.rotation.y = -Math.PI / 2;
  const flag = createFlag(1.4, 1.2, m.flag, 'flag');
  pivot.add(flag);
  flags.add(pivot);
  parts.flags.push({ pivot, mesh: flag });
  const head = new THREE.Object3D();
  head.name = 'masthead';
  head.position.set(0, TOP + 1, MZ);
  boat.add(head);
  parts.mastheads.push(head);

  // ---- tiller + rudder (no wheel on a skiff: the "wheel" is the tiller arm)
  const rudder = new THREE.Group();
  rudder.name = 'rudder';
  rudder.position.set(0, 0, -HL - 0.02);
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.1, 0.6), m.hullRed);
  blade.position.set(0, -0.3, -0.25);
  rudder.add(blade);
  add(rudder);
  parts.rudder = rudder;
  const tiller = new THREE.Group();
  tiller.name = 'tiller';
  tiller.position.set(0, DECK_Y + 0.55, -HL + 0.3);
  const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.1, 8), m.mast);
  arm.rotation.x = Math.PI / 2;
  arm.position.z = 0.55;
  tiller.add(arm);
  add(tiller);
  parts.wheel = new THREE.Object3D(); // setRudder spins it; the tiller swings with the rudder instead
  tiller.add(parts.wheel);

  // ---- the captain, standing just abaft the mast
  const captain = buildCaptain(m);
  captain.group.position.set(0, DECK_Y * K, -1.55 * K);
  body.add(captain.group);
  parts.captain = captain.group;

  boat.add(ropes.build(sm.rope, 'rigging'));
  const embers = createEmbers(nozzles);
  boat.add(embers.points);
  body.traverse((o) => { if (o.isMesh && !o.material.isShaderMaterial) { o.castShadow = o.receiveShadow = true; } });
  const dynamic = new Set([brace, pivot, rudder, tiller, captain.group, embers.points, ...parts.fans, ...parts.flames.map((f) => f.group)]);
  ship.mergeStats = mergeStatic(body, dynamic);

  // ---- per-frame animation (ours and remote skiffs alike: driven by how fast the hull moves)
  let last = null, spd = 0;
  parts.animate = (dt, time) => {
    if (dt <= 0) return;
    const v = last ? ship.position.distanceTo(last) / dt : 0;
    last = ship.position.clone();
    spd += (Math.min(v, 40) - spd) * Math.min(1, dt * 3);
    const boost = ship.boost ?? 0;                    // 0..1 while the flame boost burns
    const throttle = THREE.MathUtils.clamp(0.25 + spd / 16, 0.25, 1.3) + boost * 1.2;
    for (const f of parts.fans) f.rotation.z += dt * (6 + throttle * 30);
    for (const { group, sd } of parts.flames) {
      const flick = 0.9 + 0.12 * Math.sin(time * 23 + sd * 3) + 0.08 * Math.random();
      const w = 0.85 + throttle * 0.25;
      group.scale.set(w, (1.6 + throttle * 2.6) * flick, w);
    }
    for (const mat of [fireMats.outer, fireMats.core]) {
      mat.uniforms.uTime.value = time;
      mat.uniforms.uPower.value = throttle;
    }
    embers.update(dt, throttle);
    tiller.rotation.y = parts.rudder.rotation.y;
    captain.animate(dt, time, { heel: ship.heel ?? 0, turn: parts.rudder.rotation.y, speed: spd });
  };
}
