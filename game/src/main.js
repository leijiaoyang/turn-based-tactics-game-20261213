// Bannerfall Tactics — game state and turn flow. Owns the squad, the
// mission lifecycle, player commands (select / move / attack / heal /
// wait / undo / end turn), animated combat resolution, the enemy phase,
// objectives, scoring and campaign progress.

import { MISSIONS, PLAYER_SQUAD, CLASSES } from './config.js';
import {
  reachableTiles, pathTo, canTargetFrom, threatTiles, shrineTile, unitAt,
} from './board.js';
import { forecast, rollStrike } from './combat.js';
import { planEnemyUnit, enemyOrder } from './ai.js';
import { SoundBank } from './audio.js';
import { drawGame, tileCenter } from './render.js';
import { attachInput } from './input.js';
import { applyShot } from './shots.js';
import { makeRng, clamp, lerp, easeInOut, keyOf } from './random.js';

const params = new URLSearchParams(location.search);
const SEED = Number(params.get('seed')) || 20261213;
const FAST = params.has('fast');
const ANIM = FAST ? 0.06 : 1;

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const sound = new SoundBank();

let nextId = 1;
function makeUnit(side, cls, name, x, y, boss = false) {
  const c = CLASSES[cls];
  const { px, py } = tileCenter(x, y);
  return {
    id: nextId++, side, cls, name, x, y, px, py, boss,
    hp: c.hp, maxHp: c.hp, move: c.move, range: c.range, dmg: c.dmg,
    armour: c.armour, hit: c.hit, crit: c.crit, splash: c.splash,
    heal: c.heal, alive: true, moved: false, acted: false, flashUntil: 0,
  };
}

const G = {
  screen: 'title',
  missionIdx: 0,
  mission: MISSIONS[0],
  map: MISSIONS[0].map,
  objective: MISSIONS[0].objective,
  shrine: shrineTile(MISSIONS[0].map),
  units: [],
  turn: 1,
  phase: 'player',
  selectedId: null,
  cursor: { x: 2, y: 4 },
  mouse: null,
  reachable: null,
  targets: [],
  threat: [],
  hoverPath: null,
  undoMove: null,
  busy: false,
  help: false,
  paused: false,
  muted: false,
  log: [],
  floaters: [],
  particles: [],
  projectiles: [],
  banner: null,
  time: 0,
  score: 0,
  unlocked: 0,
  stats: { kills: 0, dealt: 0, taken: 0, renown: 0 },
  rng: makeRng(SEED),
  seed: SEED,
};

try {
  const saved = JSON.parse(localStorage.getItem('bannerfall') || 'null');
  if (saved) {
    G.unlocked = clamp(saved.unlocked | 0, 0, MISSIONS.length - 1);
    G.score = saved.score | 0;
  }
} catch { /* storage unavailable: play without persistence */ }

function saveProgress() {
  try {
    localStorage.setItem('bannerfall',
      JSON.stringify({ unlocked: G.unlocked, score: G.score }));
  } catch { /* ignore */ }
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms * ANIM));
const byId = (id) => G.units.find((u) => u.id === id) || null;
const living = (side) => G.units.filter((u) => u.alive && u.side === side);

function log(line) {
  G.log.push(line);
  if (G.log.length > 40) G.log.shift();
}

function showBanner(title, sub, enemy = false, span = 1500) {
  G.banner = { title, sub, enemy, span: span * ANIM, until: G.time + span * ANIM };
}

function floater(x, y, str, color, size = 21) {
  const { px, py } = tileCenter(x, y);
  G.floaters.push({
    x: px, y: py - 34, str, color, size, life: 1150, maxLife: 1150,
  });
}

function burst(x, y, color, count = 14, speed = 130) {
  const { px, py } = tileCenter(x, y);
  for (let i = 0; i < count; i++) {
    const angle = G.rng.range(0, Math.PI * 2);
    const v = G.rng.range(speed * 0.3, speed);
    G.particles.push({
      x: px, y: py - 8, vx: Math.cos(angle) * v, vy: Math.sin(angle) * v - 50,
      r: G.rng.range(1.8, 4.2), color, life: G.rng.range(380, 760),
      maxLife: 760,
    });
  }
}

// ---------------------------------------------------------------- missions
function loadMission(idx, { toTitle = false } = {}) {
  const mission = MISSIONS[idx];
  G.missionIdx = idx;
  G.mission = mission;
  G.map = mission.map;
  G.objective = mission.objective;
  G.shrine = shrineTile(mission.map);
  G.turn = 1;
  G.phase = 'player';
  G.selectedId = null;
  G.reachable = null;
  G.targets = [];
  G.threat = [];
  G.hoverPath = null;
  G.undoMove = null;
  G.busy = false;
  G.paused = false;
  G.floaters = [];
  G.particles = [];
  G.projectiles = [];
  G.stats = { kills: 0, dealt: 0, taken: 0, renown: 0 };
  G.rng = makeRng(SEED + idx * 7919);
  nextId = 1;
  G.units = PLAYER_SQUAD.map((member, i) => makeUnit(
    'player', member.cls, member.name,
    mission.playerStart[i][0], mission.playerStart[i][1]));
  for (const e of mission.enemies) {
    G.units.push(makeUnit('enemy', e.cls, e.name, e.at[0], e.at[1], !!e.boss));
  }
  G.log = [];
  log(mission.title + ' — ' + mission.place + '.');
  log('Objective: ' + mission.objective.text + '.');
  log('Select a teal unit to begin. Blue tiles move, red tiles strike.');
  G.cursor = { x: G.units[0].x, y: G.units[0].y };
  G.screen = toTitle ? 'title' : 'playing';
  if (!toTitle) {
    showBanner(mission.title.replace(/^Mission \d+ — /, '').toUpperCase(),
      mission.objective.text + ' · Turn 1');
    sound.turnHorn(false);
  }
}

function addReinforcements(wave) {
  for (const e of wave.units) {
    if (unitAt(G.units, e.at[0], e.at[1])) continue;
    const u = makeUnit('enemy', e.cls, e.name, e.at[0], e.at[1]);
    G.units.push(u);
    burst(u.x, u.y, '#e05252', 16, 110);
  }
  log('Enemy reinforcements arrive from the east!');
  showBanner('REINFORCEMENTS', 'More Ashen troops enter the field', true, 1300);
  sound.turnHorn(true);
}

// ---------------------------------------------------------------- selection
function refreshTargets(unit) {
  G.targets = [];
  if (!unit || unit.acted) return;
  for (const other of G.units) {
    if (!other.alive || other.id === unit.id) continue;
    const wantsHeal = unit.heal > 0 && other.side === unit.side &&
      other.hp < other.maxHp;
    const wantsHit = other.side !== unit.side;
    if ((wantsHeal || wantsHit) &&
        canTargetFrom(G.map, unit, unit.x, unit.y, other)) {
      G.targets.push(other.id);
    }
  }
}

function selectUnit(unit, { silent = false } = {}) {
  G.selectedId = unit ? unit.id : null;
  G.hoverPath = null;
  if (!unit) {
    G.reachable = null;
    G.targets = [];
    return;
  }
  G.cursor = { x: unit.x, y: unit.y };
  G.reachable = unit.moved || unit.acted
    ? new Map([[keyOf(unit.x, unit.y), { x: unit.x, y: unit.y, cost: 0, prev: null }]])
    : reachableTiles(G.map, G.units, unit);
  refreshTargets(unit);
  if (!silent) sound.select();
}

function deselect() {
  selectUnit(null, { silent: true });
  G.threat = [];
}

function firstReadyUnit() {
  return living('player').find((u) => !u.acted) || null;
}

// ---------------------------------------------------------------- animation
async function animateMove(unit, path) {
  sound.moveStep();
  for (let i = 1; i < path.length; i++) {
    const from = tileCenter(path[i - 1].x, path[i - 1].y);
    const to = tileCenter(path[i].x, path[i].y);
    const dur = 150 * ANIM;
    const t0 = performance.now();
    await new Promise((resolve) => {
      const step = (now) => {
        const t = clamp((now - t0) / dur, 0, 1);
        const e = easeInOut(t);
        unit.px = lerp(from.px, to.px, e);
        unit.py = lerp(from.py, to.py, e) - Math.sin(t * Math.PI) * 5;
        if (t < 1) requestAnimationFrame(step);
        else resolve();
      };
      requestAnimationFrame(step);
    });
    unit.x = path[i].x;
    unit.y = path[i].y;
    if (i % 2 === 0) sound.moveStep();
  }
  const end = tileCenter(unit.x, unit.y);
  unit.px = end.px;
  unit.py = end.py;
}

async function animateProjectile(attacker, defender, color, radius = 4) {
  const from = tileCenter(attacker.x, attacker.y);
  const to = tileCenter(defender.x, defender.y);
  const dur = 300 * ANIM;
  const t0 = performance.now();
  const shot = { x: from.px, y: from.py - 18, vx: 0, vy: 0, color, r: radius };
  G.projectiles.push(shot);
  await new Promise((resolve) => {
    const step = (now) => {
      const t = clamp((now - t0) / dur, 0, 1);
      const nx = lerp(from.px, to.px, t);
      const ny = lerp(from.py - 18, to.py - 14, t) - Math.sin(t * Math.PI) * 34;
      shot.vx = (nx - shot.x) / 16 * 1000;
      shot.vy = (ny - shot.y) / 16 * 1000;
      shot.x = nx;
      shot.y = ny;
      if (t < 1) requestAnimationFrame(step);
      else resolve();
    };
    requestAnimationFrame(step);
  });
  G.projectiles = G.projectiles.filter((p) => p !== shot);
}

async function animateLunge(attacker, defender) {
  const home = tileCenter(attacker.x, attacker.y);
  const target = tileCenter(defender.x, defender.y);
  const dx = (target.px - home.px) * 0.34;
  const dy = (target.py - home.py) * 0.34;
  const dur = 130 * ANIM;
  for (const [fx, fy, tx, ty] of [[0, 0, dx, dy], [dx, dy, 0, 0]]) {
    const t0 = performance.now();
    await new Promise((resolve) => {
      const step = (now) => {
        const t = clamp((now - t0) / dur, 0, 1);
        attacker.px = home.px + lerp(fx, tx, easeInOut(t));
        attacker.py = home.py + lerp(fy, ty, easeInOut(t));
        if (t < 1) requestAnimationFrame(step);
        else resolve();
      };
      requestAnimationFrame(step);
    });
  }
  attacker.px = home.px;
  attacker.py = home.py;
}

// ---------------------------------------------------------------- combat
function applyDamage(target, dmg, source) {
  target.hp = Math.max(0, target.hp - dmg);
  target.flashUntil = G.time + 220;
  if (target.side === 'enemy') G.stats.dealt += dmg;
  else G.stats.taken += dmg;
  if (target.hp <= 0 && target.alive) {
    target.alive = false;
    burst(target.x, target.y, target.side === 'player' ? '#35c4b5' : '#e05252', 26, 170);
    floater(target.x, target.y, target.boss ? 'VESSKAR FALLS!' : 'FALLEN',
      '#ffd76e', target.boss ? 27 : 21);
    log(target.name + ' (' + CLASSES[target.cls].label + ') is defeated!');
    sound.death();
    if (target.side === 'enemy') {
      G.stats.kills++;
      G.stats.renown += target.boss ? 60 : 12;
    }
    if (G.selectedId === target.id) deselect();
  }
  void source;
}

async function resolveAttack(attacker, defender, { counter = false } = {}) {
  const ranged = Math.abs(attacker.x - defender.x) +
    Math.abs(attacker.y - defender.y) > 1;
  if (attacker.splash) sound.spell();
  else if (ranged) sound.bow();
  else sound.sword();
  if (ranged || attacker.splash) {
    await animateProjectile(attacker, defender,
      attacker.splash ? '#ffb347' : '#f3ead2', attacker.splash ? 7 : 3.6);
  } else {
    await animateLunge(attacker, defender);
  }
  const result = rollStrike(G.rng, G.map, attacker, defender);
  if (!result.hit) {
    floater(defender.x, defender.y, 'MISS', '#d8d2c2', 20);
    log(`${attacker.name} strikes at ${defender.name} — missed (${result.cover}).`);
    sound.miss();
    await sleep(340);
    return result;
  }
  let dmg = result.dmg;
  if (counter) dmg = Math.max(1, Math.floor(dmg / 2));
  if (result.crit) sound.crit(); else sound.hurt();
  burst(defender.x, defender.y, result.crit ? '#ffd76e' : '#e88a5a',
    result.crit ? 22 : 13, 150);
  floater(defender.x, defender.y,
    (result.crit ? 'CRIT ' : '') + '-' + dmg,
    result.crit ? '#ffd76e' : '#ffb0a0', result.crit ? 27 : 23);
  log(`${attacker.name} hits ${defender.name} for ${dmg}` +
    (result.crit ? ' — a critical blow!' : '.'));
  applyDamage(defender, dmg, attacker);
  // Splash: neighbours of the target tile burn too, friend or foe.
  if (attacker.splash && !counter) {
    for (const other of [...G.units]) {
      if (!other.alive || other.id === defender.id || other.id === attacker.id) continue;
      if (Math.abs(other.x - defender.x) + Math.abs(other.y - defender.y) !== 1) continue;
      floater(other.x, other.y, '-' + attacker.splash, '#ffb347', 19);
      burst(other.x, other.y, '#ffb347', 10, 110);
      log(`${other.name} is caught in the splash for ${attacker.splash}.`);
      applyDamage(other, attacker.splash, attacker);
    }
  }
  await sleep(420);
  return result;
}

async function performAttack(attacker, defender) {
  const fc = forecast(G.map, attacker, defender);
  void fc;
  const result = await resolveAttack(attacker, defender);
  attacker.acted = true;
  attacker.moved = true;
  // Counterattack: a surviving defender who can reach the attacker answers.
  if (defender.alive && result.hit &&
      canTargetFrom(G.map, defender, defender.x, defender.y, attacker)) {
    log(defender.name + ' counterattacks!');
    await sleep(220);
    await resolveAttack(defender, attacker, { counter: true });
  }
}

async function performHeal(cleric, ally) {
  sound.heal();
  await animateProjectile(cleric, ally, '#7dffb0', 5);
  const amount = Math.min(cleric.heal, ally.maxHp - ally.hp);
  ally.hp += amount;
  burst(ally.x, ally.y, '#7dffb0', 18, 90);
  floater(ally.x, ally.y, '+' + amount, '#7dffb0', 24);
  log(`${cleric.name} heals ${ally.name} for ${amount}.`);
  cleric.acted = true;
  cleric.moved = true;
  await sleep(380);
}

// ---------------------------------------------------------------- objectives
function checkEnd() {
  if (G.screen !== 'playing') return true;
  const players = living('player').length;
  const enemies = living('enemy').length;
  if (players === 0) {
    finishMission(false, 'The squad has fallen.');
    return true;
  }
  if (enemies === 0) {
    finishMission(true, 'Every enemy is routed.');
    return true;
  }
  return false;
}

function checkSeize(unit) {
  if (G.objective.kind !== 'seize' || !G.shrine) return false;
  if (unit.side === 'player' && unit.x === G.shrine.x && unit.y === G.shrine.y) {
    log(unit.name + ' raises the banner over the shrine!');
    finishMission(true, 'The banner shrine is seized.');
    return true;
  }
  return false;
}

function finishMission(won, reason) {
  if (G.screen !== 'playing') return;
  G.screen = won ? 'victory' : 'defeat';
  G.busy = false;
  deselect();
  if (won) {
    const parBonus = Math.max(0, (G.mission.par - G.turn + 1)) * 8;
    const survivorBonus = living('player').length * 6;
    G.stats.renown += 40 + parBonus + survivorBonus;
    G.score += G.stats.renown;
    if (G.missionIdx === G.unlocked && G.unlocked < MISSIONS.length - 1) {
      G.unlocked++;
    }
    saveProgress();
    sound.victory();
    log('Victory — ' + reason);
  } else {
    sound.defeat();
    log('Defeat — ' + reason);
  }
}

// ---------------------------------------------------------------- player flow
async function afterPlayerAction(unit) {
  G.undoMove = null;
  if (checkEnd()) return;
  if (unit && checkSeize(unit)) return;
  const next = firstReadyUnit();
  if (next) selectUnit(next, { silent: true });
  else deselect();
  G.busy = false;
}

async function moveSelectedTo(unit, x, y) {
  const path = pathTo(G.reachable, x, y);
  if (path.length <= 1) return;
  G.busy = true;
  G.undoMove = { unitId: unit.id, x: unit.x, y: unit.y };
  G.hoverPath = null;
  await animateMove(unit, path);
  unit.moved = true;
  log(`${unit.name} moves to ${'ABCDEFGHIJKL'[x]}${y + 1}.`);
  selectUnit(unit, { silent: true });
  G.busy = false;
  if (G.targets.length === 0) {
    // Nothing to strike: stay selected so Wait/Undo remain one click away.
    log(unit.name + ' has no target in range — Wait (Q) or Undo (U).');
  }
}

async function actOnTarget(unit, target) {
  G.busy = true;
  G.targets = [];
  G.reachable = null;
  if (target.side === unit.side) await performHeal(unit, target);
  else await performAttack(unit, target);
  await afterPlayerAction(unit);
}

const actions = {
  unlockAudio() {
    sound.ensure();
    if (sound.ctx && sound.ctx.state === 'suspended') sound.ctx.resume();
  },
  hoverTile(x, y) {
    G.cursor = { x, y };
    const unit = unitAt(G.units, x, y);
    // Enemy threat preview while nothing is selected.
    if (G.screen === 'playing' && !G.selectedId && unit && unit.side === 'enemy') {
      G.threat = threatTiles(G.map, unit, unit.x, unit.y);
    } else if (G.selectedId) {
      G.threat = [];
    }
    const sel = byId(G.selectedId);
    if (sel && G.reachable && G.reachable.has(keyOf(x, y)) &&
        !(x === sel.x && y === sel.y)) {
      G.hoverPath = pathTo(G.reachable, x, y);
    } else {
      G.hoverPath = null;
    }
  },
  clickTile(x, y) {
    if (G.screen !== 'playing' || G.phase !== 'player' || G.busy ||
        G.help || G.paused) return;
    G.cursor = { x, y };
    const clicked = unitAt(G.units, x, y);
    const sel = byId(G.selectedId);
    if (sel && clicked && G.targets.includes(clicked.id)) {
      void actOnTarget(sel, clicked);
      return;
    }
    if (clicked && clicked.side === 'player') {
      if (clicked.acted) {
        log(clicked.name + ' has already acted this turn.');
        sound.cancel();
        return;
      }
      G.undoMove = null;
      selectUnit(clicked);
      return;
    }
    if (sel && !sel.moved && G.reachable && G.reachable.has(keyOf(x, y)) &&
        !(x === sel.x && y === sel.y)) {
      void moveSelectedTo(sel, x, y);
      return;
    }
    if (clicked && clicked.side === 'enemy') {
      G.threat = threatTiles(G.map, clicked, clicked.x, clicked.y);
      sound.select();
      return;
    }
    deselect();
  },
  cancel() {
    if (G.help) { G.help = false; return; }
    if (G.paused) { G.paused = false; return; }
    deselect();
    sound.cancel();
  },
  cycleUnit() {
    if (G.screen !== 'playing' || G.phase !== 'player' || G.busy) return;
    const ready = living('player').filter((u) => !u.acted);
    if (!ready.length) return;
    const idx = ready.findIndex((u) => u.id === G.selectedId);
    selectUnit(ready[(idx + 1) % ready.length]);
  },
  waitUnit() {
    const sel = byId(G.selectedId);
    if (!sel || G.busy || G.phase !== 'player' || sel.acted) return;
    sel.acted = true;
    sel.moved = true;
    log(sel.name + ' holds position.');
    sound.confirm();
    void afterPlayerAction(sel);
  },
  undoMove() {
    if (!G.undoMove || G.busy) return;
    const unit = byId(G.undoMove.unitId);
    if (!unit || unit.acted) return;
    unit.x = G.undoMove.x;
    unit.y = G.undoMove.y;
    const { px, py } = tileCenter(unit.x, unit.y);
    unit.px = px;
    unit.py = py;
    unit.moved = false;
    G.undoMove = null;
    log(unit.name + ' retraces their steps.');
    sound.cancel();
    selectUnit(unit, { silent: true });
  },
  endTurn() {
    if (G.screen !== 'playing' || G.phase !== 'player' || G.busy) return;
    void enemyPhase();
  },
  restart() {
    if (G.screen === 'title') return;
    loadMission(G.missionIdx);
  },
  toggleHelp(force) {
    G.help = force !== undefined ? force : !G.help;
    sound.select();
  },
  togglePause(force) {
    if (G.screen !== 'playing') return;
    G.paused = force !== undefined ? force : !G.paused;
    sound.select();
  },
  pressButton(id) {
    actions.unlockAudio();
    if (id.startsWith('mission')) {
      const idx = Number(id.slice(7));
      if (idx <= G.unlocked) loadMission(idx);
      return;
    }
    switch (id) {
      case 'endTurn': actions.endTurn(); break;
      case 'wait': actions.waitUnit(); break;
      case 'undo': actions.undoMove(); break;
      case 'help': actions.toggleHelp(true); break;
      case 'closeHelp': actions.toggleHelp(false); break;
      case 'mute':
        G.muted = sound.toggleMute();
        log(G.muted ? 'Sound muted.' : 'Sound on.');
        break;
      case 'resume': actions.togglePause(false); break;
      case 'restart': case 'replay': loadMission(G.missionIdx); break;
      case 'next': loadMission(Math.min(G.missionIdx + 1, MISSIONS.length - 1)); break;
      case 'title': loadMission(G.missionIdx, { toTitle: true }); break;
      default: break;
    }
  },
};

// ---------------------------------------------------------------- enemy flow
async function enemyPhase() {
  G.phase = 'enemy';
  G.busy = true;
  deselect();
  showBanner('ENEMY TURN', 'The Ashen host moves', true, 1150);
  sound.turnHorn(true);
  log('— Enemy turn ' + G.turn + ' —');
  await sleep(750);
  for (const wave of G.mission.reinforcements) {
    if (wave.turn === G.turn) {
      addReinforcements(wave);
      await sleep(650);
    }
  }
  for (const unit of enemyOrder(G)) {
    if (!unit.alive || G.screen !== 'playing') continue;
    const plan = planEnemyUnit(G, unit);
    G.cursor = { x: unit.x, y: unit.y };
    await sleep(180);
    if (plan.toX !== unit.x || plan.toY !== unit.y) {
      const reachable = reachableTiles(G.map, G.units, unit);
      const path = pathTo(reachable, plan.toX, plan.toY);
      if (path.length > 1) await animateMove(unit, path);
      else { unit.x = plan.toX; unit.y = plan.toY; }
      const { px, py } = tileCenter(unit.x, unit.y);
      unit.px = px;
      unit.py = py;
    }
    unit.moved = true;
    const target = plan.targetId ? byId(plan.targetId) : null;
    if (target && target.alive &&
        canTargetFrom(G.map, unit, unit.x, unit.y, target)) {
      await performAttack(unit, target);
    } else {
      log(unit.name + ' advances.');
      await sleep(160);
    }
    unit.acted = true;
    if (checkEnd()) return;
    await sleep(140);
  }
  // Objective checks at the close of the enemy turn.
  if (G.objective.kind === 'defend' && G.shrine) {
    const occupier = unitAt(G.units, G.shrine.x, G.shrine.y);
    if (occupier && occupier.side === 'enemy') {
      finishMission(false, 'The enemy holds the shrine.');
      return;
    }
    if (G.turn >= G.objective.turns) {
      finishMission(true, 'The shrine held for ' + G.objective.turns + ' turns.');
      return;
    }
  }
  G.turn++;
  G.phase = 'player';
  G.busy = false;
  for (const u of G.units) { u.moved = false; u.acted = false; }
  showBanner('YOUR TURN', 'Turn ' + G.turn + ' · ' + G.mission.objective.text,
    false, 1150);
  sound.turnHorn(false);
  log('— Your turn ' + G.turn + ' —');
  const first = firstReadyUnit();
  if (first) selectUnit(first, { silent: true });
}

// ---------------------------------------------------------------- main loop
let lastNow = performance.now();
function frame(now) {
  const dt = Math.min(50, now - lastNow);
  lastNow = now;
  G.time = now;
  for (const f of G.floaters) {
    f.y -= dt * 0.045;
    f.life -= dt;
  }
  G.floaters = G.floaters.filter((f) => f.life > 0);
  for (const p of G.particles) {
    p.x += p.vx * dt / 1000;
    p.y += p.vy * dt / 1000;
    p.vy += 260 * dt / 1000;
    p.life -= dt;
  }
  G.particles = G.particles.filter((p) => p.life > 0);
  drawGame(ctx, G);
  requestAnimationFrame(frame);
}

// Boot: stage mission 1 behind the title, or a screenshot preset.
loadMission(0, { toTitle: true });
attachInput(canvas, G, actions);
const shot = params.get('shot');
if (shot) applyShot(G, { loadMission, selectUnit, log, floater, burst }, shot);
requestAnimationFrame(frame);

// Test hooks: the playtest drives the same actions a player would.
window.__bannerfall = {
  G, actions, loadMission, selectUnit,
  state: () => ({
    screen: G.screen, phase: G.phase, turn: G.turn, busy: G.busy,
    missionIdx: G.missionIdx, selectedId: G.selectedId,
    targets: [...G.targets],
    reachable: G.reachable ? [...G.reachable.keys()] : [],
    units: G.units.map((u) => ({
      id: u.id, side: u.side, cls: u.cls, name: u.name,
      x: u.x, y: u.y, hp: u.hp, alive: u.alive,
      moved: u.moved, acted: u.acted,
    })),
    log: [...G.log],
  }),
};
