// Screenshot presets (?shot=1..4). Each stages a real mid-battle position
// through the game's own state — units placed, health spent, a unit
// selected so its true movement range, targets and damage forecast draw —
// then freezes there for the camera. No mock UI, no composited art.

import { tileCenter } from './render.js';

function place(G, name, x, y, hp = null) {
  const unit = G.units.find((u) => u.name === name && u.alive) ||
    G.units.find((u) => u.name === name);
  if (!unit) return null;
  unit.x = x;
  unit.y = y;
  const { px, py } = tileCenter(x, y);
  unit.px = px;
  unit.py = py;
  if (hp !== null) unit.hp = hp;
  return unit;
}

function placeNth(G, cls, n, x, y, hp = null) {
  const unit = G.units.filter((u) => u.cls === cls)[n];
  if (!unit) return null;
  unit.x = x;
  unit.y = y;
  const { px, py } = tileCenter(x, y);
  unit.px = px;
  unit.py = py;
  if (hp !== null) unit.hp = hp;
  return unit;
}

export function applyShot(G, api, shot) {
  const { loadMission, selectUnit, log, floater } = api;
  if (shot === '1') {
    // Cover: defending the shrine, archer selected, forecast open.
    loadMission(1);
    G.turn = 3;
    place(G, 'Bram', 5, 4, 24);
    place(G, 'Sella', 4, 4, 21);
    place(G, 'Odric', 4, 6, 15);
    place(G, 'Mira', 3, 5, 19);
    place(G, 'Fen', 5, 3, 18);
    placeNth(G, 'raider', 0, 6, 4, 13);
    placeNth(G, 'brute', 0, 7, 6, 27);
    placeNth(G, 'crossbow', 0, 9, 3, 20);
    placeNth(G, 'raider', 1, 8, 2, 24);
    placeNth(G, 'hexer', 0, 9, 5, 19);
    placeNth(G, 'raider', 2, 8, 7, 16);
    const sella = G.units.find((u) => u.name === 'Sella');
    selectUnit(sella, { silent: true });
    G.cursor = { x: 6, y: 4 };
    log('Bram holds the shrine against the raider.');
    log('Sella draws on the raider — 88% to hit, 7 damage.');
    floater(5, 4, 'SHRINE HELD', '#e8c766', 19);
  } else if (shot === '2') {
    // The bridge fight: mage selected, splash forecast on a cluster.
    loadMission(0);
    G.turn = 4;
    place(G, 'Bram', 5, 4, 21);
    place(G, 'Sella', 3, 3, 17);
    place(G, 'Odric', 4, 4, 19);
    place(G, 'Mira', 3, 5, 22);
    place(G, 'Fen', 7, 6, 14);
    placeNth(G, 'raider', 0, 6, 4, 15);
    placeNth(G, 'brute', 0, 7, 4, 26);
    placeNth(G, 'crossbow', 0, 9, 2, 20);
    placeNth(G, 'raider', 1, 8, 6, 24);
    placeNth(G, 'hexer', 0, 9, 5, 12);
    const odric = G.units.find((u) => u.name === 'Odric');
    selectUnit(odric, { silent: true });
    G.cursor = { x: 6, y: 4 };
    log('Fen slips across the river ford.');
    log('Odric gathers an Ember Squall over the bridge.');
    floater(6, 4, 'SPLASH!', '#ffb347', 20);
  } else if (shot === '3') {
    // Bannerfall: scout in reach of the shrine, Vesskar guarding it.
    loadMission(2);
    G.turn = 5;
    place(G, 'Bram', 4, 4, 18);
    place(G, 'Sella', 4, 3, 13);
    place(G, 'Odric', 4, 6, 11);
    place(G, 'Mira', 4, 5, 16);
    place(G, 'Fen', 8, 2, 20);
    place(G, 'Vesskar', 10, 1, 31);
    placeNth(G, 'brute', 0, 8, 3, 22);
    placeNth(G, 'crossbow', 0, 10, 3, 20);
    placeNth(G, 'hexer', 0, 9, 4, 19);
    placeNth(G, 'raider', 0, 7, 5, 9);
    placeNth(G, 'raider', 1, 8, 7, 24);
    placeNth(G, 'brute', 1, 7, 3, 34);
    const fen = G.units.find((u) => u.name === 'Fen');
    selectUnit(fen, { silent: true });
    G.cursor = { x: 9, y: 0 };
    G.hoverPath = [
      { x: 8, y: 2 }, { x: 8, y: 1 }, { x: 9, y: 1 }, { x: 9, y: 0 },
    ];
    log('Fen is three tiles from the banner shrine.');
    log('Vesskar turns — the whole keep holds its breath.');
    floater(9, 0, 'SEIZE!', '#ffd76e', 21);
  } else if (shot === '4') {
    // Title with the full campaign unlocked.
    G.unlocked = 2;
    G.score = 248;
    loadMission(0, { toTitle: true });
    place(G, 'Bram', 2, 4);
    place(G, 'Sella', 1, 3);
    place(G, 'Odric', 1, 5);
    place(G, 'Mira', 2, 6);
    place(G, 'Fen', 3, 4);
  }
  G.banner = null;
}
