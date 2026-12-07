// Everything on screen: the floodlit stadium, the striped pitch, the goals,
// the players and the ball, the scoreboard and clock, and the title, goal,
// stoppage and full-time overlays. Layout is computed from the canvas size
// each frame, so the game looks right at any window size.

import { BALL, DIFFICULTY, FONT, FONT_DISPLAY, PALETTE, PITCH, PLAYER, SCREEN_DEADBALL, SCREEN_FULLTIME, SCREEN_GOAL, SCREEN_KICKOFF, SCREEN_TITLE, TEAMS, clockText } from './config.js';
import { clamp } from './random.js';

const HUD_H = 48;
const BOTTOM_H = 42;
const CROWD_BAND = 26;
const MARGIN_X = 40;

/** The pitch rectangle and scales for a canvas of w x h CSS pixels. */
export function layoutFor(w, h) {
  const pitch = {
    x: MARGIN_X,
    y: HUD_H + CROWD_BAND,
    w: w - MARGIN_X * 2,
    h: h - HUD_H - BOTTOM_H - CROWD_BAND * 2,
  };
  return {
    w, h, pitch,
    sx: pitch.w / PITCH.width,
    sy: pitch.h / PITCH.height,
    hudH: HUD_H,
    bottomH: BOTTOM_H,
  };
}

/** Convert canvas pixels to pitch coordinates with a layout. */
export function canvasToPitch(cx, cy, layout) {
  return {
    x: (cx - layout.pitch.x) / layout.sx,
    y: (cy - layout.pitch.y) / layout.sy,
  };
}

function px(layout, x, y) {
  return { x: layout.pitch.x + x * layout.sx, y: layout.pitch.y + y * layout.sy };
}

/** Deterministic hash for crowd cells, so the stands never flicker. */
function cellHash(ix, iy) {
  let n = (ix * 374761393 + iy * 668265263) | 0;
  n = (n ^ (n >> 13)) | 0;
  n = Math.imul(n, 1274126177);
  return ((n ^ (n >> 16)) >>> 0) / 4294967296;
}

const CROWD_COLOURS = [PALETTE.crowdA, PALETTE.crowdB, PALETTE.crowdC, PALETTE.crowdD, PALETTE.crowdE];

function drawCrowd(ctx, state, layout, now) {
  const excitement = state.crowd;
  ctx.fillStyle = PALETTE.stand;
  ctx.fillRect(0, 0, layout.w, layout.h);
  // Roof glow above the top band.
  const glow = ctx.createLinearGradient(0, 0, 0, HUD_H + CROWD_BAND);
  glow.addColorStop(0, 'rgba(255, 214, 102, 0.16)');
  glow.addColorStop(1, 'rgba(255, 214, 102, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, layout.w, HUD_H + CROWD_BAND);
  const step = 13;
  for (let y = 4; y < layout.h - 4; y += step) {
    for (let x = 6; x < layout.w - 6; x += step) {
      const hash = cellHash(Math.round(x / step), Math.round(y / step));
      // The crowd sits in the bands above and below the pitch and the strips at its sides.
      const inBand = (y < layout.pitch.y && y >= HUD_H) || (y > layout.pitch.y + layout.pitch.h && y < layout.h - BOTTOM_H);
      const inSide = (x < layout.pitch.x || x > layout.pitch.x + layout.pitch.w) && y >= HUD_H && y <= layout.h - BOTTOM_H;
      if (!inBand && !inSide) continue;
      const jump = excitement > 0.5 ? Math.abs(Math.sin(now * 9 + hash * 20)) * excitement * 5 : Math.sin(now * 1.6 + hash * 12) * 0.8;
      ctx.fillStyle = CROWD_COLOURS[Math.floor(hash * CROWD_COLOURS.length)];
      ctx.globalAlpha = 0.55 + hash * 0.45;
      ctx.beginPath();
      ctx.arc(x + (hash - 0.5) * 6, y - jump, 2.6 + hash * 1.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
}

function drawPitch(ctx, layout) {
  const { x, y, w, h } = layout.pitch;
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.5)';
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 6;
  ctx.fillStyle = PALETTE.pitchEdge;
  ctx.fillRect(x - 4, y - 4, w + 8, h + 8);
  ctx.restore();
  // Mowing stripes.
  const stripes = 12;
  for (let i = 0; i < stripes; i += 1) {
    ctx.fillStyle = i % 2 === 0 ? PALETTE.pitchA : PALETTE.pitchB;
    ctx.fillRect(x + (w / stripes) * i, y, w / stripes + 1, h);
  }
  // Faint watermark.
  ctx.save();
  ctx.globalAlpha = 0.08;
  ctx.fillStyle = '#ffffff';
  ctx.font = `900 ${Math.round(h * 0.16)}px ${FONT_DISPLAY}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('CINDERFIELD CUP', x + w / 2, y + h / 2);
  ctx.restore();
  // Lines.
  ctx.strokeStyle = PALETTE.line;
  ctx.fillStyle = PALETTE.line;
  ctx.lineWidth = Math.max(2, layout.sx * 2.4);
  const p = (lx, ly) => px(layout, lx, ly);
  ctx.strokeRect(x, y, w, h);
  // Halfway line and centre circle.
  ctx.beginPath();
  ctx.moveTo(x + w / 2, y);
  ctx.lineTo(x + w / 2, y + h);
  ctx.stroke();
  const centre = p(PITCH.width / 2, PITCH.height / 2);
  ctx.beginPath();
  ctx.ellipse(centre.x, centre.y, 92 * layout.sx, 92 * layout.sy, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(centre.x, centre.y, 3.5, 0, Math.PI * 2);
  ctx.fill();
  // Boxes, both ends.
  for (const side of [0, 1]) {
    const gx = side === 0 ? x : x + w;
    const dir = side === 0 ? 1 : -1;
    const boxW = 150 * layout.sx;
    const boxH = 330 * layout.sy;
    const sixW = 62 * layout.sx;
    const sixH = 210 * layout.sy;
    ctx.strokeRect(side === 0 ? gx : gx - boxW, y + (h - boxH) / 2, boxW, boxH);
    ctx.strokeRect(side === 0 ? gx : gx - sixW, y + (h - sixH) / 2, sixW, sixH);
    const spot = p(side === 0 ? 108 : PITCH.width - 108, PITCH.height / 2);
    ctx.beginPath();
    ctx.arc(spot.x, spot.y, 3.5, 0, Math.PI * 2);
    ctx.fill();
    // Penalty arc.
    ctx.beginPath();
    ctx.ellipse(spot.x, spot.y, 74 * layout.sx, 74 * layout.sy, 0, side === 0 ? -1.1 : Math.PI - 1.1, side === 0 ? 1.1 : Math.PI + 1.1);
    ctx.stroke();
    // Corner arcs.
    for (const cy of [y, y + h]) {
      ctx.beginPath();
      ctx.arc(gx, cy, 18 * layout.sx, side === 0 ? 0 : Math.PI / 2, side === 0 ? Math.PI / 2 : Math.PI);
      ctx.stroke();
    }
  }
}

function drawGoals(ctx, layout) {
  const { x, y, w, h } = layout.pitch;
  const goalH = PITCH.goalWidth * layout.sy;
  const goalY = y + (h - goalH) / 2;
  const depth = PITCH.goalDepth * layout.sx;
  for (const side of [0, 1]) {
    const gx = side === 0 ? x - depth : x + w;
    // Net.
    ctx.fillStyle = 'rgba(255,255,255,0.10)';
    ctx.fillRect(gx, goalY, depth, goalH);
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 5; i += 1) {
      ctx.beginPath();
      ctx.moveTo(gx + (depth / 5) * i, goalY);
      ctx.lineTo(gx + (depth / 5) * i, goalY + goalH);
      ctx.stroke();
    }
    for (let i = 1; i < 6; i += 1) {
      ctx.beginPath();
      ctx.moveTo(gx, goalY + (goalH / 6) * i);
      ctx.lineTo(gx + depth, goalY + (goalH / 6) * i);
      ctx.stroke();
    }
    // Posts and crossbar.
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(gx, goalY);
    ctx.lineTo(gx, goalY + goalH);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(side === 0 ? x : x + w, goalY);
    ctx.lineTo(gx, goalY);
    ctx.moveTo(side === 0 ? x : x + w, goalY + goalH);
    ctx.lineTo(gx, goalY + goalH);
    ctx.stroke();
  }
}

function drawShadow(ctx, layout, x, y, radius) {
  const p = px(layout, x, y);
  ctx.fillStyle = PALETTE.shadow;
  ctx.beginPath();
  ctx.ellipse(p.x, p.y + radius * 0.75, radius * 1.05, radius * 0.42, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawPlayer(ctx, state, layout, player, now) {
  const team = player.team;
  const radius = (player.role === 'GK' ? PLAYER.keeperRadius : PLAYER.radius) * layout.sx;
  const p = px(layout, player.x, player.y);
  const isControlled = state.controlled === player;
  const isHome = team.key === 'home';
  drawShadow(ctx, layout, player.x, player.y, radius);
  // Controlled-player ring and marker.
  if (isControlled && isHome) {
    const pulse = 1 + Math.sin(now * 5) * 0.08;
    ctx.strokeStyle = PALETTE.gold;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(p.x, p.y, radius * 1.35 * pulse, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = PALETTE.gold;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y - radius * 1.9);
    ctx.lineTo(p.x - 6, p.y - radius * 1.9 - 9);
    ctx.lineTo(p.x + 6, p.y - radius * 1.9 - 9);
    ctx.closePath();
    ctx.fill();
  }
  // Body: kit shirt with a darker ring, white number.
  const shirt = player.role === 'GK' ? team.keeperShirt : team.shirt;
  ctx.fillStyle = shirt;
  ctx.beginPath();
  ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = team.shirtDark;
  ctx.lineWidth = 2.5;
  ctx.stroke();
  // Facing tick.
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(p.x, p.y);
  ctx.lineTo(p.x + Math.cos(player.facing) * radius * 0.8, p.y + Math.sin(player.facing) * radius * 0.8);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = `800 ${Math.round(radius * 0.95)}px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(player.number), p.x, p.y + 0.5);
  // Kick flash ring.
  if (player.kickFlash > 0) {
    ctx.strokeStyle = `rgba(255,255,255,${player.kickFlash / 0.18})`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(p.x, p.y, radius + 6, 0, Math.PI * 2);
    ctx.stroke();
  }
  // Stamina bar above the controlled player.
  if (isControlled && isHome) {
    const bw = 44;
    const bx = p.x - bw / 2;
    const by = p.y - radius - 16;
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(bx - 1, by - 1, bw + 2, 7);
    ctx.fillStyle = player.stamina > 35 ? '#7ee081' : '#ffb703';
    ctx.fillRect(bx, by, bw * (player.stamina / 100), 5);
  }
  // Shot-charge power bar above the carrier.
  if (state.charging && state.ball.owner === player) {
    const bw = 52;
    const bx = p.x - bw / 2;
    const by = p.y - radius - 30;
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillRect(bx - 1, by - 1, bw + 2, 9);
    const grad = ctx.createLinearGradient(bx, by, bx + bw, by);
    grad.addColorStop(0, '#7ee081');
    grad.addColorStop(0.6, '#ffd166');
    grad.addColorStop(1, '#e63946');
    ctx.fillStyle = grad;
    ctx.fillRect(bx, by, bw * state.charge, 7);
  }
}

function drawBall(ctx, state, layout) {
  const ball = state.ball;
  const ground = px(layout, ball.x, ball.y);
  const lift = ball.z * layout.sy;
  const radius = BALL.radius * layout.sx * (1 + Math.min(0.35, ball.z / 600));
  // Shadow stays on the grass and shrinks as the ball rises.
  ctx.fillStyle = `rgba(0,0,0,${0.3 - Math.min(0.18, ball.z / 1500)})`;
  ctx.beginPath();
  ctx.ellipse(ground.x, ground.y + radius * 0.7, radius * (1 - Math.min(0.4, ball.z / 900)), radius * 0.4, 0, 0, Math.PI * 2);
  ctx.fill();
  const by = ground.y - lift;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(ground.x, by, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#1a1a1a';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  // Pentagon spots so the ball reads at speed.
  ctx.fillStyle = '#1a1a1a';
  ctx.beginPath();
  ctx.arc(ground.x - radius * 0.25, by - radius * 0.2, radius * 0.28, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(ground.x + radius * 0.45, by + radius * 0.35, radius * 0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(ground.x + radius * 0.1, by + radius * 0.55, radius * 0.16, 0, Math.PI * 2);
  ctx.fill();
}

function drawParticles(ctx, layout, particles) {
  for (const p of particles) {
    const pos = px(layout, p.x, p.y);
    ctx.save();
    ctx.translate(pos.x, pos.y);
    ctx.rotate(p.angle);
    ctx.globalAlpha = clamp(p.life / 1.2, 0, 1);
    ctx.fillStyle = p.colour;
    ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}

function drawHud(ctx, state, layout) {
  const { w } = layout;
  ctx.fillStyle = 'rgba(16,24,43,0.94)';
  ctx.fillRect(0, 0, w, HUD_H);
  ctx.fillStyle = PALETTE.boardEdge;
  ctx.fillRect(0, HUD_H - 2, w, 2);
  ctx.textBaseline = 'middle';
  // Left: competition name and difficulty.
  ctx.textAlign = 'left';
  ctx.fillStyle = PALETTE.gold;
  ctx.font = `800 ${Math.round(HUD_H * 0.32)}px ${FONT}`;
  ctx.fillText('CINDERFIELD CUP', 16, HUD_H / 2 - 7);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `600 ${Math.round(HUD_H * 0.24)}px ${FONT}`;
  ctx.fillText(`FLOODLIT FINAL  •  ${DIFFICULTY[state.difficultyKey].label.toUpperCase()}`, 16, HUD_H / 2 + 11);
  // Centre: the scoreboard pill.
  const pillW = 340;
  const pillH = 36;
  const pillX = w / 2 - pillW / 2;
  const pillY = (HUD_H - pillH) / 2;
  ctx.fillStyle = '#0a1120';
  roundRect(ctx, pillX, pillY, pillW, pillH, 9);
  ctx.fill();
  ctx.strokeStyle = PALETTE.boardEdge;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.font = `800 19px ${FONT}`;
  ctx.fillStyle = TEAMS.home.shirt;
  ctx.fillText('FOX', pillX + 34, pillY + pillH / 2 + 1);
  ctx.fillStyle = TEAMS.away.shirt;
  ctx.fillText('HER', pillX + pillW - 34, pillY + pillH / 2 + 1);
  ctx.fillStyle = PALETTE.text;
  ctx.font = `800 22px ${FONT}`;
  ctx.fillText(`${state.score.home}  :  ${state.score.away}`, pillX + pillW / 2 - 26, pillY + pillH / 2 + 1);
  ctx.fillStyle = PALETTE.gold;
  ctx.font = `800 20px ${FONT}`;
  ctx.fillText(clockText(state), pillX + pillW - 78, pillY + pillH / 2 + 1);
  // Right: pause / mute hints.
  ctx.textAlign = 'right';
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `600 12px ${FONT}`;
  ctx.fillText('P pause   •   M sound', w - 16, HUD_H / 2);
  // Bottom strip: controls and stamina.
  ctx.fillStyle = 'rgba(16,24,43,0.94)';
  ctx.fillRect(0, layout.h - BOTTOM_H, w, BOTTOM_H);
  ctx.fillStyle = PALETTE.boardEdge;
  ctx.fillRect(0, layout.h - BOTTOM_H, w, 2);
  ctx.textAlign = 'left';
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `600 13px ${FONT}`;
  ctx.fillText('WASD / arrows move   •   SHIFT sprint   •   hold SPACE shoot   •   X pass   •   click pass, right-click shoot   •   Q switch player', 16, layout.h - BOTTOM_H / 2 + 1);
  const controlled = state.controlled;
  if (controlled !== null) {
    const label = 'STAMINA';
    ctx.textAlign = 'right';
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `700 12px ${FONT}`;
    ctx.fillText(label, w - 128, layout.h - BOTTOM_H / 2 + 1);
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.fillRect(w - 118, layout.h - BOTTOM_H / 2 - 5, 100, 10);
    ctx.fillStyle = controlled.stamina > 35 ? '#7ee081' : '#ffb703';
    ctx.fillRect(w - 118, layout.h - BOTTOM_H / 2 - 5, 100 * (controlled.stamina / 100), 10);
  }
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** The title screen's buttons, in canvas pixels (shared by drawing and clicks).
 * On the full-time panel the kick-off button sits inside the panel. */
export function titleButtons(w, h, screen) {
  const cardW = 190;
  const cardH = 62;
  const gap = 22;
  const totalW = cardW * 3 + gap * 2;
  const startX = (w - totalW) / 2;
  const cardY = Math.round(h * 0.58);
  const difficulties = ['friendly', 'cup', 'pro'].map((key, i) => ({
    key,
    x: startX + i * (cardW + gap),
    y: cardY,
    w: cardW,
    h: cardH,
  }));
  const kickW = 280;
  const kickH = 58;
  const kickY = screen === 'fulltime'
    ? Math.round((h - 330) / 2 + 330 - 72)
    : Math.round(h * 0.76);
  return {
    difficulties,
    kickoff: { x: (w - kickW) / 2, y: kickY, w: kickW, h: kickH },
  };
}

function drawTitle(ctx, state, layout) {
  const { w, h } = layout;
  ctx.fillStyle = 'rgba(8,12,24,0.72)';
  ctx.fillRect(0, 0, w, h);
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.gold;
  ctx.font = `900 ${Math.round(h * 0.115)}px ${FONT_DISPLAY}`;
  ctx.fillText('CINDERFIELD CUP', w / 2, h * 0.2);
  ctx.fillStyle = PALETTE.text;
  ctx.font = `700 ${Math.round(h * 0.045)}px ${FONT}`;
  ctx.fillText('Cinderfield Foxes  vs  Harbour Herons  —  five-a-side under the lights', w / 2, h * 0.3);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `600 ${Math.round(h * 0.032)}px ${FONT}`;
  ctx.fillText('Pick a difficulty, then kick off. Two minutes on the clock — ninety minutes on the board.', w / 2, h * 0.38);
  const buttons = titleButtons(w, h);
  for (const button of buttons.difficulties) {
    const selected = state.difficultyKey === button.key;
    ctx.fillStyle = selected ? 'rgba(255,209,102,0.92)' : 'rgba(255,255,255,0.08)';
    roundRect(ctx, button.x, button.y, button.w, button.h, 10);
    ctx.fill();
    ctx.strokeStyle = selected ? PALETTE.gold : 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = selected ? '#141a2e' : PALETTE.text;
    ctx.font = `800 ${Math.round(h * 0.038)}px ${FONT}`;
    ctx.fillText(DIFFICULTY[button.key].label.toUpperCase(), button.x + button.w / 2, button.y + button.h / 2 - 8);
    ctx.fillStyle = selected ? '#3a3f52' : PALETTE.muted;
    ctx.font = `600 ${Math.round(h * 0.028)}px ${FONT}`;
    const hint = button.key === 'friendly' ? '1 — relaxed Herons' : button.key === 'cup' ? '2 — a real contest' : '3 — ruthless Herons';
    ctx.fillText(hint, button.x + button.w / 2, button.y + button.h / 2 + 14);
  }
  const kick = buttons.kickoff;
  ctx.fillStyle = '#e63946';
  roundRect(ctx, kick.x, kick.y, kick.w, kick.h, 12);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = `900 ${Math.round(h * 0.05)}px ${FONT_DISPLAY}`;
  ctx.fillText('KICK OFF', kick.x + kick.w / 2, kick.y + kick.h / 2 + 1);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `600 ${Math.round(h * 0.03)}px ${FONT}`;
  ctx.fillText('or press ENTER  •  WASD move, SHIFT sprint, SPACE shoot, X pass, click to pass', w / 2, h * 0.9);
}

function drawCentreBanner(ctx, layout, big, small) {
  const { w, h } = layout;
  ctx.save();
  ctx.textAlign = 'center';
  ctx.shadowColor = 'rgba(0,0,0,0.6)';
  ctx.shadowBlur = 18;
  ctx.fillStyle = PALETTE.gold;
  ctx.font = `900 ${Math.round(h * 0.13)}px ${FONT_DISPLAY}`;
  ctx.fillText(big, w / 2, h * 0.44);
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#ffffff';
  ctx.font = `700 ${Math.round(h * 0.045)}px ${FONT}`;
  ctx.fillText(small, w / 2, h * 0.44 + Math.round(h * 0.075));
  ctx.restore();
}

function drawFullTime(ctx, state, layout) {
  const { w, h } = layout;
  ctx.fillStyle = 'rgba(8,12,24,0.78)';
  ctx.fillRect(0, 0, w, h);
  const panelW = 560;
  const panelH = 330;
  const px0 = (w - panelW) / 2;
  const py0 = (h - panelH) / 2;
  ctx.fillStyle = 'rgba(16,24,43,0.97)';
  roundRect(ctx, px0, py0, panelW, panelH, 14);
  ctx.fill();
  ctx.strokeStyle = PALETTE.boardEdge;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `700 ${Math.round(h * 0.032)}px ${FONT}`;
  ctx.fillText('FULL TIME', w / 2, py0 + 34);
  ctx.fillStyle = state.result === 'DRAW' ? PALETTE.gold : '#ffffff';
  ctx.font = `900 ${Math.round(h * 0.075)}px ${FONT_DISPLAY}`;
  ctx.fillText(state.result, w / 2, py0 + 84);
  ctx.fillStyle = PALETTE.text;
  ctx.font = `800 ${Math.round(h * 0.055)}px ${FONT}`;
  ctx.fillText(`FOX  ${state.score.home}  :  ${state.score.away}  HER`, w / 2, py0 + 132);
  // Stats table.
  const rows = [
    ['Shots', state.stats.shots.home, state.stats.shots.away],
    ['Passes', state.stats.passes.home, state.stats.passes.away],
    ['Saves', state.stats.saves.home, state.stats.saves.away],
    ['Possession', `${possessionPct(state, 'home')}%`, `${possessionPct(state, 'away')}%`],
  ];
  ctx.font = `600 ${Math.round(h * 0.032)}px ${FONT}`;
  let rowY = py0 + 172;
  for (const [label, homeVal, awayVal] of rows) {
    ctx.fillStyle = PALETTE.muted;
    ctx.textAlign = 'center';
    ctx.fillText(label, w / 2, rowY);
    ctx.fillStyle = PALETTE.text;
    ctx.textAlign = 'right';
    ctx.fillText(String(homeVal), w / 2 - 110, rowY);
    ctx.textAlign = 'left';
    ctx.fillText(String(awayVal), w / 2 + 110, rowY);
    rowY += 26;
  }
  const buttons = titleButtons(w, h, 'fulltime');
  const kick = buttons.kickoff;
  ctx.fillStyle = '#e63946';
  roundRect(ctx, kick.x, kick.y, kick.w, kick.h, 12);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = `900 ${Math.round(h * 0.05)}px ${FONT_DISPLAY}`;
  ctx.textAlign = 'center';
  ctx.fillText('PLAY AGAIN', kick.x + kick.w / 2, kick.y + kick.h / 2 + 1);
}

function possessionPct(state, key) {
  const total = state.stats.possession.home + state.stats.possession.away;
  if (total <= 0) return key === 'home' ? 50 : 50;
  return Math.round((state.stats.possession[key] / total) * 100);
}

/** Draw one frame. `now` is seconds, for crowd bob and pulses. */
export function drawScene(ctx, state, layout, now) {
  ctx.save();
  if (state.shake > 0.5) {
    ctx.translate((Math.random() - 0.5) * state.shake, (Math.random() - 0.5) * state.shake);
  }
  drawCrowd(ctx, state, layout, now);
  drawPitch(ctx, layout);
  drawGoals(ctx, layout);
  drawBall(ctx, state, layout);
  for (const player of state.players) drawPlayer(ctx, state, layout, player, now);
  drawParticles(ctx, layout, state.particles);
  ctx.restore();
  drawHud(ctx, state, layout);
  if (state.screen === SCREEN_KICKOFF) {
    drawCentreBanner(ctx, layout, state.stoppageLabel, 'Foxes to kick off');
  } else if (state.screen === SCREEN_GOAL && state.banner !== null) {
    drawCentreBanner(ctx, layout, state.banner.text, state.banner.sub);
  } else if (state.screen === SCREEN_DEADBALL) {
    drawCentreBanner(ctx, layout, state.stoppageLabel, 'Play restarts in a moment');
  }
  if (state.paused) {
    ctx.fillStyle = 'rgba(8,12,24,0.6)';
    ctx.fillRect(0, 0, layout.w, layout.h);
    drawCentreBanner(ctx, layout, 'PAUSED', 'Press P to resume');
  }
  if (state.screen === SCREEN_TITLE) drawTitle(ctx, state, layout);
  if (state.screen === SCREEN_FULLTIME) drawFullTime(ctx, state, layout);
  if (state.shotFlash > 0) {
    ctx.fillStyle = `rgba(255,255,255,${state.shotFlash * 0.5})`;
    ctx.fillRect(0, 0, layout.w, layout.h);
  }
}
