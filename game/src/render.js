// Drawing only: the world's state and the current screen in, pixels out.
// The 1280x720 playfield is scaled to fit the window and centred. All art is
// drawn in canvas code; there are no image or font assets.
import { FIELD, HUD_H, PALETTE, FONT, TOTAL_LAPS, KMH } from './config.js';
import { CARS, statBars } from './cars.js';
import { TRACK_DEFS } from './tracks.js';
import { fmtTime, fmtLap, champTable } from './modes.js';
import { FEATS } from './feats.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_TRACKS = 'tracks';
export const SCREEN_CARS = 'cars';
export const SCREEN_RACE = 'race';
export const SCREEN_PAUSE = 'pause';
export const SCREEN_RESULTS = 'results';
export const SCREEN_STANDINGS = 'standings';
export const SCREEN_CHAMPION = 'champion';
export const SCREEN_FEATS = 'feats';
export const SCREEN_HELP = 'help';

function ordinal(n) {
  return n === 1 ? '1st' : n === 2 ? '2nd' : n === 3 ? '3rd' : `${n}th`;
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const fonts = new Map();
  let buttons = [];

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  function toLogical(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (clientX - rect.left - view.x / (window.devicePixelRatio || 1)) / (view.scale / (window.devicePixelRatio || 1)),
      y: (clientY - rect.top - view.y / (window.devicePixelRatio || 1)) / (view.scale / (window.devicePixelRatio || 1)),
    };
  }

  function text(value, x, y, size, color, align, weight) {
    const key = `${size}:${weight || ''}`;
    if (!fonts.has(key)) fonts.set(key, `${weight || ''} ${size}px ${FONT}`);
    context.font = fonts.get(key);
    context.fillStyle = color;
    context.textAlign = align || 'left';
    context.textBaseline = 'alphabetic';
    context.fillText(value, x, y);
  }

  function button(id, x, y, w, h, label, opts) {
    const o = opts || {};
    const hot = o.hot;
    context.fillStyle = o.color || (hot ? '#2b3a55' : '#232b3a');
    context.strokeStyle = hot ? PALETTE.gold : PALETTE.panelEdge;
    context.lineWidth = hot ? 2 : 1;
    roundRect(x, y, w, h, 8);
    context.fill();
    context.stroke();
    text(label, x + w / 2, y + h / 2 + (o.size || 20) * 0.36, o.size || 20, o.textColor || PALETTE.text, 'center', o.bold ? '700' : '');
    buttons.push({ id, x, y, w, h });
    return { id, x, y, w, h };
  }

  function roundRect(x, y, w, h, r) {
    context.beginPath();
    context.moveTo(x + r, y);
    context.arcTo(x + w, y, x + w, y + h, r);
    context.arcTo(x + w, y + h, x, y + h, r);
    context.arcTo(x, y + h, x, y, r);
    context.arcTo(x, y, x + w, y, r);
    context.closePath();
  }

  function panel(x, y, w, h, fill) {
    context.fillStyle = fill || PALETTE.panel;
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 1;
    roundRect(x, y, w, h, 12);
    context.fill();
    context.stroke();
  }

  // ---- track and cars ----

  function drawScenery(track) {
    const pal = track.palette;
    context.fillStyle = pal.ground;
    context.fillRect(0, HUD_H, FIELD.width, FIELD.height - HUD_H);
    // Soft patches of the second ground tone.
    context.fillStyle = pal.ground2;
    for (let i = 0; i < track.scenery.length; i += 1) {
      const s = track.scenery[i];
      if (s.kind !== 'dune') continue;
      context.beginPath();
      context.ellipse(s.x, s.y, 60 * s.size, 26 * s.size, 0, 0, Math.PI * 2);
      context.fill();
    }
    for (let i = 0; i < track.scenery.length; i += 1) {
      const s = track.scenery[i];
      if (s.kind === 'dune' || s.kind === 'crowd') continue;
      drawSceneryItem(s, pal);
    }
    for (let i = 0; i < track.scenery.length; i += 1) {
      const s = track.scenery[i];
      if (s.kind !== 'crowd') continue;
      context.fillStyle = i % 2 ? '#f2c94c' : '#4fc3f7';
      context.beginPath();
      context.arc(s.x, s.y, 3.5, 0, Math.PI * 2);
      context.fill();
    }
  }

  function drawSceneryItem(s, pal) {
    const shade = s.shade;
    if (s.kind === 'tree' || s.kind === 'pine' || s.kind === 'palm') {
      context.fillStyle = s.kind === 'pine' ? `rgb(${30 * shade | 0},${90 * shade | 0},${50 * shade | 0})` : `rgb(${40 * shade | 0},${120 * shade | 0},${55 * shade | 0})`;
      context.beginPath();
      context.arc(s.x, s.y, 11 * s.size, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = `rgb(${70 * shade | 0},${160 * shade | 0},${80 * shade | 0})`;
      context.beginPath();
      context.arc(s.x - 3, s.y - 3, 7 * s.size, 0, Math.PI * 2);
      context.fill();
      if (s.kind === 'palm') {
        context.strokeStyle = '#8a6a3f';
        context.lineWidth = 2;
        context.beginPath();
        context.moveTo(s.x, s.y);
        context.lineTo(s.x + 8, s.y - 6);
        context.stroke();
      }
    } else if (s.kind === 'rock') {
      context.fillStyle = `rgb(${120 * shade | 0},${118 * shade | 0},${112 * shade | 0})`;
      context.beginPath();
      context.arc(s.x, s.y, 7 * s.size, 0, Math.PI * 2);
      context.fill();
    } else if (s.kind === 'cactus') {
      context.fillStyle = `rgb(${60 * shade | 0},${140 * shade | 0},${70 * shade | 0})`;
      context.fillRect(s.x - 2, s.y - 10 * s.size, 4, 20 * s.size);
      context.fillRect(s.x - 8, s.y - 4, 6, 3);
      context.fillRect(s.x + 2, s.y - 7, 6, 3);
    } else if (s.kind === 'umbrella') {
      context.fillStyle = '#ff7a3d';
      context.beginPath();
      context.arc(s.x, s.y, 9, Math.PI, 0);
      context.fill();
    } else if (s.kind === 'lamp') {
      context.fillStyle = '#ffd23d';
      context.beginPath();
      context.arc(s.x, s.y, 4, 0, Math.PI * 2);
      context.fill();
    }
  }

  function traceCentreline(track) {
    context.beginPath();
    context.moveTo(track.samples[0].x, track.samples[0].y);
    for (let i = 1; i < track.samples.length; i += 1) {
      context.lineTo(track.samples[i].x, track.samples[i].y);
    }
    context.closePath();
  }

  function drawTrack(track, race) {
    const pal = track.palette;
    drawScenery(track);
    // Asphalt with a light border, then the centre dashes.
    context.lineJoin = 'round';
    context.lineCap = 'round';
    traceCentreline(track);
    context.strokeStyle = pal.edge;
    context.lineWidth = track.width + 14;
    context.stroke();
    traceCentreline(track);
    context.strokeStyle = pal.asphalt;
    context.lineWidth = track.width;
    context.stroke();
    traceCentreline(track);
    context.strokeStyle = pal.line;
    context.lineWidth = 3;
    context.setLineDash([20, 26]);
    context.stroke();
    context.setLineDash([]);
    // Checkered start line across the road at sample 0.
    const s0 = track.samples[0];
    const nx = Math.cos(s0.ang + Math.PI / 2);
    const ny = Math.sin(s0.ang + Math.PI / 2);
    const dx = Math.cos(s0.ang);
    const dy = Math.sin(s0.ang);
    const cols = 8;
    const cell = track.width / cols;
    for (let r = 0; r < 2; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        context.fillStyle = (r + c) % 2 ? '#111111' : '#f2f5fa';
        const cx = s0.x - nx * track.width / 2 + nx * c * cell + dx * (r * 9 - 9);
        const cy = s0.y - ny * track.width / 2 + ny * c * cell + dy * (r * 9 - 9);
        context.save();
        context.translate(cx + nx * cell / 2, cy + ny * cell / 2);
        context.rotate(s0.ang);
        context.fillRect(-cell / 2, -4.5, cell, 9);
        context.restore();
      }
    }
    // Boost pads: glowing chevrons on the road.
    for (let i = 0; i < track.boostPads.length; i += 1) {
      const pad = track.boostPads[i];
      context.save();
      context.translate(pad.x, pad.y);
      context.rotate(pad.ang);
      context.fillStyle = 'rgba(88, 214, 141, 0.9)';
      for (let k = -1; k <= 1; k += 1) {
        context.beginPath();
        context.moveTo(k * 12 - 8, -14);
        context.lineTo(k * 12 + 8, 0);
        context.lineTo(k * 12 - 8, 14);
        context.lineTo(k * 12 - 2, 0);
        context.closePath();
        context.fill();
      }
      context.restore();
    }
    // Skid marks fade where cars drifted.
    if (race) {
      context.strokeStyle = 'rgba(20, 20, 24, 0.45)';
      context.lineWidth = 4;
      for (let i = 0; i < race.skids.length; i += 1) {
        const sk = race.skids[i];
        context.globalAlpha = Math.min(1, sk.life / 2);
        context.beginPath();
        context.moveTo(sk.x - Math.cos(sk.ang) * 10, sk.y - Math.sin(sk.ang) * 10);
        context.lineTo(sk.x + Math.cos(sk.ang) * 10, sk.y + Math.sin(sk.ang) * 10);
        context.stroke();
      }
      context.globalAlpha = 1;
      for (let i = 0; i < race.particles.length; i += 1) {
        const p = race.particles[i];
        if (p.kind === 'smoke') {
          context.fillStyle = `rgba(200, 200, 205, ${0.4 * (p.life / p.max)})`;
          context.beginPath();
          context.arc(p.x, p.y, p.size * (1.6 - p.life / p.max), 0, Math.PI * 2);
          context.fill();
        } else {
          context.fillStyle = '#ffd23d';
          context.fillRect(p.x - 3, p.y - 3, 6, 6);
        }
      }
    }
  }

  function drawCar(car, ghost) {
    const def = car.def;
    context.save();
    context.translate(car.x, car.y);
    context.rotate(car.angle + (car.slip || 0));
    context.globalAlpha = ghost ? 0.35 : 1;
    if (car.isPlayer && !ghost) {
      context.strokeStyle = '#ffffff';
      context.lineWidth = 2;
    }
    const L = 36;
    const W = 19;
    context.fillStyle = def.color;
    context.beginPath();
    if (def.shape === 'dart') {
      context.moveTo(L / 2, 0);
      context.lineTo(L / 2 - 10, -W / 2);
      context.lineTo(-L / 2 + 6, -W / 2);
      context.lineTo(-L / 2, 0);
      context.lineTo(-L / 2 + 6, W / 2);
      context.lineTo(L / 2 - 10, W / 2);
    } else if (def.shape === 'fin') {
      context.moveTo(L / 2 - 4, 0);
      context.lineTo(L / 2 - 12, -W / 2);
      context.lineTo(-L / 2 + 2, -W / 2);
      context.lineTo(-L / 2, 0);
      context.lineTo(-L / 2 + 2, W / 2);
      context.lineTo(L / 2 - 12, W / 2);
    } else {
      context.moveTo(L / 2 - 6, -W / 2);
      context.quadraticCurveTo(L / 2, 0, L / 2 - 6, W / 2);
      context.lineTo(-L / 2 + 4, W / 2);
      context.lineTo(-L / 2, 0);
      context.lineTo(-L / 2 + 4, -W / 2);
    }
    context.closePath();
    context.fill();
    if (car.isPlayer && !ghost) context.stroke();
    // Windshield, stripe and rear wing, in the accent colour.
    context.fillStyle = def.accent;
    context.fillRect(2, -W / 2 + 3, 9, W - 6);
    context.fillStyle = 'rgba(20, 24, 32, 0.85)';
    context.fillRect(-2, -W / 2 + 4, 7, W - 8);
    context.fillStyle = def.accent;
    context.fillRect(-L / 2 - 2, -W / 2 - 2, 4, W + 4);
    if (def.shape === 'fin') {
      context.fillStyle = def.accent;
      context.fillRect(-4, -2, 14, 4);
    }
    context.restore();
    context.globalAlpha = 1;
    // Player marker: a small gold chevron above the car.
    if (car.isPlayer && !ghost) {
      context.fillStyle = PALETTE.gold;
      context.beginPath();
      context.moveTo(car.x, car.y - 26);
      context.lineTo(car.x - 7, car.y - 36);
      context.lineTo(car.x + 7, car.y - 36);
      context.closePath();
      context.fill();
    }
  }

  // ---- HUD ----

  function drawMinimap(track, cars) {
    const bx = 872;
    const by = 10;
    const bw = 240;
    const bh = 44;
    context.fillStyle = 'rgba(10, 14, 20, 0.85)';
    roundRect(bx, by, bw, bh, 6);
    context.fill();
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (let i = 0; i < track.samples.length; i += 1) {
      const s = track.samples[i];
      if (s.x < minX) minX = s.x;
      if (s.y < minY) minY = s.y;
      if (s.x > maxX) maxX = s.x;
      if (s.y > maxY) maxY = s.y;
    }
    const sc = Math.min((bw - 12) / (maxX - minX), (bh - 12) / (maxY - minY));
    const ox = bx + (bw - (maxX - minX) * sc) / 2;
    const oy = by + (bh - (maxY - minY) * sc) / 2;
    context.strokeStyle = '#c8ccd4';
    context.lineWidth = 2;
    context.beginPath();
    for (let i = 0; i < track.samples.length; i += 1) {
      const s = track.samples[i];
      const px = ox + (s.x - minX) * sc;
      const py = oy + (s.y - minY) * sc;
      if (i === 0) context.moveTo(px, py);
      else context.lineTo(px, py);
    }
    context.closePath();
    context.stroke();
    for (let i = 0; i < cars.length; i += 1) {
      const c = cars[i];
      context.fillStyle = c.isPlayer ? PALETTE.gold : c.def.color;
      context.beginPath();
      context.arc(ox + (c.x - minX) * sc, oy + (c.y - minY) * sc, c.isPlayer ? 4 : 2.6, 0, Math.PI * 2);
      context.fill();
    }
  }

  function drawHud(race) {
    const p = race.player;
    context.fillStyle = '#10141d';
    context.fillRect(0, 0, FIELD.width, HUD_H);
    context.fillStyle = PALETTE.panelEdge;
    context.fillRect(0, HUD_H - 1, FIELD.width, 1);
    text(`${ordinal(p.pos)} / ${race.cars.length}`, 20, 42, 30, p.pos === 1 ? PALETTE.gold : PALETTE.text, 'left', '700');
    text('POS', 20, 18, 13, PALETTE.muted, 'left', '700');
    text(`LAP ${Math.min(Math.max(p.lap, 1), TOTAL_LAPS)} / ${TOTAL_LAPS}`, 150, 42, 30, PALETTE.text, 'left', '700');
    text('LAP', 150, 18, 13, PALETTE.muted, 'left', '700');
    text(fmtTime(race.raceTime), 400, 30, 26, PALETTE.text, 'left', '700');
    text(`BEST ${fmtLap(p.bestLap)}`, 400, 54, 14, PALETTE.muted, 'left');
    if (race.track.weather === 'rain') {
      context.fillStyle = '#1d3a4d';
      roundRect(560, 12, 62, 22, 5);
      context.fill();
      text('RAIN', 591, 28, 13, '#7fd4ff', 'center', '700');
    }
    drawMinimap(race.track, race.cars);
    const kmh = Math.max(0, Math.round(Math.abs(p.speed) * KMH));
    text(`${kmh}`, 1150, 42, 34, kmh > 300 ? PALETTE.gold : PALETTE.text, 'right', '700');
    text('km/h', 1264, 42, 15, PALETTE.muted, 'right');
    if (p.boostT > 0) {
      text('BOOST', 1150, 60, 13, '#58d68d', 'right', '700');
    }
    // Countdown, big in the middle of the road (3, 2, 1, then GO!).
    if (race.phase === 'countdown') {
      const n = Math.min(3, Math.ceil(race.countT));
      const label = n > 0 ? String(n) : 'GO!';
      context.fillStyle = 'rgba(10, 14, 20, 0.55)';
      context.fillRect(0, HUD_H, FIELD.width, FIELD.height - HUD_H);
      text(label, FIELD.width / 2, 400, 150, n > 0 ? PALETTE.text : '#58d68d', 'center', '700');
      text('Get ready…', FIELD.width / 2, 460, 24, PALETTE.muted, 'center');
    }
    if (race.messageT > 0 && race.message) {
      text(race.message, FIELD.width / 2, 130, 34, PALETTE.gold, 'center', '700');
    }
  }

  function drawToasts(toasts) {
    let y = FIELD.height - 16;
    for (let i = toasts.length - 1; i >= 0; i -= 1) {
      const t = toasts[i];
      const alpha = Math.min(1, t.t < 0.4 ? t.t / 0.4 : 1);
      context.globalAlpha = alpha;
      panel(20, y - 44, 420, 44, 'rgba(23, 28, 38, 0.95)');
      context.fillStyle = PALETTE.gold;
      context.beginPath();
      context.arc(42, y - 22, 9, 0, Math.PI * 2);
      context.fill();
      text('★', 42, y - 15, 15, '#171c26', 'center', '700');
      text(t.title, 62, y - 26, 16, PALETTE.text, 'left', '700');
      text(t.desc, 62, y - 8, 13, PALETTE.muted, 'left');
      context.globalAlpha = 1;
      y -= 54;
    }
  }

  function drawRaceField(race, dim) {
    context.save();
    // Screen shake after a collision, driven by the race clock so a staged
    // screenshot scene paints the same frame every time.
    if (race.shake > 0) {
      const jx = Math.sin(race.time * 91.7) * race.shake;
      const jy = Math.cos(race.time * 113.3) * race.shake;
      context.translate(jx, jy);
    }
    drawTrack(race.track, race);
    // Time-trial ghost, translucent, a lap behind the player.
    if (race.mode === 'trial' && race.ghost.length > 0) {
      const t = race.raceTime - race.player.lapStart;
      let g = race.ghost[0];
      for (let i = 0; i < race.ghost.length; i += 1) {
        if (race.ghost[i].t <= t) g = race.ghost[i];
        else break;
      }
      if (g) drawCar({ def: race.player.def, x: g.x, y: g.y, angle: race.player.angle, slip: 0, isPlayer: false }, true);
    }
    for (let i = 0; i < race.cars.length; i += 1) {
      if (!race.cars[i].isPlayer) drawCar(race.cars[i]);
    }
    drawCar(race.player);
    // Rain streaks over everything.
    if (race.track.weather === 'rain') {
      context.strokeStyle = 'rgba(180, 210, 235, 0.5)';
      context.lineWidth = 1.5;
      for (let i = 0; i < race.rain.length; i += 1) {
        const d = race.rain[i];
        context.beginPath();
        context.moveTo(d.x, d.y);
        context.lineTo(d.x - d.len * 0.25, d.y + d.len);
        context.stroke();
      }
    }
    context.restore();
    if (dim) {
      context.fillStyle = 'rgba(10, 14, 20, 0.45)';
      context.fillRect(0, HUD_H, FIELD.width, FIELD.height - HUD_H);
    }
  }

  // ---- screens ----

  function drawTitle(v) {
    if (v.demo) drawRaceField(v.demo, false);
    context.fillStyle = 'rgba(10, 13, 20, 0.72)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    text('SOLARWIND', FIELD.width / 2, 150, 84, PALETTE.text, 'center', '800');
    text('GRAND PRIX', FIELD.width / 2, 222, 84, PALETTE.gold, 'center', '800');
    text('Six circuits. Eight cars. One champion.', FIELD.width / 2, 262, 22, PALETTE.muted, 'center');
    const bw = 340;
    const bx = (FIELD.width - bw) / 2;
    button('champ', bx, 300, bw, 52, '🏁  Championship', { size: 22, hot: true });
    button('quick', bx, 362, bw, 52, 'Quick Race', { size: 22 });
    button('trial', bx, 424, bw, 52, 'Time Trial', { size: 22 });
    button('feats', bx, 486, bw, 52, `Feats  (${v.store.unlockedCount()} / 20)`, { size: 22 });
    button('help', bx, 548, bw, 52, 'How to Play', { size: 22 });
    const rec = v.store.recordCount();
    text(`Best laps recorded on ${rec} of 6 tracks  ·  ${v.store.state.stats.wins} wins  ·  ${v.store.state.stats.races} races`, FIELD.width / 2, 640, 16, PALETTE.muted, 'center');
    text('Arrows / WASD to drive  ·  P pause  ·  R restart  ·  M mute', FIELD.width / 2, 668, 16, PALETTE.muted, 'center');
  }

  function drawTrackCard(track, x, y, w, h, selected, best) {
    panel(x, y, w, h, selected ? '#232c3e' : PALETTE.panel);
    // Mini track preview.
    context.strokeStyle = track.palette.asphalt;
    context.lineWidth = 10;
    context.beginPath();
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (let i = 0; i < track.samples.length; i += 1) {
      const s = track.samples[i];
      if (s.x < minX) minX = s.x;
      if (s.y < minY) minY = s.y;
      if (s.x > maxX) maxX = s.x;
      if (s.y > maxY) maxY = s.y;
    }
    const sc = Math.min((w - 40) / (maxX - minX), 90 / (maxY - minY));
    const ox = x + (w - (maxX - minX) * sc) / 2;
    const oy = y + 14 + (90 - (maxY - minY) * sc) / 2;
    for (let i = 0; i < track.samples.length; i += 1) {
      const s = track.samples[i];
      const px = ox + (s.x - minX) * sc;
      const py = oy + (s.y - minY) * sc;
      if (i === 0) context.moveTo(px, py);
      else context.lineTo(px, py);
    }
    context.closePath();
    context.stroke();
    context.strokeStyle = track.palette.line;
    context.lineWidth = 1.5;
    context.stroke();
    text(track.name, x + 18, y + 138, 22, PALETTE.text, 'left', '700');
    text(track.tag, x + 18, y + 162, 14, PALETTE.muted, 'left');
    const badge = track.weather === 'rain' ? '🌧 RAIN · low grip' : '☀ CLEAR';
    text(badge, x + 18, y + 186, 14, track.weather === 'rain' ? '#7fd4ff' : PALETTE.gold, 'left', '700');
    if (best) text(`BEST LAP ${fmtLap(best)}`, x + w - 18, y + 186, 14, PALETTE.good, 'right', '700');
  }

  function drawTracks(v) {
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    text('Choose your circuit', 40, 64, 36, PALETTE.text, 'left', '700');
    text(v.mode === 'champ' ? 'Championship · Round ' + (v.champ.round + 1) + ' of 6' : v.mode === 'trial' ? 'Time Trial · solo against your ghost' : 'Quick Race · 3 laps against 7 rivals', 40, 94, 18, PALETTE.muted, 'left');
    const cw = 392;
    const ch = 204;
    const gx = 40;
    const gy = 120;
    for (let i = 0; i < TRACK_DEFS.length; i += 1) {
      const x = gx + (i % 3) * (cw + 16);
      const y = gy + Math.floor(i / 3) * (ch + 16);
      drawTrackCard(v.tracks[i], x, y, cw, ch, v.selectedTrack === i, v.store.record(v.tracks[i].id) ? v.store.record(v.tracks[i].id).time : 0);
      buttons.push({ id: `track:${i}`, x, y, w: cw, h: ch });
    }
    button('back', 40, 640, 180, 44, '← Back', { size: 18 });
  }

  function drawCarCard(car, x, y, w, h, selected) {
    panel(x, y, w, h, selected ? '#232c3e' : PALETTE.panel);
    // The car's silhouette, drawn large.
    const fake = { def: car, x: x + w / 2, y: y + 52, angle: 0, slip: 0, isPlayer: false };
    context.save();
    context.translate(fake.x, fake.y);
    context.scale(2.1, 2.1);
    context.translate(-fake.x, -fake.y);
    drawCar(fake);
    context.restore();
    text(car.name, x + w / 2, y + 104, 22, PALETTE.text, 'center', '700');
    const bars = statBars(car);
    const labels = [['SPD', bars.speed], ['ACC', bars.accel], ['GRP', bars.grip], ['HDL', bars.handling]];
    for (let i = 0; i < labels.length; i += 1) {
      const [lab, val] = labels[i];
      const by = y + 122 + i * 16;
      text(lab, x + 18, by + 11, 11, PALETTE.muted, 'left', '700');
      context.fillStyle = '#2b3345';
      context.fillRect(x + 56, by, w - 74, 8);
      context.fillStyle = car.color;
      context.fillRect(x + 56, by, (w - 74) * Math.max(0.08, Math.min(1, val)), 8);
    }
    // Description, wrapped to two lines inside the card.
    context.font = `12px ${FONT}`;
    const words = car.desc.split(' ');
    const lines = [''];
    for (const word of words) {
      const trial = lines[lines.length - 1] ? `${lines[lines.length - 1]} ${word}` : word;
      if (context.measureText(trial).width > w - 36 && lines[lines.length - 1]) lines.push(word);
      else lines[lines.length - 1] = trial;
    }
    text(lines[0] || '', x + 18, y + h - 30, 12, PALETTE.muted, 'left');
    if (lines[1]) text(lines[1], x + 18, y + h - 14, 12, PALETTE.muted, 'left');
  }

  function drawCars(v) {
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    text('Choose your car', 40, 64, 36, PALETTE.text, 'left', '700');
    text(`${v.tracks[v.selectedTrack].name}  ·  ${v.tracks[v.selectedTrack].tag}`, 40, 94, 18, PALETTE.muted, 'left');
    const cw = 290;
    const ch = 236;
    const gx = 40;
    const gy = 118;
    for (let i = 0; i < CARS.length; i += 1) {
      const x = gx + (i % 4) * (cw + 12);
      const y = gy + Math.floor(i / 4) * (ch + 14);
      drawCarCard(CARS[i], x, y, cw, ch, v.selectedCar === i);
      buttons.push({ id: `car:${i}`, x, y, w: cw, h: ch });
    }
    button('back', 40, 640, 180, 44, '← Back', { size: 18 });
  }

  function drawResultsTable(v, results, y0) {
    panel(190, y0, 900, 46 + results.length * 34 + 16, PALETTE.panel);
    text('POS', 220, y0 + 32, 14, PALETTE.muted, 'left', '700');
    text('DRIVER', 290, y0 + 32, 14, PALETTE.muted, 'left', '700');
    text('CAR', 560, y0 + 32, 14, PALETTE.muted, 'left', '700');
    text('BEST LAP', 700, y0 + 32, 14, PALETTE.muted, 'left', '700');
    text('TOTAL', 830, y0 + 32, 14, PALETTE.muted, 'left', '700');
    text('PTS', 1010, y0 + 32, 14, PALETTE.muted, 'left', '700');
    for (let i = 0; i < results.length; i += 1) {
      const r = results[i];
      const y = y0 + 46 + i * 34;
      if (r.isPlayer) {
        context.fillStyle = 'rgba(242, 201, 76, 0.14)';
        context.fillRect(196, y - 20, 888, 32);
      }
      text(ordinal(r.pos), 220, y + 6, 17, r.pos === 1 ? PALETTE.gold : PALETTE.text, 'left', '700');
      text(r.isPlayer ? 'You' : r.name, 290, y + 6, 17, PALETTE.text, 'left', r.isPlayer ? '700' : '');
      context.fillStyle = r.car.color;
      context.beginPath();
      context.arc(566, y - 1, 7, 0, Math.PI * 2);
      context.fill();
      text(r.car.name, 580, y + 6, 15, PALETTE.muted, 'left');
      text(fmtLap(r.bestLap), 700, y + 6, 15, PALETTE.text, 'left');
      text(r.finished ? fmtTime(r.totalTime) : 'DNF', 830, y + 6, 15, PALETTE.text, 'left');
      text(r.points ? String(r.points) : '–', 1010, y + 6, 15, PALETTE.text, 'left', '700');
    }
  }

  function drawResults(v) {
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    const r = v.race.results;
    const me = r.find((x) => x.isPlayer);
    const title = me.pos === 1 ? '🏆 You win!' : me.pos <= 3 ? `Podium — ${ordinal(me.pos)} place` : `${ordinal(me.pos)} place`;
    text(title, FIELD.width / 2, 66, 40, me.pos === 1 ? PALETTE.gold : PALETTE.text, 'center', '700');
    text(`${v.race.track.name}  ·  ${v.mode === 'champ' ? 'Championship round ' + v.champ.round + ' of 6' : v.mode === 'trial' ? 'Time Trial' : 'Quick Race'}`, FIELD.width / 2, 96, 18, PALETTE.muted, 'center');
    drawResultsTable(v, r, 120);
    const by = 540;
    if (v.mode === 'champ' && !v.champ.done) {
      button('next', 340, by, 260, 52, 'Next Race →', { size: 20, hot: true });
      button('standings', 620, by, 260, 52, 'Standings', { size: 20 });
    } else if (v.mode === 'champ' && v.champ.done) {
      button('champion', 340, by, 600, 52, 'See the Champion →', { size: 20, hot: true });
    } else {
      button('again', 340, by, 260, 52, 'Race Again', { size: 20, hot: true });
      button('menu', 620, by, 260, 52, 'Main Menu', { size: 20 });
    }
    button('tracks', 540, 610, 200, 44, 'Change Track', { size: 18 });
  }

  function drawStandings(v) {
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    text('Championship Standings', FIELD.width / 2, 70, 38, PALETTE.text, 'center', '700');
    text(`After round ${v.champ.round} of 6`, FIELD.width / 2, 100, 18, PALETTE.muted, 'center');
    const table = champTable(v.champ);
    panel(340, 130, 600, 50 + table.length * 36, PALETTE.panel);
    for (let i = 0; i < table.length; i += 1) {
      const row = table[i];
      const y = 130 + 50 + i * 36;
      text(ordinal(i + 1), 380, y + 6, 18, i === 0 ? PALETTE.gold : PALETTE.text, 'left', '700');
      text(row.name, 460, y + 6, 18, row.name === 'You' ? PALETTE.gold : PALETTE.text, 'left', row.name === 'You' ? '700' : '');
      text(String(row.points), 880, y + 6, 18, PALETTE.text, 'right', '700');
      text('PTS', 920, y + 6, 14, PALETTE.muted, 'left');
    }
    if (!v.champ.done) button('next', 490, 560, 300, 52, 'Next Race →', { size: 20, hot: true });
    else button('champion', 490, 560, 300, 52, 'See the Champion →', { size: 20, hot: true });
    button('menu', 540, 626, 200, 44, 'Main Menu', { size: 18 });
  }

  function drawChampion(v) {
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    const table = champTable(v.champ);
    const winner = table[0];
    text('🏆', FIELD.width / 2, 130, 90, PALETTE.gold, 'center');
    text(winner.name === 'You' ? 'You are the Champion!' : `${winner.name} wins the championship`, FIELD.width / 2, 200, 40, PALETTE.gold, 'center', '700');
    text(`Solarwind Grand Prix · ${winner.points} points across 6 circuits`, FIELD.width / 2, 234, 18, PALETTE.muted, 'center');
    panel(340, 260, 600, 50 + Math.min(table.length, 4) * 36, PALETTE.panel);
    for (let i = 0; i < Math.min(table.length, 4); i += 1) {
      const row = table[i];
      const y = 260 + 50 + i * 36;
      text(ordinal(i + 1), 380, y + 6, 18, i === 0 ? PALETTE.gold : PALETTE.text, 'left', '700');
      text(row.name, 460, y + 6, 18, row.name === 'You' ? PALETTE.gold : PALETTE.text, 'left', '700');
      text(String(row.points), 880, y + 6, 18, PALETTE.text, 'right', '700');
    }
    button('again', 340, 560, 280, 52, 'New Championship', { size: 20, hot: true });
    button('menu', 640, 560, 280, 52, 'Main Menu', { size: 20 });
  }

  function drawFeats(v) {
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    text('Feats', 40, 64, 36, PALETTE.text, 'left', '700');
    text(`${v.store.unlockedCount()} of 20 unlocked`, 40, 94, 18, PALETTE.muted, 'left');
    const cw = 290;
    const ch = 96;
    for (let i = 0; i < FEATS.length; i += 1) {
      const x = 40 + (i % 4) * (cw + 12);
      const y = 120 + Math.floor(i / 4) * (ch + 12);
      const f = FEATS[i];
      const got = v.store.unlocked(f.id);
      panel(x, y, cw, ch, got ? '#2a2410' : PALETTE.panel);
      text(got ? '★' : '☆', x + 16, y + 34, 22, got ? PALETTE.gold : PALETTE.muted, 'left', '700');
      text(f.name, x + 48, y + 30, 17, got ? PALETTE.text : PALETTE.muted, 'left', '700');
      context.font = `12px ${FONT}`;
      const words = f.desc.split(' ');
      const lines = [''];
      for (const word of words) {
        const trial = lines[lines.length - 1] ? `${lines[lines.length - 1]} ${word}` : word;
        if (context.measureText(trial).width > cw - 66 && lines[lines.length - 1]) lines.push(word);
        else lines[lines.length - 1] = trial;
      }
      text(lines[0] || '', x + 48, y + 50, 12, PALETTE.muted, 'left');
      if (lines[1]) text(lines[1], x + 48, y + 66, 12, PALETTE.muted, 'left');
      if (got) {
        context.fillStyle = PALETTE.gold;
        context.fillRect(x + cw - 70, y + 14, 54, 18);
        text('EARNED', x + cw - 43, y + 28, 11, '#171c26', 'center', '700');
      }
    }
    button('back', 40, 640, 180, 44, '← Back', { size: 18 });
  }

  function drawHelp(v) {
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    text('How to Play', 40, 64, 36, PALETTE.text, 'left', '700');
    panel(40, 110, 1200, 470, PALETTE.panel);
    const lines = [
      ['Drive', '↑ / W accelerate · ↓ / S brake & reverse · ← → / A D steer'],
      ['Drift', 'Steer hard at speed to drift — smoke, skid marks, tighter turns, a little speed lost'],
      ['Boost', 'Green chevrons on the road give you a burst of speed'],
      ['Off track', 'Grass, sand and snow slow you down — stay on the asphalt'],
      ['Rain', 'Two circuits run in the rain: less grip, longer braking'],
      ['Laps', '3 laps per race. Cross the checkered line to count a lap'],
      ['Modes', 'Championship: 6 races, points 10-8-6-5-4-3-2-1 · Quick Race: one race, 7 rivals · Time Trial: solo, beat your ghost'],
      ['Keys', 'P pause · R restart · M mute · Mouse for every menu'],
      ['Feats', '20 feats to earn — wins, clean laps, drifts, photo finishes and more'],
    ];
    for (let i = 0; i < lines.length; i += 1) {
      const y = 150 + i * 46;
      text(lines[i][0], 70, y, 20, PALETTE.gold, 'left', '700');
      text(lines[i][1], 220, y, 18, PALETTE.text, 'left');
    }
    button('back', 40, 640, 180, 44, '← Back', { size: 18 });
  }

  function drawPause(v) {
    drawRaceField(v.race, true);
    drawHud(v.race);
    context.fillStyle = 'rgba(10, 14, 20, 0.6)';
    context.fillRect(0, HUD_H, FIELD.width, FIELD.height - HUD_H);
    panel(440, 220, 400, 300, PALETTE.panel);
    text('Paused', FIELD.width / 2, 290, 40, PALETTE.text, 'center', '700');
    button('resume', 490, 320, 300, 48, 'Resume', { size: 20, hot: true });
    button('restart', 490, 380, 300, 48, 'Restart Race', { size: 20 });
    button('quit', 490, 440, 300, 48, 'Quit to Menu', { size: 20 });
  }

  /** Paint one frame for the view model main.js builds; returns clickable buttons. */
  function drawView(v) {
    buttons = [];
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    if (v.screen === SCREEN_TITLE) drawTitle(v);
    else if (v.screen === SCREEN_TRACKS) drawTracks(v);
    else if (v.screen === SCREEN_CARS) drawCars(v);
    else if (v.screen === SCREEN_RACE) {
      drawRaceField(v.race, false);
      drawHud(v.race);
      drawToasts(v.toasts);
    } else if (v.screen === SCREEN_PAUSE) drawPause(v);
    else if (v.screen === SCREEN_RESULTS) drawResults(v);
    else if (v.screen === SCREEN_STANDINGS) drawStandings(v);
    else if (v.screen === SCREEN_CHAMPION) drawChampion(v);
    else if (v.screen === SCREEN_FEATS) drawFeats(v);
    else if (v.screen === SCREEN_HELP) drawHelp(v);
    return buttons;
  }

  resize();
  window.addEventListener('resize', resize);
  return { drawView, toLogical };
}
