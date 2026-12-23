import * as THREE from 'three';
import type { Game } from '../game/Game';
import { Tower } from '../game/Towers';
import { Medal, TRIAL_MAX_WAVES, TRIAL_WAVES, TRIAL_TIMES, clockText, medalFor, medalInReach } from '../config/timeTrial';
import { TOWERS, TOWER_ORDER, TowerId, PRIORITIES, DMG_COLORS, DamageType, TowerLevel } from '../config/towers';
import { ENEMIES, EnemyId } from '../config/enemies';
import { LEVELS, TOTAL_WAVES } from '../config/levels';
import { WAVES } from '../config/waves';
import { renderTowerLevels, renderCitadels, type Icons } from '../render/icons';
import { ENEMY_ORDER } from '../config/enemies';
import { I } from './svg';

const $ = <T extends HTMLElement = HTMLElement>(sel: string) => document.querySelector(sel) as T;
const TYPE_LABEL: Record<DamageType, string> = { physical: 'Physical', explosive: 'Explosive', frost: 'Frost', magic: 'Arcane', poison: 'Poison', lightning: 'Lightning' };
const ROMAN = ['I', 'II', 'III'];

/** Name and one-line description of each realm's citadel, shown on the About screen. */
const CITADELS: Record<string, [string, string]> = {
  desert: ['The Domed Citadel', 'Sandstone walls under teal onion domes, each tipped with a gold spire.'],
  jungle: ['The Stepped Temple', 'Mossy stone crowned with stepped tiers and gold idols, vines trailing down the walls.'],
  mountain: ['The Snowbound Keep', 'Grey stone under steep slate spires, with snow on every cap and wall.'],
  canyon: ['The Adobe Fort', 'Red clay towers with flat tops, timber beams and cloth canopies against the sun.'],
  graveyard: ['The Gothic Hold', 'Needle spires ringed with pinnacles, heavy buttresses and windows that glow green.'],
  sky: ['The Sky Palace', 'White cones tipped in gold, with a crystal floating above every tower.'],
  volcano: ['The Obsidian Fortress', 'Crowns of black horns around burning embers, with lava running down the keep.'],
  void: ['The Crystal Citadel', 'Great glowing crystals stand where roofs should be, with shards adrift around the keep.'],
  cave: ['The Deep Hold', 'Squat iron-capped towers banded in gold, each lit by a forge-fire gem.'],
  coast: ['The Harbour Fort', 'Whitewashed walls with a lighthouse lantern glowing under every red cap.'],
};

const MEDAL: Record<Medal, string> = { gold: 'Gold', silver: 'Silver', bronze: 'Bronze' };
/** A medal is always named as well as coloured. */
const medalTag = (m: Medal, label = MEDAL[m]) => `<span class="medal m-${m}">${I.medal}${label}</span>`;

export class UI {
  private last: Record<string, unknown> = {};
  private floaters: HTMLElement[] = [];
  private floatBudget = 0;
  private slowT = 0;
  private screen: 'menu' | 'levels' | 'game' | 'about' = 'menu';
  private modal: string | null = null;
  private tmp = new THREE.Vector3();
  private scr = { x: 0, y: 0 };
  private bannerT = 0;
  private savedVol = { sfx: 0.8, music: 0.55 };

  constructor(private game: Game, private root: HTMLElement, private icons: Icons) {
    root.innerHTML = this.template();
    this.bind();
    game.hooks = {
      damageText: (x, y, z, n, t, eff) => this.damageText(x, y, z, n, t, eff),
      goldText: (x, y, z, n) => this.float(x, y, z, `+${n}`, 'gold', '#ffd76a'),
      toast: (m, k) => this.toast(m, k),
      banner: (t, s, k) => this.banner(t, s, k),
      selectionChanged: () => this.renderSelection(),
      phaseChanged: () => this.onPhase(),
      castleHit: () => this.castleHit(),
      hint: (w) => this.hint(w),
    };
    this.renderLevels();
    this.onPhase();
  }

  /** Draws the portraits the match screens need. Called in idle time after the menu is up. */
  warmIcons() {
    for (const img of this.root.querySelectorAll<HTMLImageElement>('img[data-ic]')) {
      img.src = this.icons.towers[img.dataset.ic as TowerId];
      img.removeAttribute('data-ic');
    }
    void this.icons.enemies;
  }

  // -------------------------------------------------------------- template
  private template(): string {
    const towerBtns = TOWER_ORDER.map((id) => {
      const d = TOWERS[id];
      return `<button class="tw" data-tower="${id}" style="--tc:${d.color}">
        <span class="key">${d.hotkey}</span><img data-ic="${id}" alt="" draggable="false"/>
        <span class="nm">${d.name.replace(' Tower', '')}</span><span class="cost">${I.coin}<b>${d.levels[0].cost}</b></span></button>`;
    }).join('');
    const pips = Array.from({ length: TOTAL_WAVES }, (_, i) => `<i class="${WAVES[i].special ? 'sp' : ''}" title="Wave ${i + 1}: ${WAVES[i].name}"></i>`).join('');
    return `
<div id="vignette"></div>
<div id="floaters"></div>

<section id="menu" class="screen">
  <div class="menu-col">
    <div class="logo"><div class="crest">${I.crest}</div><h1>Aegis</h1><h2>of Eldermoor</h2><p>Ten realms, one citadel, and the dark at the gate</p></div>
    <nav>
      <button class="mbtn primary" data-act="play">${I.sword}<span>Play</span></button>
      <button class="mbtn" data-act="levels">${I.flag}<span>Select Realm</span></button>
      <button class="mbtn" data-act="about">${I.book}<span>About</span></button>
      <button class="mbtn" data-act="settings">${I.gear}<span>Settings</span></button>
      <button class="mbtn" data-act="credits">${I.scroll}<span>Credits</span></button>
    </nav>
  </div>
  <div class="menu-foot"><button class="round" data-act="mute-sfx" title="Sound effects" aria-label="Sound effects">${I.speaker}</button><button class="round" data-act="mute-music" title="Music" aria-label="Music">${I.note}</button></div>
</section>

<section id="levels" class="screen hidden">
  <div class="lv-head"><h3>The Lands of Eldermoor</h3><p id="lv-count"></p></div>
  <div id="worldmap"></div>
  <div id="lv-info"></div>
  <button class="mbtn small" data-act="back-menu">${I.back}<span>Back</span></button>
</section>

<section id="about" class="screen hidden">
  <div class="ab-head"><h3>About the Realm</h3><p>Every foe, every tower and every land of Eldermoor</p>
    <div class="ab-tabs"><button data-act="about-tab" data-tab="enemies">Enemies</button><button data-act="about-tab" data-tab="towers">Towers</button><button data-act="about-tab" data-tab="realms">Realms</button></div></div>
  <div id="ab-body"></div>
  <button class="mbtn small" data-act="back-menu">${I.back}<span>Back</span></button>
</section>

<section id="hud" class="hidden">
  <div id="topbar" class="panel">
    <div class="stat" title="Wave">${I.flag}<span class="lbl">Wave</span><b id="s-wave">0</b><i id="s-total">/ ${TOTAL_WAVES}</i></div>
    <div class="stat gold" id="s-goldbox" title="Gold">${I.coin}<b id="s-gold">0</b></div>
    <div class="stat clock hidden" id="s-clockbox" title="Battle time, and the medal still in reach. Pausing stops the clock; 2× speed does not change it.">${I.clock}<b id="s-clock">0:00</b><i id="s-medal"></i></div>
    <div class="stat hp" title="Citadel health">${I.heart}<div class="hpbar"><div id="s-hpfill"></div></div><b id="s-hp">20</b></div>
    <div class="stat" title="Enemies remaining">${I.skull}<b id="s-foes">0</b></div>
  </div>
  <div id="ctrl" class="panel">
    <button id="b-speed" class="ib" title="Game speed (F)"><span id="speed-lbl">1×</span></button>
    <button id="b-pause" class="ib" title="Pause (P)">${I.pause}</button>
    <button id="b-menu" class="ib" title="Menu (Esc)">${I.gear}</button>
  </div>

  <div id="wavepanel" class="panel">
    <div class="wp-head"><span id="wp-kicker">Next Wave</span><h4 id="wp-name"></h4></div>
    <div id="wp-list"></div>
    <div id="wp-progress" class="hidden"><div id="wp-bar"></div></div>
    <button id="b-wave" class="gbtn">${I.horn}<span id="b-wave-lbl">Call the Wave</span><kbd>Space</kbd></button>
    <div id="pips">${pips}</div>
  </div>

  <div id="bossbar" class="hidden"><div class="bb-name">${I.skull}<span id="bb-name">Dread Warlord</span></div><div class="bb-track"><div id="bb-fill"></div></div></div>
  <div id="banner"><h3 id="bn-title"></h3><p id="bn-sub"></p></div>
  <div id="toasts"></div>

  <div id="buildbar" class="panel">${towerBtns}</div>
  <div id="tip" class="panel hidden"></div>
  <div id="selpanel" class="panel hidden"></div>
  <div id="placing-hint" class="hidden">Click a glowing foundation to build · <kbd>Shift</kbd> build several · <kbd>Esc</kbd> cancel</div>
  <button id="skip" class="hidden">Click to skip</button>
</section>

<div id="modal" class="hidden"><div id="modal-card" class="panel"></div></div>
<div id="fade"></div>`;
  }

  // ------------------------------------------------------------------ bind
  private sfx(n: 'click' | 'hover' = 'click') {
    this.game.audio.unlock();
    this.game.audio.play(n);
  }

  private bind() {
    const g = this.game;
    this.root.addEventListener('pointerdown', () => g.audio.unlock(), { capture: true });
    this.root.addEventListener('mouseover', (e) => {
      const b = (e.target as HTMLElement).closest('button');
      if (b && !b.contains(e.relatedTarget as Node)) g.audio.play('hover');
    });
    this.root.addEventListener('click', (e) => {
      const el = (e.target as HTMLElement).closest('[data-act]') as HTMLElement | null;
      // a mouse click drops focus so Space keeps meaning "call the wave"; a keyboard activation keeps it
      this.keyClick = e.detail === 0;
      if (!this.keyClick) (document.activeElement as HTMLElement | null)?.blur?.();
      if (!el) return;
      this.sfx();
      this.action(el.dataset.act!, el);
    });

    // build bar
    const bar = $('#buildbar');
    bar.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest('.tw') as HTMLElement | null;
      if (!b) return;
      this.sfx();
      const id = b.dataset.tower as TowerId;
      g.setPlacing(g.placing === id ? null : id);
    });
    bar.addEventListener('mouseover', (e) => {
      const b = (e.target as HTMLElement).closest('.tw') as HTMLElement | null;
      if (b) this.showTip(b.dataset.tower as TowerId, b);
    });
    bar.addEventListener('mouseleave', () => $('#tip').classList.add('hidden'));

    $('#b-wave').addEventListener('click', () => g.startWave());
    $('#b-speed').addEventListener('click', () => {
      this.sfx();
      g.setSpeed(g.speed === 1 ? 2 : 1);
    });
    $('#b-pause').addEventListener('click', () => {
      this.sfx();
      g.togglePause();
    });
    $('#b-menu').addEventListener('click', () => {
      this.sfx();
      this.openPause();
    });
    $('#skip').addEventListener('click', () => g.cam.skipCinematic());

    window.addEventListener('keydown', (e) => this.key(e));
  }

  private key(e: KeyboardEvent) {
    const g = this.game;
    if (e.repeat || (e.target as HTMLElement)?.tagName === 'INPUT') return;
    // keyboard users: Enter or Space on a focused map territory picks it, as a click would
    const act = document.activeElement;
    if ((e.code === 'Enter' || e.code === 'Space') && act instanceof SVGElement && act.dataset.act) {
      e.preventDefault();
      act.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      return;
    }
    if (e.code === 'Escape') {
      if (this.modal) return this.closeModal();
      if (this.screen === 'levels' || this.screen === 'about') return this.show('menu');
      if (this.screen !== 'game') return;
      if (g.placing) return g.setPlacing(null);
      if (g.selectedTower || g.selectedEnemy) return g.selectTower(null);
      return this.openPause();
    }
    if (this.screen !== 'game' || this.modal) return;
    if (g.phase === 'intro') {
      if (e.code === 'Space' || e.code === 'Enter') g.cam.skipCinematic();
      return;
    }
    if (e.code.startsWith('Digit')) {
      const i = +e.code.slice(5) - 1;
      if (i >= 0 && i < TOWER_ORDER.length) g.setPlacing(g.placing === TOWER_ORDER[i] ? null : TOWER_ORDER[i]);
      return;
    }
    switch (e.code) {
      case 'Space': e.preventDefault(); if (g.paused) g.togglePause(false); else g.startWave(); break;
      case 'KeyP': g.togglePause(); break;
      case 'KeyF': g.setSpeed(g.speed === 1 ? 2 : 1); break;
      case 'KeyU': g.upgradeSelected(); break;
      case 'KeyX': case 'Delete': g.sellSelected(); break;
      case 'KeyT': g.cyclePriority(); break;
      case 'KeyC': g.focusSelection(); break;
      case 'KeyH': g.cam.setView(g.homeView()); break;
    }
  }

  private action(act: string, el: HTMLElement) {
    const g = this.game, s = g.settings;
    switch (act) {
      case 'play': {
        // continue with the first realm not yet completed
        let i = LEVELS.findIndex((l) => !g.progress[l.id]);
        if (i < 0) i = 0;
        this.launch(i);
        break;
      }
      case 'levels': this.mapSel = -1; this.renderLevels(); this.show('levels'); break;
      case 'back-menu': this.show('menu'); break;
      case 'about': this.renderAbout('enemies'); this.show('about'); break;
      case 'about-tab': this.renderAbout(el.dataset.tab as 'enemies' | 'towers' | 'realms'); break;
      case 'level': try { localStorage.setItem('aegis.last', LEVELS[+el.dataset.i!].id); } catch { /* storage unavailable */ } this.launch(+el.dataset.i!, el.dataset.x === '1', el.dataset.t === '1'); break;
      case 'map-pick': {
        // the map is redrawn on a pick, so put keyboard focus back on the same territory
        const hadFocus = this.keyClick;
        this.mapSel = +el.dataset.i!;
        this.renderLevels();
        if (hadFocus) document.querySelector<SVGElement>(`#worldmap .terr[data-i="${this.mapSel}"]`)?.focus();
        break;
      }
      case 'settings': this.openSettings(); break;
      case 'credits': this.openCredits(); break;
      case 'help': this.openHelp(); break;
      case 'close': this.closeModal(); break;
      case 'resume': this.closeModal(); break;
      case 'restart': this.closeModal(true); this.launch(g.levelIndex, g.cross, g.trial); break;
      case 'cross': this.closeModal(true); this.launch(g.levelIndex, true); break;
      case 'next': this.closeModal(true); this.launch((g.levelIndex + 1) % LEVELS.length); break;
      case 'quit': this.closeModal(true); this.toMenu(); break;
      case 'to-map': this.closeModal(true); this.toMenu(true); break;
      case 'mute-sfx':
        if (s.sfx > 0) { this.savedVol.sfx = s.sfx; s.sfx = 0; } else s.sfx = this.savedVol.sfx || 0.8;
        g.applySettings(); this.syncMute(); break;
      case 'mute-music':
        if (s.music > 0) { this.savedVol.music = s.music; s.music = 0; } else s.music = this.savedVol.music || 0.55;
        g.applySettings(); this.syncMute(); break;
      case 'prio': g.setPriority(el.dataset.p as never); break;
      case 'upgrade': g.upgradeSelected(); break;
      case 'sell': g.sellSelected(); break;
      case 'focus': g.focusSelection(); break;
      case 'shadows': s.shadows = el.dataset.v as never; g.applySettings(); this.openSettings(); break;
      case 'toggle': {
        const k = el.dataset.k as 'bloom' | 'cinematic' | 'dmgNumbers' | 'adaptive' | 'fps';
        s[k] = k === 'adaptive' ? s.adaptive === false : !s[k];
        g.applySettings();
        this.openSettings();
        break;
      }
    }
  }

  private syncMute() {
    const s = this.game.settings;
    $('[data-act="mute-sfx"]').classList.toggle('off', s.sfx === 0);
    $('[data-act="mute-music"]').classList.toggle('off', s.music === 0);
    $('[data-act="mute-sfx"]').setAttribute('aria-pressed', String(s.sfx > 0));
    $('[data-act="mute-music"]').setAttribute('aria-pressed', String(s.music > 0));
  }

  // ----------------------------------------------------------- transitions
  private show(screen: 'menu' | 'levels' | 'game' | 'about') {
    this.screen = screen;
    $('#about').classList.toggle('hidden', screen !== 'about');
    $('#menu').classList.toggle('hidden', screen !== 'menu');
    $('#levels').classList.toggle('hidden', screen !== 'levels');
    $('#hud').classList.toggle('hidden', screen !== 'game');
  }

  private fade(mid: () => void) {
    const f = $('#fade');
    f.classList.add('on');
    window.setTimeout(() => {
      mid();
      // let the heavy level build finish before revealing
      requestAnimationFrame(() => requestAnimationFrame(() => f.classList.remove('on')));
    }, 520);
  }

  /** Fades to the match screen and starts a realm. */
  launch(index: number, cross = false, trial = false) {
    this.game.audio.unlock();
    this.fade(() => {
      this.clearFloaters();
      this.show('game');
      this.game.startLevel(index, cross, trial);
    });
  }
  /** Leave the match. The screen is chosen inside the fade, or the fade's own switch would undo it. */
  private toMenu(toMap = false) {
    this.fade(() => {
      this.clearFloaters();
      this.game.startAttract(this.game.levelIndex);
      if (toMap) { this.mapSel = -1; this.renderLevels(); }
      this.show(toMap ? 'levels' : 'menu');
    });
  }

  // ---------------------------------------------------------------- levels
  private mapSel = -1;

  /** World map: every realm is a territory of one continent; winning a realm reclaims it. */
  private keyClick = false;
  private citadelPics: Record<string, string> | null = null;

  private renderLevels() {
    const g = this.game;
    const hex = (n: number) => '#' + n.toString(16).padStart(6, '0');
    const dim = (n: number) => {
      // unclaimed land: the realm's own colour, washed out towards pale parchment
      const r = (n >> 16) & 255, gr = (n >> 8) & 255, b = n & 255, l = (r + gr + b) / 3;
      const c = (v: number, t: number) => Math.round(t + (v * 0.6 + l * 0.4 - t) * 0.42);
      return `rgb(${c(r, 216)},${c(gr, 210)},${c(b, 196)})`;
    };
    const next = LEVELS.findIndex((l) => !g.progress[l.id]);
    if (this.mapSel < 0) {
      // open on the next territory to reclaim; once all are won, on the one played last
      let last = -1;
      try { last = LEVELS.findIndex((l) => l.id === localStorage.getItem('aegis.last')); } catch { /* storage unavailable */ }
      this.mapSel = next >= 0 ? next : Math.max(0, last);
    }
    const sel = this.mapSel;
    const won = LEVELS.filter((l) => g.progress[l.id]).length;
    $('#lv-count').textContent = won === LEVELS.length
      ? 'Every territory is reclaimed. The land is whole again.'
      : `${won} of ${LEVELS.length} territories reclaimed. Win a realm to take back its land.`;

    // Territory capitals, in campaign order, on a 1000 x 560 chart.
    const SEEDS: [number, number][] = [[190, 395], [318, 215], [505, 118], [505, 352], [688, 238], [815, 150], [800, 392], [650, 455], [345, 455]];
    // the continent is drawn narrower than it was laid out, so every cape stays inside the frame
    for (const q of SEEDS) q[0] = 486 + (q[0] - 508) * 0.88;
    // The astral void is not part of the continent: a lone isle adrift off the south-east coast.
    const ISLE: [number, number] = [900, 474];
    // Coastline: a wobbly ellipse.
    let cells: [number, number][][] = [];
    const coast: [number, number][] = [];
    // Lobed outline (capes and bays); every point is later pushed through warp() for a hand-drawn edge.
    for (let k = 0; k < 220; k++) {
      const a = (k / 220) * Math.PI * 2;
      const w = 1 + 0.1 * Math.sin(a * 2 + 0.5) + 0.09 * Math.sin(a * 3 + 1.4) + 0.07 * Math.sin(a * 5 + 2.2) + 0.05 * Math.sin(a * 8 + 0.3) + 0.03 * Math.sin(a * 14 + 1) + 0.018 * Math.sin(a * 27);
      coast.push([486 + Math.cos(a) * 378 * w, 276 + Math.sin(a) * 215 * w]);
    }
    // One smooth displacement field for the whole chart, so shared borders stay shared.
    const warp = (q: [number, number]): [number, number] => [
      q[0] + 11 * Math.sin(q[1] * 0.043 + 1.3) + 5 * Math.sin(q[1] * 0.11 + q[0] * 0.03) + 2.2 * Math.sin(q[1] * 0.31 + 2),
      q[1] + 10 * Math.sin(q[0] * 0.037 + 0.4) + 5 * Math.sin(q[0] * 0.1 - q[1] * 0.04) + 2.2 * Math.sin(q[0] * 0.29),
    ];
    const rough = (poly: [number, number][]) => {
      const out: [number, number][] = [];
      for (let k = 0; k < poly.length; k++) {
        const a = poly[k], b = poly[(k + 1) % poly.length], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 7));
        for (let t = 0; t < n; t++) out.push(warp([a[0] + ((b[0] - a[0]) * t) / n, a[1] + ((b[1] - a[1]) * t) / n]));
      }
      return out;
    };
    // Each territory is the part of the land closest to its capital (clip the coast by bisector half-planes).
    cells = SEEDS.map((sd, i) => {
      let poly = coast;
      SEEDS.forEach((o, j) => {
        if (j === i || poly.length < 3) return;
        const nx = o[0] - sd[0], nz = o[1] - sd[1], mx = (o[0] + sd[0]) / 2, mz = (o[1] + sd[1]) / 2;
        const side = (q: [number, number]) => (q[0] - mx) * nx + (q[1] - mz) * nz;
        const out: [number, number][] = [];
        for (let k = 0; k < poly.length; k++) {
          const a = poly[k], b = poly[(k + 1) % poly.length], da = side(a), db = side(b);
          if (da <= 0) out.push(a);
          if ((da < 0 && db > 0) || (da > 0 && db < 0)) { const t = da / (da - db); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
        }
        poly = out;
      });
      return rough(poly);
    });
    const shore = rough(coast);
    const isle: [number, number][] = [];
    for (let k = 0; k < 28; k++) { const a = (k / 28) * Math.PI * 2, w = 1 + 0.12 * Math.sin(a * 3 + 1) + 0.08 * Math.sin(a * 5); isle.push([ISLE[0] + Math.cos(a) * 54 * w, ISLE[1] + Math.sin(a) * 46 * w]); }
    // a few uninhabited islets for a less tidy coast
    const islets = ([[92, 250, 20], [140, 500, 15], [330, 500, 12], [640, 520, 17], [690, 40, 13], [955, 250, 14], [250, 60, 16]] as const).map(([ix, iy, ir]) => {
      const o: [number, number][] = [];
      for (let k = 0; k < 14; k++) { const a = (k / 14) * Math.PI * 2, w = 1 + 0.25 * Math.sin(a * 2 + ix) + 0.15 * Math.sin(a * 3 + iy); o.push([ix + Math.cos(a) * ir * w * 1.3, iy + Math.sin(a) * ir * w * 0.8]); }
      return `<polygon class="islet" points="${o.map((q) => q[0].toFixed(1) + ',' + q[1].toFixed(1)).join(' ')}"/>`;
    }).join('');
    if (LEVELS.length > SEEDS.length) { cells.push(isle); SEEDS.push(ISLE); }
    const pts = (p: [number, number][]) => p.map((q) => q[0].toFixed(1) + ',' + q[1].toFixed(1)).join(' ');
    // Scenery glyphs in each realm's own art style, two kinds per biome, scattered over its territory.
    const glyph = (l: (typeof LEVELS)[number], kind: number): string => {
      const p = l.palette, c = hex;
      switch (l.biome) {
        case 'desert': return kind
          ? `<path d="M0 8 Q2 -2 -1 -10" fill="none" stroke="${c(p.trunk)}" stroke-width="2.4"/><path d="M-1 -10 q-9 -3 -12 4 M-1 -10 q9 -4 12 3 M-1 -10 q-6 -9 -11 -6 M-1 -10 q6 -9 11 -6" fill="none" stroke="${c(p.pine)}" stroke-width="2.6" stroke-linecap="round"/>`
          : `<path d="M-22 7 Q-9 -11 3 2 Q12 -8 23 7Z" fill="${c(p.grassB)}"/><path d="M-22 7 Q-9 -11 3 2" fill="none" stroke="${c(p.rock)}" stroke-width="1.8"/>`;
        case 'jungle': return kind
          ? `<path d="M0 9 Q2 0 0 -8" fill="none" stroke="${c(p.trunk)}" stroke-width="2.4"/><path d="M0 -8 q-9 -2 -11 5 M0 -8 q9 -3 11 4 M0 -8 q-5 -8 -10 -5 M0 -8 q5 -8 10 -5" fill="none" stroke="${c(p.leafB)}" stroke-width="2.6" stroke-linecap="round"/>`
          : `<rect x="-1.6" y="1" width="3.2" height="9" fill="${c(p.trunk)}"/><circle cx="-5" cy="-1" r="8" fill="${c(p.pine)}"/><circle cx="5" cy="0" r="7" fill="${c(p.leafA)}"/><circle cx="0" cy="-7" r="7.5" fill="${c(p.leafB)}"/>`;
        case 'mountain': return kind
          ? `<rect x="-1.2" y="5" width="2.4" height="5" fill="${c(p.trunk)}"/><path d="M-7 6 L0 -5 L7 6Z M-5.500 0 L0 -10 L5.500 0Z" fill="${c(p.pine)}"/>`
          : `<path d="M-24 13 L-2 -22 L24 13Z" fill="${c(p.rock)}"/><path d="M-2 -22 L24 13 L6 13 L1 -4Z" fill="#000" opacity=".22"/><path d="M-9.500 -10 L-2 -22 L6.500 -9.500 L2 -6 L-2 -11 L-6 -6.500Z" fill="#fff"/>`;
        case 'canyon': return kind
          ? `<path d="M0 9 V-9 M0 1 h-6 v-6 M0 -2 h6 v-5" fill="none" stroke="${c(p.pine)}" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>`
          : `<path d="M-20 10 L-15 -9 L14 -9 L20 10Z" fill="${c(p.rock)}"/><path d="M-15 -9 L14 -9 L15.500 -4 L-16.500 -4Z" fill="${c(p.sand)}"/><path d="M-18 3 H18" stroke="#000" stroke-opacity=".2" stroke-width="2"/>`;
        case 'graveyard': return kind
          ? `<path d="M0 10 V-6 M0 -1 l-7 -7 M0 -4 l6 -7 M-4 -5 l-4 0 M3.500 -8 l4 -1" fill="none" stroke="${c(p.trunk)}" stroke-width="2.2" stroke-linecap="round"/>`
          : `<path d="M-6.500 10 L-6.500 -4 Q0 -13 6.500 -4 L6.500 10Z" fill="${c(p.rock)}"/><path d="M0 -5 V4 M-3.500 -1.500 H3.500" stroke="#fff" stroke-opacity=".75" stroke-width="1.7"/><ellipse cx="0" cy="10.500" rx="10" ry="2.200" fill="#000" opacity=".2"/>`;
        case 'sky': return kind
          ? `<rect x="-1.4" y="2" width="2.800" height="8" fill="${c(p.trunk)}"/><circle cx="-4.500" cy="-1" r="7" fill="${c(p.leafA)}"/><circle cx="4.500" cy="-2" r="7" fill="${c(p.leafB)}"/>`
          : `<circle cx="-10" cy="3" r="8" fill="#fff"/><circle cx="1" cy="-3" r="11" fill="#fff"/><circle cx="12" cy="3" r="8" fill="#fff"/><rect x="-10" y="3" width="22" height="8" rx="4" fill="#fff"/>`;
        case 'volcano': return kind
          ? `<path d="M-9 7 L-5 -4 L3 -6 L9 7Z" fill="${c(p.rock)}"/><circle cx="2" cy="1" r="1.800" fill="#ff8a2a"/>`
          : `<path d="M-24 13 L-7 -15 L7 -15 L24 13Z" fill="${c(p.rock)}"/><path d="M-7 -15 L7 -15 L4 -9 L7 0 L2 6 L3 13 L-2 13 L-1 4 L-5 -3 L-3 -9Z" fill="#ff6a1a"/><path d="M-5 -19 q5 -7 2 -12 M3 -19 q5 -6 1 -11" fill="none" stroke="#fff" stroke-opacity=".5" stroke-width="2" stroke-linecap="round"/>`;
        case 'cave': return kind
          ? `<rect x="-1.3" y="0" width="2.6" height="9" fill="#d8d2c0"/><ellipse cx="0" cy="-1" rx="9" ry="5" fill="${c(p.leafA)}"/><circle cx="-3" cy="-2" r="1.3" fill="#fff" opacity=".7"/>`
          : `<path d="M-22 12 L-15 -8 L-3 -16 L12 -10 L22 12Z" fill="${c(p.rock)}"/><path d="M-8 12 V0 Q0 -10 8 0 V12Z" fill="#0a0c14"/><path d="M-2 12 L0 3 L3 12Z" fill="${c(p.leafA)}"/>`;
        case 'coast': return kind
          ? `<path d="M0 8 Q2 -2 -1 -10" fill="none" stroke="${c(p.trunk)}" stroke-width="2.4"/><path d="M-1 -10 q-9 -3 -12 4 M-1 -10 q9 -4 12 3 M-1 -10 q-6 -9 -11 -6 M-1 -10 q6 -9 11 -6" fill="none" stroke="${c(p.pine)}" stroke-width="2.6" stroke-linecap="round"/>`
          : `<path d="M-13 3 H13 L9 10 H-9Z" fill="#6a4426"/><path d="M0 3 V-16" stroke="#4a2e18" stroke-width="1.8"/><path d="M1.500 -15 L11 -1 H1.500Z" fill="#fff"/><path d="M-1.500 -12 L-9 -1 H-1.500Z" fill="#f0e6d0"/><path d="M0 -16 h6 l-2 2 l2 2 h-6Z" fill="#1c1c22"/>`;
        default: return kind
          ? `<path d="M-5 9 L-7 -3 L-2 -13 L3 -4 L2 9Z" fill="${c(p.leafB)}"/><path d="M2 9 L3 -1 L8 -7 L10 2 L8 9Z" fill="${c(p.leafA)}"/>`
          : `<path d="M0 -11 L3 -3 L11 0 L3 3 L0 11 L-3 3 L-11 0 L-3 -3Z" fill="#fff"/><circle r="3" fill="${c(p.leafA)}"/>`;
      }
    };
    const inside = (poly: [number, number][], x: number, y: number) => {
      let c = false;
      for (let a = 0, b = poly.length - 1; a < poly.length; b = a++) {
        const [xa, ya] = poly[a], [xb, yb] = poly[b];
        if ((ya > y) !== (yb > y) && x < ((xb - xa) * (y - ya)) / (yb - ya) + xa) c = !c;
      }
      return c;
    };
    const scenery = (l: (typeof LEVELS)[number], i: number) => {
      const poly = cells[i], [sx, sy] = SEEDS[i];
      let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
      for (const q of poly) { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]); }
      let sd = 99 + i * 131; const rnd = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
      const put: [number, number, number][] = [];
      for (let t = 0; t < 260 && put.length < 15; t++) {
        const x = x0 + rnd() * (x1 - x0), y = y0 + rnd() * (y1 - y0), small = x1 - x0 < 160, kind = rnd() < (l.biome === 'mountain' ? 0.8 : 0.45) ? 0 : 1, m = (kind ? 13 : 24) * (small ? 0.45 : 1);
        // keep clear of borders, of the capital's label and of each other
        if (!inside(poly, x, y) || !inside(poly, x - m, y) || !inside(poly, x + m, y) || !inside(poly, x, y - m) || !inside(poly, x, y + m * 0.7)) continue;
        if (Math.abs(x - sx) < (small ? 30 : 78) && y - sy > (small ? -20 : -48) && y - sy < 60) continue;
        if (put.some((q) => Math.hypot(q[0] - x, (q[1] - y) * 1.3) < (small ? 20 : kind || q[2] ? 30 : 46))) continue;
        put.push([x, y, kind]);
      }
      put.sort((a, b) => a[1] - b[1]);
      return put.map(([x, y, k]) => `<g transform="translate(${x.toFixed(0)} ${y.toFixed(0)})">${glyph(l, k)}</g>`).join('');
    };
    const land: string[] = [], mist: string[] = [], top: string[] = [];
    LEVELS.forEach((l, i) => {
      const p = l.palette, own = !!g.progress[l.id], known = own || i === next, [x, y] = SEEDS[i];
      const fill = own ? hex(p.grassA) : dim(p.grassA);
      const stars = g.progress[l.id] ?? 0, cls = `${own ? 'own' : ''} ${i === sel ? 'sel' : ''}`;
      land.push(`<g class="terr ${cls}" data-act="map-pick" data-i="${i}" role="button" tabindex="0" aria-label="${l.name}, ${l.difficulty}${own ? ', reclaimed' : ''}">
        <polygon class="land" points="${pts(cells[i])}" fill="${fill}"/><polygon class="relief" points="${pts(cells[i])}"/><g class="art">${scenery(l, i)}</g></g>`);
      // unclaimed land lies under drifting mist
      if (!own) mist.push(`<clipPath id="wm-c${i}"><polygon points="${pts(cells[i])}"/></clipPath>
        <g clip-path="url(#wm-c${i})" class="mist ${known ? 'thin' : ''}"><polygon points="${pts(cells[i])}" fill="url(#wm-fog)"/>
        <ellipse class="drift d1" cx="${x - 40}" cy="${y - 30}" rx="120" ry="46" fill="url(#wm-puff)"/>
        <ellipse class="drift d2" cx="${x + 50}" cy="${y + 34}" rx="140" ry="52" fill="url(#wm-puff)"/></g>`);
      top.push(`<g class="terr-top ${cls} ${known ? '' : 'hidden-land'}" data-act="map-pick" data-i="${i}">
        ${i === next ? `<circle class="pulse" cx="${x}" cy="${y}" r="17"/><circle class="pulse p2" cx="${x}" cy="${y}" r="17"/>` : ''}
        <circle class="halo" cx="${x}" cy="${y}" r="22" fill="url(#wm-halo)"/>
        <path class="node" d="M${x} ${y - 13} L${x + 12} ${y} L${x} ${y + 13} L${x - 12} ${y}Z"/>
        ${own ? `<path class="flag" d="M${x} ${y} V${y - 36} h21 l-6 7 l6 7 h-21"/>` : `<text class="num" x="${x}" y="${y + 4.5}">${known ? i + 1 : '?'}</text>`}
        <text class="tname" x="${x}" y="${y + 34}">${known ? l.name : 'Uncharted'}</text>${l.cross && own ? `<text class="tcross" x="${x}" y="${y + 66}">+ Crossroads</text>` : ''}
        <text class="tstars" x="${x}" y="${y + 50}">${own ? '★'.repeat(stars) + '☆'.repeat(3 - stars) : known ? l.difficulty : '· · ·'}</text></g>`);
    });
    // the road runs through the continent in campaign order; the isle is reached by sea from the volcano
    const route = SEEDS.map((q, i) => (i > 8 ? `M${SEEDS[6][0]} ${SEEDS[6][1]} L` : i ? 'L' : 'M') + q[0] + ' ' + q[1]).join(' ');
    // deterministic scatter for stars and wave marks in the sea
    let sd = 7; const rnd = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
    let sea = '';
    for (let k = 0; k < 46; k++) {
      const x = rnd() * 1000, y = rnd() * 560, dx = (x - 508) / 470, dy = (y - 272) / 250;
      if (dx * dx + dy * dy < 1.15) continue;
      sea += k % 3 ? `<circle class="spark" style="animation-delay:${(rnd() * 4).toFixed(1)}s" cx="${x.toFixed(0)}" cy="${y.toFixed(0)}" r="${(0.8 + rnd() * 1.3).toFixed(1)}"/>`
        : `<path class="wave" d="M${x.toFixed(0)} ${y.toFixed(0)} q6 -5 12 0 t12 0"/>`;
    }
    const cx = 76, cy = 82;
    const compass = `<g class="compass" transform="translate(${cx} ${cy})"><circle r="40"/><circle r="31" class="thin"/>
      <g class="rose"><path d="M0 -38 L7 0 L0 38 L-7 0Z"/><path d="M-38 0 L0 -7 L38 0 L0 7Z"/><path class="minor" d="M-20 -20 L4 -4 L20 20 L-4 4Z"/><path class="minor" d="M20 -20 L4 4 L-20 20 L-4 -4Z"/></g>
      <text y="-45">N</text></g>`;
    $('#worldmap').innerHTML = `<svg viewBox="0 0 1000 560" preserveAspectRatio="xMidYMid meet">
      <defs>
        <radialGradient id="wm-sea" cx="50%" cy="48%" r="70%"><stop offset="0" stop-color="#bfe6f2"/><stop offset="0.6" stop-color="#8fcbe6"/><stop offset="1" stop-color="#5fa4d4"/></radialGradient>
        <radialGradient id="wm-puff"><stop offset="0" stop-color="#fff" stop-opacity="0.75"/><stop offset="0.6" stop-color="#fff" stop-opacity="0.25"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
        <radialGradient id="wm-halo"><stop offset="0" stop-color="#ffe7a6" stop-opacity="0.55"/><stop offset="1" stop-color="#ffe7a6" stop-opacity="0"/></radialGradient>
        <linearGradient id="wm-fog" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="0.22"/><stop offset="1" stop-color="#e8e4f4" stop-opacity="0.36"/></linearGradient>
        <linearGradient id="wm-relief" x1="0" y1="0" x2="0.4" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="0.16"/><stop offset="0.5" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="0.28"/></linearGradient>
      </defs>
      <rect class="sea" x="4" y="4" width="992" height="552" rx="18" fill="url(#wm-sea)"/>
      <rect class="frame" x="12" y="12" width="976" height="536" rx="12"/>
      ${sea}${compass}
      ${islets}<polygon points="${pts(shore)}" class="shore s3"/><polygon points="${pts(shore)}" class="shore s2"/><polygon points="${pts(shore)}" class="shore"/><polygon points="${pts(isle)}" class="shore s2"/><polygon points="${pts(isle)}" class="shore"/>
      ${land.join('')}${mist.join('')}
      <path class="route-glow" d="${route}"/><path class="route" d="${route}"/>
      ${top.join('')}
    </svg>`;
    // A realm with a crossroads offers both roads here as two plain buttons, each with its own stars.
    // Crossroads opens once the classic road is won.
    const l = LEVELS[sel], own = !!g.progress[l.id], st = g.progress[l.id] ?? 0;
    const starRow = (n: number) => `<div class="stars">${[1, 2, 3].map((k) => `<span class="${k <= n ? 'on' : ''}">${I.star}</span>`).join('')}</div>`;
    const crossBtn = l.cross
      ? `<div class="li-road cross"><small>Crossroads · ${1 + l.cross.forks.length} roads</small>${starRow(g.progress[l.id + '+x'] ?? 0)}
          <button class="mbtn" data-act="level" data-i="${sel}" data-x="1" title="${l.cross.desc}" ${own ? '' : 'disabled'}>${I.flag}<span>${own ? 'Crossroads' : 'Win Classic first'}</span></button></div>`
      : '';
    const best = g.trials[l.id], [gold, silver] = TRIAL_TIMES[l.id];
    const trialBtn = `<div class="li-road trial"><small>Time Challenge</small>
          <div class="li-best">${best ? `${medalTag(medalFor(l.id, best))}<b>${clockText(best)}</b>` : `<span class="medal m-gold">${I.medal}${clockText(gold)}</span><span class="medal m-silver">${I.medal}${clockText(silver)}</span>`}</div>
          <button class="mbtn" data-act="level" data-i="${sel}" data-t="1" title="The first ${TRIAL_WAVES} waves on the classic road, against the clock. Call waves early for gold. Gold under ${clockText(gold)}, silver under ${clockText(silver)}." ${own ? '' : 'disabled'}>${I.clock}<span>${own ? (best ? 'Beat Your Time' : 'Race the Clock') : 'Win Classic first'}</span></button></div>`;
    $('#lv-info').innerHTML = `<div class="li-text"><small>${l.subtitle} · <span class="d-${l.difficulty.toLowerCase()}">${l.difficulty}</span>${own ? ' · Reclaimed' : ''}</small>
      <h4>${l.name}</h4><p>${l.desc}</p></div>
      <div class="li-side"><div class="li-road">${l.cross ? '<small>Classic road</small>' : ''}${starRow(st)}
      <button class="mbtn primary" data-act="level" data-i="${sel}" data-x="0">${I.sword}<span>${own ? 'Defend Again' : 'Reclaim'}</span></button></div>${crossBtn}${trialBtn}</div>`;
  }

  // ----------------------------------------------------------------- about
  private towerLevelPics: Record<TowerId, string[]> | null = null;

  private renderAbout(tab: 'enemies' | 'towers' | 'realms') {
    const g = this.game;
    document.querySelectorAll('#about .ab-tabs button').forEach((b) => b.classList.toggle('on', (b as HTMLElement).dataset.tab === tab));
    const hex = (n: number) => '#' + n.toString(16).padStart(6, '0');
    const DT: Record<string, string> = { physical: 'Physical', explosive: 'Explosive', frost: 'Frost', magic: 'Arcane', poison: 'Poison', lightning: 'Lightning' };
    const bar = (label: string, v: number, max: number, text: string, cls: string) =>
      `<div class="ab-stat"><span>${label}</span><i><b class="${cls}" style="width:${Math.max(4, Math.min(100, (v / max) * 100)).toFixed(0)}%"></b></i><em>${text}</em></div>`;
    let html = '';
    if (tab === 'enemies') {
      const maxLog = Math.log(Math.max(...ENEMY_ORDER.map((id) => ENEMIES[id].hp)));
      html = ENEMY_ORDER.map((id) => {
        const e = ENEMIES[id];
        const home = LEVELS.find((l) => l.finale?.boss === id);
        const tag = e.boss ? `<span class="tag boss">${home ? 'Guardian' : 'Boss'}</span>` : '';
        const res = Object.entries(e.resist)
          .map(([k, v]) => { const pct = Math.round(((v ?? 1) - 1) * 100); return `<span class="chip ${pct < 0 ? 'good' : 'bad'}">${DT[k]} ${pct > 0 ? '+' : '−'}${Math.abs(pct)}%</span>`; })
          .join('');
        return `<article class="ab-card ${e.boss ? 'boss' : ''}">
          <div class="ab-pic"><img src="${this.icons.enemies[id]}" alt="${e.name}"/>${e.flying ? '<span class="tag">Flying</span>' : ''}${tag}</div>
          <div class="ab-text">${e.boss ? `<small>${home ? 'Guardian of ' + home.name + ' · final wave' : 'Leads wave 10 in every realm'}</small>` : ''}<h4>${e.name}</h4><p>${e.desc}</p>
            ${bar('Health', Math.log(e.hp), maxLog, e.hp.toLocaleString(), 'hp')}
            ${bar('Speed', e.speed, 4.5, e.speed.toFixed(1), 'spd')}
            ${bar('Armor', e.armor, 0.7, Math.round(e.armor * 100) + '%', 'arm')}
            <div class="ab-mini"><span>${I.heart}<b>${e.damage}</b> citadel damage</span><span>${I.coin}<b>${e.gold}</b> bounty</span></div>
            <div class="chips">${e.traits.map((t) => `<span class="chip">${t}</span>`).join('')}</div>
            ${res ? `<div class="chips dmg"><em>Damage taken</em>${res}</div>` : ''}</div></article>`;
      }).join('');
    } else if (tab === 'towers') {
      // three portraits per tower, rendered the first time this tab opens
      if (!this.towerLevelPics) this.towerLevelPics = renderTowerLevels();
      const pics = this.towerLevelPics;
      html = TOWER_ORDER.map((id) => {
        const d = TOWERS[id];
        const rows = d.levels
          .map((l, i) => `<tr><td><i>${ROMAN[i]}</i></td><td>${I.coin}${l.cost}</td><td>${l.haste ? '+' + Math.round(l.haste * 100) + '%' : l.damage}</td><td>${l.range}</td><td>${this.rate(l)}</td><td class="note">${l.note}</td></tr>`)
          .join('');
        return `<article class="ab-card wide" style="--tc:${d.color}">
          <div class="ab-levels">${pics[id].map((u, i) => `<figure><img src="${u}" alt="${d.name} level ${ROMAN[i]}"/><figcaption>Level ${ROMAN[i]}</figcaption></figure>`).join('')}</div>
          <div class="ab-text"><h4>${d.name} <small>${d.role}</small></h4><p>${d.desc}</p>
            <div class="chips">${d.support ? `<span class="chip" style="color:${d.color}">Support</span><span class="chip">Does not attack</span>` : `<span class="chip" style="color:${d.color}">${DT[d.damageType]} damage</span>${d.hitsGround ? '<span class="chip">Hits ground</span>' : ''}${d.hitsAir ? '<span class="chip">Hits air</span>' : '<span class="chip bad">Cannot hit air</span>'}`}<span class="chip">Hotkey ${d.hotkey}</span></div>
            <table class="ab-table"><thead><tr><th></th><th>Cost</th><th>Damage</th><th>Range</th><th>Attacks</th><th>Upgrade</th></tr></thead><tbody>${rows}</tbody></table></div></article>`;
      }).join('');
    } else {
      if (!this.citadelPics) this.citadelPics = renderCitadels();
      const pics = this.citadelPics;
      html = LEVELS.map((l, i) => {
        const p = l.palette, own = g.progress[l.id] ?? 0, cit = CITADELS[l.biome];
        return `<article class="ab-card realm">
          <div class="ab-art" style="background:linear-gradient(180deg,${hex(p.skyTop)} 0%,${hex(p.skyHorizon)} 56%,${hex(p.grassB)} 56%,${hex(p.grassA)} 100%)">
            <svg viewBox="0 0 200 110" preserveAspectRatio="none"><path d="M0 62 L28 38 L52 58 L84 26 L118 60 L150 34 L176 56 L200 42 L200 62Z" fill="${hex(p.rock)}" opacity=".8"/>
            <path d="M-5 104 C40 70 70 108 110 84 S170 66 205 80" fill="none" stroke="${hex(p.road)}" stroke-width="7" stroke-linecap="round"/>
            <path d="M124 110 C116 92 136 84 128 62" fill="none" stroke="${hex(p.water)}" stroke-width="5" opacity=".9"/></svg>
            <span class="num">${i + 1}</span><span class="diff d-${l.difficulty.toLowerCase()}">${l.difficulty}</span></div>
          <div class="ab-text"><small>${l.subtitle}</small><h4>${l.name}</h4><p>${l.desc}</p>
            <div class="ab-mini"><span>${I.coin}<b>${l.startGold}</b> starting gold</span><span>${I.flag}<b>${TOTAL_WAVES}</b> waves</span><span>${I.heart}<b>${l.lives}</b> lives</span></div>
            <div class="ab-mini"><span>${I.skull}Guardian: <b>${ENEMIES[l.finale?.boss ?? 'boss'].name}</b></span></div>
            <div class="ab-cit"><img src="${pics[l.id]}" alt="${cit[0]}"/><div><small>Citadel</small><b>${cit[0]}</b><p>${cit[1]}</p></div></div>
            <div class="stars">${[1, 2, 3].map((n) => `<span class="${n <= own ? 'on' : ''}">${I.star}</span>`).join('')}<em>${own ? 'Reclaimed' : 'Not yet reclaimed'}</em></div></div></article>`;
      }).join('');
    }
    const body = $('#ab-body');
    body.className = 'ab-' + tab;
    body.innerHTML = html;
    body.scrollTop = 0;
  }

  // ------------------------------------------------------------------- hud
  private set(id: string, key: string, v: unknown, fn: (el: HTMLElement) => void) {
    if (this.last[key] === v) return;
    this.last[key] = v;
    fn($(id));
  }

  private onPhase() {
    const g = this.game;
    const inGame = !g.attract && g.phase !== 'menu';
    document.body.classList.toggle('intro', g.phase === 'intro');
    $('#skip').classList.toggle('hidden', g.phase !== 'intro');
    $('#b-pause').innerHTML = g.paused ? I.play : I.pause;
    $('#b-pause').classList.toggle('active', g.paused);
    $('#speed-lbl').textContent = g.speed + '×';
    $('#b-speed').classList.toggle('active', g.speed > 1);
    document.body.classList.toggle('paused', g.paused && !this.modal);
    if (inGame) this.renderWavePanel();
    if (g.phase === 'won' || g.phase === 'lost') window.setTimeout(() => this.openEnd(), g.phase === 'won' ? 2600 : 2800);
    this.syncMute();
  }

  private renderWavePanel() {
    const g = this.game;
    const prep = g.phase === 'prep' || g.phase === 'intro';
    // against the clock the panel looks ahead to the wave the player could call now
    const rush = g.trial && g.phase === 'wave' && !!g.nextWave;
    const def = prep || rush ? g.nextWave : g.currentWave;
    const btn = $<HTMLButtonElement>('#b-wave');
    if (!def) return;
    const n = prep || rush ? g.wave + 1 : g.wave;
    $('#wp-kicker').textContent = prep ? (def.special ? 'Next · Special Wave' : 'Next Wave') : 'In Progress';
    $('#wp-kicker').classList.toggle('special', !!def.special);
    $('#wp-name').textContent = `${n}. ${def.name}`;
    const counts = new Map<EnemyId, number>();
    for (const grp of def.groups) counts.set(grp.type, (counts.get(grp.type) ?? 0) + grp.count);
    $('#wp-list').innerHTML = [...counts]
      .map(([id, c]) => `<div class="foe" title="${ENEMIES[id].name}: ${ENEMIES[id].desc}"><img src="${this.icons.enemies[id]}" alt=""/><b>×${c}</b><span>${ENEMIES[id].name}</span></div>`)
      .join('');
    // crossroads: how many walkers take each road this wave
    const share = g.roadShare();
    let roadsEl = document.getElementById('wp-roads');
    if (!roadsEl) { roadsEl = document.createElement('div'); roadsEl.id = 'wp-roads'; $('#wp-list').after(roadsEl); }
    roadsEl.classList.toggle('hidden', !share);
    if (share) roadsEl.innerHTML = '<small>Roads this wave</small>' + share.map((s, i) => `<div class="road r${i} ${s.count ? '' : 'none'}"><i></i><span>${s.name}</span><b>${s.count || 'clear'}</b></div>`).join('');
    btn.disabled = g.phase !== 'prep' && !g.canRush;
    btn.classList.toggle('hidden', !prep && !rush);
    $('#wp-progress').classList.toggle('hidden', prep || rush);
    $('#s-clockbox').classList.toggle('hidden', !g.trial);
    this.last.rush = this.last.next = undefined;
    if (!g.counting) $('#b-wave-lbl').textContent = g.wave === 0 ? g.trial ? 'Start the Clock' : 'Begin the Siege' : def.special === 'final' ? 'The Final Wave' : 'Call the Wave';
    $('#s-total').textContent = `/ ${g.totalWaves}`;
    document.querySelectorAll('#pips i').forEach((el, i) => {
      el.classList.toggle('hidden', i >= g.totalWaves);
      el.classList.toggle('done', i < (prep ? g.wave : g.trial ? g.wave - g.wavesOut : g.wave - 1));
      el.classList.toggle('cur', i === n - 1);
    });
    this.waveTotal = def.groups.reduce((a, b) => a + b.count, 0);
  }
  private waveTotal = 1;

  /** Per-frame refresh: cheap polling with change detection, no layout thrash. */
  update(dt: number) {
    const g = this.game;
    this.floatBudget = 5;
    if (this.bannerT > 0 && (this.bannerT -= dt) <= 0) $('#banner').classList.remove('on');
    if (this.screen !== 'game') return;
    this.set('#s-gold', 'gold', g.gold, (el) => {
      el.textContent = String(g.gold);
      this.refreshAfford();
    });
    this.set('#s-wave', 'wave', g.wave, (el) => (el.textContent = String(Math.max(1, g.wave))));
    this.set('#s-hp', 'hp', g.lives, (el) => {
      el.textContent = String(g.lives);
      const f = g.lives / g.maxLives;
      const fill = $('#s-hpfill');
      fill.style.transform = `scaleX(${f})`;
      fill.className = f > 0.6 ? '' : f > 0.3 ? 'mid' : 'low';
    });
    this.set('#s-foes', 'foes', g.enemiesLeft, (el) => {
      el.textContent = String(g.enemiesLeft);
      if (g.phase === 'wave') $('#wp-bar').style.transform = `scaleX(${Math.max(0, 1 - g.enemiesLeft / Math.max(1, this.waveTotal))})`;
    });
    if (g.trial) {
      this.set('#s-clock', 'clock', Math.floor(g.clock), (el) => {
        el.textContent = clockText(g.clock);
        const m = medalInReach(g.level.id, g.clock);
        this.set('#s-medal', 'medal', m.medal + m.limit, (x) => (x.innerHTML = medalTag(m.medal, m.limit ? `${MEDAL[m.medal]} ${clockText(m.limit)}` : undefined)));
      });
      if (g.counting) {
        const open = g.phase === 'prep' || g.canRush, s = Math.ceil(g.nextIn);
        this.set('#b-wave-lbl', 'rush', open ? g.rushGold : -1, (el) => (el.textContent = open ? `Rush · +${g.rushGold} Gold` : `Road Full · ${g.wavesOut} of ${TRIAL_MAX_WAVES}`));
        this.set('#wp-kicker', 'next', s, (el) => {
          el.textContent = s ? `Next wave in ${clockText(s)}` : 'Next wave when there is room';
          el.classList.toggle('special', s <= 10);
        });
      }
    }
    this.set('#placing-hint', 'placing', g.placing, (el) => {
      el.classList.toggle('hidden', !g.placing);
      document.querySelectorAll('.tw').forEach((b) => b.classList.toggle('sel', (b as HTMLElement).dataset.tower === g.placing));
    });

    this.slowT -= dt;
    if (this.slowT <= 0) {
      this.slowT = 0.12;
      this.refreshLive();
    }
  }

  private refreshAfford() {
    const g = this.game;
    document.querySelectorAll('.tw').forEach((b) => {
      const id = (b as HTMLElement).dataset.tower as TowerId;
      b.classList.toggle('poor', g.gold < TOWERS[id].levels[0].cost);
    });
    const up = document.querySelector('#selpanel [data-act="upgrade"]');
    const t = g.selectedTower;
    if (up && t?.next) up.classList.toggle('poor', g.gold < t.next.cost);
  }

  private refreshLive() {
    const g = this.game;
    // boss bar
    let boss = null;
    for (const e of g.enemies.list) if (e.alive && e.def.boss) boss = e;
    this.set('#bossbar', 'boss', boss ? boss.def.name : '', (el) => {
      el.classList.toggle('hidden', !boss);
      if (boss) $('#bb-name').textContent = boss.def.name;
    });
    const away = !!boss && boss.hidden;
    this.set('#bossbar', 'bossAway', away, (el) => el.classList.toggle('away', away));
    if (boss) $('#bb-fill').style.transform = `scaleX(${boss.hp / boss.maxHp})`;
    // live selection values
    const t = g.selectedTower, e = g.selectedEnemy;
    if (t) {
      const k = $('#sp-kills');
      if (k) k.textContent = `${t.kills} kills · ${Math.round(t.dealt).toLocaleString()} damage${t.wear ? ` · battered ${t.wear}/3` : ''}`;
      $('#selpanel').classList.toggle('stunned', t.stun > 0);
    } else if (e) {
      const f = $('#sp-ehp'), n = $('#sp-ehpn');
      if (f) f.style.transform = `scaleX(${e.hp / e.maxHp})`;
      if (n) n.textContent = `${Math.ceil(e.hp)} / ${e.maxHp}`;
      const st = $('#sp-status');
      if (st) st.textContent = [e.freeze > 0 ? 'Frozen' : e.slow > 0 ? 'Slowed' : '', e.poisonT > 0 ? 'Poisoned' : '', e.haste > 0 ? 'Hastened' : ''].filter(Boolean).join(' · ') || 'Unaffected';
    }
  }

  // -------------------------------------------------------------- tooltips
  private statRow(label: string, a: string, b?: string) {
    return `<div class="sr"><span>${label}</span><b>${a}${b && b !== a ? `<em> → ${b}</em>` : ''}</b></div>`;
  }
  private rate(l: TowerLevel) {
    return l.haste ? '—' : (1 / l.cooldown).toFixed(2) + '/s';
  }
  private dmg(l: TowerLevel) {
    return l.haste ? `+${Math.round(l.haste * 100)}% rate${l.power ? `, +${Math.round(l.power * 100)}% dmg` : ''}` : `${l.damage}${l.dot ? ` + ${l.dot}/s` : ''}`;
  }
  private targets(id: TowerId) {
    const d = TOWERS[id];
    if (d.support) return 'Your towers';
    return d.hitsAir && d.hitsGround ? 'Ground & Air' : 'Ground only';
  }

  private showTip(id: TowerId, anchor: HTMLElement) {
    const d = TOWERS[id], l = d.levels[0];
    const tip = $('#tip');
    tip.innerHTML = `<div class="tip-h"><img src="${this.icons.towers[id]}" alt=""/><div><h4>${d.name}</h4><small style="color:${d.color}">${d.role}</small></div><span class="cost">${I.coin}<b>${l.cost}</b></span></div>
      <p>${d.desc}</p>
      <div class="stats">${this.statRow(d.support ? 'Bonus' : 'Damage', this.dmg(l))}${this.statRow('Range', String(l.range))}${d.support ? '' : this.statRow('Attack rate', this.rate(l)) + this.statRow('Type', TYPE_LABEL[d.damageType])}${this.statRow('Targets', this.targets(id))}</div>
      <div class="ups">${d.levels.map((x, i) => `<div><i>${ROMAN[i]}</i><span>${x.note}</span>${i ? `<b>${I.coin}${x.cost}</b>` : ''}</div>`).join('')}</div>`;
    tip.classList.remove('hidden');
    const r = anchor.getBoundingClientRect(), w = tip.offsetWidth;
    tip.style.left = Math.max(8, Math.min(window.innerWidth - w - 8, r.left + r.width / 2 - w / 2)) + 'px';
    tip.style.bottom = window.innerHeight - r.top + 10 + 'px';
  }

  private renderSelection() {
    const g = this.game, el = $('#selpanel');
    const t = g.selectedTower, e = g.selectedEnemy;
    if (t) el.innerHTML = this.towerPanel(t);
    else if (e) {
      const d = e.def;
      const res = Object.entries(d.resist).map(([k, v]) => `<span class="chip ${v! > 1 ? 'weak' : 'res'}">${v! > 1 ? 'Weak' : 'Resists'}: ${TYPE_LABEL[k as DamageType]} ${Math.round(v! * 100)}%</span>`).join('');
      el.innerHTML = `<div class="sp-h"><img src="${this.icons.enemies[e.type]}" alt=""/><div><h4>${d.name}</h4><small id="sp-status">Unaffected</small></div><button class="x" data-act="focus" title="Centre camera (C)">${I.target}</button></div>
        <div class="ehp"><div id="sp-ehp"></div><span id="sp-ehpn"></span></div>
        <p class="desc">${d.desc}</p>
        <div class="stats">${this.statRow('Speed', d.speed.toFixed(1))}${this.statRow('Armor', Math.round(d.armor * 100) + '%')}${this.statRow('Bounty', e.gold + ' gold')}${this.statRow('Castle damage', String(d.damage))}</div>
        <div class="chips">${d.traits.map((x) => `<span class="chip">${x}</span>`).join('')}${res}</div>`;
    }
    el.classList.toggle('hidden', !t && !e);
    this.refreshLive();
    this.refreshAfford();
  }

  private towerPanel(t: Tower): string {
    const d = t.def, s = t.stats, n = t.next;
    const dmg = (l: TowerLevel) => this.dmg(l);
    const extra = s.chains ? this.statRow('Chain targets', String(s.chains), n?.chains ? String(n.chains) : undefined)
      : s.slow ? this.statRow('Slow', Math.round(s.slow * 100) + '%', n?.slow ? Math.round(n.slow * 100) + '%' : undefined)
      : s.splash ? this.statRow('Blast radius', String(s.splash), n?.splash ? String(n.splash) : undefined) : '';
    return `<div class="sp-h"><img src="${this.icons.towers[t.id]}" alt=""/><div><h4>${d.name}</h4><small style="color:${d.color}">Level ${ROMAN[t.level - 1]} · ${d.role}</small></div>
        <div class="lvl">${[1, 2, 3].map((i) => `<i class="${i <= t.level ? 'on' : ''}"></i>`).join('')}</div></div>
      <div class="stats">${this.statRow(d.support ? 'Bonus' : 'Damage', dmg(s), n ? dmg(n) : undefined)}${this.statRow('Range', String(s.range), n ? String(n.range) : undefined)}${d.support ? '' : this.statRow('Attack rate', this.rate(s), n ? this.rate(n) : undefined)}${extra}${this.statRow('Targets', this.targets(t.id))}</div>
      <p class="note">${s.note}</p>
      <div class="prio${d.support ? ' hidden' : ''}"><span>Target</span>${PRIORITIES.map((p) => `<button data-act="prio" data-p="${p.id}" class="${t.priority === p.id ? 'on' : ''}" title="${p.tip}">${p.label}</button>`).join('')}</div>
      <div class="sp-btns">
        ${n ? `<button class="gbtn up" data-act="upgrade" title="${n.note}">${I.up}<span>Upgrade</span><b>${I.coin}${n.cost}</b><kbd>U</kbd></button>` : `<div class="maxed">${I.star} Max level</div>`}
        <button class="gbtn sell" data-act="sell" title="Sell for 70% of what you spent (X)">${I.coin}<span>Sell</span><b>+${t.sellValue}</b></button>
      </div>
      ${n ? `<p class="nextnote"><b>Next:</b> ${n.note}</p>` : ''}
      <small id="sp-kills" class="kills"></small>`;
  }

  // ---------------------------------------------------------------- floats
  private damageText(x: number, y: number, z: number, n: number, type: DamageType, eff: number) {
    const g = this.game;
    if (g.attract || !g.settings.dmgNumbers || this.floatBudget <= 0) return;
    this.float(x, y, z, String(n), eff > 0 ? 'dmg crit' : eff < 0 ? 'dmg weak' : 'dmg', DMG_COLORS[type]);
  }

  private float(x: number, y: number, z: number, text: string, cls: string, color: string) {
    if (this.screen !== 'game' || document.hidden) return;
    if (!this.game.world.project(this.tmp.set(x, y, z), this.scr)) return;
    const gold = cls === 'gold';
    if (!gold) this.floatBudget--;
    let el = this.floaters.pop();
    if (!el) {
      if ($('#floaters').childElementCount > 70) return;
      el = document.createElement('span');
      $('#floaters').appendChild(el);
    }
    el.className = 'fl ' + cls;
    el.textContent = text;
    el.style.color = color;
    const jx = (Math.random() - 0.5) * 26;
    el.style.left = this.scr.x + jx + 'px';
    el.style.top = this.scr.y + 'px';
    el.style.display = 'block';
    const rise = gold ? 46 : 34;
    const a = el.animate(
      [
        { transform: 'translate(-50%,-50%) scale(0.6)', opacity: 0 },
        { transform: `translate(-50%,-${50 + rise * 0.5}%) scale(1.15)`, opacity: 1, offset: 0.18 },
        { transform: `translate(-50%,-${50 + rise * 2.2}%) scale(1)`, opacity: 1, offset: 0.7 },
        { transform: `translate(-50%,-${50 + rise * 3}%) scale(0.9)`, opacity: 0 },
      ],
      { duration: gold ? 1100 : 800, easing: 'ease-out' },
    );
    const node = el;
    a.onfinish = () => {
      node.style.display = 'none';
      this.floaters.push(node);
    };
  }
  private clearFloaters() {
    $('#toasts').innerHTML = '';
    $('#banner').classList.remove('on');
    this.last = {};
  }

  private toast(msg: string, kind: 'good' | 'bad' | 'info' = 'info') {
    if (this.game.attract) return;
    const box = $('#toasts');
    while (box.childElementCount >= 3) box.firstElementChild!.remove();
    const el = document.createElement('div');
    el.className = 'toast ' + kind;
    el.textContent = msg;
    box.appendChild(el);
    window.setTimeout(() => el.classList.add('out'), 4200);
    window.setTimeout(() => el.remove(), 4800);
  }

  private banner(title: string, sub: string, kind: 'wave' | 'boss' | 'clear' = 'wave') {
    const b = $('#banner');
    $('#bn-title').textContent = title;
    $('#bn-sub').textContent = sub;
    b.className = 'on ' + kind;
    this.bannerT = kind === 'clear' ? 2.2 : 3.2;
  }

  private castleHit() {
    const v = $('#vignette');
    v.classList.remove('hit');
    void v.offsetWidth;
    v.classList.add('hit');
    const hp = $('.stat.hp');
    hp.classList.remove('shake');
    void hp.offsetWidth;
    hp.classList.add('shake');
  }

  private hint(what: 'gold' | 'build') {
    const el = what === 'gold' ? $('#s-goldbox') : $('#buildbar');
    el.classList.remove('pulse');
    void el.offsetWidth;
    el.classList.add('pulse');
    if (what === 'build') this.toast('Choose a tower below, then click a foundation', 'info');
  }

  // ---------------------------------------------------------------- modals
  private openModal(name: string, html: string, pause = true) {
    const g = this.game;
    this.modal = name;
    $('#modal-card').innerHTML = html;
    $('#modal-card').className = 'panel m-' + name;
    $('#modal').classList.remove('hidden');
    if (pause && this.screen === 'game' && !g.paused) {
      g.togglePause(true);
      this.autoPaused = true;
    }
    document.body.classList.remove('paused');
  }
  private autoPaused = false;
  private closeModal(silent = false) {
    if (this.modal === 'end' && !silent) return;
    const was = this.modal;
    this.modal = null;
    $('#modal').classList.add('hidden');
    if (this.autoPaused) {
      this.autoPaused = false;
      this.game.togglePause(false);
    }
    if (!silent && (was === 'settings' || was === 'help') && this.screen === 'game' && this.returnToPause) {
      this.returnToPause = false;
      this.openPause();
    }
  }
  private returnToPause = false;

  private openPause() {
    const g = this.game;
    if (g.phase === 'won' || g.phase === 'lost' || g.phase === 'intro') return;
    this.openModal('pause', `<h3>Paused</h3><p class="sub">${g.level.name}${g.trial ? ' · Time Challenge' : ''} · Wave ${Math.max(1, g.wave)} of ${g.totalWaves}</p>
      <div class="mcol"><button class="mbtn primary" data-act="resume">${I.play}<span>Resume</span></button>
      <button class="mbtn" data-act="restart">${I.restart}<span>Restart Realm</span></button>
      <button class="mbtn" data-act="settings">${I.gear}<span>Settings</span></button>
      <button class="mbtn" data-act="help">${I.scroll}<span>Controls</span></button>
      <button class="mbtn" data-act="quit">${I.back}<span>Main Menu</span></button></div>`);
  }

  private openSettings() {
    const g = this.game, s = g.settings;
    if (this.modal === 'pause') this.returnToPause = true;
    const slider = (k: 'master' | 'sfx' | 'music', label: string, icon: string) =>
      `<label class="sl">${icon}<span>${label}</span><input type="range" min="0" max="100" value="${Math.round(s[k] * 100)}" data-k="${k}"/><b>${Math.round(s[k] * 100)}</b></label>`;
    const tog = (k: 'bloom' | 'cinematic' | 'dmgNumbers' | 'adaptive' | 'fps', label: string, sub: string) =>
      `<button class="tog ${(k === 'adaptive' ? s.adaptive !== false : s[k]) ? 'on' : ''}" data-act="toggle" data-k="${k}"><div><span>${label}</span><small>${sub}</small></div><i></i></button>`;
    this.openModal('settings', `<h3>Settings</h3>
      <h5>Audio</h5>${slider('master', 'Master', I.speaker)}${slider('sfx', 'Effects', I.spark)}${slider('music', 'Music', I.note)}
      <h5>Graphics</h5>
      <div class="seg"><span>Shadows</span>${(['off', 'low', 'high'] as const).map((v) => `<button data-act="shadows" data-v="${v}" class="${s.shadows === v ? 'on' : ''}">${v === 'low' ? 'Standard' : v === 'off' ? 'Off' : 'High'}</button>`).join('')}</div>
      ${tog('bloom', 'Bloom glow', 'Soft glow on magic, fire and lightning')}
      ${tog('adaptive', 'Adaptive resolution', 'Lowers render resolution when the frame rate drops')}
      ${tog('fps', 'Frame-rate counter', 'Shows frames per second in the corner')}
      <h5>Gameplay</h5>
      ${tog('cinematic', 'Cinematic wave camera', 'Sweep to the portal when a boss arrives')}
      ${tog('dmgNumbers', 'Damage numbers', 'Floating numbers on every hit')}
      <button class="mbtn small" data-act="close"><span>Done</span></button>`);
    document.querySelectorAll<HTMLInputElement>('#modal-card input[type=range]').forEach((inp) => {
      inp.addEventListener('input', () => {
        const k = inp.dataset.k as 'master' | 'sfx' | 'music';
        s[k] = +inp.value / 100;
        inp.nextElementSibling!.textContent = inp.value;
        g.applySettings();
        this.syncMute();
      });
      inp.addEventListener('change', () => g.audio.play('click'));
    });
  }

  private openHelp() {
    if (this.modal === 'pause') this.returnToPause = true;
    const row = (k: string, v: string) => `<div><kbd>${k}</kbd><span>${v}</span></div>`;
    this.openModal('help', `<h3>Controls</h3><div class="keys">
      ${row('Left drag', 'Pan the camera')}${row('Right drag', 'Rotate the camera')}${row('Wheel', 'Zoom in and out')}${row('W A S D', 'Pan')}${row('Q / E', 'Rotate')}
      ${row(`1 – ${TOWER_ORDER.length}`, 'Choose a tower to build')}${row('Shift + click', 'Build several in a row')}${row('U', 'Upgrade selected tower')}${row('X', 'Sell selected tower')}
      ${row('Space, in a Time Challenge', 'Call the next wave early for extra gold')}${row('T', 'Cycle targeting priority')}${row('C', 'Centre on selection')}${row('H', 'Reset the camera')}${row('Space', 'Call the next wave')}${row('F', 'Toggle 2× speed')}${row('P', 'Pause')}${row('Esc', 'Cancel / menu')}
      </div><button class="mbtn small" data-act="close"><span>Done</span></button>`);
  }

  private openTrialEnd(won: boolean) {
    const g = this.game, st = g.stats, r = g.trialResult, [gold, silver] = TRIAL_TIMES[g.level.id];
    const stat = (l: string, v: string) => `<div><b>${v}</b><span>${l}</span></div>`;
    const row = (m: Medal, t: string) => `<div class="tt-row ${r?.medal === m ? 'on' : ''}">${medalTag(m)}<b>${t}</b></div>`;
    // what to aim for next: the medal above, or the record
    const next = !r ? '' : r.medal === 'gold' ? (r.record ? 'A new record. Can you go faster still?' : `Your record stands at ${clockText(r.best!)}.`)
      : `${Math.ceil(r.time - (r.medal === 'silver' ? gold : silver))} seconds faster would earn ${r.medal === 'silver' ? 'gold' : 'silver'}.`;
    this.openModal('end', `<div class="end ${won ? 'won' : 'lost'}">
      <div class="crest">${won ? I.clock : I.skull}</div>
      <h3>${won ? 'Challenge Complete' : 'The Citadel Has Fallen'}</h3>
      <p class="sub">${won ? `${g.level.name}, all ${TRIAL_WAVES} waves` : `Overrun on wave ${g.wave} of ${g.totalWaves} after ${clockText(g.clock)}. No time is recorded.`}</p>
      ${r ? `<div class="tt-time">${clockText(r.time)}${r.record ? '<em>New best</em>' : ''}</div>
      <div class="tt-rows">${row('gold', `under ${clockText(gold)}`)}${row('silver', `under ${clockText(silver)}`)}${row('bronze', 'any finish')}</div><p class="sub">${next}</p>` : ''}
      <div class="endstats">${stat('Enemies slain', String(st.kills))}${stat('Gold earned', st.earned.toLocaleString())}${stat('Towers built', String(st.built))}${stat('Citadel health', `${g.lives}/${g.maxLives}`)}${stat('Best time', g.trials[g.level.id] ? clockText(g.trials[g.level.id]) : 'None')}</div>
      <div class="mrow"><button class="mbtn primary" data-act="restart">${I.restart}<span>${won ? 'Race Again' : 'Try Again'}</span></button>
      <button class="mbtn" data-act="to-map">${I.flag}<span>World Map</span></button>
      <button class="mbtn" data-act="quit">${I.back}<span>Main Menu</span></button></div></div>`, false);
  }

  private openCredits() {
    this.openModal('credits', `<h3>Credits</h3>
      <div class="cred"><p><b>Aegis of Eldermoor</b><br/>A 3D tower defense for the browser</p>
      <p><small>Design, code, models, effects and score</small><br/>Built with Claude</p>
      <p><small>Rendering</small><br/>Three.js · WebGL</p>
      <p><small>Audio</small><br/>Synthesised live with the Web Audio API</p>
      <p><small>Typefaces</small><br/>Cinzel · EB Garamond</p>
      <p class="fine">Every model, texture and sound in this game is generated procedurally at runtime. No external assets are loaded.</p></div>
      <button class="mbtn small" data-act="close"><span>Close</span></button>`, false);
  }

  private openEnd() {
    const g = this.game;
    if (g.phase !== 'won' && g.phase !== 'lost') return;
    if (this.modal === 'end') return;
    this.modal = null;
    const won = g.phase === 'won', st = g.stats;
    if (g.trial) return this.openTrialEnd(won);
    const stars = won ? g.stars : 0;
    const stat = (l: string, v: string) => `<div><b>${v}</b><span>${l}</span></div>`;
    // after a win on the classic road, the realm's crossroads is the first thing on offer
    const offerX = won && !g.cross && !!LEVELS[g.levelIndex].cross;
    this.openModal('end', `<div class="end ${won ? 'won' : 'lost'}">
      <div class="crest">${won ? I.crest : I.skull}</div>
      <h3>${won ? 'Victory' : 'The Citadel Has Fallen'}</h3>
      <p class="sub">${won ? `${g.level.name} is reclaimed. ${LEVELS.filter((l) => g.progress[l.id]).length} of ${LEVELS.length} territories are yours.` : `Overrun on wave ${g.wave} of ${g.totalWaves}. The horde marches on.`}</p>
      ${won ? `<div class="stars big">${[1, 2, 3].map((n) => `<span class="${n <= stars ? 'on' : ''}" style="animation-delay:${n * 0.25}s">${I.star}</span>`).join('')}</div>` : ''}
      <div class="endstats">${stat('Enemies slain', String(st.kills))}${stat('Gold earned', st.earned.toLocaleString())}${stat('Towers built', String(st.built))}${stat('Citadel health', `${g.lives}/${g.maxLives}`)}${stat('Battle time', clockText(st.time))}</div>
      ${offerX ? `<p class="sub endx">Ready for more? <b>Crossroads</b> is this realm on a longer road with ${1 + LEVELS[g.levelIndex].cross!.forks.length} ways to the citadel. Or march on to the next realm.</p>` : ''}
      ${offerX ? `<div class="mrow xrow"><button class="mbtn primary" data-act="cross">${I.flag}<span>Play Crossroads</span></button></div>` : ''}
      <div class="mrow">      ${won && g.levelIndex < LEVELS.length - 1 ? `<button class="mbtn ${offerX ? '' : 'primary'}" data-act="next">${I.sword}<span>Next Realm</span></button>` : ''}
      <button class="mbtn ${won && (offerX || g.levelIndex < LEVELS.length - 1) ? '' : 'primary'}" data-act="restart">${I.restart}<span>${won ? 'Play Again' : 'Try Again'}</span></button>
      ${won ? `<button class="mbtn" data-act="to-map">${I.flag}<span>World Map</span></button>` : ''}
      <button class="mbtn" data-act="quit">${I.back}<span>Main Menu</span></button></div></div>`, false);
  }
}
