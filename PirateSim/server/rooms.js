// Multiplayer room server: room codes, lobby, and a relay for in-game messages.
// Used by the Vite dev server (vite.config.js) and the standalone server (server/index.js).
import { WebSocketServer } from 'ws';
import { PROTOCOL } from './protocol.js';

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O/1/I
const COLORS = ['#ffd27a', '#7ad7ff', '#ff7a9a', '#9cff7a', '#c79bff', '#ffa35c', '#5cffd6', '#ff5cf0'];
const MAX_PLAYERS = 8; // humans + bots
const BOT_NAMES = ['Kidd', 'Morgan', 'Teach', 'Bonny', 'Rackham', 'Drake', 'Flint', 'Vane', 'Avery', 'Roberts', 'Silver', 'Read'];
const SPAWN_RADIUS = 170;
// race mode: one-man ships only (keep in step with `racer: true` in src/ship/shipTypes.js);
// anyone on another ship is put in the first one for the race
const RACE_SHIPS = ['skiff', 'frost', 'trike', 'dinghy', 'raft'];
const RACE_SHIP = RACE_SHIPS[0];
const racerShip = (p) => { if (!RACE_SHIPS.includes(p.ship)) { if (!p.pick) p.pick = p.ship; p.ship = RACE_SHIP; } };
const RACE_GRACE_MS = 60_000;   // after the winner crosses, the others get this long to finish
// abuse limits (a public server): env vars override
const MAX_ROOMS = Number(process.env.MAX_ROOMS) || 200;
const MSG_RATE = 200;        // messages per second a socket may send on average (a host with 7 bots sends ~130)
const MSG_BURST = 400;       // short bursts allowed on top
const IDLE_MS = 30_000;      // clients ping every 2 s; a socket silent this long is dead

// messages any player may send; the server stamps them with `from` and relays to the room
const RELAY = new Set(['state', 'fire', 'monster', 'monster_hit', 'monster_health', 'chat', 'fx']);

export function createRoomServer({ log = () => {} } = {}) {
  const wss = new WebSocketServer({ noServer: true, maxPayload: 64 * 1024 });
  const rooms = new Map();
  let nextId = 1;

  const send = (ws, msg) => {
    if (ws?.readyState === 1) ws.send(JSON.stringify(msg)); // bots have no socket
  };
  const broadcast = (room, msg, exceptId = null) => {
    for (const p of room.players.values()) if (p.id !== exceptId) send(p.ws, msg);
  };
  const roomInfo = (room) => ({
    t: 'room',
    code: room.code,
    hostId: room.hostId,
    settings: room.settings,
    started: room.started,
    startTime: room.startTime,
    players: [...room.players.values()].map(({ id, name, color, score, deaths, ship, bot, out, place, raceTime }) => ({ id, name, color, score, deaths, ship, bot: !!bot, out: !!out, place: place ?? null, raceTime: raceTime ?? null })),
  });
  const newCode = () => {
    let c;
    do {
      c = Array.from({ length: 5 }, () => CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]).join('');
    } while (rooms.has(c));
    return c;
  };
  const spawnFor = (i, n) => {
    const a = (i / Math.max(n, 1)) * Math.PI * 2 + Math.random() * 0.3;
    const x = Math.cos(a) * SPAWN_RADIUS, z = Math.sin(a) * SPAWN_RADIUS;
    // bow tangent to the circle, so everyone starts side-on to the middle
    return { x, z, h: Math.atan2(-x, -z) + Math.PI / 2 };
  };

  /** Race: a starting grid behind the start line (origin, facing +Z), four abreast. */
  const gridFor = (i) => ({ x: ((i % 4) - 1.5) * 13, z: -22 - Math.floor(i / 4) * 24, h: 0 });

  const lastStanding = (room) => (room.settings?.mode ?? 'last') === 'last';
  const isRace = (room) => room.settings?.mode === 'race';

  /** End a round: put race skiffs back to everyone's own ship. */
  function endRound(room, msg) {
    room.started = false;
    clearTimeout(room.raceTimer);
    for (const p of room.players.values()) if (p.pick) { p.ship = p.pick; p.pick = null; }
    broadcast(room, { t: 'end', ...msg });
    broadcast(room, roomInfo(room));
  }

  /** Race: end once every racer still in the room has crossed the line. */
  function checkRaceDone(room) {
    if (!room.started || !isRace(room)) return;
    const ps = [...room.players.values()];
    if (ps.length && ps.every((p) => p.place)) endRound(room, { winner: ps.find((p) => p.place === 1)?.id ?? null, reason: 'race' });
  }
  const livesOf = (room) => Math.max(1, Number(room.settings?.lives) || 1);

  /** Last ship standing: end the round when at most one ship is still in it. */
  function checkLastStanding(room) {
    if (!room.started || !lastStanding(room) || room.entrants < 2) return;
    const alive = [...room.players.values()].filter((p) => !p.out);
    if (alive.length > 1) return;
    endRound(room, { winner: alive[0]?.id ?? null, reason: 'last' });
  }

  function leave(me) {
    const room = me.room;
    if (!room) return;
    room.players.delete(me.id);
    me.room = null;
    const humans = [...room.players.values()].filter((p) => !p.bot);
    if (humans.length === 0) { // only bots left: close the room
      rooms.delete(room.code);
      log(`room ${room.code} closed`);
      return;
    }
    if (room.hostId === me.id) room.hostId = humans[0].id; // hand over hosting (and the bots) to a human
    broadcast(room, { t: 'left', id: me.id, name: me.name });
    broadcast(room, roomInfo(room));
    checkLastStanding(room);
    checkRaceDone(room);
  }

  function join(me, room) {
    const used = new Set([...room.players.values()].map((p) => p.color));
    me.color = COLORS.find((c) => !used.has(c)) ?? COLORS[me.id % COLORS.length];
    me.score = 0;
    me.deaths = 0;
    me.out = room.started && lastStanding(room); // joined mid-round: spectate until the next one
    me.room = room;
    room.players.set(me.id, me);
    broadcast(room, roomInfo(room));
    if (room.started && isRace(room)) { racerShip(me); me.place = null; me.raceTime = null; }
    if (room.started) { // late join: drop straight into the battle (a race: at the back of the grid)
      const sp = isRace(room) ? gridFor(room.players.size + 3) : spawnFor(Math.random() * 8, 8);
      send(me.ws, { t: 'start', startTime: room.startTime, settings: room.settings, spawns: { [me.id]: sp }, spectate: me.out });
    }
  }

  // drop dead connections (closed laptops, lost Wi-Fi) so their rooms don't linger
  const reaper = setInterval(() => {
    const now = Date.now();
    for (const ws of wss.clients) if (now - (ws.lastSeen ?? now) > IDLE_MS) ws.terminate();
  }, 10_000);
  reaper.unref?.();

  wss.on('connection', (ws, req) => {
    const v = Number(new URL(req?.url ?? '/', 'http://x').searchParams.get('v'));
    if (v !== PROTOCOL) { // a different game build: ask it to reload instead of mixing versions in a room
      send(ws, { t: 'outdated', protocol: PROTOCOL });
      ws.close(4000, 'outdated');
      return;
    }
    const me = { id: nextId++, ws, name: 'Pirate', room: null, color: COLORS[0], score: 0, deaths: 0, ship: 'tempest' };
    const shipId = (s) => (/^[a-z0-9_-]{1,24}$/.test(String(s)) ? String(s) : 'tempest');
    ws.lastSeen = Date.now();
    let tokens = MSG_BURST, refilled = Date.now(), dropped = 0;
    send(ws, { t: 'hello', id: me.id, serverTime: Date.now() });

    ws.on('message', (data) => {
      const now = Date.now();
      ws.lastSeen = now;
      tokens = Math.min(MSG_BURST, tokens + ((now - refilled) / 1000) * MSG_RATE);
      refilled = now;
      if (tokens < 1) { // flooding: drop, and cut off a client that keeps it up
        if (++dropped > MSG_BURST * 5) ws.terminate();
        return;
      }
      tokens -= 1;
      let msg;
      try { msg = JSON.parse(data); } catch { return; }
      const room = me.room;
      const isHost = room && room.hostId === me.id;
      // the host speaks for its bots: { as: botId }
      const botOf = (id) => (isHost && id != null ? [...room.players.values()].find((p) => p.id === id && p.bot) : null);
      switch (msg.t) {
        case 'ping':
          send(ws, { t: 'pong', c: msg.c, s: Date.now() });
          break;
        case 'host': {
          if (rooms.size >= MAX_ROOMS) return send(ws, { t: 'error', message: 'The server is full right now - try again in a few minutes.' });
          leave(me);
          me.name = String(msg.name || 'Captain').slice(0, 16);
          me.ship = shipId(msg.ship);
          const r = { code: newCode(), hostId: me.id, players: new Map(), settings: msg.settings ?? {}, started: false, startTime: 0 };
          rooms.set(r.code, r);
          log(`room ${r.code} hosted by ${me.name}`);
          join(me, r);
          break;
        }
        case 'join': {
          const r = rooms.get(String(msg.code || '').toUpperCase().trim());
          if (!r) return send(ws, { t: 'error', message: 'No room with that code.' });
          if (r.players.size >= MAX_PLAYERS) return send(ws, { t: 'error', message: 'That room is full.' });
          leave(me);
          me.name = String(msg.name || 'Pirate').slice(0, 16);
          me.ship = shipId(msg.ship);
          join(me, r);
          break;
        }
        case 'add_bot':
          if (isHost && room.players.size < MAX_PLAYERS && !(room.started && lastStanding(room))) {
            const used = new Set([...room.players.values()].map((p) => p.name));
            const pick = BOT_NAMES.filter((n) => !used.has(`Bot ${n}`));
            const name = `Bot ${pick[Math.floor(Math.random() * pick.length)] ?? nextId}`;
            const bot = { id: nextId++, ws: null, bot: true, name, room: null, ship: shipId(msg.ship) };
            join(bot, room);
          }
          break;
        case 'remove_bot': {
          const bot = botOf(msg.id);
          if (bot) {
            room.players.delete(bot.id);
            broadcast(room, { t: 'left', id: bot.id, name: bot.name });
            broadcast(room, roomInfo(room));
            checkRaceDone(room);
          }
          break;
        }
        case 'bot_ship': {
          const bot = botOf(msg.id);
          if (bot) { bot.ship = shipId(msg.ship); broadcast(room, roomInfo(room)); }
          break;
        }
        case 'settings':
          if (isHost) {
            room.settings = msg.settings ?? {};
            broadcast(room, roomInfo(room));
          }
          break;
        case 'ship': // change ship in the lobby
          me.ship = shipId(msg.ship);
          if (room) broadcast(room, roomInfo(room));
          break;
        case 'start':
          if (isHost) {
            room.started = true;
            room.startTime = Date.now();
            const ps = [...room.players.values()];
            ps.forEach((p) => { p.score = 0; p.deaths = 0; p.out = false; p.place = null; p.raceTime = null; });
            room.entrants = ps.length;
            room.finishers = 0;
            clearTimeout(room.raceTimer);
            const race = isRace(room);
            if (race) ps.forEach(racerShip);
            else ps.forEach((p) => { if (p.pick) { p.ship = p.pick; p.pick = null; } });
            const order = race ? [...ps].sort(() => Math.random() - 0.5) : ps; // random grid order
            const spawns = Object.fromEntries(order.map((p, i) => [p.id, race ? gridFor(i) : spawnFor(i, ps.length)]));
            broadcast(room, roomInfo(room));
            broadcast(room, { t: 'start', startTime: room.startTime, settings: room.settings, spawns });
          }
          break;
        case 'takeover': { // an eliminated player takes command of a bot - only once no real player is left fighting
          if (!room?.started || !me.out) break;
          const bot = room.players.get(msg.id);
          const humansFighting = [...room.players.values()].some((p) => !p.bot && !p.out);
          if (!bot?.bot || bot.out || humansFighting) break;
          room.players.delete(bot.id);
          me.out = false;
          me.deaths = bot.deaths ?? 0; // you inherit the bot's remaining lives
          me.ship = bot.ship;
          broadcast(room, { t: 'takeover', id: me.id, bot: bot.id, name: bot.name });
          broadcast(room, roomInfo(room));
          break;
        }
        case 'end': // host ends the battle -> back to lobby
          if (isHost) endRound(room, { winner: msg.winner ?? null });
          break;
        case 'finish': { // race: a racer (or the host for its bot) crossed the finish line
          if (!room?.started || !isRace(room)) break;
          const racer = botOf(msg.as) ?? me;
          if (racer.place) break;
          racer.place = ++room.finishers;
          racer.raceTime = Math.max(0, Number(msg.time) || 0);
          racer.score = Math.max(0, room.players.size - racer.place + 1); // points: 1st gets the most
          broadcast(room, { t: 'finish', id: racer.id, place: racer.place, time: racer.raceTime });
          broadcast(room, roomInfo(room));
          if (racer.place === 1) { // the clock starts for everyone else
            room.raceTimer = setTimeout(() => {
              if (!room.started || !isRace(room)) return;
              endRound(room, { winner: racer.id, reason: 'race' });
            }, RACE_GRACE_MS);
          }
          checkRaceDone(room);
          break;
        }
        case 'sunk': { // victim reports being sunk (the host reports for its bots); credit the attacker
          if (!room) break;
          const victim = botOf(msg.as) ?? me;
          if (victim.out) break;
          victim.deaths++;
          const killer = room.players.get(msg.by);
          if (killer && killer.id !== victim.id && !isRace(room)) killer.score++; // race points come from finishing
          if (lastStanding(room) && room.started && victim.deaths >= livesOf(room)) victim.out = true; // eliminated
          const alive = [...room.players.values()].filter((p) => !p.out).length;
          broadcast(room, { t: 'sunk', id: victim.id, by: msg.by ?? null, out: !!victim.out, alive });
          broadcast(room, roomInfo(room));
          if (lastStanding(room)) { checkLastStanding(room); break; }
          const limit = room.settings?.scoreLimit ?? 0;
          if (killer && limit > 0 && killer.score >= limit && room.started && !isRace(room)) {
            endRound(room, { winner: killer.id });
          }
          break;
        }
        case 'leave':
          leave(me);
          send(ws, { t: 'left_room' });
          break;
        default:
          if (room && RELAY.has(msg.t)) {
            msg.from = botOf(msg.as)?.id ?? me.id;
            delete msg.as;
            msg.st = Date.now();
            if (msg.to) { // direct message (e.g. monster hits go to the host)
              const target = room.players.get(msg.to === 'host' ? room.hostId : msg.to);
              if (target) send(target.ws, msg);
            } else {
              broadcast(room, msg, me.id);
            }
          }
      }
    });
    ws.on('close', () => leave(me));
  });

  return {
    /** Hook into an http server's 'upgrade' event for the /ws path. */
    handleUpgrade(req, socket, head) {
      wss.handleUpgrade(req, socket, head, (ws) => wss.emit('connection', ws, req));
    },
    rooms,
    /** Numbers for /healthz. */
    stats: () => ({ rooms: rooms.size, players: wss.clients.size }),
  };
}
