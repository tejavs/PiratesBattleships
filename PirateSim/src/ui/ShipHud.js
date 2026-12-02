const $ = (id) => document.getElementById(id);
const SAIL_NAMES = { 0: 'furled', 0.5: 'half', 1: 'full' };

/** Bottom-right ship status panel, top-centre hull health bar, damage toasts. */
export class ShipHud {
  constructor(controller, storm, fish) {
    this.c = controller;
    this.storm = storm;
    this.fish = fish;
    this.el = {
      speed: $('sh-speed'), sails: $('sh-sails'), rudder: $('sh-rudder'), wind: $('sh-wind'),
      arrow: $('sh-windarrow'), port: $('sh-port'), star: $('sh-star'),
      health: $('health'), fill: $('health-fill'), healthText: $('health-text'),
      toast: $('toast'), wrecked: $('wrecked'), flash: $('flash'), weather: $('sh-weather'),
      boss: $('boss'), bossFill: $('boss-fill'), bossLag: $('boss-lag'), bossText: $('boss-text'),
      sailsLabel: $('sh-sails-label'), depthRow: $('sh-depth-row'), depth: $('sh-depth'), helpSub: $('help-sub'),
      burstRow: $('sh-burst-row'), burstText: $('sh-burst'), helpBurst: $('help-burst'),
      burstLabel: $('sh-burst-label'), helpFire: $('help-fire'),
      heartRow: $('sh-heart-row'), heartText: $('sh-heart'), helpHeart: $('help-heart'),
      heartLabel: $('sh-heart-label'), helpSunfire: $('help-sunfire'), helpBow: $('help-bow'), helpBattery: $('help-battery'), helpBoost: $('help-boost'), helpAura: $('help-aura'), helpSoul: $('help-soul'), helpBlackHole: $('help-blackhole'), helpRoom: $('help-room'),
    };
    this.toastTimer = 0;
    controller.ship.onDamage(({ amount, cause }) => {
      const what = {
        lightning: 'Struck by lightning!', koi: 'A koi landed on deck!', shark: 'Shark on deck!', cannon: 'Cannonball hit!', torpedo: 'Torpedo hit!', fire: 'Snake fire! The deck is burning!', sunfire: 'Sunfire Cannon blast!', bowcannon: 'Bow cannon blast!', battery: 'Bow Battery shell hit!', aura: "Dread Aura! Your crew is overwhelmed!", soul: 'Soul Siphon! the Queen stole your life!', ram: 'Rammed! Ships collided!', room: 'Tide Grip! Your ship was dropped back into the sea!', blackhole: 'The darkness crushed your hull!',
        'poison fish': 'Pufferfish! The crew is poisoned!', 'sea monster': 'The sea monster slammed us!',
      }[cause] ?? 'Hit!';
      this.toast(`${what}  −${amount.toFixed(0)}% hull`);
      const h = this.el.health;
      h.classList.remove('hit');
      void h.offsetWidth; // restart the CSS animation
      h.classList.add('hit');
    });
  }

  toast(text, seconds = 2.5) {
    this.el.toast.textContent = text;
    this.el.toast.classList.add('show');
    this.toastTimer = seconds;
  }

  update(dt = 0) {
    const c = this.c;
    const e = this.el;
    e.speed.textContent = `${(c.speed * 1.944).toFixed(1)} kn`;
    const moving = Math.abs(c.sail - c.sailTarget) > 0.01;
    e.sails.textContent = SAIL_NAMES[c.sailTarget] + (moving ? (c.sailTarget > c.sail ? ' ↑' : ' ↓') : '');
    // submarines: engine throttle instead of sails, plus a depth gauge
    const sub = !!c.ship.def?.submarine;
    e.sailsLabel.textContent = sub ? 'Engine' : 'Sails';
    if (sub) e.sails.textContent = { 0: 'stop', 0.5: 'half ahead', 1: 'full ahead' }[c.sailTarget];
    e.depthRow.style.display = sub ? '' : 'none';
    e.helpSub.style.display = sub ? '' : 'none';
    if (sub) {
      const d = c.depth;
      const state = d < 0.5 ? 'surfaced' : d < 6 ? 'periscope' : 'submerged';
      const arrow = c.depthTarget > d + 0.2 ? ' ↓' : c.depthTarget < d - 0.2 ? ' ↑' : '';
      e.depth.textContent = `${d.toFixed(1)} m · ${state}${arrow}`;
    }
    // Storm Leap (Dawn)
    // second special (V): the Viper's Love Beam or the Dawn's Sunfire Cannon
    const lb = [this.heart, this.sunfire, this.bow, this.battery, this.boost, this.aura, this.soul, this.blackHole, this.room].find((a) => a?.available) ?? null;
    e.heartRow.style.display = lb ? '' : 'none';
    e.helpHeart.style.display = lb === this.heart && lb ? '' : 'none';
    e.helpSunfire.style.display = lb === this.sunfire && lb ? '' : 'none';
    e.helpBow.style.display = lb === this.bow && lb ? '' : 'none';
    e.helpBattery.style.display = lb === this.battery && lb ? '' : 'none';
    e.helpBoost.style.display = lb === this.boost && lb ? '' : 'none';
    if (lb === this.boost && lb) document.getElementById('help-boost-name').textContent = lb.label;
    e.helpAura.style.display = lb === this.aura && lb ? '' : 'none';
    e.helpSoul.style.display = lb === this.soul && lb ? '' : 'none';
    e.helpBlackHole.style.display = lb === this.blackHole && lb ? '' : 'none';
    e.helpRoom.style.display = lb === this.room && lb ? '' : 'none';
    if (lb) {
      e.heartLabel.textContent = lb.label;
      e.heartText.textContent = lb.statusText;
      e.heartText.classList.toggle('reloading', lb.cooldownLeft > 0 && !lb.active);
    }
    const b = this.burst, fire = this.fire;
    const hasBurst = !!b?.available, hasFire = !!fire?.available;
    e.burstRow.style.display = hasBurst || hasFire ? '' : 'none';
    e.helpBurst.style.display = hasBurst ? '' : 'none';
    e.helpFire.style.display = hasFire ? '' : 'none';
    e.burstLabel.textContent = hasFire ? 'Snake Fire' : 'Storm Leap';
    if (hasFire) {
      const br = fire.breathing;
      const txt = br ? `breathing fire ${Math.max(0, br.duration - br.t).toFixed(1)}s`
        : fire.cooldownLeft > 0 ? `recharging ${fire.cooldownLeft.toFixed(1)}s` : 'ready (G)';
      e.burstText.textContent = txt;
      e.burstText.classList.toggle('reloading', !br && fire.cooldownLeft > 0);
    }
    if (hasBurst) {
      let txt, cool = false;
      if (b.flight) txt = 'airborne!';
      else if (b.charging) txt = `charging ${Math.round(b.charge * 100)}% · ${Math.round(b.range)} m`;
      else if (b.cooldownLeft > 0) { txt = `recharging ${b.cooldownLeft.toFixed(1)}s`; cool = true; }
      else txt = 'ready (hold G)';
      e.burstText.textContent = txt;
      e.burstText.classList.toggle('reloading', cool);
    }
    const r = Math.round(c.rudder);
    e.rudder.textContent = r === 0 ? '0°' : `${Math.abs(r)}° ${r > 0 ? 'port' : 'stbd'}`;
    e.wind.textContent = c.pointOfSail;

    // arrow shows where the wind blows toward, relative to the bow (up = toward the bow).
    const w = c.windVector();
    const rel = Math.atan2(w.x, w.z) - c.heading; // + = toward port (left on screen)
    e.arrow.style.transform = `rotate(${180 - (rel * 180) / Math.PI}deg)`;

    for (const [side, el] of [['port', e.port], ['starboard', e.star]]) {
      const t = c.reload[side];
      el.textContent = c.ship.wrecked ? '—' : t > 0 ? `reloading ${t.toFixed(1)}s` : 'ready';
      el.classList.toggle('reloading', t > 0);
    }

    // hull health: green -> amber -> red
    const ship = c.ship;
    const pct = (100 * ship.health) / ship.maxHealth;
    e.fill.style.width = `${pct}%`;
    e.healthText.textContent = `${Math.ceil(pct)}%`;
    const hue = Math.round((pct / 100) * 120); // 120 = green, 0 = red
    const poisoned = this.fish && this.fish.poison > 0;
    e.fill.style.background = poisoned
      ? 'repeating-linear-gradient(-45deg, #9cff4a 0 8px, #b25cff 8px 16px)'
      : `linear-gradient(hsl(${hue},75%,62%), hsl(${hue},70%,42%))`;
    if (poisoned) e.healthText.textContent = `☠ poisoned ${this.fish.poison.toFixed(1)}s · ${Math.ceil(pct)}%`;
    else if (this.repair?.active) e.healthText.textContent = `\u{1F527} repairing · ${Math.floor(pct)}%`;
    e.health.classList.toggle('repairing', !!this.repair?.active && !poisoned);
    // wreck overlay: free roam = "press Enter to repair"; multiplayer sets wreckText (sunk/respawn)
    const stone = !(c.frozen > 0) ? null : c.frozenBy === 'room'
      ? `Lifted!<small>your ship is lifted out of the sea</small>`
      : c.frozenBy === 'aura'
      ? `Overwhelmed by the Dread Aura!<small>your crew is out cold \u00b7 ${c.frozen.toFixed(1)}s</small>`
      : `Petrified!<small>turned to stone \u00b7 ${c.frozen.toFixed(1)}s</small>`;
    const wreck = this.wreckText ?? (ship.wrecked ? 'Ship wrecked!<small>Press Enter to repair</small>' : stone);
    e.wrecked.style.display = wreck ? 'flex' : 'none';
    if (wreck && e.wrecked.innerHTML !== wreck) e.wrecked.innerHTML = wreck;

    if (this.storm) {
      const slow = c.params.speedFactor < 1 ? ` · ${Math.round(c.params.speedFactor * 100)}% speed` : '';
      e.weather.textContent = this.storm.label + slow;
      e.weather.classList.toggle('reloading', c.params.speedFactor < 1);
    }

    // sea monster health bar: shown while it is out of the water (and briefly after it dies)
    if (this.fish) {
      const m = this.fish.monster;
      const show = m.active && m.state !== 'warn';
      e.boss.style.display = show ? 'block' : 'none';
      if (show) {
        const pctM = (100 * m.health) / m.maxHealth;
        e.bossFill.style.width = `${pctM}%`;
        e.bossLag.style.width = `${pctM}%`;
        e.bossText.textContent = m.dead ? 'SLAIN' : `${Math.ceil(m.health)} / ${m.maxHealth}`;
        const hit = this.fish.lastMonsterHit;
        if (hit && hit !== this.seenHit) {
          this.seenHit = hit;
          e.boss.classList.remove('hit');
          void e.boss.offsetWidth;
          e.boss.classList.add('hit');
        }
      }
    }

    // pink screen flash with nearby lightning
    if (this.storm) e.flash.style.opacity = Math.min(0.6, this.storm.flash * 0.55).toFixed(3);

    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) e.toast.classList.remove('show');
    }
  }
}
