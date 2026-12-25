import * as THREE from 'three';
import type { Game } from '../game/Game';
import { Tower, WEAR_MAX } from '../game/Towers';
import { Medal, MEDALS, TRIAL_TIMES, clockText, nextMedal } from '../config/timeTrial';
import { TOWERS, TOWER_ORDER, TowerId, PRIORITIES, DMG_COLORS, DamageType, TowerLevel } from '../config/towers';
import { medalTag } from './medal';
import { ENEMIES, EnemyId } from '../config/enemies';
import { LEVELS, TOTAL_WAVES } from '../config/levels';
import { WAVES } from '../config/waves';
import type { Icons } from '../render/icons';
import { I } from './svg';

const $ = <T extends HTMLElement = HTMLElement>(sel: string) => document.querySelector(sel) as T;
const TYPE_LABEL: Record<DamageType, string> = { physical: 'Physical', explosive: 'Explosive', frost: 'Frost', magic: 'Arcane', poison: 'Poison', lightning: 'Lightning' };
const LOGO = new URL('../assets/logo.webp', import.meta.url).href;
const ROMAN = ['I', 'II', 'III'];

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
    this.show('menu');
  }

  /** Draws the portraits the match screens need. Called in idle time after the menu is up. */
  warmIcons() {
    for (const img of this.root.querySelectorAll<HTMLImageElement>('img[data-ic]')) {
      img.src = this.icons.towers[img.dataset.ic as TowerId];
      img.removeAttribute('data-ic');
    }
    void this.icons.enemies;
    this.withAtlas(() => {});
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
    <div class="logo"><h1><img src="${LOGO}" alt="Aegis of Hayq" width="929" height="617" draggable="false"/></h1><p>Twelve realms, one citadel, and the dark at the gate</p></div>
    <nav>
      <button class="mbtn primary" data-act="play">${I.sword}<span>Play<small id="play-realm"></small></span></button>
      <button class="mbtn" data-act="levels">${I.flag}<span>Select Realm</span></button>
      <button class="mbtn" data-act="about">${I.book}<span>About</span></button>
      <button class="mbtn" data-act="settings">${I.gear}<span>Settings</span></button>
      <button class="mbtn" data-act="credits">${I.scroll}<span>Credits</span></button>
    </nav>
  </div>
  <div class="menu-foot"><button class="round" data-act="mute-sfx" title="Sound effects" aria-label="Sound effects">${I.speaker}</button><button class="round" data-act="mute-music" title="Music" aria-label="Music">${I.note}</button></div>
</section>

<section id="levels" class="screen hidden">
  <div class="ab-bar"><button class="mbtn small" data-act="back-menu" aria-label="Back">${I.back}<span>Back</span></button>
    <div class="lv-head"><h3>Map of the World</h3><p id="lv-count"></p></div></div>
  <div id="worldmap"></div>
  <div id="lv-info"></div>
</section>

<section id="about" class="screen hidden">
  <div class="ab-head"><h3>About the Realm</h3><p>Every foe, every tower and the Map of the World</p></div>
  <div class="ab-bar"><button class="mbtn small" data-act="back-menu" aria-label="Back">${I.back}<span>Back</span></button>
    <div class="ab-tabs"><button data-act="about-tab" data-tab="enemies">Enemies</button><button data-act="about-tab" data-tab="towers">Towers</button><button data-act="about-tab" data-tab="realms">Realms</button></div></div>
  <div id="ab-body"></div>
</section>

<section id="hud" class="hidden">
  <div id="topbar" class="panel">
    <div class="stat" title="Wave">${I.flag}<span class="lbl">Wave</span><b id="s-wave">0</b><i id="s-total">/ ${TOTAL_WAVES}</i></div>
    <div class="stat gold" id="s-goldbox" title="Gold">${I.coin}<b id="s-gold">0</b></div>
    <div class="stat clock hidden" id="s-clockbox" title="How long the citadel has stood, and the next medal. Pausing stops the clock; 2× speed does not change it.">${I.clock}<b id="s-clock">0:00</b><i id="s-medal"></i></div>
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
    <button id="b-wave" class="gbtn">${I.horn}<span id="b-wave-lbl">Call the Wave</span><kbd>Space</kbd><i class="glow"></i></button>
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

<div id="modal" class="hidden"><div id="modal-frame" class="slab"><div id="modal-card" role="dialog" aria-modal="true" tabindex="-1"></div></div></div>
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
    // caught on the way down, so an arrow key used in a menu never also moves the camera
    window.addEventListener('keydown', (e) => this.arrows(e), true);
  }

  /** Arrow keys move between the controls of a menu or dialog, to the nearest one in that direction. */
  private arrows(e: KeyboardEvent) {
    const dir = ({ ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] } as Record<string, number[]>)[e.code];
    if (!dir || (this.screen === 'game' && !this.modal)) return;
    const [dx, dy] = dir, act = document.activeElement as HTMLElement;
    e.stopPropagation();
    if (dx && act.tagName === 'INPUT') return; // left and right move a slider
    e.preventDefault();
    if (dy && !this.modal && this.screen === 'about') return $('#ab-body').scrollBy({ top: dy * 140 });
    const box = $(this.modal ? '#modal-card' : '#' + this.screen);
    const all = [...box.querySelectorAll<HTMLElement>('button:not(:disabled), input, [tabindex="0"]')];
    if (!all.includes(act)) return this.focus(all[0]);
    const mid = (el: Element) => {
      const b = el.getBoundingClientRect();
      return { x: b.x + b.width / 2, y: b.y + b.height / 2, w: b.width / 2, h: b.height / 2 };
    };
    const from = mid(act);
    let to: HTMLElement | undefined, best = Infinity;
    for (const el of all) {
      const m = mid(el), ahead = (m.x - from.x) * dx + (m.y - from.y) * dy;
      if (ahead < 5) continue;
      const side = Math.abs(dx ? m.y - from.y : m.x - from.x);
      const gap = Math.max(0, side - (dx ? m.h + from.h : m.w + from.w)); // 0 when they overlap across the direction
      if (gap > ahead * 2) continue; // too far off to the side to count as this direction
      const score = ahead + gap * 2 + side * 0.1;
      if (score < best) { best = score; to = el; }
    }
    // a list wraps round, the map does not
    if (!to && dy && this.screen !== 'levels') to = dy > 0 ? all[0] : all[all.length - 1];
    this.focus(to);
  }

  private focus(el?: HTMLElement | SVGElement | null) {
    el?.focus({ preventScroll: this.screen === 'game' && !this.modal });
  }

  private key(e: KeyboardEvent) {
    const g = this.game;
    if (e.repeat || ((e.target as HTMLElement)?.tagName === 'INPUT' && e.code !== 'Escape')) return;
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

  /** Play continues with the first realm not yet won. */
  private nextRealm() {
    return Math.max(0, LEVELS.findIndex((l) => !this.game.progress[l.id]));
  }

  private action(act: string, el: HTMLElement) {
    const g = this.game, s = g.settings;
    // where focus goes when the dialog or page this opens is closed again
    if (!this.modal && this.screen === 'menu') this.opener = el;
    switch (act) {
      case 'play': {
        this.launch(this.nextRealm());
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
      case 'restart': if (this.askFirst(act)) break; this.closeModal(true); this.launch(g.levelIndex, g.cross, g.trial); break;
      case 'cross': this.closeModal(true); this.launch(g.levelIndex, true); break;
      case 'next': this.closeModal(true); this.launch((g.levelIndex + 1) % LEVELS.length); break;
      case 'quit': if (this.askFirst(act)) break; this.closeModal(true); this.toMenu(); break;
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
      case 'shadows':
        s.shadows = el.dataset.v as never;
        g.applySettings();
        el.parentElement!.querySelectorAll('button').forEach((b) => { b.classList.toggle('on', b === el); b.setAttribute('aria-pressed', String(b === el)); });
        break;
      case 'toggle': {
        const k = el.dataset.k as 'bloom' | 'cinematic' | 'dmgNumbers' | 'adaptive' | 'fps';
        s[k] = k === 'adaptive' ? s.adaptive === false : !s[k];
        g.applySettings();
        el.setAttribute('aria-checked', String(el.classList.toggle('on')));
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
    if (screen === 'menu') {
      $('#play-realm').textContent = LEVELS[this.nextRealm()].name;
      this.focus(this.opener);
    } else if (screen !== 'game') this.focus($(screen === 'about' ? '.ab-tabs .on' : '#worldmap .terr.sel'));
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

  private keyClick = false;
  /** The realm map and About pages are drawn by a file of their own, fetched in idle time after the menu is up. */
  private atlas: typeof import('./atlas') | null = null;

  private withAtlas(draw: (a: typeof import('./atlas')) => void) {
    if (this.atlas) return draw(this.atlas);
    import('./atlas').then((a) => draw((this.atlas = a)), () => this.toast('This page could not load. Check your connection and try again.', 'bad'));
  }

  private renderLevels() {
    const next = LEVELS.findIndex((l) => !this.game.progress[l.id]);
    if (this.mapSel < 0) {
      // open on the next territory to reclaim; once all are won, on the one played last
      let last = -1;
      try { last = LEVELS.findIndex((l) => l.id === localStorage.getItem('aegis.last')); } catch { /* storage unavailable */ }
      this.mapSel = next >= 0 ? next : Math.max(0, last);
    }
    const sel = this.mapSel;
    this.withAtlas((a) => a.renderLevels(this.game, sel));
  }

  private renderAbout(tab: 'enemies' | 'towers' | 'realms') {
    this.withAtlas((a) => a.renderAbout(this.game, tab, this.icons, (l) => this.rate(l)));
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
    const def = prep ? g.nextWave : g.currentWave;
    const btn = $<HTMLButtonElement>('#b-wave');
    if (!def) return;
    const n = prep ? g.wave + 1 : g.wave;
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
    btn.disabled = g.phase !== 'prep';
    btn.classList.toggle('hidden', !prep);
    $('#wp-progress').classList.toggle('hidden', prep);
    $('#s-clockbox').classList.toggle('hidden', !g.trial);
    this.last.next = undefined;
    $('#b-wave-lbl').textContent = g.wave === 0 ? g.trial ? 'Start the Clock' : 'Begin the Siege' : def.special === 'final' ? 'The Final Wave' : 'Call the Wave';
    $('#s-total').textContent = g.trial ? '' : `/ ${g.totalWaves}`;
    $('#pips').classList.toggle('hidden', g.trial);
    document.querySelectorAll('#pips i').forEach((el, i) => {
      el.classList.toggle('done', i < (prep ? g.wave : g.wave - 1));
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
      if (g.phase === 'wave' && !g.trial) $('#wp-bar').style.transform = `scaleX(${Math.max(0, 1 - g.enemiesLeft / Math.max(1, this.waveTotal))})`;
    });
    if (g.trial) {
      this.set('#s-clock', 'clock', Math.floor(g.clock), (el) => {
        el.textContent = clockText(g.clock);
        const m = nextMedal(g.level.id, g.clock);
        this.set('#s-medal', 'medal', m?.medal ?? 'all', (x) => (x.innerHTML = m ? medalTag(m.medal, clockText(m.at)) : medalTag('gold')));
      });
      // the bar follows the wave out of the portal: in an endless fight the road is never clear
      this.set('#wp-bar', 'out', g.toSpawn, (el) => (el.style.transform = `scaleX(${1 - g.toSpawn / Math.max(1, this.waveTotal)})`));
      if (g.phase === 'wave') this.set('#wp-kicker', 'next', g.counting ? Math.ceil(g.nextIn) : 0, (el) => {
        el.textContent = g.counting ? `Next wave in ${Math.ceil(g.nextIn)}` : 'In Progress';
        el.classList.toggle('special', g.counting);
      });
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
      if (k) k.textContent = `${t.kills} kills · ${Math.round(t.dealt).toLocaleString()} damage${t.wear ? ` · battered ${t.wear}/${WEAR_MAX}` : ''}`;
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
  private openModal(name: string, html: string, pause = true, focus = 'button, input') {
    const g = this.game, card = $('#modal-card');
    this.modal = name;
    card.innerHTML = html;
    card.className = 'm-' + name;
    card.setAttribute('aria-label', card.querySelector('h3')!.textContent!);
    $('#modal').classList.remove('hidden');
    this.block(true);
    if (pause && this.screen === 'game' && !g.paused) {
      g.togglePause(true);
      this.autoPaused = true;
    }
    document.body.classList.remove('paused');
    this.focus(focus ? card.querySelector<HTMLElement>(focus) : card);
  }
  /** Nothing behind an open dialog can be clicked or focused. */
  private block(on: boolean) {
    for (const el of this.root.querySelectorAll<HTMLElement>(':scope > section')) el.inert = on;
  }
  private autoPaused = false;
  /** Escape and Close go back one step: to the pause menu if it opened this dialog, else to the screen behind. */
  private closeModal(silent = false) {
    if (this.modal === 'end' && !silent) return;
    const back = this.backTo;
    this.backTo = '';
    if (back && !silent) return this.openPause(back);
    this.modal = null;
    $('#modal').classList.add('hidden');
    this.block(false);
    if (this.autoPaused) {
      this.autoPaused = false;
      this.game.togglePause(false);
    }
    if (this.screen === 'menu') this.focus(this.opener);
  }
  /** Set while a dialog opened from the pause menu is up: the pause entry to focus on the way back. */
  private backTo = '';
  private opener: HTMLElement | null = null;

  /** Leaving a battle under way from the pause menu asks first. True when it has asked. */
  private askFirst(act: 'restart' | 'quit') {
    const g = this.game;
    if (this.modal !== 'pause' || (!g.wave && !g.stats.built)) return false;
    this.backTo = act;
    const go = act === 'restart' ? 'Restart' : 'Leave';
    this.openModal('confirm', `<h3>${go} Battle?</h3><p class="sub">${g.wave ? `You are on wave ${g.wave}${g.trial ? '' : ` of ${g.totalWaves}`}. ` : ''}This battle and every tower in it will be lost.</p>
      <div class="mrow"><button class="mbtn" data-act="close"><span>Go Back</span></button>
      <button class="mbtn danger" data-act="${act}">${act === 'restart' ? I.restart : I.back}<span>${go}</span></button></div>`);
    return true;
  }

  private openPause(focus = 'resume') {
    const g = this.game;
    if (g.phase === 'won' || g.phase === 'lost' || g.phase === 'intro') return;
    this.openModal('pause', `<h3>Paused</h3><p class="sub">${g.level.name}${g.trial ? ' · Time Challenge' : ''} · Wave ${Math.max(1, g.wave)}${g.trial ? '' : ` of ${g.totalWaves}`}</p>
      <div class="mcol"><button class="mbtn primary" data-act="resume">${I.play}<span>Resume</span></button>
      <button class="mbtn" data-act="settings">${I.gear}<span>Settings</span></button>
      <button class="mbtn" data-act="help">${I.scroll}<span>Controls</span></button>
      <button class="mbtn apart" data-act="restart">${I.restart}<span>Restart Realm</span></button>
      <button class="mbtn" data-act="quit">${I.back}<span>Main Menu</span></button></div>`, true, `[data-act=${focus}]`);
  }

  private openSettings() {
    const g = this.game, s = g.settings;
    if (this.modal === 'pause') this.backTo = 'settings';
    const slider = (k: 'master' | 'sfx' | 'music', label: string, icon: string) =>
      `<label class="sl">${icon}<span>${label}</span><input type="range" min="0" max="100" value="${Math.round(s[k] * 100)}" data-k="${k}"/><b>${Math.round(s[k] * 100)}</b></label>`;
    const tog = (k: 'bloom' | 'cinematic' | 'dmgNumbers' | 'adaptive' | 'fps', label: string, sub: string) =>
      `<button class="tog ${(k === 'adaptive' ? s.adaptive !== false : s[k]) ? 'on' : ''}" role="switch" aria-checked="${!!(k === 'adaptive' ? s.adaptive !== false : s[k])}" data-act="toggle" data-k="${k}"><div><span>${label}</span><small>${sub}</small></div><i></i></button>`;
    this.openModal('settings', `<h3>Settings</h3>
      <h5>Audio</h5>${slider('master', 'Master', I.speaker)}${slider('sfx', 'Effects', I.spark)}${slider('music', 'Music', I.note)}
      <h5>Graphics</h5>
      <div class="seg"><span>Shadows</span>${(['off', 'low', 'high'] as const).map((v) => `<button data-act="shadows" data-v="${v}" class="${s.shadows === v ? 'on' : ''}" aria-pressed="${s.shadows === v}">${v === 'low' ? 'Standard' : v === 'off' ? 'Off' : 'High'}</button>`).join('')}</div>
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
    if (this.modal === 'pause') this.backTo = 'help';
    const row = (k: string, v: string) => `<div><kbd>${k}</kbd><span>${v}</span></div>`;
    this.openModal('help', `<h3>Controls</h3><div class="keys">
      ${row('Left drag', 'Pan the camera')}${row('Right drag', 'Rotate the camera')}${row('Wheel', 'Zoom in and out')}${row('W A S D', 'Pan')}${row('Q / E', 'Rotate')}
      ${row(`1 – ${TOWER_ORDER.length}`, 'Choose a tower to build')}${row('Shift + click', 'Build several in a row')}${row('U', 'Upgrade selected tower')}${row('X', 'Sell selected tower')}
      ${row('T', 'Cycle targeting priority')}${row('C', 'Centre on selection')}${row('H', 'Reset the camera')}${row('Space', 'Call the next wave')}${row('F', 'Toggle 2× speed')}${row('P', 'Pause')}${row('Esc', 'Cancel / menu')}
      </div><button class="mbtn small" data-act="close"><span>Done</span></button>`);
  }

  private openTrialEnd() {
    const g = this.game, st = g.stats, r = g.trialResult;
    if (!r) return;
    const id = g.level.id, aim = nextMedal(id, r.time);
    const stat = (l: string, v: string) => `<div><b>${v}</b><span>${l}</span></div>`;
    const row = (m: Medal, t: number) => `<div class="tt-row ${r.time >= t ? 'on' : ''}">${medalTag(m)}<b>${clockText(t)}</b></div>`;
    this.openModal('end', `<div class="end ${r.medal ? 'won' : 'lost'}">
      <div class="crest">${r.medal ? I.clock : I.skull}</div>
      <h3>${r.medal ? 'A Stand to Remember' : 'The Citadel Has Fallen'}</h3>
      <p class="sub">${g.level.name} held until wave ${g.wave}</p>
      <div class="tt-time">${clockText(r.time)}${r.record ? '<em>New best</em>' : ''}</div>
      <div class="tt-rows">${MEDALS.map((m, i) => row(m, TRIAL_TIMES[id][i])).join('')}</div>
      <p class="sub">${aim ? `${Math.ceil(aim.at - r.time)} more seconds would earn ${aim.medal}.` : r.record ? 'Gold, and a new record. How much longer can you hold?' : `Your record stands at ${clockText(r.best!)}.`}</p>
      <div class="endstats">${stat('Waves faced', String(g.wave))}${stat('Enemies slain', String(st.kills))}${stat('Gold earned', st.earned.toLocaleString())}${stat('Towers built', String(st.built))}${stat('Best time', clockText(g.trials[id]))}</div>
      <div class="mrow"><button class="mbtn primary" data-act="restart">${I.restart}<span>Try Again</span></button>
      <button class="mbtn" data-act="to-map">${I.flag}<span>World Map</span></button>
      <button class="mbtn" data-act="quit">${I.back}<span>Main Menu</span></button></div></div>`, false, '');
  }

  private openCredits() {
    this.openModal('credits', `<h3>Credits</h3>
      <div class="cred"><p><b>Aegis of Hayq</b><br/>A 3D tower defense for the browser</p>
      <p><small>Design, code, models, effects and score</small><br/>Built with Claude</p>
      <p><small>Rendering</small><br/>Three.js · WebGL</p>
      <p><small>Audio</small><br/>Synthesised live with the Web Audio API</p>
      <p><small>Typefaces</small><br/>Cinzel · EB Garamond</p>
      <p class="fine">Every model, texture and sound in this game is generated as you play. The logo is the only picture it loads.</p></div>
      <button class="mbtn small" data-act="close"><span>Close</span></button>`, false);
  }

  private openEnd() {
    const g = this.game;
    if (g.phase !== 'won' && g.phase !== 'lost') return;
    if (this.modal === 'end') return;
    this.backTo = '';
    const won = g.phase === 'won', st = g.stats;
    if (g.trial) return this.openTrialEnd();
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
      <button class="mbtn" data-act="quit">${I.back}<span>Main Menu</span></button></div></div>`, false, '');
  }
}
