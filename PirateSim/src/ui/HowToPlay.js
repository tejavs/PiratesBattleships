/**
 * "How to play" card: the controls for sailing, battles, races and the camera.
 * Opens by itself the first time someone plays (localStorage 'pirate.seenHelp') and from the
 * main menu's "How to play" button. Click, Esc or the button closes it.
 */
const KEY = 'pirate.seenHelp';

const CSS = `
#howto { position: fixed; inset: 0; z-index: 90; display: flex; align-items: center; justify-content: center;
  background: #050c14cc; font: 14px/1.45 system-ui, sans-serif; color: #e9eef3; }
#howto.hidden { display: none; }
#howto .card { width: min(860px, 94vw); max-height: 92vh; overflow: auto; background: #12202e; border: 1px solid #f3d9a455;
  border-radius: 12px; padding: 20px 24px; box-shadow: 0 10px 40px #0008; }
#howto h2 { margin: 0 0 4px; font: 600 24px Georgia, serif; color: #f3d9a4; }
#howto .sub { margin: 0 0 14px; color: #9fb6c9; }
#howto .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 12px 22px; }
#howto h3 { margin: 6px 0 6px; font: 600 15px system-ui, sans-serif; color: #f6d58a; }
#howto table { border-collapse: collapse; width: 100%; }
#howto td { padding: 2px 0; vertical-align: top; }
#howto td:first-child { white-space: nowrap; padding-right: 10px; width: 1%; }
#howto kbd { display: inline-block; min-width: 1.4em; padding: 0 5px; margin: 0 1px; border-radius: 4px; text-align: center;
  background: #24384c; border: 1px solid #3c5670; border-bottom-width: 2px; font: 12px/1.6 ui-monospace, monospace; color: #fff; }
#howto .tip { margin-top: 12px; color: #9fb6c9; font-size: 13px; }
#howto .go { margin-top: 14px; display: flex; justify-content: flex-end; }
#howto button { font: 600 15px system-ui, sans-serif; padding: 9px 22px; border-radius: 8px; border: 0; cursor: pointer;
  background: linear-gradient(#f6d58a, #d9a441); color: #2a1a08; }
`;

const k = (...keys) => keys.map((x) => `<kbd>${x}</kbd>`).join(' ');
const rows = (list) => `<table>${list.map(([a, b]) => `<tr><td>${a}</td><td>${b}</td></tr>`).join('')}</table>`;

const HTML = `
<div class="card" role="dialog" aria-label="How to play">
  <h2>How to play</h2>
  <p class="sub">Sail, fight and race on a stormy sea. Click the game first so it gets your keyboard.</p>
  <div class="grid">
    <div><h3>⛵ Sailing</h3>${rows([
      [k('W', 'S'), 'more / less sail (speed)'],
      [k('A', 'D'), 'turn the wheel left / right'],
      [k('↑', '↓', '←', '→'), 'same as W A S D'],
      [k('Enter'), 'repair a wrecked ship (Free Roam)'],
      [k('Enter'), 'dock / cast off when alongside a pier, slowly (Free Roam)'],
      [k('E'), 'moored: go ashore · ashore: board the ship, ride a bubble bike, a seahorse, a park ride or the tide train, get off'],
      [k('W', 'A', 'S', 'D'), 'ashore: walk (Shift run, Space jump)'],
      [k('X'), 'ashore: quick exit, straight back aboard the ship'],
    ])}</div>
    <div><h3>💥 Battle</h3>${rows([
      [k('Q', 'E'), 'fire the left / right broadside'],
      [k('V'), "your ship's special attack"],
      [k('G'), 'second special (some ships)'],
      [k('Z', 'X'), 'dive / surface (Abyss Diver)'],
      [k('Tab'), 'scoreboard'],
    ])}</div>
    <div><h3>🏁 Race</h3>${rows([
      [k('W', 'S'), 'throttle'],
      [k('V'), 'boost'],
      [k('Space'), 'throw a power-up (grab the golden orbs)'],
      ['', 'pass every gate in order; stay between the buoys'],
    ])}</div>
    <div><h3>🎥 Camera &amp; more</h3>${rows([
      ['Drag', 'look around · wheel to zoom'],
      [k('C'), 'camera mode · ' + k('R') + ' reset'],
      [k('Esc'), 'pause menu'],
      [k('K'), 'sound on / off'],
      [k('H'), 'hide the help panel'],
    ])}</div>
  </div>
  <p class="tip">Battles: host a room and send your friends the 5-letter code, or add bots. Each ship's specials are listed in the help panel while you play.</p>
  <div class="go"><button id="howto-ok">Set sail!</button></div>
</div>`;

export class HowToPlay {
  constructor() {
    const style = document.createElement('style');
    style.textContent = CSS;
    document.head.appendChild(style);
    this.el = document.createElement('div');
    this.el.id = 'howto';
    this.el.className = 'hidden';
    this.el.innerHTML = HTML;
    document.body.appendChild(this.el);
    this.el.addEventListener('click', (e) => { if (e.target === this.el || e.target.id === 'howto-ok') this.close(); });
    window.addEventListener('keydown', (e) => {
      if (this.open && (e.code === 'Escape' || e.code === 'Enter')) { e.stopImmediatePropagation(); e.preventDefault(); this.close(); }
    }, { capture: true });
  }

  get open() { return !this.el.classList.contains('hidden'); }

  show() { this.el.classList.remove('hidden'); }

  close() {
    this.el.classList.add('hidden');
    localStorage.setItem(KEY, '1');
  }

  /** Show once, for a first-time player. */
  showFirstTime() {
    if (!localStorage.getItem(KEY)) this.show();
  }
}

export const howToPlay = new HowToPlay();
