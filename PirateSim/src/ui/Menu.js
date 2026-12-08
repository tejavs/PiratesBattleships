import { quality, LEVELS } from './Quality.js';
import { howToPlay } from './HowToPlay.js';
import { sfx } from '../audio/Sfx.js';
import './menu.css';
import { DEFAULT_SETTINGS } from '../game/Multiplayer.js';
import { shipType, BOT_SHIP, RACE_SHIPS, BATTLE_SHIPS, raceBotShip } from '../ship/shipTypes.js';
import { TRACKS } from '../game/RaceCourse.js';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const MOD_FIELDS = [
  { key: 'weather', label: 'Weather', type: 'select', options: { clear: 'Clear skies', thunder: 'Thunderstorm', candy: 'Cotton Candy Storm', fish: 'Fish Storm', random: '🎲 Random' } },
  { key: 'seaBeasts', label: 'Sea beasts spawn at random', type: 'check' },
  { key: 'beastRate', label: 'Sea beast frequency', type: 'select', options: { rare: 'Rare', normal: 'Normal', frequent: 'Frequent' } },
  { key: 'fishRain', label: 'Fish rain (koi, sharks, pufferfish)', type: 'check' },
  { key: 'lightning', label: 'Lightning strikes ships', type: 'check' },
  { key: 'aimAssist', label: 'Cannon aim assist', type: 'check' },
  { key: 'cannonDamage', label: 'Cannonball damage', type: 'select', options: { 4: '4% hull', 6: '6% hull', 10: '10% hull', 15: '15% hull' }, num: true },
  { key: 'mode', label: 'Game mode', type: 'select', options: { last: 'Last ship standing', score: 'First to N sinkings' } },
  { key: 'lives', label: 'Lives (last ship standing)', type: 'select', options: { 1: '1', 2: '2', 3: '3', 5: '5' }, num: true },
  { key: 'scoreLimit', label: 'Sinkings to win (first-to)', type: 'select', options: { 3: '3', 5: '5', 10: '10', 0: 'Endless' }, num: true },
  { key: 'botSkill', label: 'Bot skill', type: 'select', options: { easy: 'Easy', normal: 'Normal', hard: 'Hard' } },
  { key: 'regen', label: 'Crew repairs (hull regen)', type: 'select', options: { off: 'Off', slow: 'Slow', normal: 'Normal', fast: 'Fast' } },
];

/** Race lobby mods (race mode has its own menu, lobby and settings). */
const RACE_FIELDS = [
  { key: 'track', label: 'Track', type: 'select', options: { random: '🎲 New track every race', ...Object.fromEntries(Object.entries(TRACKS).map(([k, t]) => [k, t.name])) } },
  { key: 'laps', label: 'Laps', type: 'select', options: { 1: '1', 2: '2', 3: '3', 5: '5' }, num: true },
  { key: 'weather', label: 'Weather', type: 'select', options: { clear: 'Clear skies', thunder: 'Thunderstorm', candy: 'Cotton Candy Storm', fish: 'Fish Storm', random: '🎲 Random' } },
  { key: 'lightning', label: 'Lightning strikes boats', type: 'check' },
  { key: 'fishRain', label: 'Fish rain (koi, sharks, pufferfish)', type: 'check' },
  { key: 'botSkill', label: 'Bot skill', type: 'select', options: { easy: 'Easy', normal: 'Normal', hard: 'Hard' } },
];
const RACE_DEFAULTS = { weather: 'clear', lightning: false, fishRain: false, track: 'random', laps: 2 };

/**
 * Title / lobby menus. Screens: main, join, lobby, results; plus an in-game pause menu
 * and a hold-Tab scoreboard.
 */
export class Menu {
  constructor({ net, mp, onFreeRoam, onExitToMenu, onShipChange }) {
    Object.assign(this, { net, mp, onFreeRoam, onExitToMenu, onShipChange });
    const OLD_IDS = { redforce: 'tempest', sunny: 'dawn', oro: 'sovereign', mama: 'melody', xebec: 'requiem', polartang: 'abyss', yuda: 'viper' }; // ids before the rename
    const saved = localStorage.getItem('pirate.ship');
    this.ship = shipType(OLD_IDS[saved] ?? saved ?? 'tempest').id;
    if (shipType(this.ship).racer) this.ship = 'tempest'; // one-man ships live in the race menu
    const racer = localStorage.getItem('pirate.racer');
    this.racer = RACE_SHIPS.some((t) => t.id === racer) ? racer : RACE_SHIPS[0].id;
    this.modelsReady = false;
    this.settings = { ...DEFAULT_SETTINGS, ...JSON.parse(localStorage.getItem('pirate.mods') || '{}') };
    if (this.settings.mode === 'race') this.settings.mode = 'last';
    this.raceSettings = { ...DEFAULT_SETTINGS, ...RACE_DEFAULTS, ...JSON.parse(localStorage.getItem('pirate.raceMods') || '{}'), mode: 'race' };
    this.root = document.createElement('div');
    this.root.id = 'menu';
    document.body.appendChild(this.root);
    this.pause = document.createElement('div');
    this.pause.id = 'pause';
    this.pause.className = 'hidden';
    document.body.appendChild(this.pause);
    this.board = document.createElement('div');
    this.board.id = 'scoreboard';
    this.board.className = 'hidden';
    document.body.appendChild(this.board);
    // after being sunk for good: the solo "what now?" card, or the spectate bar
    this.out = document.createElement('div');
    this.out.id = 'outui';
    this.out.className = 'hidden';
    document.body.appendChild(this.out);
    this.outKey = '';
    // ← / → (or A / D) cycle the ship picker on the main and race menus
    window.addEventListener('keydown', (e) => {
      if (e.repeat || (this.screen !== 'main' && this.screen !== 'race') || !this.visible) return;
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement || e.target instanceof HTMLTextAreaElement) return;
      const id = { ArrowLeft: '#s-prev', KeyA: '#s-prev', ArrowRight: '#s-next', KeyD: '#s-next' }[e.code];
      const btn = id && this.root.querySelector(id);
      if (btn && !btn.disabled) { e.preventDefault(); btn.click(); }
    });

    net.on('error', (m) => this.#error(m.message));
    mp.onRoom = (room) => { if (this.screen === 'lobby' || this.screen === 'join' || this.screen === 'wait') this.showLobby(room); };
    mp.onEnd = (winner, room) => this.showResults(winner, room);
    mp.onLeft = (why) => { this.onExitToMenu?.(); this.showMain(why); };
    // dev server only: this PC's LAN address, shown in the lobby for friends on the same network
    this.lan = import.meta.env.DEV ? fetch('/__lan').then((r) => r.json()).catch(() => null) : Promise.resolve(null);
    // an invite link (?join=CODE): open straight on the join screen with the code filled in
    const invite = new URLSearchParams(location.search).get('join')?.trim().toUpperCase();
    if (invite) history.replaceState(null, '', location.pathname);
    this.showMain();
    if (invite) this.showJoin('', { code: invite });
    else this.lan.then(() => { if (this.screen === 'main') this.showMain(); }); // the LAN link, once known
  }

  get name() {
    return (localStorage.getItem('pirate.name') || '').trim() || 'Captain';
  }

  /** Called once the GLB ships have loaded. */
  shipsReady() {
    this.modelsReady = true;
    this.selectShip(this.ship);
    if (this.screen === 'main') this.showMain();
  }

  #available(id) {
    return shipType(id).kind !== 'model' || this.modelsReady;
  }

  /** Pick a ship: one-man ships are the race pick, the rest the battle / free roam pick. */
  selectShip(id) {
    if (!this.#available(id)) return;
    const t = shipType(id);
    if (t.racer) { this.racer = t.id; localStorage.setItem('pirate.racer', t.id); }
    else { this.ship = t.id; localStorage.setItem('pirate.ship', t.id); }
    this.onShipChange?.(t.id);
    if (this.mp.room) this.mp.setShip(t.id);
  }

  #shipPicker(list = BATTLE_SHIPS, cur = this.ship, label = 'YOUR SHIP') {
    const t = shipType(cur);
    const i = list.indexOf(t);
    const one = list.length < 2;
    return `
      <div class="ship-pick">
        <button class="arrow" id="s-prev" title="Previous ship (← / A)" ${one ? 'disabled' : ''}>◀</button>
        <div class="ship-name"><small>${label} ${i + 1}/${list.length}</small><b>${esc(t.name)}</b>
          <span>${esc(t.blurb)}</span>${this.modelsReady ? '' : '<span class="menu-hint">Loading more ships…</span>'}</div>
        <button class="arrow" id="s-next" title="Next ship (→ / D)" ${one ? 'disabled' : ''}>▶</button>
      </div>`;
  }

  #wirePicker(rerender, list = BATTLE_SHIPS, cur = () => this.ship) {
    const step = (d) => {
      const ids = list.map((t) => t.id).filter((id) => this.#available(id));
      const i = ids.indexOf(cur());
      this.selectShip(ids[(i + d + ids.length) % ids.length]);
      rerender();
    };
    this.root.querySelector('#s-prev').onclick = () => step(-1);
    this.root.querySelector('#s-next').onclick = () => step(1);
  }

  get visible() {
    return !this.root.classList.contains('hidden');
  }

  hide() {
    this.root.classList.add('hidden');
    // forget the screen too: otherwise room updates mid-battle (someone sunk) re-open the lobby on top of the game
    this.screen = 'hidden';
  }

  #render(html) {
    this.root.classList.remove('hidden');
    this.root.innerHTML = `<div class="menu-card">${html}</div>`;
  }

  #error(text) {
    const el = this.root.querySelector('.menu-error');
    if (el) el.textContent = text || '';
    if (this.screen === 'wait') this.showJoin(text);
  }

  async #connect() {
    try {
      // a sleeping free-tier server can take up to a minute to wake: keep the player posted
      await this.net.connectPatiently({ onWait: (s) => this.#error(`⏳ Waking up the game server… ${s}s (free servers nap when nobody's playing; up to a minute)`) });
      this.#error('');
      return true;
    } catch (e) {
      this.#error(e.message);
      return false;
    }
  }

  // ------------------------------------------------------------------ screens
  /** http://<this PC's LAN address>:<port> for friends on the same network (dev server on localhost only). */
  #lanUrl(lan) {
    const local = ['localhost', '127.0.0.1'].includes(location.hostname);
    return local && lan?.ips?.length ? `http://${lan.ips[0]}:${location.port || lan.port}` : null;
  }

  /** Copy text (the clipboard API needs a secure page; fall back to a hidden textarea). */
  #copy(text, btn, label) {
    const done = (ok) => { btn.textContent = ok ? '✓ Copied' : text; setTimeout(() => { btn.textContent = label; }, 1500); };
    const fallback = () => {
      const t = document.createElement('textarea');
      t.value = text;
      document.body.appendChild(t);
      t.select();
      let ok = false;
      try { ok = document.execCommand('copy'); } catch { /* not allowed */ }
      t.remove();
      done(ok);
    };
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(text).then(() => done(true), fallback);
    else fallback();
  }

  showMain(message = '') {
    this.screen = 'main';
    this.lan.then((lan) => { this.lanCache = lan; });
    const lanUrl = this.#lanUrl(this.lanCache);
    this.onShipChange?.(this.ship); // the battle ship sails behind the menu (we may be back from the race menu)
    this.#render(`
      <div class="menu-title"><h1>PirateSim</h1><p>Rule the stormy seas</p></div>
      <div class="menu-field"><label>Captain name</label>
        <input id="m-name" type="text" maxlength="16" placeholder="Captain" value="${esc(localStorage.getItem('pirate.name') || '')}"></div>
      ${this.#shipPicker()}
      <button class="menu-btn" id="m-free">⛵ Free Roam</button>
      <div class="menu-hint" style="margin:-4px 0 8px">Sail alone with every storm, the fish rain and the sea monster.</div>
      <div class="menu-row">
        <button class="menu-btn" id="m-host">🏴‍☠️ Host Battle</button>
        <button class="menu-btn secondary" id="m-join">Join Battle</button>
      </div>
      <button class="menu-btn race" id="m-race">🏁 Race Mode</button>
      <div class="menu-hint" style="margin:-4px 0 8px">One-man ships only: race round a buoy track against friends and bots.</div>
      ${lanUrl ? `<div class="lan-link">📶 Play on the same Wi-Fi: <a href="${lanUrl}" target="_blank" rel="noopener">${lanUrl}</a>
        <button class="menu-btn secondary small" id="m-lan">📋 Copy</button></div>` : ''}
      <div class="menu-row" style="margin-top:6px;align-items:center">
        <button class="menu-btn secondary small" id="m-help">❔ How to play</button>
        <label class="menu-hint" style="margin:0;display:flex;gap:6px;align-items:center">Graphics
          <select id="m-quality">${[['auto', `Auto (${LEVELS[quality.level].label})`], ...Object.entries(LEVELS).map(([v, l]) => [v, l.label])]
            .map(([v, l]) => `<option value="${v}" ${quality.mode === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      </div>
      <div class="menu-error">${esc(message)}</div>`);
    this.root.querySelector('#m-help').onclick = () => howToPlay.show();
    this.root.querySelector('#m-quality').onchange = (e) => {
      if (quality.set(e.target.value)) location.reload(); // the ocean grid / antialiasing are built at load
    };
    howToPlay.showFirstTime();
    this.root.querySelector('#m-lan')?.addEventListener('click', (e) => this.#copy(lanUrl, e.currentTarget, '📋 Copy'));
    const name = this.root.querySelector('#m-name');
    name.addEventListener('input', () => localStorage.setItem('pirate.name', name.value));
    this.root.querySelector('#m-free').onclick = () => { this.hide(); this.onFreeRoam?.(); };
    this.root.querySelector('#m-host').onclick = async () => {
      if (!(await this.#connect())) return;
      this.screen = 'wait';
      this.mp.host(this.name, this.settings, this.ship);
      this.screen = 'lobby';
    };
    this.root.querySelector('#m-join').onclick = () => this.showJoin('', { race: false });
    this.root.querySelector('#m-race').onclick = () => this.showRace();
    this.#wirePicker(() => this.showMain());
  }

  /** Race mode's own menu: pick a one-man ship, host or join a race. */
  showRace(message = '') {
    this.screen = 'race';
    this.onShipChange?.(this.racer);
    this.#render(`
      <div class="menu-title"><h1>🏁 Race</h1><p>One-man ships · buoy tracks · first across the line</p></div>
      ${this.#shipPicker(RACE_SHIPS, this.racer, 'YOUR RACER')}
      <div class="menu-row">
        <button class="menu-btn" id="r-host">🏁 Host Race</button>
        <button class="menu-btn secondary" id="r-join">Join Race</button>
      </div>
      <div class="menu-hint" style="margin:-4px 0 8px">Host and start with nobody else for a solo time trial, or add bots to race against.</div>
      <button class="menu-btn secondary" id="r-back">Back</button>
      <div class="menu-error">${esc(message)}</div>`);
    this.root.querySelector('#r-host').onclick = async () => {
      if (!(await this.#connect())) return;
      this.screen = 'wait';
      this.mp.host(this.name, { ...this.raceSettings, mode: 'race' }, this.racer);
      this.screen = 'lobby';
    };
    this.root.querySelector('#r-join').onclick = () => this.showJoin('', { race: true });
    this.root.querySelector('#r-back').onclick = () => this.showMain();
    this.#wirePicker(() => this.showRace(), RACE_SHIPS, () => this.racer);
  }

  showJoin(error = '', { race = this.joinRace ?? false, code: invite = '' } = {}) {
    this.screen = 'join';
    this.joinRace = race;
    this.#render(`
      <h2>Join a ${race ? 'race' : 'battle'}</h2>
      <div class="menu-field"><label>Room code (ask the host)</label>
        <input id="join-code" type="text" maxlength="5" autocomplete="off" spellcheck="false" value="${esc(invite)}"></div>
      ${invite ? '<div class="menu-hint">You were invited to this room - press Join.</div>' : ''}
      <div class="menu-error">${esc(error)}</div>
      <div class="menu-row">
        <button class="menu-btn secondary" id="j-back">Back</button>
        <button class="menu-btn" id="j-go">Join</button>
      </div>`);
    const code = this.root.querySelector('#join-code');
    code.focus();
    const go = async () => {
      const c = code.value.trim().toUpperCase();
      if (c.length < 5) return this.#error('Room codes are 5 letters/numbers.');
      if (!(await this.#connect())) return;
      this.screen = 'wait';
      this.mp.join(this.name, c, race ? this.racer : this.ship);
    };
    code.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
    this.root.querySelector('#j-go').onclick = go;
    this.root.querySelector('#j-back').onclick = () => (race ? this.showRace() : this.showMain());
  }

  async showLobby(room) {
    this.screen = 'lobby';
    clearInterval(this.resultsTimer);
    this.#hideOut();
    const host = room.hostId === this.net.id;
    const s = { ...DEFAULT_SETTINGS, ...room.settings };
    const race = s.mode === 'race';
    const list = race ? RACE_SHIPS : BATTLE_SHIPS;   // a race room only takes one-man ships, a battle none
    const mine = race ? this.racer : this.ship;
    const me = room.players.find((p) => p.id === this.net.id);
    if (me && !room.started && me.ship !== mine) this.mp.setShip(mine); // e.g. joined a race from the battle menu
    this.onShipChange?.(mine);
    const fields = race ? RACE_FIELDS : MOD_FIELDS;
    const shipOpts = (sel) => list.filter((t) => this.#available(t.id)).map((t) =>
      `<option value="${t.id}" ${t.id === sel ? 'selected' : ''}>${esc(t.name)}</option>`).join('');
    const players = room.players.map((p) => `
      <li><span class="dot" style="background:${p.color}"></span>${p.bot ? '🤖 ' : ''}${esc(p.name)}
      ${p.id === room.hostId ? '👑' : ''} ${p.id === this.net.id ? '<span class="you">(you)</span>' : ''}
      ${p.bot && host
    ? `<select class="bot-ship" data-bot="${p.id}">${shipOpts(p.ship)}</select><button class="bot-x" data-bot="${p.id}" title="Remove bot">✕</button>`
    : `<span class="ship-tag">${esc(shipType(p.ship).name)}</span>`}</li>`).join('');
    const full = room.players.length >= 8;
    const mods = fields.map((f) => {
      const dis = host ? '' : 'disabled';
      const input = f.type === 'check'
        ? `<input type="checkbox" data-k="${f.key}" ${s[f.key] ? 'checked' : ''} ${dis}>`
        : `<select data-k="${f.key}" ${dis}>${Object.entries(f.options).map(([v, l]) =>
          `<option value="${v}" ${String(s[f.key]) === v ? 'selected' : ''}>${l}</option>`).join('')}</select>`;
      return `<div class="mod"><span>${f.label}</span>${input}</div>`;
    }).join('');
    const lan = await this.lan;
    // hosted builds (itch.io) point at a separate room server: friends open the same game page, not this origin
    const invite = this.#lanUrl(lan) && `${this.#lanUrl(lan)}/?join=${room.code}`;
    const where = invite
      ? `Friends on the same Wi-Fi open this link (it joins this room):<br><a href="${invite}" target="_blank" rel="noopener">${invite}</a>
         <button class="menu-btn secondary small" id="l-link">🔗 Copy invite link</button>`
      : import.meta.env.VITE_WS_URL
        ? 'Send this code to your friends: they open the game, choose Join Battle and type it.'
        : `Friends open <b>${esc(location.origin)}</b>, choose Join and type this code.`;
    if (this.screen !== 'lobby') return; // left while waiting
    this.#render(`
      <h2>${race ? '🏁 Race lobby' : 'Battle lobby'}</h2>
      <div class="room-code"><small>ROOM CODE</small><b class="code">${esc(room.code)}</b><button class="menu-btn secondary small" id="l-copy">📋 Copy code</button><small>${where}</small></div>
      <div class="lobby-grid">
        <div><div class="section-label">Crews (${room.players.length}/8)</div><ul class="players">${players}</ul>
          ${host ? `<button class="menu-btn secondary small" id="l-bot" ${full ? 'disabled' : ''}>🤖 Add bot${full ? ' (room full)' : ''}</button>` : ''}
          <div class="section-label" style="margin-top:10px">${race ? 'Your one-man ship' : 'Your ship'}</div>
          <select id="l-ship" class="ship-select">${shipOpts(mine)}</select></div>
        <div class="mods"><div class="section-label">Mods ${host ? '' : '(host decides)'}</div>${mods}</div>
      </div>
      <div class="menu-row" style="margin-top:10px">
        <button class="menu-btn secondary" id="l-leave">Leave</button>
        ${host ? `<button class="menu-btn" id="l-start">${race ? '🏁 Start Race' : '⚔ Start Battle'}</button>` : '<button class="menu-btn" disabled>Waiting for host…</button>'}
      </div>
      <div class="menu-hint">${room.started ? `A ${race ? 'race' : 'battle'} is in progress - you will join it.` : race
        ? '🏁 One-man ships round a buoy track: through every gate in order, then over the line. Up to 8 racers (players + bots); start alone for a time trial.'
        : 'Up to 8 ships (players + bots). You can start alone and others can join mid-battle.'}</div>`);
    this.root.querySelector('#l-copy')?.addEventListener('click', (e) => {
      const btn = e.currentTarget;
      this.#copy(room.code, btn, '📋 Copy code');
    });
    this.root.querySelector('#l-link')?.addEventListener('click', (e) => this.#copy(invite, e.currentTarget, '🔗 Copy invite link'));
    if (host) {
      for (const el of this.root.querySelectorAll('.mods [data-k]')) {
        el.addEventListener('change', () => {
          const k = el.dataset.k, f = fields.find((m) => m.key === k);
          const st = race ? this.raceSettings : this.settings;
          st[k] = f.type === 'check' ? el.checked : f.num ? Number(el.value) : el.value;
          localStorage.setItem(race ? 'pirate.raceMods' : 'pirate.mods', JSON.stringify(st));
          this.mp.updateSettings(race ? { ...st, mode: 'race' } : st);
        });
      }
      this.root.querySelector('#l-start').onclick = () => this.mp.startBattle();
      // bots sail the navy's Iron Admiral (id 'warden'); the host can still switch a bot's ship in its row
      this.root.querySelector('#l-bot').onclick = () => this.mp.addBot(race ? raceBotShip(room.players.filter((p) => p.bot).length) : BOT_SHIP);
      for (const el of this.root.querySelectorAll('.bot-x')) el.onclick = () => this.mp.removeBot(Number(el.dataset.bot));
      for (const el of this.root.querySelectorAll('.bot-ship')) el.onchange = () => this.mp.setBotShip(Number(el.dataset.bot), el.value);
    }
    this.root.querySelector('#l-leave').onclick = () => { this.mp.leave(); if (race) this.showRace(); else this.showMain(); };
    this.root.querySelector('#l-ship').onchange = (e) => this.selectShip(e.target.value);
  }

  #table(room) {
    if (room.settings?.mode === 'race') { // race: finishing order and times
      const fmt = (s) => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`;
      const rows = [...room.players].sort((a, b) => (a.place ?? 99) - (b.place ?? 99)).map((p) => `
        <tr><td class="num">${p.place ?? '-'}</td><td><span class="dot" style="display:inline-block;width:10px;height:10px;border-radius:50%;background:${p.color}"></span>
        ${p.bot ? '🤖 ' : ''}${esc(p.name)}${p.id === this.net.id ? ' <span style="color:#bfae8a">(you)</span>' : ''}</td>
        <td class="num">${p.raceTime != null ? fmt(p.raceTime) : 'DNF'}</td><td class="num">${p.score}</td></tr>`).join('');
      return `<table class="score-table"><tr><th class="num">#</th><th>Captain</th><th class="num">Time</th><th class="num">Points</th></tr>${rows}</table>`;
    }
    const rows = [...room.players].sort((a, b) => (a.out - b.out) || b.score - a.score || a.deaths - b.deaths).map((p) => `
      <tr style="${p.out ? 'opacity:0.5' : ''}"><td><span class="dot" style="display:inline-block;width:10px;height:10px;border-radius:50%;background:${p.color}"></span>
      ${p.bot ? '🤖 ' : ''}${esc(p.name)}${p.id === this.net.id ? ' <span style="color:#bfae8a">(you)</span>' : ''}${p.out ? ' <span style="color:#e08a7a">OUT</span>' : ''}</td>
      <td class="num">${p.score}</td><td class="num">${p.deaths}</td></tr>`).join('');
    return `<table class="score-table"><tr><th>Captain</th><th class="num">Sinkings</th><th class="num">Sunk</th></tr>${rows}</table>`;
  }

  showResults(winnerId, room) {
    this.screen = 'results';
    sfx.play(winnerId === this.mp?.id ? 'win' : 'chime');
    this.#hideOut();
    const w = room.players.find((p) => p.id === winnerId);
    const you = winnerId === this.net.id;
    this.#render(`
      <h2>${room.settings?.mode === 'race' ? 'Race over' : 'Battle over'}</h2>
      <div class="winner">${w ? `🏆 ${you ? 'You win' : `${esc(w.name)} wins`}!${(room.settings?.mode ?? 'last') === 'last' ? ' Last ship standing.' : room.settings?.mode === 'race' ? ' First across the line.' : ''}` : 'The battle has ended'}</div>
      ${this.#table(room)}
      <button class="menu-btn" id="r-lobby" style="margin-top:16px">Back to lobby (<span id="r-count">8</span>)</button>`);
    this.onExitToMenu?.({ keepRoom: true });
    this.selectShip(room.settings?.mode === 'race' ? this.racer : this.ship); // back on the ship you picked (a take-over may have swapped it)
    // everyone goes back to the lobby on their own after a few seconds
    let left = 8;
    const toLobby = () => { clearInterval(this.resultsTimer); if (this.screen === 'results') this.showLobby(this.mp.room ?? room); };
    clearInterval(this.resultsTimer);
    this.resultsTimer = setInterval(() => {
      left--;
      const el = this.root.querySelector('#r-count');
      if (el) el.textContent = left;
      if (left <= 0) toLobby();
    }, 1000);
    this.root.querySelector('#r-lobby').onclick = toLobby;
  }

  // ------------------------------------------------------------------ out of the round: sunk screen + spectating
  #hideOut() {
    this.out.classList.add('hidden');
    this.out.innerHTML = '';
    this.outKey = '';
  }

  /** Called every frame during a battle; re-renders only when something on it changes. */
  updateBattle() {
    const mp = this.mp;
    if (!mp.active || !mp.eliminated || !mp.outChoice || this.paused) return this.outKey && this.#hideOut();
    // taking over a bot is only offered once no real player is left fighting; otherwise just spectate
    const botsOnly = mp.onlyBotsLeft;
    if (!botsOnly && mp.outChoice === 'choose') mp.outChoice = 'spectate';
    const again = botsOnly && mp.isHost; // only the host can restart the round
    const bots = botsOnly ? mp.spectateTargets.filter((r) => r.isBot) : [];
    const w = mp.spectating;
    const hp = (r) => Math.max(0, Math.round(r.ship.health ?? r.health ?? 0));
    const key = [mp.outChoice, botsOnly, again, w?.id, w && hp(w), mp.aliveCount, ...bots.map((b) => `${b.id}:${hp(b)}`)].join('|');
    if (key === this.outKey) return;
    this.outKey = key;
    this.out.classList.remove('hidden');
    const left = mp.aliveCount;
    const shipLabel = (r) => `${esc(shipType(r.type).name)} · ${hp(r)}% hull`;

    if (mp.outChoice === 'choose') {
      this.out.className = 'choose';
      this.out.innerHTML = `<div class="menu-card">
        <h2>☠ Your ship has sunk</h2>
        <div class="menu-hint" style="margin-bottom:8px">${left} ship${left === 1 ? '' : 's'} still fighting. What now, captain?</div>
        <button class="menu-btn secondary" id="o-watch">👁 Spectate</button>
        ${bots.length ? `<div class="section-label" style="margin-top:12px">Take command of a bot</div>
          <div class="takeover-list">${bots.map((b) => `
            <button class="takeover" data-bot="${b.id}"><span class="dot" style="background:${b.color}"></span>
              <b>${esc(b.name)}</b><small>${shipLabel(b)}</small></button>`).join('')}</div>` : ''}
        <div class="menu-row" style="margin-top:8px">
          ${again ? '<button class="menu-btn" id="o-again">↻ Play again</button>' : ''}
          <button class="menu-btn red" id="o-leave">Leave battle</button>
        </div></div>`;
      this.out.querySelector('#o-watch').onclick = () => { mp.outChoice = 'spectate'; };
      if (again) this.out.querySelector('#o-again').onclick = () => this.#playAgain();
      this.out.querySelector('#o-leave').onclick = () => { mp.leave(); this.onExitToMenu?.(); this.showMain(); };
      for (const el of this.out.querySelectorAll('.takeover')) el.onclick = () => mp.takeOver(Number(el.dataset.bot));
      return;
    }

    // spectate bar
    this.out.className = 'spectate';
    const canTake = botsOnly && w?.isBot;
    this.out.innerHTML = `<div class="spec-bar">
        <button class="arrow" id="o-prev" title="Previous ship (← / A)">◀</button>
        <div class="spec-name"><small>SPECTATING · ${left} SHIP${left === 1 ? '' : 'S'} LEFT</small>
          ${w ? `<b style="color:${w.color}">${w.isBot ? '🤖 ' : ''}${esc(w.name)}</b><span>${shipLabel(w)}</span>` : '<b>No ships afloat</b>'}</div>
        <button class="arrow" id="o-next" title="Next ship (→ / D)">▶</button>
      </div>
      ${botsOnly ? `<div class="spec-actions">
        ${canTake ? '<button class="menu-btn small" id="o-take">⚓ Take over this ship</button>' : ''}
        ${again ? '<button class="menu-btn small secondary" id="o-again">↻ Play again</button>' : ''}
        <button class="menu-btn small secondary" id="o-menu">Options</button></div>` : ''}
      <div class="menu-hint">← / → switch ship · Esc menu</div>`;
    this.out.querySelector('#o-prev').onclick = () => mp.spectateStep(-1);
    this.out.querySelector('#o-next').onclick = () => mp.spectateStep(1);
    if (canTake) this.out.querySelector('#o-take').onclick = () => mp.takeOver(w.id);
    if (botsOnly) {
      if (again) this.out.querySelector('#o-again').onclick = () => this.#playAgain();
      this.out.querySelector('#o-menu').onclick = () => { mp.outChoice = 'choose'; };
    }
  }

  /** Host, only bots left fighting: restart the round straight away, on the ship you picked. */
  #playAgain() {
    this.mp.setShip(this.ship);
    this.mp.startBattle();
  }

  // ------------------------------------------------------------------ in-game overlays
  togglePause(show = this.pause.classList.contains('hidden'), { multiplayer = false } = {}) {
    this.pause.classList.toggle('hidden', !show);
    if (!show) return;
    this.pause.innerHTML = `<div class="menu-card">
      <h2>Paused</h2>
      ${multiplayer ? '<div class="menu-hint" style="margin-bottom:6px">The battle carries on while this menu is open.</div>' : ''}
      <button class="menu-btn" id="p-resume">Resume</button>
      <button class="menu-btn red" id="p-leave">${multiplayer ? 'Leave battle' : 'Main menu'}</button></div>`;
    this.pause.querySelector('#p-resume').onclick = () => this.togglePause(false);
    this.pause.querySelector('#p-leave').onclick = () => {
      this.togglePause(false);
      if (multiplayer) this.mp.leave();
      this.onExitToMenu?.();
      this.showMain();
    };
  }

  get paused() {
    return !this.pause.classList.contains('hidden');
  }

  showScoreboard(on) {
    this.board.classList.toggle('hidden', !on || !this.mp.room);
    if (on && this.mp.room) {
      const st = this.mp.settings, lim = st.scoreLimit;
      const rule = st.mode === 'last'
        ? `last ship standing · ${st.lives} ${st.lives === 1 ? 'life' : 'lives'} · ${this.mp.aliveCount} left`
        : lim ? `first to ${lim} sinkings` : 'endless';
      this.board.innerHTML = `<div class="section-label">Room ${esc(this.mp.room.code)} · ${rule}</div>${this.#table(this.mp.room)}`;
    }
  }
}
