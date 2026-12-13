// All drawing: the battlefield, terrain detail, unit silhouettes, range
// overlays, the command panel, turn-order strip, combat log and screens.
// Pure canvas code — no images — so the game is one static folder offline.

import {
  VIEW_W, VIEW_H, COLS, ROWS, TILE, BOARD_X, BOARD_Y, PANEL_X, PANEL_W,
  CLASSES, MISSIONS, HELP_LINES, terrainOf,
} from './config.js';
import { charAt, unitAt } from './board.js';
import { forecast } from './combat.js';
import { hash2, clamp, keyOf } from './random.js';

export const tileCenter = (x, y) => ({
  px: BOARD_X + x * TILE + TILE / 2,
  py: BOARD_Y + y * TILE + TILE / 2,
});

const INK = '#f3ead2';
const DIM = '#c9bb98';
const GOLD = '#e8c766';
const TEAL = '#35c4b5';
const CRIMSON = '#e05252';

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(ctx, str, x, y, size = 15, color = INK, align = 'left', weight = '600') {
  ctx.font = `${weight} ${size}px Georgia, 'Times New Roman', serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}

function wrapText(ctx, str, x, y, maxW, size = 14, color = DIM, lineH = 19) {
  ctx.font = `500 ${size}px Georgia, serif`;
  const words = str.split(' ');
  let line = '';
  let cy = y;
  for (const word of words) {
    const trial = line ? line + ' ' + word : word;
    if (ctx.measureText(trial).width > maxW && line) {
      text(ctx, line, x, cy, size, color, 'left', '500');
      line = word;
      cy += lineH;
    } else line = trial;
  }
  if (line) text(ctx, line, x, cy, size, color, 'left', '500');
  return cy + lineH;
}

// ---------------------------------------------------------------- buttons
// One layout function shared by drawing and input, so a button is always
// clickable exactly where it is painted.
export function layoutButtons(G) {
  const buttons = [];
  const add = (id, x, y, w, h, label, enabled = true, primary = false) =>
    buttons.push({ id, x, y, w, h, label, enabled, primary });
  if (G.help) {
    add('closeHelp', VIEW_W / 2 - 90, 668, 180, 44, 'Back to Battle', true, true);
    return buttons;
  }
  if (G.paused) {
    add('resume', VIEW_W / 2 - 130, 330, 260, 48, 'Resume', true, true);
    add('restart', VIEW_W / 2 - 130, 390, 260, 48, 'Restart Mission');
    add('mute', VIEW_W / 2 - 130, 450, 260, 48, G.muted ? 'Sound: Off' : 'Sound: On');
    add('title', VIEW_W / 2 - 130, 510, 260, 48, 'Abandon to Title');
    return buttons;
  }
  if (G.screen === 'title') {
    MISSIONS.forEach((m, i) => {
      add('mission' + i, 716, 238 + i * 118, 500, 102,
        m.title, i <= G.unlocked, i === G.unlocked);
    });
    add('help', 716, 600, 240, 48, 'How to Play');
    add('mute', 976, 600, 240, 48, G.muted ? 'Sound: Off' : 'Sound: On');
    return buttons;
  }
  if (G.screen === 'victory') {
    if (G.missionIdx < MISSIONS.length - 1) {
      add('next', VIEW_W / 2 - 260, 560, 250, 52, 'Next Mission', true, true);
      add('replay', VIEW_W / 2 + 10, 560, 250, 52, 'Replay Mission');
    } else {
      add('replay', VIEW_W / 2 - 260, 560, 250, 52, 'Replay Mission', true, true);
      add('title', VIEW_W / 2 + 10, 560, 250, 52, 'Campaign Title');
    }
    return buttons;
  }
  if (G.screen === 'defeat') {
    add('replay', VIEW_W / 2 - 260, 560, 250, 52, 'Try Again', true, true);
    add('title', VIEW_W / 2 + 10, 560, 250, 52, 'Campaign Title');
    return buttons;
  }
  if (G.screen === 'playing') {
    const sel = G.units.find((u) => u.id === G.selectedId);
    const canAct = G.phase === 'player' && !G.busy;
    add('endTurn', PANEL_X + 16, 690, 208, 52, 'End Turn  (E)', canAct, true);
    add('wait', PANEL_X + 240, 690, 208, 52, 'Wait  (Q)',
      canAct && !!sel && !sel.acted);
    add('undo', PANEL_X + 16, 750, 132, 36, 'Undo (U)',
      canAct && !!G.undoMove);
    add('help', PANEL_X + 160, 750, 132, 36, 'Help (H)');
    add('mute', PANEL_X + 304, 750, 144, 36, G.muted ? 'Muted (M)' : 'Sound (M)');
  }
  return buttons;
}

function drawButtons(ctx, G) {
  for (const b of layoutButtons(G)) {
    const hover = G.mouse && G.mouse.x >= b.x && G.mouse.x <= b.x + b.w &&
      G.mouse.y >= b.y && G.mouse.y <= b.y + b.h;
    ctx.save();
    if (!b.enabled) ctx.globalAlpha = 0.45;
    const grad = ctx.createLinearGradient(b.x, b.y, b.x, b.y + b.h);
    if (b.primary) { grad.addColorStop(0, '#8a6a24'); grad.addColorStop(1, '#5e4714'); }
    else { grad.addColorStop(0, '#3d4a42'); grad.addColorStop(1, '#27332c'); }
    rr(ctx, b.x, b.y, b.w, b.h, 9);
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.strokeStyle = hover && b.enabled ? GOLD : '#8a7a52';
    ctx.lineWidth = hover && b.enabled ? 2.5 : 1.4;
    ctx.stroke();
    if (G.screen === 'title' && b.id.startsWith('mission')) {
      const i = Number(b.id.slice(7));
      const m = MISSIONS[i];
      text(ctx, b.enabled ? m.title : m.title + '  (locked)', b.x + 22, b.y + 30,
        21, INK, 'left', '700');
      text(ctx, m.place + '  ·  ' + m.objective.text, b.x + 22, b.y + 62,
        15, GOLD, 'left', '600');
      text(ctx, 'Par ' + m.par + ' turns · ' + m.enemies.length + ' enemies',
        b.x + 22, b.y + 84, 13.5, DIM, 'left', '500');
    } else {
      text(ctx, b.label, b.x + b.w / 2, b.y + b.h / 2 + 1,
        b.h > 44 ? 19 : 15, INK, 'center', '700');
    }
    ctx.restore();
  }
}

// ---------------------------------------------------------------- terrain
function drawTile(ctx, G, x, y) {
  const px = BOARD_X + x * TILE;
  const py = BOARD_Y + y * TILE;
  const ch = charAt(G.map, x, y);
  const alt = (x + y) % 2 === 0;
  const h1 = hash2(x, y, 1);
  const h2 = hash2(x, y, 2);
  ctx.save();
  ctx.beginPath();
  ctx.rect(px, py, TILE, TILE);
  ctx.clip();
  if (ch === '~' || ch === '=') {
    const grad = ctx.createLinearGradient(px, py, px, py + TILE);
    grad.addColorStop(0, '#2e6f9e');
    grad.addColorStop(1, '#1d4e73');
    ctx.fillStyle = grad;
    ctx.fillRect(px, py, TILE, TILE);
    ctx.strokeStyle = 'rgba(190,230,255,0.55)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      const wy = py + 14 + i * 18 + Math.sin(G.time / 420 + x * 1.7 + i) * 2.5;
      ctx.beginPath();
      for (let s = 0; s <= 4; s++) {
        const wx = px + 6 + s * 13;
        const yy = wy + Math.sin(s * 1.6 + G.time / 300 + y) * 2;
        if (s === 0) ctx.moveTo(wx, yy); else ctx.lineTo(wx, yy);
      }
      ctx.stroke();
    }
    if (ch === '=') {
      ctx.fillStyle = '#9a8a72';
      ctx.fillRect(px, py + 10, TILE, TILE - 20);
      ctx.fillStyle = '#b3a184';
      ctx.fillRect(px, py + 14, TILE, TILE - 28);
      ctx.strokeStyle = 'rgba(60,48,32,0.6)';
      ctx.lineWidth = 1.6;
      for (let i = 1; i < 4; i++) {
        ctx.beginPath();
        ctx.moveTo(px + i * 16, py + 12);
        ctx.lineTo(px + i * 16, py + TILE - 12);
        ctx.stroke();
      }
      ctx.fillStyle = '#6e5c42';
      ctx.fillRect(px, py + 8, TILE, 5);
      ctx.fillRect(px, py + TILE - 13, TILE, 5);
    }
  } else {
    const base = ch === 'H' ? (alt ? '#8a9a58' : '#7d8f50')
      : ch === 'R' ? (alt ? '#a68d5f' : '#9c8457')
      : ch === 'S' ? (alt ? '#7d8f63' : '#71855a')
      : (alt ? '#5d7d43' : '#55753d');
    ctx.fillStyle = base;
    ctx.fillRect(px, py, TILE, TILE);
    // Grass speckles and tufts, fixed per tile.
    ctx.strokeStyle = 'rgba(30,50,22,0.5)';
    ctx.lineWidth = 1.4;
    for (let i = 0; i < 5; i++) {
      const gx = px + 6 + hash2(x, y, 10 + i) * 52;
      const gy = py + 8 + hash2(x, y, 20 + i) * 48;
      ctx.beginPath();
      ctx.moveTo(gx, gy);
      ctx.lineTo(gx - 2, gy - 5);
      ctx.moveTo(gx + 3, gy);
      ctx.lineTo(gx + 4, gy - 6);
      ctx.stroke();
    }
    if (h1 > 0.72 && ch === '.') {
      ctx.fillStyle = h2 > 0.5 ? '#e8d98a' : '#e8b7c9';
      ctx.beginPath();
      ctx.arc(px + 12 + h1 * 40, py + 12 + h2 * 40, 2.6, 0, Math.PI * 2);
      ctx.fill();
    }
    if (ch === 'R') {
      ctx.fillStyle = 'rgba(80,64,40,0.35)';
      for (let i = 0; i < 4; i++) {
        ctx.beginPath();
        ctx.ellipse(px + 10 + hash2(x, y, 30 + i) * 44,
          py + 12 + hash2(x, y, 40 + i) * 40, 5, 3, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    if (ch === 'H') {
      ctx.fillStyle = 'rgba(96,84,54,0.85)';
      ctx.beginPath();
      ctx.moveTo(px + 8, py + 50);
      ctx.lineTo(px + 32, py + 16);
      ctx.lineTo(px + 56, py + 50);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(140,128,88,0.9)';
      ctx.beginPath();
      ctx.moveTo(px + 20, py + 50);
      ctx.lineTo(px + 32, py + 16);
      ctx.lineTo(px + 44, py + 50);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#e8e2cc';
      ctx.beginPath();
      ctx.moveTo(px + 27, py + 24);
      ctx.lineTo(px + 32, py + 16);
      ctx.lineTo(px + 37, py + 24);
      ctx.lineTo(px + 32, py + 28);
      ctx.closePath();
      ctx.fill();
    }
    if (ch === 'F') {
      const trees = [[20, 24, 15], [42, 18, 12], [32, 42, 17], [50, 44, 11]];
      for (const [tx, ty, r] of trees) {
        ctx.fillStyle = '#4a3520';
        ctx.fillRect(px + tx - 2, py + ty + r - 4, 4, 8);
        for (let layer = 0; layer < 3; layer++) {
          const w = r * (1 - layer * 0.26);
          const top = py + ty - r + layer * r * 0.55;
          ctx.fillStyle = ['#2c5230', '#35663a', '#407a44'][layer];
          ctx.beginPath();
          ctx.moveTo(px + tx - w, top + r * 0.8);
          ctx.lineTo(px + tx, top);
          ctx.lineTo(px + tx + w, top + r * 0.8);
          ctx.closePath();
          ctx.fill();
        }
      }
    }
    if (ch === '#') {
      ctx.fillStyle = '#6b6257';
      ctx.fillRect(px + 4, py + 8, TILE - 8, TILE - 12);
      ctx.fillStyle = '#7d7365';
      const rows = 3;
      for (let rI = 0; rI < rows; rI++) {
        const off = rI % 2 ? 14 : 2;
        for (let cI = 0; cI < 3; cI++) {
          ctx.fillRect(px + 6 + off + cI * 20, py + 12 + rI * 16, 17, 13);
        }
      }
      ctx.strokeStyle = 'rgba(40,34,26,0.7)';
      ctx.lineWidth = 1.6;
      ctx.strokeRect(px + 4, py + 8, TILE - 8, TILE - 12);
      ctx.beginPath();
      ctx.moveTo(px + 14 + h1 * 20, py + 10);
      ctx.lineTo(px + 22 + h1 * 16, py + 34);
      ctx.lineTo(px + 16 + h1 * 20, py + 52);
      ctx.stroke();
      ctx.fillStyle = 'rgba(70,100,52,0.8)';
      ctx.beginPath();
      ctx.ellipse(px + 14 + h2 * 36, py + 10, 9, 4, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    if (ch === 'S') {
      ctx.fillStyle = '#cbbd96';
      ctx.beginPath();
      ctx.ellipse(px + 32, py + 48, 24, 9, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#a8946e';
      ctx.beginPath();
      ctx.ellipse(px + 32, py + 45, 18, 7, 0, 0, Math.PI * 2);
      ctx.fill();
      // Banner pole with a waving pennant — the objective reads at a glance.
      ctx.strokeStyle = '#4a3520';
      ctx.lineWidth = 3.4;
      ctx.beginPath();
      ctx.moveTo(px + 32, py + 48);
      ctx.lineTo(px + 32, py + 6);
      ctx.stroke();
      const wave = Math.sin(G.time / 260) * 3;
      ctx.fillStyle = '#c94f4f';
      ctx.beginPath();
      ctx.moveTo(px + 32, py + 7);
      ctx.quadraticCurveTo(px + 46, py + 10 + wave, px + 56, py + 14 + wave);
      ctx.quadraticCurveTo(px + 45, py + 19 + wave, px + 32, py + 22);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = GOLD;
      ctx.beginPath();
      ctx.arc(px + 32, py + 5, 3.4, 0, Math.PI * 2);
      ctx.fill();
      const pulse = 0.35 + 0.2 * Math.sin(G.time / 300);
      ctx.strokeStyle = `rgba(232,199,102,${pulse})`;
      ctx.lineWidth = 2.4;
      ctx.strokeRect(px + 3, py + 3, TILE - 6, TILE - 6);
    }
  }
  ctx.restore();
  ctx.strokeStyle = 'rgba(20,28,18,0.45)';
  ctx.lineWidth = 1;
  ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
}

// ---------------------------------------------------------------- units
function drawUnit(ctx, G, u) {
  const c = CLASSES[u.cls];
  const px = u.px;
  const py = u.py + Math.sin(G.time / 480 + u.id * 1.7) * 1.2;
  const big = u.cls === 'brute' || u.cls === 'warlord';
  const s = big ? 1.18 : 1;
  ctx.save();
  if (u.acted && u.side === 'player' && G.phase === 'player') ctx.globalAlpha = 0.55;
  // Ground shadow + team ring.
  ctx.fillStyle = 'rgba(0,0,0,0.32)';
  ctx.beginPath();
  ctx.ellipse(px, py + 24 * s, 19 * s, 6.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = u.side === 'player' ? TEAL : CRIMSON;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.ellipse(px, py + 23 * s, 20 * s, 7.5, 0, 0, Math.PI * 2);
  ctx.stroke();
  if (G.selectedId === u.id) {
    const pulse = 2 + Math.sin(G.time / 160) * 1.4;
    ctx.strokeStyle = GOLD;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(px, py + 23, 24 + pulse, 9.5 + pulse * 0.4, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = GOLD;
    ctx.beginPath();
    ctx.moveTo(px - 7, py - 44 + Math.sin(G.time / 200) * 3);
    ctx.lineTo(px + 7, py - 44 + Math.sin(G.time / 200) * 3);
    ctx.lineTo(px, py - 35 + Math.sin(G.time / 200) * 3);
    ctx.closePath();
    ctx.fill();
  }
  const flash = u.flashUntil > G.time;
  const body = flash ? '#ffffff' : c.body;
  // Cape behind boss and knight.
  if (u.cls === 'warlord' || u.cls === 'knight') {
    ctx.fillStyle = u.cls === 'warlord' ? '#3a1420' : '#1d4e55';
    ctx.beginPath();
    ctx.moveTo(px - 13 * s, py - 12);
    ctx.quadraticCurveTo(px - 20 * s, py + 12, px - 12 * s, py + 24);
    ctx.lineTo(px + 12 * s, py + 24);
    ctx.quadraticCurveTo(px + 20 * s, py + 12, px + 13 * s, py - 12);
    ctx.closePath();
    ctx.fill();
  }
  // Robe / armour body: a tapered silhouette per class bulk.
  const shoulder = (u.cls === 'brute' ? 17 : u.cls === 'scout' ? 11 : 14) * s;
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(px - shoulder, py - 10 * s);
  ctx.quadraticCurveTo(px, py - 17 * s, px + shoulder, py - 10 * s);
  ctx.lineTo(px + shoulder * 0.78, py + 22 * s);
  ctx.lineTo(px - shoulder * 0.78, py + 22 * s);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.4)';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  // Belt and chest trim.
  ctx.fillStyle = c.trim;
  ctx.fillRect(px - shoulder * 0.8, py + 6 * s, shoulder * 1.6, 4);
  ctx.beginPath();
  ctx.moveTo(px, py - 13 * s);
  ctx.lineTo(px + 6 * s, py - 4 * s);
  ctx.lineTo(px, py + 5 * s);
  ctx.lineTo(px - 6 * s, py - 4 * s);
  ctx.closePath();
  ctx.fill();
  // Head.
  ctx.fillStyle = flash ? '#fff' : c.skin;
  ctx.beginPath();
  ctx.arc(px, py - 20 * s, 8.6 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.35)';
  ctx.stroke();
  // Headgear per class — the silhouette cue.
  ctx.fillStyle = c.trim;
  if (u.cls === 'knight' || u.cls === 'brute') {
    ctx.beginPath();
    ctx.arc(px, py - 21 * s, 9.4 * s, Math.PI, 0);
    ctx.fill();
    ctx.fillRect(px - 9.4 * s, py - 22 * s, 18.8 * s, 3);
    if (u.cls === 'knight') {
      ctx.fillStyle = '#c94f4f';
      ctx.beginPath();
      ctx.moveTo(px, py - 30 * s);
      ctx.quadraticCurveTo(px + 12, py - 34 * s, px + 13, py - 24 * s);
      ctx.quadraticCurveTo(px + 6, py - 27 * s, px, py - 26 * s);
      ctx.fill();
    }
  } else if (u.cls === 'mage' || u.cls === 'hexer') {
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.moveTo(px - 11 * s, py - 24 * s);
    ctx.lineTo(px + 3 * s, py - 44 * s);
    ctx.lineTo(px + 11 * s, py - 24 * s);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = c.trim;
    ctx.beginPath();
    ctx.ellipse(px, py - 24 * s, 12 * s, 3.4, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (u.cls === 'scout' || u.cls === 'raider') {
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.arc(px, py - 20 * s, 10 * s, Math.PI * 0.95, Math.PI * 2.05);
    ctx.lineTo(px + 8 * s, py - 12 * s);
    ctx.lineTo(px - 8 * s, py - 12 * s);
    ctx.closePath();
    ctx.fill();
  } else if (u.cls === 'warlord') {
    ctx.strokeStyle = GOLD;
    ctx.lineWidth = 3.4;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(px + side * 7 * s, py - 27 * s);
      ctx.quadraticCurveTo(px + side * 17 * s, py - 34 * s, px + side * 15 * s, py - 20 * s);
      ctx.stroke();
    }
    ctx.fillStyle = GOLD;
    ctx.fillRect(px - 8 * s, py - 30 * s, 16 * s, 5);
  } else if (u.cls === 'cleric') {
    ctx.strokeStyle = c.trim;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(px, py - 21 * s, 10.4 * s, Math.PI, 0);
    ctx.stroke();
  } else if (u.cls === 'archer' || u.cls === 'crossbow') {
    ctx.fillStyle = '#3a2c1c';
    ctx.beginPath();
    ctx.arc(px, py - 22 * s, 9 * s, Math.PI, 0);
    ctx.fill();
    ctx.fillRect(px - 2, py - 31 * s, 4, 5);
  }
  // Weapons.
  ctx.strokeStyle = '#d8d2c2';
  ctx.lineWidth = 3;
  const hx = px + shoulder * 0.95;
  const hy = py + 2;
  if (u.cls === 'knight' || u.cls === 'warlord' || u.cls === 'raider') {
    ctx.beginPath();
    ctx.moveTo(hx, hy + 8);
    ctx.lineTo(hx + 9, hy - 20 * s);
    ctx.stroke();
    ctx.strokeStyle = GOLD;
    ctx.beginPath();
    ctx.moveTo(hx - 4, hy + 4);
    ctx.lineTo(hx + 6, hy + 8);
    ctx.stroke();
  } else if (u.cls === 'brute') {
    ctx.strokeStyle = '#6e4a2e';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(hx, hy + 10);
    ctx.lineTo(hx + 8, hy - 14);
    ctx.stroke();
    ctx.fillStyle = '#8a8a92';
    ctx.fillRect(hx + 2, hy - 24, 15, 13);
  } else if (u.cls === 'archer' || u.cls === 'crossbow') {
    ctx.strokeStyle = '#7a5228';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(hx + 2, hy - 4, 15, -1.25, 1.25);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(240,240,230,0.8)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(hx + 2 + 15 * Math.cos(-1.25), hy - 4 + 15 * Math.sin(-1.25));
    ctx.lineTo(hx + 2 + 15 * Math.cos(1.25), hy - 4 + 15 * Math.sin(1.25));
    ctx.stroke();
  } else if (u.cls === 'mage' || u.cls === 'hexer') {
    ctx.strokeStyle = '#5e4028';
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.moveTo(hx, hy + 16);
    ctx.lineTo(hx + 5, hy - 24 * s);
    ctx.stroke();
    const glow = 0.65 + 0.35 * Math.sin(G.time / 220 + u.id);
    ctx.fillStyle = u.cls === 'mage' ? `rgba(255,160,60,${glow})` : `rgba(140,255,120,${glow})`;
    ctx.beginPath();
    ctx.arc(hx + 5, hy - 27 * s, 5.6, 0, Math.PI * 2);
    ctx.fill();
  } else if (u.cls === 'cleric') {
    ctx.strokeStyle = '#8a6a34';
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.moveTo(hx, hy + 12);
    ctx.lineTo(hx + 4, hy - 18);
    ctx.stroke();
    ctx.strokeStyle = GOLD;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(hx + 4, hy - 26);
    ctx.lineTo(hx + 4, hy - 14);
    ctx.moveTo(hx - 2, hy - 21);
    ctx.lineTo(hx + 10, hy - 21);
    ctx.stroke();
  } else if (u.cls === 'scout') {
    ctx.beginPath();
    ctx.moveTo(hx, hy + 6);
    ctx.lineTo(hx + 10, hy - 8);
    ctx.moveTo(px - shoulder, hy + 6);
    ctx.lineTo(px - shoulder - 9, hy - 6);
    ctx.stroke();
  }
  // Knight shield.
  if (u.cls === 'knight') {
    ctx.fillStyle = '#31566b';
    ctx.beginPath();
    ctx.moveTo(px - shoulder - 3, py - 8);
    ctx.lineTo(px - shoulder + 11, py - 8);
    ctx.lineTo(px - shoulder + 11, py + 8);
    ctx.quadraticCurveTo(px - shoulder + 4, py + 16, px - shoulder - 3, py + 8);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = GOLD;
    ctx.lineWidth = 1.8;
    ctx.stroke();
  }
  ctx.restore();
  // Health bar + name (never dimmed).
  const bw = 46;
  const bx = px - bw / 2;
  const by = py - 40 * s;
  ctx.fillStyle = 'rgba(12,14,10,0.78)';
  rr(ctx, bx - 1.5, by - 1.5, bw + 3, 9, 3);
  ctx.fill();
  const frac = clamp(u.hp / u.maxHp, 0, 1);
  ctx.fillStyle = frac > 0.5 ? '#58c96b' : frac > 0.25 ? '#e8b84b' : '#e05252';
  if (frac > 0) {
    rr(ctx, bx, by, bw * frac, 6, 2.5);
    ctx.fill();
  }
  ctx.font = '700 11.5px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 3.4;
  ctx.strokeStyle = 'rgba(10,12,8,0.85)';
  const label = u.name + ' ' + u.hp;
  ctx.strokeText(label, px, by - 9);
  ctx.fillStyle = u.side === 'player' ? '#bdf3ec' : '#ffc9c9';
  ctx.fillText(label, px, by - 9);
}

// ---------------------------------------------------------------- overlays
function drawHighlights(ctx, G) {
  if (G.screen !== 'playing' || G.phase !== 'player') return;
  // Weapon threat of the hovered/selected enemy, in faint red.
  for (const t of G.threat || []) {
    const px = BOARD_X + t.x * TILE;
    const py = BOARD_Y + t.y * TILE;
    ctx.fillStyle = 'rgba(224,82,82,0.20)';
    ctx.fillRect(px + 2, py + 2, TILE - 4, TILE - 4);
  }
  // Movement range.
  if (G.reachable) {
    for (const node of G.reachable.values()) {
      const sel = G.units.find((u) => u.id === G.selectedId);
      if (sel && node.x === sel.x && node.y === sel.y) continue;
      const px = BOARD_X + node.x * TILE;
      const py = BOARD_Y + node.y * TILE;
      ctx.fillStyle = 'rgba(80,180,255,0.34)';
      rr(ctx, px + 3, py + 3, TILE - 6, TILE - 6, 7);
      ctx.fill();
      ctx.strokeStyle = 'rgba(160,220,255,0.75)';
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }
  }
  // Attack / heal targets.
  for (const id of G.targets || []) {
    const u = G.units.find((v) => v.id === id);
    if (!u || !u.alive) continue;
    const px = BOARD_X + u.x * TILE;
    const py = BOARD_Y + u.y * TILE;
    const heal = u.side === 'player';
    const pulse = 0.5 + 0.28 * Math.sin(G.time / 180);
    ctx.fillStyle = heal ? `rgba(90,220,140,${pulse * 0.5})` : `rgba(255,70,60,${pulse * 0.55})`;
    rr(ctx, px + 2, py + 2, TILE - 4, TILE - 4, 8);
    ctx.fill();
    ctx.strokeStyle = heal ? '#7dffb0' : '#ff7a6e';
    ctx.lineWidth = 2.6;
    ctx.stroke();
    // Crosshair corners.
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2;
    const c = 11;
    for (const [cx, cy, dx, dy] of [[px + 5, py + 5, 1, 1], [px + TILE - 5, py + 5, -1, 1],
        [px + 5, py + TILE - 5, 1, -1], [px + TILE - 5, py + TILE - 5, -1, -1]]) {
      ctx.beginPath();
      ctx.moveTo(cx + dx * c, cy);
      ctx.lineTo(cx, cy);
      ctx.lineTo(cx, cy + dy * c);
      ctx.stroke();
    }
  }
  // Hovered movement path.
  if (G.hoverPath && G.hoverPath.length > 1) {
    ctx.strokeStyle = 'rgba(255,240,190,0.95)';
    ctx.lineWidth = 4;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    G.hoverPath.forEach((p, i) => {
      const { px, py } = tileCenter(p.x, p.y);
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    });
    ctx.stroke();
    const last = G.hoverPath[G.hoverPath.length - 1];
    const { px, py } = tileCenter(last.x, last.y);
    ctx.fillStyle = '#fff2c2';
    ctx.beginPath();
    ctx.arc(px, py, 6, 0, Math.PI * 2);
    ctx.fill();
  }
  // Cursor / hover tile.
  const cur = G.cursor;
  if (cur) {
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 2.2;
    ctx.strokeRect(BOARD_X + cur.x * TILE + 1.5, BOARD_Y + cur.y * TILE + 1.5,
      TILE - 3, TILE - 3);
  }
}

function drawEffects(ctx, G) {
  for (const p of G.projectiles) {
    ctx.strokeStyle = p.color;
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.moveTo(p.x - p.vx * 0.035, p.y - p.vy * 0.035);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const p of G.particles) {
    ctx.globalAlpha = clamp(p.life / p.maxLife, 0, 1);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (const f of G.floaters) {
    const a = clamp(f.life / f.maxLife, 0, 1);
    ctx.globalAlpha = a;
    ctx.font = `800 ${f.size}px Georgia, serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 4.4;
    ctx.strokeStyle = 'rgba(8,10,6,0.9)';
    ctx.strokeText(f.str, f.x, f.y);
    ctx.fillStyle = f.color;
    ctx.fillText(f.str, f.x, f.y);
  }
  ctx.globalAlpha = 1;
}

// ---------------------------------------------------------------- panel
function statBar(ctx, x, y, w, label, value, frac, color) {
  text(ctx, label, x, y, 13, DIM, 'left', '600');
  text(ctx, String(value), x + w, y, 13.5, INK, 'right', '700');
  ctx.fillStyle = 'rgba(255,255,255,0.13)';
  rr(ctx, x + 74, y - 4.5, w - 112, 9, 4);
  ctx.fill();
  ctx.fillStyle = color;
  rr(ctx, x + 74, y - 4.5, Math.max(4, (w - 112) * clamp(frac, 0, 1)), 9, 4);
  ctx.fill();
}

function drawPanel(ctx, G) {
  const x = PANEL_X;
  ctx.fillStyle = 'rgba(24,30,26,0.96)';
  rr(ctx, x, BOARD_Y, PANEL_W, 576, 12);
  ctx.fill();
  ctx.strokeStyle = '#8a7a52';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  const mission = MISSIONS[G.missionIdx];
  text(ctx, mission.title, x + 18, BOARD_Y + 28, 21, INK, 'left', '700');
  text(ctx, 'Objective: ' + mission.objective.text, x + 18, BOARD_Y + 56,
    15.5, GOLD, 'left', '700');
  const foes = G.units.filter((u) => u.alive && u.side === 'enemy').length;
  const friends = G.units.filter((u) => u.alive && u.side === 'player').length;
  const phaseText = G.phase === 'player' ? 'Your turn' : 'Enemy turn';
  text(ctx, `Turn ${G.turn} · ${phaseText} · Squad ${friends} vs Enemy ${foes}` +
    (mission.objective.kind === 'defend' ? ` · Hold ${Math.min(G.turn, 6)}/6` : ''),
    x + 18, BOARD_Y + 82, 14.5, DIM, 'left', '600');
  ctx.strokeStyle = 'rgba(232,199,102,0.4)';
  ctx.beginPath();
  ctx.moveTo(x + 16, BOARD_Y + 100);
  ctx.lineTo(x + PANEL_W - 16, BOARD_Y + 100);
  ctx.stroke();

  // Focus unit: hovered if any, else selected, else first ready ally.
  const hoverUnit = G.cursor ? unitAt(G.units, G.cursor.x, G.cursor.y) : null;
  const sel = G.units.find((u) => u.id === G.selectedId);
  const focus = hoverUnit || sel ||
    G.units.find((u) => u.alive && u.side === 'player' && !u.acted) ||
    G.units.find((u) => u.alive && u.side === 'player');
  let y = BOARD_Y + 126;
  if (focus) {
    const c = CLASSES[focus.cls];
    const chip = focus.side === 'player' ? TEAL : CRIMSON;
    ctx.fillStyle = chip;
    rr(ctx, x + 18, y - 15, 34, 34, 8);
    ctx.fill();
    text(ctx, c.glyph, x + 35, y + 3, 20, '#14201c', 'center', '800');
    text(ctx, focus.name + ' — ' + c.label, x + 64, y - 4, 20, INK, 'left', '700');
    text(ctx, c.weapon + ' · ' + (focus.side === 'player'
      ? (focus.acted ? 'has acted' : focus.moved ? 'moved — choose an action' : 'ready')
      : 'enemy'), x + 64, y + 20, 13.5, DIM, 'left', '500');
    y += 48;
    statBar(ctx, x + 18, y, PANEL_W - 36, 'Health', focus.hp + '/' + focus.maxHp,
      focus.hp / focus.maxHp, '#58c96b');
    y += 24;
    statBar(ctx, x + 18, y, PANEL_W - 36, 'Move', focus.move, focus.move / 7, '#6db3e8');
    y += 24;
    statBar(ctx, x + 18, y, PANEL_W - 36, 'Damage', focus.dmg, focus.dmg / 14, '#e08a5a');
    y += 24;
    const rangeStr = focus.range[0] === focus.range[1]
      ? String(focus.range[0]) : focus.range[0] + '–' + focus.range[1];
    text(ctx, `Range ${rangeStr} · Armour ${focus.armour} · Hit ${focus.hit}% · Crit ${focus.crit}%`,
      x + 18, y, 14.5, INK, 'left', '600');
    y += 24;
    y = wrapText(ctx, c.blurb, x + 18, y, PANEL_W - 36, 13.5, DIM, 18);
  }

  // Terrain under cursor.
  if (G.cursor) {
    const t = terrainOf(charAt(G.map, G.cursor.x, G.cursor.y));
    y += 4;
    text(ctx, 'Terrain: ' + t.name, x + 18, y, 15, GOLD, 'left', '700');
    y += 21;
    y = wrapText(ctx, t.note, x + 18, y, PANEL_W - 36, 13, DIM, 17);
  }

  // Damage preview when hovering a legal target with a unit selected.
  let preview = null;
  if (sel && hoverUnit && (G.targets || []).includes(hoverUnit.id)) {
    preview = { attacker: sel, defender: hoverUnit };
  }
  if (preview) {
    const { attacker, defender } = preview;
    y += 8;
    ctx.fillStyle = defender.side === 'player' ? 'rgba(40,90,60,0.85)' : 'rgba(96,36,32,0.88)';
    rr(ctx, x + 14, y - 14, PANEL_W - 28, 118, 10);
    ctx.fill();
    ctx.strokeStyle = defender.side === 'player' ? '#7dffb0' : '#ff9a8a';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    if (defender.side === 'player') {
      const amount = Math.min(attacker.heal, defender.maxHp - defender.hp);
      text(ctx, `Heal ${defender.name}: +${amount} HP`, x + 28, y + 8, 18, INK, 'left', '700');
      text(ctx, `${defender.hp} → ${defender.hp + amount} of ${defender.maxHp} health`,
        x + 28, y + 38, 15, DIM, 'left', '600');
      text(ctx, 'Click to cast Dawn\'s Mercy.', x + 28, y + 66, 14, DIM, 'left', '500');
    } else {
      const fc = forecast(G.map, attacker, defender);
      text(ctx, `${attacker.name} → ${defender.name}`, x + 28, y + 8, 18, INK, 'left', '700');
      text(ctx, `${fc.hit}% to hit · ${fc.dmg} damage` +
        (fc.lethal ? ' · LETHAL' : ` · leaves ${defender.hp - fc.dmg} HP`),
        x + 28, y + 36, 15.5, fc.lethal ? '#ffd76e' : INK, 'left', '700');
      text(ctx, `Crit ${fc.crit}% for ${fc.critDmg}` +
        (fc.splash ? ` · splash ${fc.splash} to neighbours` : '') +
        ` · cover: ${fc.cover}`, x + 28, y + 60, 13.5, DIM, 'left', '500');
      text(ctx, fc.counter
        ? `Counter: ${fc.counter.hit}% for ${fc.counter.dmg} damage`
        : 'No counterattack possible.', x + 28, y + 84, 14,
        fc.counter ? '#ffb0a0' : '#a8e6b0', 'left', '600');
    }
    y += 118;
  } else if (G.phase === 'player' && !G.busy) {
    y += 8;
    const hint = !sel
      ? 'Click a teal unit (or press Tab) to command it.'
      : sel.moved
        ? 'Click a red target to attack, or Wait (Q) to hold position.'
        : 'Blue tiles: move. Red tiles: attack from here. Hover a target for the forecast.';
    y = wrapText(ctx, hint, x + 18, y + 8, PANEL_W - 36, 14, '#bdf3ec', 19);
  } else if (G.phase === 'enemy') {
    y += 16;
    text(ctx, 'The enemy is moving…', x + 18, y, 16, '#ffb0a0', 'left', '700');
    y += 24;
  }

  // Squad status roster anchored to the panel foot: who is ready, who has
  // acted, and how hurt everyone is, without hunting across the board.
  const rosterY = BOARD_Y + 462;
  ctx.strokeStyle = 'rgba(232,199,102,0.4)';
  ctx.beginPath();
  ctx.moveTo(x + 16, rosterY - 14);
  ctx.lineTo(x + PANEL_W - 16, rosterY - 14);
  ctx.stroke();
  text(ctx, 'SQUAD', x + 18, rosterY, 12.5, GOLD, 'left', '700');
  text(ctx, 'click a name\'s unit or Tab to cycle', x + PANEL_W - 18, rosterY,
    12, DIM, 'right', '500');
  G.units.filter((u) => u.side === 'player').forEach((u, i) => {
    const ry = rosterY + 24 + i * 19;
    const c = CLASSES[u.cls];
    ctx.save();
    if (!u.alive || u.acted) ctx.globalAlpha = 0.45;
    ctx.fillStyle = TEAL;
    rr(ctx, x + 18, ry - 8, 17, 17, 4);
    ctx.fill();
    text(ctx, c.glyph, x + 26.5, ry + 1, 12, '#14201c', 'center', '800');
    text(ctx, u.name, x + 44, ry, 13.5, INK, 'left', '700');
    text(ctx, c.label, x + 108, ry, 12.5, DIM, 'left', '500');
    ctx.fillStyle = 'rgba(255,255,255,0.13)';
    rr(ctx, x + 196, ry - 4, 130, 8, 4);
    ctx.fill();
    const frac = clamp(u.hp / u.maxHp, 0, 1);
    ctx.fillStyle = frac > 0.5 ? '#58c96b' : frac > 0.25 ? '#e8b84b' : '#e05252';
    if (frac > 0) {
      rr(ctx, x + 196, ry - 4, 130 * frac, 8, 4);
      ctx.fill();
    }
    text(ctx, u.alive ? u.hp + '/' + u.maxHp : 'fallen', x + 336, ry, 12.5,
      INK, 'left', '600');
    text(ctx, !u.alive ? '✕' : u.acted ? 'acted' : u.moved ? 'moved' : 'ready',
      x + PANEL_W - 18, ry, 12.5, u.acted || !u.alive ? DIM : '#7dffb0',
      'right', '700');
    ctx.restore();
  });
}

// ---------------------------------------------------------------- chrome
function drawTopBar(ctx, G) {
  ctx.fillStyle = 'rgba(18,24,20,0.97)';
  ctx.fillRect(0, 0, VIEW_W, 92);
  ctx.fillStyle = GOLD;
  ctx.fillRect(0, 92, VIEW_W, 2.5);
  text(ctx, '⚑ BANNERFALL TACTICS', 20, 30, 25, GOLD, 'left', '800');
  const mission = MISSIONS[G.missionIdx];
  text(ctx, G.screen === 'title' ? 'A turn-based tactics campaign in three battles'
    : mission.place + ' · ' + mission.objective.text,
    20, 64, 15, DIM, 'left', '600');
  if (G.screen !== 'title') {
    // Turn-order strip: your squad, then the enemy, acted units dimmed.
    text(ctx, 'TURN ORDER', 560, 24, 12.5, DIM, 'left', '700');
    let x = 560;
    const ordered = [
      ...G.units.filter((u) => u.side === 'player'),
      ...G.units.filter((u) => u.side === 'enemy'),
    ];
    for (const u of ordered) {
      const c = CLASSES[u.cls];
      ctx.save();
      if (!u.alive) ctx.globalAlpha = 0.28;
      else if (u.side === 'player' && u.acted && G.phase === 'player') ctx.globalAlpha = 0.45;
      ctx.fillStyle = u.side === 'player' ? '#1d5a55' : '#6e2a2a';
      rr(ctx, x, 38, 40, 40, 8);
      ctx.fill();
      ctx.strokeStyle = G.selectedId === u.id ? GOLD : 'rgba(255,255,255,0.35)';
      ctx.lineWidth = G.selectedId === u.id ? 2.6 : 1.2;
      ctx.stroke();
      text(ctx, c.glyph, x + 20, 54, 18, INK, 'center', '800');
      text(ctx, u.alive ? String(u.hp) : '✕', x + 20, 71, 11, DIM, 'center', '700');
      ctx.restore();
      x += 46;
      if (u.side === 'player' &&
          !ordered[ordered.indexOf(u) + 1]?.side?.startsWith('player') &&
          ordered[ordered.indexOf(u) + 1]) {
        text(ctx, 'vs', x + 2, 58, 14, GOLD, 'left', '700');
        x += 30;
      }
    }
  }
  text(ctx, 'Renown ' + G.score, VIEW_W - 20, 30, 17, GOLD, 'right', '700');
  text(ctx, G.muted ? 'Sound off (M)' : 'Sound on (M)', VIEW_W - 20, 60, 13.5,
    DIM, 'right', '500');
}

function drawLog(ctx, G) {
  const y = BOARD_Y + ROWS * TILE + 12;
  ctx.fillStyle = 'rgba(18,24,20,0.95)';
  rr(ctx, BOARD_X, y, COLS * TILE, 92, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(138,122,82,0.8)';
  ctx.lineWidth = 1.3;
  ctx.stroke();
  text(ctx, 'BATTLE LOG', BOARD_X + 14, y + 17, 12, GOLD, 'left', '700');
  const lines = G.log.slice(-4);
  lines.forEach((line, i) => {
    text(ctx, line, BOARD_X + 14, y + 40 + i * 15.5, 13.5,
      i === lines.length - 1 ? INK : DIM, 'left', '500');
  });
}

function drawBanner(ctx, G) {
  if (!G.banner || G.time > G.banner.until) return;
  const remain = G.banner.until - G.time;
  const a = clamp(Math.min(remain / 350, (G.banner.span - remain) / 250 + 0.2), 0, 1);
  ctx.save();
  ctx.globalAlpha = a;
  const w = 560;
  const x = BOARD_X + (COLS * TILE - w) / 2;
  const y = BOARD_Y + 196;
  ctx.fillStyle = 'rgba(16,20,16,0.88)';
  rr(ctx, x, y, w, 104, 14);
  ctx.fill();
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 2;
  ctx.stroke();
  text(ctx, G.banner.title, x + w / 2, y + 36, 34,
    G.banner.enemy ? '#ff9a8a' : GOLD, 'center', '800');
  text(ctx, G.banner.sub, x + w / 2, y + 74, 16, INK, 'center', '600');
  ctx.restore();
}

// ---------------------------------------------------------------- screens
function drawTitle(ctx, G) {
  // Dim the staged battlefield behind the title.
  ctx.fillStyle = 'rgba(10,16,14,0.62)';
  ctx.fillRect(0, 92, VIEW_W, VIEW_H - 92);
  text(ctx, 'BANNERFALL', 64, 196, 74, GOLD, 'left', '800');
  text(ctx, 'T A C T I C S', 68, 252, 40, INK, 'left', '700');
  wrapText(ctx, 'Lead Bram, Sella, Odric, Mira and Fen across the Vale. ' +
    'Every tile matters: forests blunt arrows, hills stretch a bowshot, ' +
    'and one bridge can hold an army. Three battles, one banner.',
    68, 306, 560, 17, '#e6dcc0', 25);
  const roster = ['knight', 'archer', 'mage', 'cleric', 'scout'];
  roster.forEach((cls, i) => {
    const c = CLASSES[cls];
    const x = 68 + i * 118;
    ctx.fillStyle = 'rgba(24,32,27,0.92)';
    rr(ctx, x, 404, 106, 118, 10);
    ctx.fill();
    ctx.strokeStyle = 'rgba(232,199,102,0.55)';
    ctx.stroke();
    ctx.fillStyle = TEAL;
    rr(ctx, x + 33, 416, 40, 40, 9);
    ctx.fill();
    text(ctx, c.glyph, x + 53, 437, 22, '#14201c', 'center', '800');
    text(ctx, ['Bram', 'Sella', 'Odric', 'Mira', 'Fen'][i], x + 53, 474,
      16, INK, 'center', '700');
    text(ctx, c.label, x + 53, 496, 12.5, DIM, 'center', '500');
  });
  text(ctx, 'Click a mission to begin · progress is kept between visits',
    68, 562, 14.5, DIM, 'left', '500');
  text(ctx, 'Keyboard + mouse · seeded battles with ?seed=N · fully offline',
    68, 590, 14.5, DIM, 'left', '500');
  text(ctx, 'CHOOSE YOUR BATTLE', 716, 206, 17, GOLD, 'left', '800');
  drawButtons(ctx, G);
}

function drawEndScreen(ctx, G) {
  ctx.fillStyle = 'rgba(10,14,12,0.72)';
  ctx.fillRect(0, 92, VIEW_W, VIEW_H - 92);
  const won = G.screen === 'victory';
  const campaignDone = won && G.missionIdx === MISSIONS.length - 1;
  text(ctx, campaignDone ? 'THE BANNER FLIES AGAIN' : won ? 'VICTORY' : 'DEFEAT',
    VIEW_W / 2, 252, campaignDone ? 52 : 68, won ? GOLD : CRIMSON, 'center', '800');
  const mission = MISSIONS[G.missionIdx];
  const line = won
    ? (campaignDone
      ? 'Vesskar is broken and the Vale is free. The squad marches home under its own banner.'
      : mission.title + ' is won. The road east is open.')
    : mission.title + ' is lost — but a banner can be raised again.';
  wrapText(ctx, line, VIEW_W / 2 - 340, 316, 680, 17, INK, 25);
  const stats = G.stats;
  const rows = [
    ['Turns taken', G.turn + '  (par ' + mission.par + ')'],
    ['Enemies defeated', String(stats.kills)],
    ['Squad standing', G.units.filter((u) => u.alive && u.side === 'player').length + ' of 5'],
    ['Damage dealt / taken', stats.dealt + ' / ' + stats.taken],
    ['Renown earned', '+' + stats.renown + '   (total ' + G.score + ')'],
  ];
  ctx.fillStyle = 'rgba(24,32,27,0.95)';
  rr(ctx, VIEW_W / 2 - 260, 372, 520, 158, 12);
  ctx.fill();
  ctx.strokeStyle = '#8a7a52';
  ctx.stroke();
  rows.forEach(([k, v], i) => {
    text(ctx, k, VIEW_W / 2 - 228, 398 + i * 28, 15.5, DIM, 'left', '600');
    text(ctx, v, VIEW_W / 2 + 228, 398 + i * 28, 15.5, INK, 'right', '700');
  });
  drawButtons(ctx, G);
}

function drawHelp(ctx, G) {
  ctx.fillStyle = 'rgba(8,12,10,0.82)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.fillStyle = '#1c2620';
  rr(ctx, VIEW_W / 2 - 430, 92, 860, 616, 16);
  ctx.fill();
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 2;
  ctx.stroke();
  text(ctx, 'HOW TO PLAY', VIEW_W / 2, 138, 34, GOLD, 'center', '800');
  HELP_LINES.forEach(([k, v], i) => {
    const y = 188 + i * 33;
    if (k) text(ctx, k, VIEW_W / 2 - 392, y, 16, INK, 'left', '700');
    text(ctx, v, VIEW_W / 2 - 150, y, 15.5, DIM, 'left', '500');
  });
  drawButtons(ctx, G);
}

function drawPause(ctx, G) {
  ctx.fillStyle = 'rgba(8,12,10,0.78)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  text(ctx, 'PAUSED', VIEW_W / 2, 250, 52, GOLD, 'center', '800');
  text(ctx, MISSIONS[G.missionIdx].title + ' · Turn ' + G.turn,
    VIEW_W / 2, 296, 17, DIM, 'center', '600');
  drawButtons(ctx, G);
}

export function drawGame(ctx, G) {
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  grad.addColorStop(0, '#22302a');
  grad.addColorStop(1, '#141d18');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // Board frame.
  ctx.fillStyle = '#2c2118';
  rr(ctx, BOARD_X - 7, BOARD_Y - 7, COLS * TILE + 14, ROWS * TILE + 14, 10);
  ctx.fill();
  ctx.strokeStyle = '#8a7a52';
  ctx.lineWidth = 1.8;
  ctx.stroke();
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) drawTile(ctx, G, x, y);
  }
  drawHighlights(ctx, G);
  const sorted = [...G.units].filter((u) => u.alive)
    .sort((a, b) => a.py - b.py);
  for (const u of sorted) drawUnit(ctx, G, u);
  drawEffects(ctx, G);
  drawTopBar(ctx, G);
  if (G.screen === 'playing' || G.screen === 'victory' || G.screen === 'defeat') {
    drawPanel(ctx, G);
    drawLog(ctx, G);
    if (G.screen === 'playing') drawButtons(ctx, G);
    drawBanner(ctx, G);
  }
  if (G.screen === 'title') drawTitle(ctx, G);
  if (G.screen === 'victory' || G.screen === 'defeat') drawEndScreen(ctx, G);
  if (G.paused) drawPause(ctx, G);
  if (G.help) drawHelp(ctx, G);
  // keyOf re-export guard for tree-shaken builds (keeps import honest).
  void keyOf;
}
