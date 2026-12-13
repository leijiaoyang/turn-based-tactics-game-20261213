// Board geometry and movement rules: terrain lookup, Dijkstra movement
// ranges with path reconstruction, line of sight, and weapon-range tiles.
// Pure functions over a mission map plus the living units — no game state
// is mutated here, so the AI and the player's highlights share one truth.

import { COLS, ROWS, terrainOf } from './config.js';
import { keyOf, manhattan } from './random.js';

export const inBounds = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS;

export function terrainAt(map, x, y) {
  if (!inBounds(x, y)) return terrainOf('#');
  return terrainOf(map[y][x]);
}

export function charAt(map, x, y) {
  return inBounds(x, y) ? map[y][x] : '#';
}

export function unitAt(units, x, y) {
  return units.find((u) => u.alive && u.x === x && u.y === y) || null;
}

// Tiles a unit may end its move on, with the cheapest path to each.
// Enemies block passage entirely; allies may be passed through but not
// stopped on. Returns a Map keyed "x,y" -> {x, y, cost, prev}.
export function reachableTiles(map, units, unit) {
  const start = keyOf(unit.x, unit.y);
  const best = new Map([[start, { x: unit.x, y: unit.y, cost: 0, prev: null }]]);
  const queue = [{ x: unit.x, y: unit.y, cost: 0 }];
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  while (queue.length) {
    queue.sort((a, b) => a.cost - b.cost);
    const cur = queue.shift();
    const curNode = best.get(keyOf(cur.x, cur.y));
    if (!curNode || cur.cost > curNode.cost) continue;
    for (const [dx, dy] of dirs) {
      const nx = cur.x + dx;
      const ny = cur.y + dy;
      if (!inBounds(nx, ny)) continue;
      const step = terrainAt(map, nx, ny).cost;
      if (!Number.isFinite(step)) continue;
      const occupant = unitAt(units, nx, ny);
      if (occupant && occupant.side !== unit.side) continue;
      const cost = cur.cost + step;
      if (cost > unit.move) continue;
      const k = keyOf(nx, ny);
      const known = best.get(k);
      if (!known || cost < known.cost) {
        best.set(k, { x: nx, y: ny, cost, prev: keyOf(cur.x, cur.y) });
        queue.push({ x: nx, y: ny, cost });
      }
    }
  }
  // Cannot stop on a tile another living unit occupies (own tile excepted).
  for (const [k, node] of [...best]) {
    if (k === start) continue;
    if (unitAt(units, node.x, node.y)) best.delete(k);
  }
  return best;
}

export function pathTo(reachable, x, y) {
  const path = [];
  let node = reachable.get(keyOf(x, y));
  if (!node) return path;
  while (node) {
    path.unshift({ x: node.x, y: node.y });
    node = node.prev ? reachable.get(node.prev) : null;
  }
  return path;
}

// Bresenham line between tile centres; ruined walls on intermediate tiles
// block the shot. Adjacent tiles always see each other.
export function hasLineOfSight(map, ax, ay, bx, by) {
  let x = ax;
  let y = ay;
  const dx = Math.abs(bx - ax);
  const dy = Math.abs(by - ay);
  const sx = ax < bx ? 1 : -1;
  const sy = ay < by ? 1 : -1;
  let err = dx - dy;
  for (let guard = 0; guard < 64; guard++) {
    if (x === bx && y === by) return true;
    const e2 = 2 * err;
    if (e2 > -dy) { err -= dy; x += sx; }
    if (e2 < dx) { err += dx; y += sy; }
    if (x === bx && y === by) return true;
    if (terrainAt(map, x, y).blocksSight) return false;
  }
  return true;
}

// Effective [min, max] weapon range from a tile: standing on high ground
// stretches a ranged weapon (max range 2+) by one tile.
export function rangeFrom(map, unit, x, y) {
  const [lo, hi] = unit.range;
  const bonus = hi >= 2 && charAt(map, x, y) === 'H' ? 1 : 0;
  return [lo, hi + bonus];
}

export function canTargetFrom(map, unit, fromX, fromY, target) {
  const d = manhattan(fromX, fromY, target.x, target.y);
  const [lo, hi] = rangeFrom(map, unit, fromX, fromY);
  if (d < lo || d > hi) return false;
  if (d > 1 && !hasLineOfSight(map, fromX, fromY, target.x, target.y)) return false;
  return true;
}

// Every tile a weapon could reach from (x, y), for the range overlay.
export function threatTiles(map, unit, x, y) {
  const [lo, hi] = rangeFrom(map, unit, x, y);
  const tiles = [];
  for (let ty = 0; ty < ROWS; ty++) {
    for (let tx = 0; tx < COLS; tx++) {
      const d = manhattan(x, y, tx, ty);
      if (d < lo || d > hi) continue;
      if (d > 1 && !hasLineOfSight(map, x, y, tx, ty)) continue;
      tiles.push({ x: tx, y: ty });
    }
  }
  return tiles;
}

export function shrineTile(map) {
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      if (map[y][x] === 'S') return { x, y };
    }
  }
  return null;
}
