// Enemy decision-making. For each enemy unit the planner scores every
// reachable tile combined with every action available from it (attack,
// splash placement, or simply advancing), then picks the best. Scores
// weigh expected damage, kills, finishing the wounded, terrain cover,
// objective pressure and how exposed the tile leaves the unit — so the
// enemy visibly uses forests, focus-fires, and races for the shrine.

import { reachableTiles, canTargetFrom, terrainAt, charAt } from './board.js';
import { forecast } from './combat.js';
import { manhattan } from './random.js';

function exposureAt(state, unit, x, y) {
  // Rough incoming threat: player units who could reach this tile next turn.
  let threat = 0;
  for (const foe of state.units) {
    if (!foe.alive || foe.side === unit.side) continue;
    const reach = foe.move + foe.range[1];
    if (manhattan(x, y, foe.x, foe.y) <= reach) threat += foe.dmg * 0.55;
  }
  return threat;
}

function tileScore(state, unit, x, y) {
  const terrain = terrainAt(state.map, x, y);
  let score = terrain.def * 1.6 + terrain.evade * 0.06;
  if (charAt(state.map, x, y) === 'H' && unit.range[1] >= 2) score += 2.2;
  score -= exposureAt(state, unit, x, y) * (unit.hp <= 10 ? 0.5 : 0.22);
  // Objective pressure: on a defend map the shrine is the prize; on a
  // seize map the enemy guards it rather than wandering off.
  if (state.shrine) {
    const d = manhattan(x, y, state.shrine.x, state.shrine.y);
    if (state.objective.kind === 'defend') score += Math.max(0, 14 - d * 2.2);
    if (x === state.shrine.x && y === state.shrine.y &&
        state.objective.kind === 'defend') score += 60;
    if (state.objective.kind === 'seize') score += Math.max(0, 8 - d * 1.1);
  }
  return score;
}

function attackScore(state, unit, x, y, target) {
  const fc = forecast(state.map, unit, target, x, y);
  let score = fc.expected * 3.1;
  if (fc.lethal) score += 26 + target.dmg; // remove a threat outright
  if (target.hp <= unit.dmg) score += 7; // finish the wounded
  if (target.cls === 'cleric') score += 6; // silence the healer
  if (target.cls === 'mage' || target.cls === 'archer') score += 3.5;
  if (fc.counter) score -= (fc.counter.hit / 100) * fc.counter.dmg * 1.7;
  if (unit.splash) {
    // Value the splash: every other player beside the target counts.
    for (const other of state.units) {
      if (!other.alive || other.id === target.id) continue;
      if (manhattan(other.x, other.y, target.x, target.y) !== 1) continue;
      score += other.side !== unit.side ? unit.splash * 2.4 : -unit.splash * 3;
    }
  }
  return score;
}

// Returns {toX, toY, targetId|null} for one enemy unit.
export function planEnemyUnit(state, unit) {
  const reachable = reachableTiles(state.map, state.units, unit);
  const foes = state.units.filter((u) => u.alive && u.side !== unit.side);
  let best = null;
  const consider = (plan) => {
    if (!best || plan.score > best.score) best = plan;
  };
  for (const node of reachable.values()) {
    const base = tileScore(state, unit, node.x, node.y);
    let attacked = false;
    for (const foe of foes) {
      if (!canTargetFrom(state.map, unit, node.x, node.y, foe)) continue;
      attacked = true;
      consider({
        toX: node.x, toY: node.y, targetId: foe.id,
        score: base + attackScore(state, unit, node.x, node.y, foe) +
          state.rng.range(0, 0.6),
      });
    }
    if (!attacked) {
      // No shot from here: advance toward the nearest foe (or hold a
      // strong tile if already in a good firing position next turn).
      const nearest = Math.min(...foes.map((f) => manhattan(node.x, node.y, f.x, f.y)));
      const advance = Math.max(0, 12 - nearest * 1.5);
      consider({
        toX: node.x, toY: node.y, targetId: null,
        score: base + advance + state.rng.range(0, 0.6),
      });
    }
  }
  return best || { toX: unit.x, toY: unit.y, targetId: null };
}

// Order enemies so the plan reads well: shooters and splash casters act
// before the melee that might block their line, the boss last for drama.
export function enemyOrder(state) {
  const rank = (u) => (u.boss ? 3 : u.splash ? 0 : u.range[1] >= 2 ? 1 : 2);
  return state.units
    .filter((u) => u.alive && u.side === 'enemy')
    .sort((a, b) => rank(a) - rank(b) || a.id - b.id);
}
