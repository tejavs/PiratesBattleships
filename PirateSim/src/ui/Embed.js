/**
 * Playing inside a page (the itch.io iframe):
 *  - Space, arrows and Page keys never scroll the page around the game;
 *  - when the game loses the keyboard (a click outside it, alt-tab) while you're playing, a
 *    "Click to keep playing" card shows, held keys are released (no stuck turns), and a click
 *    gives the keyboard back;
 *  - a fullscreen button in the top-left corner (hidden where fullscreen isn't allowed).
 *
 * setupEmbed({ playing }) - playing(): true while a game is running (not in the title menus).
 */
const SCROLL_KEYS = new Set(['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'PageUp', 'PageDown', 'Home', 'End']);

const CSS = `
#focus-card { position: fixed; inset: 0; z-index: 95; display: flex; align-items: center; justify-content: center;
  background: #050c1499; cursor: pointer; font: 600 22px Georgia, serif; color: #f3d9a4; text-shadow: 0 2px 4px #000; }
#focus-card.hidden { display: none; }
#focus-card div { padding: 18px 28px; border: 1px solid #f3d9a466; border-radius: 12px; background: #12202ecc; text-align: center; }
#focus-card small { display: block; margin-top: 6px; font: 13px system-ui, sans-serif; color: #9fb6c9; text-shadow: none; }
#fs-btn { position: fixed; top: 10px; left: 10px; z-index: 60; width: 34px; height: 34px; border-radius: 8px; cursor: pointer;
  border: 1px solid #f3d9a455; background: #12202ecc; color: #f3d9a4; font: 18px/1 system-ui, sans-serif; }
#fs-btn:hover { background: #1c3044; }
`;

const typing = (t) => t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement || t instanceof HTMLSelectElement;

export function setupEmbed({ playing }) {
  const style = document.createElement('style');
  style.textContent = CSS;
  document.head.appendChild(style);

  // 1) game keys must not scroll the itch.io page (or the iframe)
  window.addEventListener('keydown', (e) => {
    if (SCROLL_KEYS.has(e.code) && !typing(e.target)) e.preventDefault();
  }, { passive: false });

  // 2) lost the keyboard mid-game: say so, and take it back on the next click
  const card = document.createElement('div');
  card.id = 'focus-card';
  card.className = 'hidden';
  card.innerHTML = '<div>⏸ Click to keep playing<small>The game lost the keyboard (you clicked outside it)</small></div>';
  document.body.appendChild(card);
  const hide = () => { card.classList.add('hidden'); window.focus(); };
  card.addEventListener('pointerdown', hide);
  window.addEventListener('blur', () => {
    // a fullscreen change or an open <select> also blurs briefly: only nag while really playing
    if (playing() && !document.fullscreenElement) card.classList.remove('hidden');
  });
  window.addEventListener('focus', () => card.classList.add('hidden'));

  // 3) fullscreen
  if (document.fullscreenEnabled) {
    const btn = document.createElement('button');
    btn.id = 'fs-btn';
    btn.title = 'Fullscreen';
    btn.setAttribute('aria-label', 'Toggle fullscreen');
    const label = () => { btn.textContent = document.fullscreenElement ? '🗗' : '⛶'; };
    label();
    btn.addEventListener('click', () => {
      if (document.fullscreenElement) document.exitFullscreen?.();
      else document.documentElement.requestFullscreen?.().catch(() => {});
      btn.blur(); // keep Space/Enter for the game
    });
    document.addEventListener('fullscreenchange', label);
    document.body.appendChild(btn);
  }
}
