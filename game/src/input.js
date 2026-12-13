// Mouse and keyboard input. Translates raw events into game actions:
// tile hover/clicks on the board, button clicks from the shared layout,
// and a full keyboard path (cursor, confirm, cycle, end turn, overlays).

import { BOARD_X, BOARD_Y, TILE, COLS, ROWS } from './config.js';
import { layoutButtons } from './render.js';
import { clamp } from './random.js';

export function tileFromPoint(px, py) {
  const x = Math.floor((px - BOARD_X) / TILE);
  const y = Math.floor((py - BOARD_Y) / TILE);
  if (x < 0 || y < 0 || x >= COLS || y >= ROWS) return null;
  return { x, y };
}

export function attachInput(canvas, G, actions) {
  const toLocal = (event) => {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (event.clientX - rect.left) * (canvas.width / rect.width),
      y: (event.clientY - rect.top) * (canvas.height / rect.height),
    };
  };

  canvas.addEventListener('pointermove', (event) => {
    const p = toLocal(event);
    G.mouse = p;
    const tile = tileFromPoint(p.x, p.y);
    if (tile) actions.hoverTile(tile.x, tile.y);
  });

  canvas.addEventListener('pointerdown', (event) => {
    actions.unlockAudio();
    const p = toLocal(event);
    G.mouse = p;
    for (const b of layoutButtons(G)) {
      if (b.enabled && p.x >= b.x && p.x <= b.x + b.w &&
          p.y >= b.y && p.y <= b.y + b.h) {
        actions.pressButton(b.id);
        return;
      }
    }
    const tile = tileFromPoint(p.x, p.y);
    if (tile) actions.clickTile(tile.x, tile.y);
  });

  canvas.addEventListener('contextmenu', (event) => {
    event.preventDefault();
    actions.cancel();
  });

  window.addEventListener('keydown', (event) => {
    const k = event.key.toLowerCase();
    const cursorKeys = {
      arrowleft: [-1, 0], a: [-1, 0],
      arrowright: [1, 0], d: [1, 0],
      arrowup: [0, -1], w: [0, -1],
      arrowdown: [0, 1], s: [0, 1],
    };
    if (['arrowleft', 'arrowright', 'arrowup', 'arrowdown', ' '].includes(k)) {
      event.preventDefault();
    }
    actions.unlockAudio();
    if (k === 'm') { actions.pressButton('mute'); return; }
    if (k === 'h') { actions.toggleHelp(); return; }
    if (G.help) {
      if (k === 'escape' || k === 'enter') actions.toggleHelp(false);
      return;
    }
    if (k === 'p' || (k === 'escape' && G.screen === 'playing' && !G.selectedId)) {
      actions.togglePause();
      return;
    }
    if (G.paused) {
      if (k === 'escape' || k === 'enter') actions.togglePause(false);
      return;
    }
    if (G.screen === 'title') {
      if (k === 'enter' || k === ' ') actions.pressButton('mission' + G.unlocked);
      if (['1', '2', '3'].includes(k)) actions.pressButton('mission' + (Number(k) - 1));
      return;
    }
    if (G.screen === 'victory' || G.screen === 'defeat') {
      if (k === 'enter' || k === ' ') {
        actions.pressButton(G.screen === 'victory' && G.missionIdx < 2 ? 'next' : 'replay');
      }
      return;
    }
    // Playing.
    const move = cursorKeys[k];
    if (move && G.cursor) {
      const nx = clamp(G.cursor.x + move[0], 0, COLS - 1);
      const ny = clamp(G.cursor.y + move[1], 0, ROWS - 1);
      actions.hoverTile(nx, ny);
      return;
    }
    switch (k) {
      case 'enter': case ' ':
        if (G.cursor) actions.clickTile(G.cursor.x, G.cursor.y);
        break;
      case 'escape': actions.cancel(); break;
      case 'tab': event.preventDefault(); actions.cycleUnit(); break;
      case 'e': actions.endTurn(); break;
      case 'q': actions.waitUnit(); break;
      case 'u': actions.undoMove(); break;
      case 'r': actions.restart(); break;
      default: break;
    }
  });
}
