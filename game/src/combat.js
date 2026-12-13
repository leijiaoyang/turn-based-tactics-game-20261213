// Combat maths: the forecast shown before you commit, and the resolution
// that follows it. Forecast and resolution share these formulas, so the
// preview panel never lies about what a strike can do.

import { terrainAt, charAt, canTargetFrom } from './board.js';
import { clamp, manhattan } from './random.js';

// Why a shot might miss, in words the log and the preview can quote.
export function coverReason(map, attacker, defender) {
  const ch = charAt(map, defender.x, defender.y);
  if (ch === 'F') return 'forest cover';
  if (ch === 'H') return 'high ground';
  if (ch === 'S') return 'shrine wards';
  return 'a sidestep';
}

export function hitChance(map, attacker, defender, fromX = attacker.x, fromY = attacker.y) {
  let hit = attacker.hit;
  hit -= terrainAt(map, defender.x, defender.y).evade;
  if (charAt(map, fromX, fromY) === 'H' && attacker.range[1] >= 2) hit += 10;
  const d = manhattan(fromX, fromY, defender.x, defender.y);
  if (d >= 3) hit -= (d - 2) * 5; // long shots drift
  return clamp(hit, 30, 100);
}

export function strikeDamage(map, attacker, defender, crit = false) {
  const terrainDef = terrainAt(map, defender.x, defender.y).def;
  let dmg = attacker.dmg - defender.armour - terrainDef;
  if (crit) dmg = Math.round(dmg * 1.6);
  return Math.max(1, dmg);
}

// The full preview for attacker -> defender, including the counterattack
// the defender would answer with if it survives and can reach back.
export function forecast(map, attacker, defender, fromX = attacker.x, fromY = attacker.y) {
  const hit = hitChance(map, attacker, defender, fromX, fromY);
  const dmg = strikeDamage(map, attacker, defender);
  const critDmg = strikeDamage(map, attacker, defender, true);
  const lethal = dmg >= defender.hp;
  let counter = null;
  if (!lethal && canTargetFrom(map, defender, defender.x, defender.y,
      { x: fromX, y: fromY })) {
    counter = {
      hit: hitChance(map, defender, { ...attacker, x: fromX, y: fromY }),
      dmg: Math.max(1, Math.floor(
        strikeDamage(map, defender, { ...attacker, x: fromX, y: fromY }) / 2)),
    };
  }
  return {
    hit, dmg, critDmg, crit: attacker.crit, lethal, counter,
    splash: attacker.splash || 0,
    cover: coverReason(map, attacker, defender),
    expected: (hit / 100) * dmg,
  };
}

// Roll one strike. Returns what happened; the caller animates and logs it.
export function rollStrike(rng, map, attacker, defender) {
  const hit = hitChance(map, attacker, defender);
  if (!rng.chance(hit)) {
    return { hit: false, crit: false, dmg: 0, cover: coverReason(map, attacker, defender) };
  }
  const crit = rng.chance(attacker.crit);
  return { hit: true, crit, dmg: strikeDamage(map, attacker, defender, crit) };
}
