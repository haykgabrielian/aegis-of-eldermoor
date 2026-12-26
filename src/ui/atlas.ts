import type { Game } from '../game/Game';
import type { TowerId, TowerLevel } from '../config/towers';
import { TOWERS, TOWER_ORDER } from '../config/towers';
import { DEV_HEADS, ENEMIES, ENEMY_ORDER } from '../config/enemies';
import { LEVELS, TOTAL_WAVES, type LevelDef } from '../config/levels';
import { MEDALS, TRIAL_GAP, TRIAL_TIMES, clockText, medalFor, nextMedal, type Medal } from '../config/timeTrial';
import { REALM_TEXT } from '../config/realmText';
import { LAKES, PROVINCES, QUIET, WATERS } from '../config/worldMap';
import type { Icons } from '../render/icons';
import { renderCitadels, renderTowerLevels } from '../render/albumIcons';
import '../render/guardianModels';
import '../render/scenery';
import { medalTag } from './medal';
import { I } from './svg';

/** The realm map, the About pages and the Settings, Controls, Credits and end-of-battle dialogs. Loaded on demand, so none of it slows the first download. */

const $ = <T extends HTMLElement = HTMLElement>(sel: string) => document.querySelector(sel) as T;
const ROMAN = ['I', 'II', 'III'];

/** Name and one-line description of each realm's citadel, shown on the About screen. */
const CITADELS: Record<string, [string, string]> = {
  desert: ['The Domed Citadel', 'Sandstone walls under teal onion domes, each tipped with a gold spire.'],
  orchard: ['The Rose Palace', 'Walls of rose-coloured tuff under tall pointed domes, with blossom trailing over the battlements.'],
  jungle: ['The Stepped Temple', 'Mossy stone crowned with stepped tiers and gold idols, vines trailing down the walls.'],
  mountain: ['The Snowbound Keep', 'Grey stone under steep slate spires, with snow on every cap and wall.'],
  canyon: ['The Adobe Fort', 'Red clay towers with flat tops, timber beams and cloth canopies against the sun.'],
  graveyard: ['The Gothic Hold', 'Needle spires ringed with pinnacles, heavy buttresses and windows that glow green.'],
  sky: ['The Sky Palace', 'White cones tipped in gold, with a crystal floating above every tower.'],
  volcano: ['The Obsidian Fortress', 'Crowns of black horns around burning embers, with lava running down the keep.'],
  void: ['The Crystal Citadel', 'Great glowing crystals stand where roofs should be, with shards adrift around the keep.'],
  cave: ['The Deep Hold', 'Squat iron-capped towers banded in gold, each lit by a forge-fire gem.'],
  forest: ['The Timbered Hold', 'Dark stone under broad wooden roofs, a fighting gallery round the keep and red ivy on the walls.'],
  ark: ['The Shipwright\'s Keep', 'Pale limestone bound with ship\'s timber, and an upturned boat for every roof.'],
  storm: ['The Thunder Hold', 'Blue-black slate spires wound with copper, each one drawing the lightning down to a glowing orb.'],
  salt: ['The Turquoise Fort', 'White walls banded with turquoise tile, a salt crystal on every tower and more growing at their feet.'],
  coast: ['The Harbour Fort', 'Whitewashed walls with a lighthouse lantern glowing under every red cap.'],
};

const PEAK = '<path d="M-17 11L-9 -1L-6 -3L0 -17L5 -8L8 -6L17 11"/><path d="M0 -17L2 -8L-1 -3L3 4L1 10M5 -8L8 0L6 5M8 -6L12 3M10 4L12 10M4 -6L5 -1"/>';
const TREE = '<path d="M0 8V2M-6 2a5 5 0 0 1 1 -8a5.500 5.500 0 0 1 10 0a5 5 0 0 1 1 8z"/><path d="M2 -5l2 4M-1 -3l2 4"/>';
const HILL = '<path d="M-14 6Q-6 -8 2 1Q8 -6 15 6"/><path d="M5 1l3 4M-3 -1l3 5M9 0l3 4"/>';
/** Pen-and-ink drawings for the realm map. */
const INK = {
  ararat: `<g transform="scale(2.1)">${PEAK}</g><g transform="translate(37 10) scale(1.3)">${PEAK}</g>`,
  ship: '<path d="M-13 3H13L9 10H-9ZM0 3V-16M2 -14Q12 -8 9 1H2ZM-2 -12Q-10 -6 -8 1H-2Z"/><path d="M-20 13q4 -3 8 0t8 0t8 0t8 0"/>',
};
/** Each kind of land: its large drawing and its small one. */
/** Drawn once, on Ayrarat: there is only one Ark. */
const ARK_INK = '<g transform="scale(1.35)"><path d="M-17 -3Q-13 8 -8 9H9Q15 7 17 -7L10 -3H-9Z"/><path d="M-5 -3V-9H6V-3M-7 -9L0 -13L8 -9ZM-13 2H14"/></g>';
const INK_LAND: Record<LevelDef['biome'], [string, string]> = {
  desert: ['<path d="M-17 5Q-7 -8 2 2Q9 -4 17 5M-8 6q5 -5 9 -2"/>', '<path d="M0 8Q2 0 0 -7"/><path d="M-9 -4Q-5 -10 0 -7Q5 -10 9 -4M-8 -12Q-3 -13 0 -7Q3 -13 8 -12" fill="none"/>'],
  jungle: [TREE, TREE],
  mountain: [PEAK, '<path d="M0 9V5M-5 5L0 -10L5 5Z"/><path d="M1 -5l2 8M0 0l1 4"/>'],
  canyon: ['<path d="M-17 9L-13 -8H10L16 9"/><path d="M-13 -8l3 5H7l3 -5M-4 -1v8M2 -1v9M7 -1l2 8M-9 0v7"/>', HILL],
  graveyard: ['<path d="M-6 8V-3Q0 -11 6 -3V8Z"/><path d="M-3 -2h6M-3 1h6M-10 8h20"/>', '<path d="M0 9V-5M0 1L-6 -5M0 -2L5 -8M-3 -2H-7M3 -5H7" fill="none"/>'],
  sky: [PEAK + '<path d="M-20 10q1 -6 7 -4q3 -5 8 -1q5 -4 9 0q7 -2 8 5q-16 3 -32 0z"/>', TREE],
  volcano: ['<path d="M-18 11L-5 -10Q0 -7 5 -10L18 11"/><path d="M-2 -7L-4 2L0 5L-2 11M3 -7L5 1M6 -6L11 5M0 -13q-6 -4 -1 -8t0 -7M4 -13q5 -3 2 -7" fill="none"/>', HILL],
  cave: ['<path d="M-17 10L-12 -5L-3 -12L9 -8L17 10Z"/><path d="M9 -8l1 8M12 -1l1 7"/><path d="M-6 10V3Q0 -5 6 3V10Z" fill="#3b2414"/>', HILL],
  coast: ['<path d="M-13 5Q-2 -4 13 5Z"/><path d="M-1 1Q1 -5 0 -10M-8 -7Q-4 -13 0 -10Q4 -14 8 -7M-6 -14Q-2 -14 0 -10Q3 -15 7 -13M-17 9q3 -3 6 0t6 0t6 0t6 0t6 0" fill="none"/>', '<path d="M-9 -2q3 -3 6 0t6 0t6 0M-6 4q3 -3 6 0t6 0" fill="none"/>'],
  forest: ['<path d="M-7 9V2M-14 2a5 5 0 0 1 3 -9a5 5 0 0 1 9 1a4 4 0 0 1 1 8zM8 10V-1M8 -14Q15 -5 8 0Q1 -5 8 -14Z"/>', TREE],
  orchard: ['<path d="M0 9V1L-5 -4M0 1L5 -5M-8 3a5 5 0 0 1 -3 -8a6 6 0 0 1 7 -7a6 6 0 0 1 10 1a5 5 0 0 1 5 8a4 4 0 0 1 -4 6"/><path d="M-7 -4h1M-2 -9h1M4 -9h1M7 -3h1M0 -5h1"/>', '<path d="M-9 7V-4M0 7V-4M9 7V-4M-9 -2Q-4 3 0 -2Q5 3 9 -2" fill="none"/>'],
  ark: [HILL, '<path d="M0 9V-8M-8 4Q0 -2 8 4M-6 -1Q0 -6 6 -1M-4 -5Q0 -9 4 -5" fill="none"/>'],
  storm: ['<path d="M-13 8L-3 -11L1 -4L4 -8L13 8"/><path d="M-3 -11L-5 -2L-2 1M4 -8L5 0"/>', '<path d="M2 -8L-3 0H2L-2 8" fill="none"/>'],
  salt: ['<path d="M-12 8L-9 -4L-6 8ZM-5 8L0 -12L5 8ZM5 8L9 -2L13 8Z"/><path d="M0 -12L1 8M-3 0h5"/>', '<path d="M-10 0q3 -3 6 0t6 0t6 0M-6 6q3 -3 6 0t6 0" fill="none"/>'],
  void: [HILL, '<path d="M0 -7L2 -2L7 0L2 2L0 7L-2 2L-7 0L-2 -2Z"/>'],
};

let citadelPics: Record<string, string> | null = null;
let towerLevelPics: Record<TowerId, string[]> | null = null;

/** World map: every realm is a territory of one continent; winning a realm reclaims it. */
export function renderLevels(g: Game, sel: number) {
  const next = LEVELS.findIndex((l) => !g.progress[l.id]);
  const won = LEVELS.filter((l) => g.progress[l.id]).length;
  $('#lv-count').textContent = won === LEVELS.length
    ? 'Every province is reclaimed. The land is whole again.'
    : `${won} of ${LEVELS.length} provinces reclaimed. Win a battle to take back its land.`;

  // Provinces in campaign order; their outlines are traced from a real map of Great Armenia.
  const lands = LEVELS.map((l) => PROVINCES[l.id]);
  const points = (shape: string) => {
    const d = shape.match(/-?\d+/g)!.map(Number), out: [number, number][] = [];
    for (let k = 0, x = 0, y = 0; k < d.length; k += 2) out.push([x += d[k], y += d[k + 1]]);
    return out;
  };
  const inside = (poly: [number, number][], x: number, y: number) => {
    let c = false;
    for (let a = 0, b = poly.length - 1; a < poly.length; b = a++) {
      const [xa, ya] = poly[a], [xb, yb] = poly[b];
      if ((ya > y) !== (yb > y) && x < ((xb - xa) * (y - ya)) / (yb - ya) + xa) c = !c;
    }
    return c;
  };
  const waters = WATERS.map(points);
  /** Fills a province with little ink drawings of its kind of land, clear of borders, lakes and its own label. */
  const scenery = (biome: LevelDef['biome'], shape: string, sx: number, sy: number, w: number, up: number, down: number) => {
    const poly = points(shape), xs = poly.map((q) => q[0]), ys = poly.map((q) => q[1]);
    const x0 = Math.min(...xs), y0 = Math.min(...ys), dx = Math.max(...xs) - x0, dy = Math.max(...ys) - y0;
    let sd = 99 + sx * 131; const rnd = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
    // Mount Ararat, drawn large, belongs to Ayrarat, and so does the one Ark
    const put: [number, number, number][] = biome === 'ark' ? [[562, 232, 2], [405, 192, 3]] : [];
    for (let t = 0; t < 700 && put.length < 42; t++) {
      const x = x0 + rnd() * dx, y = y0 + rnd() * dy, kind = t < 250 ? 0 : 1, m = kind ? 9 : 18;
      if ([[0, 0], [-m, 0], [m, 0], [0, -m], [0, m * 0.6]].some(([a, b]) => !inside(poly, x + a, y + b) || waters.some((q) => inside(q, x + a, y + b)))) continue;
      if (Math.abs(x - sx) < w + m && y - sy > -up && y - sy < down + m) continue;
      if (put.some((q) => Math.hypot(q[0] - x, (q[1] - y) * 1.5) < [31, 20, 62, 42][q[2]] - kind * 6)) continue;
      put.push([x, y, kind]);
    }
    return put.sort((a, b) => a[1] - b[1]).map(([x, y, k]) => `<g transform="translate(${x.toFixed(0)} ${y.toFixed(0)})">${k > 2 ? ARK_INK : k > 1 ? INK.ararat : INK_LAND[biome][k]}</g>`).join('');
  };
  const land: string[] = [], top: string[] = [];
  LEVELS.forEach((l, i) => {
    const own = !!g.progress[l.id], known = own || i === next, { x, y, shape } = lands[i];
    const stars = g.progress[l.id] ?? 0, cls = `${own ? 'own' : ''} ${i === sel ? 'sel' : ''}`;
    // land nobody has reached yet is left blank on the chart
    land.push(`<g class="terr ${cls}" data-act="map-pick" data-i="${i}" role="button" tabindex="0" aria-label="${l.name}, ${l.difficulty}${own ? ', reclaimed' : ''}">
      <path class="land" d="${shape}"/>${known ? `<g class="art">${scenery(l.biome, shape, x, y, l.name.length * 5.5, 32, 48)}</g>` : ''}</g>`);
    top.push(`<g class="terr-top ${cls} ${known ? '' : 'hidden-land'}" data-act="map-pick" data-i="${i}">
      ${i === next ? `<circle class="pulse" cx="${x}" cy="${y}" r="17"/>` : ''}
      ${own ? `<g transform="translate(${x} ${y})"><path class="flag" d="M0 -6V-27h17l-5 5l5 5H0"/><path class="keep" d="M-12 9V-7h4v4h4V-7h8v4h4V-7h4V9Z"/><path class="gate" d="M-3 9V4a3 3 0 0 1 6 0V9Z"/></g>`
        : `<circle class="node" cx="${x}" cy="${y}" r="11"/><text class="num" x="${x}" y="${y + 5}">${known ? i + 1 : '?'}</text>`}
      <text class="tname" x="${x}" y="${y + 28}">${known ? l.name : 'Uncharted'}</text>
      ${known ? `<text class="tstars" x="${x}" y="${y + 44}">${own ? '★'.repeat(stars) + '☆'.repeat(3 - stars) : l.difficulty}</text>` : ''}</g>`);
  });
  const route = 'M' + lands.map((q) => q.x + ' ' + q.y).join(' L');
  const all = [...lands, ...QUIET];
  // the seas are ruled with lines that follow the shore, as old engravers did
  const sea = WATERS.map((w, i) => `<clipPath id="wm-w${i}"><path d="${w}"/></clipPath><g clip-path="url(#wm-w${i})"><path class="water" d="${w}"/>
    ${[19, 17.8, 12, 10.8, 6, 4.8].map((n, k) => `<path class="${k % 2 ? 'gap' : 'ripple'}" stroke-width="${n}" d="${w}"/>`).join('')}</g><path class="coast" d="${w}"/>`).join('');
  // The chart is 1000 x 575; the view adds a margin, and the parchment fills whatever width is left over.
  $('#worldmap').innerHTML = `<svg viewBox="-30 -17 1060 608">
    <filter id="wm-hand" filterUnits="userSpaceOnUse" x="-900" y="-60" width="2800" height="700"><feTurbulence type="fractalNoise" baseFrequency="0.045" numOctaves="2" seed="4"/><feDisplacementMap in="SourceGraphic" scale="4.5" xChannelSelector="R" yChannelSelector="G"/></filter>
    <g filter="url(#wm-hand)">${all.map((q) => `<path class="shore" d="${q.shape}"/>`).join('')}
    ${QUIET.map((q) => `<path class="land quiet" d="${q.shape}"/><g class="art">${scenery(q.biome, q.shape, q.x, q.y, q.name.length * 5, 13, 4)}</g>`).join('')}
    ${land.join('')}${['halo', 'border'].map((c) => all.map((q) => `<path class="${c}" d="${q.shape}"/>`).join('')).join('')}<path class="border sel" d="${lands[sel].shape}"/>${sea}</g>
    <g class="art" transform="translate(222 34) scale(1.5)">${INK.ship}</g>
    <g class="compass" transform="translate(62 500)"><circle r="40"/><circle r="36"/><path d="M-20 -20L4 -4L20 20L-4 4ZM20 -20L4 4L-20 20L-4 -4Z"/><path d="M0 -50L7 -7L40 0L7 7L0 40L-7 7L-40 0L-7 -7Z"/><path class="half" d="M0 -50V0L-7 -7ZM40 0H0L7 -7ZM0 40V0L7 7ZM-40 0H0L-7 7Z"/></g>
    ${LAKES.map(([n, x, y]) => `<text class="lake" x="${x}" y="${y}">Lake<tspan x="${x}" dy="1.1em">${n}</tspan></text>`).join('')}
    ${QUIET.map((q) => `<text class="qname" x="${q.x}" y="${q.y}">${q.name}</text>`).join('')}
    <path class="route" d="${route}"/>${top.join('')}
  </svg>`;
  // A realm with a crossroads offers both roads here as two plain buttons, each with its own stars.
  // Crossroads opens once the classic road is won.
  const l = LEVELS[sel], own = !!g.progress[l.id], st = g.progress[l.id] ?? 0;
  const starRow = (n: number) => `<div class="stars">${[1, 2, 3].map((k) => `<span class="${k <= n ? 'on' : ''}">${I.star}</span>`).join('')}</div>`;
  const crossBtn = l.cross
    ? `<div class="li-road cross"><small>Crossroads · ${1 + l.cross.forks.length} roads</small>${starRow(g.progress[l.id + '+x'] ?? 0)}
        <button class="mbtn" data-act="level" data-i="${sel}" data-x="1" title="${REALM_TEXT[l.id].cross}" ${own ? '' : 'disabled'}>${I.flag}<span>${own ? 'Crossroads' : 'Win Classic first'}</span></button></div>`
    : '';
  const best = g.trials[l.id], held = medalFor(l.id, best ?? 0), aim = nextMedal(l.id, best ?? 0), [bronze, silver, gold] = TRIAL_TIMES[l.id].map(clockText);
  const trialBtn = `<div class="li-road trial"><small>Time Challenge</small>
        <div class="li-best">${best ? `${held ? medalTag(held) : ''}<b>${clockText(best)}</b>` : ''}${aim && !(best && held) ? medalTag(aim.medal, clockText(aim.at)) : ''}</div>
        <button class="mbtn" data-act="level" data-i="${sel}" data-t="1" title="Endless waves on the classic road, ${TRIAL_GAP} seconds apart. Hold out as long as you can: bronze at ${bronze}, silver at ${silver}, gold at ${gold}." ${own ? '' : 'disabled'}>${I.clock}<span>${own ? (best ? 'Beat Your Time' : 'Endless Waves') : 'Win Classic first'}</span></button></div>`;
  $('#lv-info').innerHTML = `<div class="li-text"><small>${REALM_TEXT[l.id].subtitle} · <span class="d-${l.difficulty.toLowerCase()}">${l.difficulty}</span>${own ? ' · Reclaimed' : ''}</small>
    <h4>${l.name}</h4><p>${REALM_TEXT[l.id].desc}</p></div>
    <div class="li-side"><div class="li-road">${l.cross ? '<small>Classic road</small>' : ''}${starRow(st)}
    <button class="mbtn primary" data-act="level" data-i="${sel}" data-x="0">${I.sword}<span>${own ? 'Defend Again' : 'Reclaim'}</span></button></div>${crossBtn}${trialBtn}</div>`;
}

export function renderAbout(g: Game, tab: 'enemies' | 'towers' | 'realms', icons: Icons, rate: (l: TowerLevel) => string) {
  document.querySelectorAll('#about .ab-tabs button').forEach((b) => b.setAttribute('aria-pressed', String(b.classList.toggle('on', (b as HTMLElement).dataset.tab === tab))));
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
      const row = (type: string, mult: number) => { const pct = Math.round((mult - 1) * 100); return `<span class="${pct < 0 ? 'good' : 'bad'}">${DT[type]}<b>${pct > 0 ? '+' : '−'}${Math.abs(pct)}%</b></span>`; };
      // the Dev's heads each halve two kinds of damage, so his list is split by head
      const res = id === 'dev'
        ? DEV_HEADS.map(([name, wards]) => `<em>${name}</em>${wards.map((w) => row(w, 0.5)).join('')}`).join('')
        : Object.entries(e.resist).map(([k, v]) => row(k, v ?? 1)).join('');
      return `<article class="ab-card ${e.boss ? 'boss' : ''}">
        <div class="ab-pic"><img src="${icons.enemies[id]}" alt="${e.name}"/>${e.flying ? '<span class="tag">Flying</span>' : ''}${tag}${res ? `<div class="ab-dmg"><small>Damage taken</small>${res}</div>` : ''}</div>
        <div class="ab-text">${e.boss ? `<small>${home ? 'Guardian of ' + home.name + ' · final wave' : 'Leads wave 10 in every realm'}</small>` : ''}<h4>${e.name}</h4><p>${e.desc}</p>
          ${bar('Health', Math.log(e.hp), maxLog, e.hp.toLocaleString(), 'hp')}
          ${bar('Speed', e.speed, 4.5, e.speed.toFixed(1), 'spd')}
          ${bar('Armor', e.armor, 0.7, Math.round(e.armor * 100) + '%', 'arm')}
          <div class="ab-mini"><span>${I.heart}<b>${e.damage}</b> citadel damage</span><span>${I.coin}<b>${e.gold}</b> bounty</span></div>
          <div class="chips">${e.traits.map((t) => `<span class="chip">${t}</span>`).join('')}</div></div></article>`;
    }).join('');
  } else if (tab === 'towers') {
    // three portraits per tower, rendered the first time this tab opens
    if (!towerLevelPics) towerLevelPics = renderTowerLevels();
    const pics = towerLevelPics;
    html = TOWER_ORDER.map((id) => {
      const d = TOWERS[id];
      const rows = d.levels
        .map((l, i) => `<tr><td><i>${ROMAN[i]}</i></td><td>${I.coin}${l.cost}</td><td>${l.haste ? '+' + Math.round(l.haste * 100) + '%' : l.damage}</td><td>${l.range}</td><td>${rate(l)}</td><td class="note">${l.note}</td></tr>`)
        .join('');
      return `<article class="ab-card wide" style="--tc:${d.color}">
        <div class="ab-levels">${pics[id].map((u, i) => `<figure><img src="${u}" alt="${d.name} level ${ROMAN[i]}"/><figcaption>Level ${ROMAN[i]}</figcaption></figure>`).join('')}</div>
        <div class="ab-text"><h4>${d.name} <small>${d.role}</small></h4><p>${d.desc}</p>
          <div class="chips">${d.support ? `<span class="chip" style="color:${d.color}">Support</span><span class="chip">Does not attack</span>` : `<span class="chip" style="color:${d.color}">${DT[d.damageType]} damage</span>${d.hitsGround ? '<span class="chip">Hits ground</span>' : ''}${d.hitsAir ? '<span class="chip">Hits air</span>' : '<span class="chip bad">Cannot hit air</span>'}`}<span class="chip">Hotkey ${d.hotkey}</span></div>
          <table class="ab-table"><thead><tr><th></th><th>Cost</th><th>Damage</th><th>Range</th><th>Attacks</th><th>Upgrade</th></tr></thead><tbody>${rows}</tbody></table></div></article>`;
    }).join('');
  } else {
    if (!citadelPics) citadelPics = renderCitadels();
    const pics = citadelPics;
    html = LEVELS.map((l, i) => {
      const p = l.palette, own = g.progress[l.id] ?? 0, cit = CITADELS[l.biome];
      return `<article class="ab-card realm">
        <div class="ab-art" style="background:linear-gradient(180deg,${hex(p.skyTop)} 0%,${hex(p.skyHorizon)} 56%,${hex(p.grassB)} 56%,${hex(p.grassA)} 100%)">
          <svg viewBox="0 0 200 110" preserveAspectRatio="none"><path d="M0 62 L28 38 L52 58 L84 26 L118 60 L150 34 L176 56 L200 42 L200 62Z" fill="${hex(p.rock)}" opacity=".8"/>
          <path d="M-5 104 C40 70 70 108 110 84 S170 66 205 80" fill="none" stroke="${hex(p.road)}" stroke-width="7" stroke-linecap="round"/>
          <path d="M124 110 C116 92 136 84 128 62" fill="none" stroke="${hex(p.water)}" stroke-width="5" opacity=".9"/></svg>
          <span class="num">${i + 1}</span><span class="diff d-${l.difficulty.toLowerCase()}">${l.difficulty}</span></div>
        <div class="ab-text"><small>${REALM_TEXT[l.id].subtitle}</small><h4>${l.name}</h4><p>${REALM_TEXT[l.id].desc}</p>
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

/** The Controls dialog. */
export function helpHtml() {
  const row = (k: string, v: string) => `<div><kbd>${k}</kbd><span>${v}</span></div>`;
  return `<h3>Controls</h3><div class="keys">
      ${row('Left drag', 'Pan the camera')}${row('Right drag', 'Rotate the camera')}${row('Wheel', 'Zoom in and out')}${row('W A S D', 'Pan')}${row('Q / E', 'Rotate')}
      ${row(`1 – ${TOWER_ORDER.length}`, 'Choose a tower to build')}${row('Shift + click', 'Build several in a row')}${row('U', 'Upgrade selected tower')}${row('X', 'Sell selected tower')}
      ${row('T', 'Cycle targeting priority')}${row('C', 'Centre on selection')}${row('H', 'Reset the camera')}${row('Space', 'Call the next wave')}${row('F', 'Toggle 2× speed')}${row('P', 'Pause')}${row('Esc', 'Cancel / menu')}
      </div><button class="mbtn small" data-act="close"><span>Done</span></button>`;
}

/** The Credits dialog. */
export function creditsHtml() {
  return `<h3>Credits</h3>
      <div class="cred"><p><b>Aegis of Hayq</b><br/>A 3D tower defense for the browser</p>
      <p><small>Design, code, models, effects and score</small><br/>Built with Claude</p>
      <p><small>Rendering</small><br/>Three.js · WebGL</p>
      <p><small>Audio</small><br/>Synthesised live with the Web Audio API</p>
      <p><small>Typefaces</small><br/>Cinzel · EB Garamond</p>
      <p class="fine">Every model, texture and sound in this game is generated as you play. The logo is the only picture it loads.</p></div>
      <button class="mbtn small" data-act="close"><span>Close</span></button>`;
}

/** The Settings dialog, showing the current values. */
export function settingsHtml(s: Game['settings']) {
  const slider = (k: 'master' | 'sfx' | 'music', label: string, icon: string) =>
    `<label class="sl">${icon}<span>${label}</span><input type="range" min="0" max="100" value="${Math.round(s[k] * 100)}" data-k="${k}"/><b>${Math.round(s[k] * 100)}</b></label>`;
  const tog = (k: 'bloom' | 'cinematic' | 'dmgNumbers' | 'adaptive' | 'fps', label: string, sub: string) =>
    `<button class="tog ${(k === 'adaptive' ? s.adaptive !== false : s[k]) ? 'on' : ''}" role="switch" aria-checked="${!!(k === 'adaptive' ? s.adaptive !== false : s[k])}" data-act="toggle" data-k="${k}"><div><span>${label}</span><small>${sub}</small></div><i></i></button>`;
  return `<h3>Settings</h3>
      <h5>Audio</h5>${slider('master', 'Master', I.speaker)}${slider('sfx', 'Effects', I.spark)}${slider('music', 'Music', I.note)}
      <h5>Graphics</h5>
      <div class="seg"><span>Shadows</span>${(['off', 'low', 'high'] as const).map((v) => `<button data-act="shadows" data-v="${v}" class="${s.shadows === v ? 'on' : ''}" aria-pressed="${s.shadows === v}">${v === 'low' ? 'Standard' : v === 'off' ? 'Off' : 'High'}</button>`).join('')}</div>
      ${tog('bloom', 'Bloom glow', 'Soft glow on magic, fire and lightning')}
      ${tog('adaptive', 'Adaptive resolution', 'Lowers render resolution when the frame rate drops')}
      ${tog('fps', 'Frame-rate counter', 'Shows frames per second in the corner')}
      <h5>Gameplay</h5>
      ${tog('cinematic', 'Cinematic wave camera', 'Sweep to the portal when a boss arrives')}
      ${tog('dmgNumbers', 'Damage numbers', 'Floating numbers on every hit')}
      <button class="mbtn small" data-act="close"><span>Done</span></button>`;
}

/** The end of a Time Challenge. */
export function trialEndHtml(g: Game) {
  const st = g.stats, r = g.trialResult!;
  const id = g.level.id, aim = nextMedal(id, r.time);
  const stat = (l: string, v: string) => `<div><b>${v}</b><span>${l}</span></div>`;
  const row = (m: Medal, t: number) => `<div class="tt-row ${r.time >= t ? 'on' : ''}">${medalTag(m)}<b>${clockText(t)}</b></div>`;
  return `<div class="end ${r.medal ? 'won' : 'lost'}">
    <div class="crest">${r.medal ? I.clock : I.skull}</div>
    <h3>${r.medal ? 'A Stand to Remember' : 'The Citadel Has Fallen'}</h3>
    <p class="sub">${g.level.name} held until wave ${g.wave}</p>
    <div class="tt-time">${clockText(r.time)}${r.record ? '<em>New best</em>' : ''}</div>
    <div class="tt-rows">${MEDALS.map((m, i) => row(m, TRIAL_TIMES[id][i])).join('')}</div>
    <p class="sub">${aim ? `${Math.ceil(aim.at - r.time)} more seconds would earn ${aim.medal}.` : r.record ? 'Gold, and a new record. How much longer can you hold?' : `Your record stands at ${clockText(r.best!)}.`}</p>
    <div class="endstats">${stat('Waves faced', String(g.wave))}${stat('Enemies slain', String(st.kills))}${stat('Gold earned', st.earned.toLocaleString())}${stat('Towers built', String(st.built))}${stat('Best time', clockText(g.trials[id]))}</div>
    <div class="mrow"><button class="mbtn primary" data-act="restart">${I.restart}<span>Try Again</span></button>
    <button class="mbtn" data-act="to-map">${I.flag}<span>World Map</span></button>
    <button class="mbtn" data-act="quit">${I.back}<span>Main Menu</span></button></div></div>`;
}

/** Victory or defeat. */
export function endHtml(g: Game) {
  const won = g.phase === 'won', st = g.stats;
  const stars = won ? g.stars : 0;
  const stat = (l: string, v: string) => `<div><b>${v}</b><span>${l}</span></div>`;
  // after a win on the classic road, the realm's crossroads is the first thing on offer
  const offerX = won && !g.cross && !!LEVELS[g.levelIndex].cross;
  return `<div class="end ${won ? 'won' : 'lost'}">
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
    <button class="mbtn" data-act="quit">${I.back}<span>Main Menu</span></button></div></div>`;
}
