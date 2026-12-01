import './menu.css';
import { DEFAULT_SETTINGS } from '../game/Multiplayer.js';
import { SHIP_TYPES, shipType } from '../ship/shipTypes.js';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const MOD_FIELDS = [
  { key: 'weather', label: 'Weather', type: 'select', options: { clear: 'Clear skies', thunder: 'Thunderstorm', candy: 'Cotton Candy Storm', fish: 'Fish Storm' } },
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
    this.modelsReady = false;
    this.settings = { ...DEFAULT_SETTINGS, ...JSON.parse(localStorage.getItem('pirate.mods') || '{}') };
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

    net.on('error', (m) => this.#error(m.message));
    mp.onRoom = (room) => { if (this.screen === 'lobby' || this.screen === 'join' || this.screen === 'wait') this.showLobby(room); };
    mp.onEnd = (winner, room) => this.showResults(winner, room);
    mp.onLeft = (why) => { this.onExitToMenu?.(); this.showMain(why); };
    // dev server only: this PC's LAN address, shown in the lobby for friends on the same network
    this.lan = import.meta.env.DEV ? fetch('/__lan').then((r) => r.json()).catch(() => null) : Promise.resolve(null);
    this.showMain();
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

  selectShip(id) {
    if (!this.#available(id)) return;
    this.ship = shipType(id).id;
    localStorage.setItem('pirate.ship', this.ship);
    this.onShipChange?.(this.ship);
    if (this.mp.room) this.mp.setShip(this.ship);
  }

  #shipPicker() {
    const t = shipType(this.ship);
    const i = SHIP_TYPES.indexOf(t);
    return `
      <div class="ship-pick">
        <button class="arrow" id="s-prev" title="Previous ship">◀</button>
        <div class="ship-name"><small>YOUR SHIP ${i + 1}/${SHIP_TYPES.length}</small><b>${esc(t.name)}</b>
          <span>${esc(t.blurb)}</span>${this.modelsReady ? '' : '<span class="menu-hint">Loading more ships…</span>'}</div>
        <button class="arrow" id="s-next" title="Next ship">▶</button>
      </div>`;
  }

  #wirePicker(rerender) {
    const step = (d) => {
      const ids = SHIP_TYPES.map((t) => t.id).filter((id) => this.#available(id));
      const i = ids.indexOf(this.ship);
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
      await this.net.connect();
      return true;
    } catch (e) {
      this.#error(e.message);
      return false;
    }
  }

  // ------------------------------------------------------------------ screens
  showMain(message = '') {
    this.screen = 'main';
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
      <div class="menu-error">${esc(message)}</div>`);
    const name = this.root.querySelector('#m-name');
    name.addEventListener('input', () => localStorage.setItem('pirate.name', name.value));
    this.root.querySelector('#m-free').onclick = () => { this.hide(); this.onFreeRoam?.(); };
    this.root.querySelector('#m-host').onclick = async () => {
      if (!(await this.#connect())) return;
      this.screen = 'wait';
      this.mp.host(this.name, this.settings, this.ship);
      this.screen = 'lobby';
    };
    this.root.querySelector('#m-join').onclick = () => this.showJoin();
    this.#wirePicker(() => this.showMain());
  }

  showJoin(error = '') {
    this.screen = 'join';
    this.#render(`
      <h2>Join a battle</h2>
      <div class="menu-field"><label>Room code (ask the host)</label>
        <input id="join-code" type="text" maxlength="5" autocomplete="off" spellcheck="false"></div>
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
      this.mp.join(this.name, c, this.ship);
    };
    code.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
    this.root.querySelector('#j-go').onclick = go;
    this.root.querySelector('#j-back').onclick = () => this.showMain();
  }

  async showLobby(room) {
    this.screen = 'lobby';
    clearInterval(this.resultsTimer);
    this.#hideOut();
    const host = room.hostId === this.net.id;
    const s = { ...DEFAULT_SETTINGS, ...room.settings };
    const shipOpts = (sel) => SHIP_TYPES.filter((t) => this.#available(t.id)).map((t) =>
      `<option value="${t.id}" ${t.id === sel ? 'selected' : ''}>${esc(t.name)}</option>`).join('');
    const players = room.players.map((p) => `
      <li><span class="dot" style="background:${p.color}"></span>${p.bot ? '🤖 ' : ''}${esc(p.name)}
      ${p.id === room.hostId ? '👑' : ''} ${p.id === this.net.id ? '<span class="you">(you)</span>' : ''}
      ${p.bot && host
    ? `<select class="bot-ship" data-bot="${p.id}">${shipOpts(p.ship)}</select><button class="bot-x" data-bot="${p.id}" title="Remove bot">✕</button>`
    : `<span class="ship-tag">${esc(shipType(p.ship).name)}</span>`}</li>`).join('');
    const full = room.players.length >= 8;
    const mods = MOD_FIELDS.map((f) => {
      const dis = host ? '' : 'disabled';
      const input = f.type === 'check'
        ? `<input type="checkbox" data-k="${f.key}" ${s[f.key] ? 'checked' : ''} ${dis}>`
        : `<select data-k="${f.key}" ${dis}>${Object.entries(f.options).map(([v, l]) =>
          `<option value="${v}" ${String(s[f.key]) === v ? 'selected' : ''}>${l}</option>`).join('')}</select>`;
      return `<div class="mod"><span>${f.label}</span>${input}</div>`;
    }).join('');
    const lan = await this.lan;
    const local = ['localhost', '127.0.0.1'].includes(location.hostname);
    // hosted builds (itch.io) point at a separate room server: friends open the same game page, not this origin
    const where = local && lan?.ips?.length
      ? `Friends on your network open <b>http://${lan.ips[0]}:${location.port || lan.port}</b>, choose Join and type this code.`
      : import.meta.env.VITE_WS_URL
        ? 'Send this code to your friends: they open the game, choose Join Battle and type it.'
        : `Friends open <b>${esc(location.origin)}</b>, choose Join and type this code.`;
    if (this.screen !== 'lobby') return; // left while waiting
    this.#render(`
      <h2>Battle lobby</h2>
      <div class="room-code"><small>ROOM CODE</small><b class="code">${esc(room.code)}</b><button class="menu-btn secondary small" id="l-copy">📋 Copy code</button><small>${where}</small></div>
      <div class="lobby-grid">
        <div><div class="section-label">Crews (${room.players.length}/8)</div><ul class="players">${players}</ul>
          ${host ? `<button class="menu-btn secondary small" id="l-bot" ${full ? 'disabled' : ''}>🤖 Add bot${full ? ' (room full)' : ''}</button>` : ''}
          <div class="section-label" style="margin-top:10px">Your ship</div>
          <select id="l-ship" class="ship-select">${SHIP_TYPES.filter((t) => this.#available(t.id)).map((t) =>
            `<option value="${t.id}" ${t.id === this.ship ? 'selected' : ''}>${esc(t.name)}</option>`).join('')}</select></div>
        <div class="mods"><div class="section-label">Mods ${host ? '' : '(host decides)'}</div>${mods}</div>
      </div>
      <div class="menu-row" style="margin-top:10px">
        <button class="menu-btn secondary" id="l-leave">Leave</button>
        ${host ? '<button class="menu-btn" id="l-start">⚔ Start Battle</button>' : '<button class="menu-btn" disabled>Waiting for host…</button>'}
      </div>
      <div class="menu-hint">${room.started ? 'A battle is in progress - you will join it.' : 'Up to 8 ships (players + bots). You can start alone and others can join mid-battle.'}</div>`);
    this.root.querySelector('#l-copy')?.addEventListener('click', (e) => {
      const btn = e.currentTarget;
      const done = (ok) => { btn.textContent = ok ? '✓ Copied' : room.code; setTimeout(() => { btn.textContent = '📋 Copy code'; }, 1500); };
      navigator.clipboard?.writeText(room.code).then(() => done(true), () => done(false)) ?? done(false);
    });
    if (host) {
      for (const el of this.root.querySelectorAll('.mods [data-k]')) {
        el.addEventListener('change', () => {
          const k = el.dataset.k, f = MOD_FIELDS.find((m) => m.key === k);
          this.settings[k] = f.type === 'check' ? el.checked : f.num ? Number(el.value) : el.value;
          localStorage.setItem('pirate.mods', JSON.stringify(this.settings));
          this.mp.updateSettings(this.settings);
        });
      }
      this.root.querySelector('#l-start').onclick = () => this.mp.startBattle();
      const avail = SHIP_TYPES.filter((t) => this.#available(t.id));
      this.root.querySelector('#l-bot').onclick = () => this.mp.addBot(avail[Math.floor(Math.random() * avail.length)].id);
      for (const el of this.root.querySelectorAll('.bot-x')) el.onclick = () => this.mp.removeBot(Number(el.dataset.bot));
      for (const el of this.root.querySelectorAll('.bot-ship')) el.onchange = () => this.mp.setBotShip(Number(el.dataset.bot), el.value);
    }
    this.root.querySelector('#l-leave').onclick = () => { this.mp.leave(); this.showMain(); };
    this.root.querySelector('#l-ship').onchange = (e) => this.selectShip(e.target.value);
  }

  #table(room) {
    const rows = [...room.players].sort((a, b) => (a.out - b.out) || b.score - a.score || a.deaths - b.deaths).map((p) => `
      <tr style="${p.out ? 'opacity:0.5' : ''}"><td><span class="dot" style="display:inline-block;width:10px;height:10px;border-radius:50%;background:${p.color}"></span>
      ${p.bot ? '🤖 ' : ''}${esc(p.name)}${p.id === this.net.id ? ' <span style="color:#bfae8a">(you)</span>' : ''}${p.out ? ' <span style="color:#e08a7a">OUT</span>' : ''}</td>
      <td class="num">${p.score}</td><td class="num">${p.deaths}</td></tr>`).join('');
    return `<table class="score-table"><tr><th>Captain</th><th class="num">Sinkings</th><th class="num">Sunk</th></tr>${rows}</table>`;
  }

  showResults(winnerId, room) {
    this.screen = 'results';
    this.#hideOut();
    const w = room.players.find((p) => p.id === winnerId);
    const you = winnerId === this.net.id;
    this.#render(`
      <h2>Battle over</h2>
      <div class="winner">${w ? `🏆 ${you ? 'You win' : `${esc(w.name)} wins`}!${(room.settings?.mode ?? 'last') === 'last' ? ' Last ship standing.' : ''}` : 'The battle has ended'}</div>
      ${this.#table(room)}
      <button class="menu-btn" id="r-lobby" style="margin-top:16px">Back to lobby (<span id="r-count">8</span>)</button>`);
    this.onExitToMenu?.({ keepRoom: true });
    this.selectShip(this.ship); // back on the ship you picked (a take-over may have swapped it)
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
