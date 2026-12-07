// Cinderfield Cup — boot, the fixed-step loop, and the ?shot= stills.
// The match runs at a fixed 60 steps a second whatever the display's rate;
// the renderer maps the logical pitch onto the window each frame.

import { STEP, clockText } from './config.js';
import { attachInput, endStep } from './input.js';
import { createMatch, startMatch, stepMatch } from './match.js';
import { canvasToPitch, drawScene, layoutFor } from './render.js';
import { seedRandom } from './random.js';
import { unlockAudio } from './audio.js';
import { releaseBall } from './physics.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusLine = document.getElementById('status');

const match = createMatch();
seedRandom((Date.now() % 2147483647) || 1);

let layout = layoutFor(window.innerWidth, window.innerHeight);
let dpr = Math.min(2, window.devicePixelRatio || 1);

function resize() {
  dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(window.innerWidth * dpr);
  canvas.height = Math.round(window.innerHeight * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  layout = layoutFor(window.innerWidth, window.innerHeight);
}

window.addEventListener('resize', resize);
resize();

attachInput(canvas, (x, y) => canvasToPitch(x, y, layout));
window.addEventListener('pointerdown', unlockAudio, { once: true });
window.addEventListener('keydown', unlockAudio, { once: true });

function announce() {
  const screen = match.screen;
  const text = screen === 'title'
    ? 'Cinderfield Cup title screen. Pick a difficulty and kick off.'
    : screen === 'fulltime'
      ? `Full time. ${match.result}, Foxes ${match.score.home}, Herons ${match.score.away}.`
      : `Foxes ${match.score.home}, Herons ${match.score.away}, ${clockText(match)}.`;
  if (statusLine.textContent !== text) statusLine.textContent = text;
}

/** A small debug handle for play-testing (driving the game from a script). */
window.__soccer = {
  match,
  startMatch: (difficulty) => startMatch(match, difficulty),
  step: (seconds) => {
    const steps = Math.round(seconds / STEP);
    for (let i = 0; i < steps; i += 1) stepMatch(match, STEP, layout);
  },
  setElapsed: (seconds) => {
    match.elapsed = seconds;
  },
  teleportBall: (x, y, vx, vy, lastTouch) => {
    releaseBall(match.ball);
    match.ball.x = x;
    match.ball.y = y;
    match.ball.vx = vx || 0;
    match.ball.vy = vy || 0;
    match.ball.z = 0;
    match.ball.vz = 0;
    if (lastTouch) match.ball.lastTouch = lastTouch;
  },
  setAutopilot: (on) => {
    match.autopilot = on;
  },
};

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
if (shot !== null) {
  // Still mode: stage the scene once, draw one frame at a fixed moment, and
  // stop. The screenshot script waits for window.__shotReady.
  import('./shots.js').then(({ stageShot }) => {
    const staged = stageShot(shot, match);
    void staged;
    match.shake = 0;
    drawScene(ctx, match, layout, 12.5);
    announce();
    window.__shotReady = true;
  });
} else {
  let last = performance.now();
  let accumulator = 0;
  function frame(now) {
    const elapsed = Math.min(0.1, (now - last) / 1000);
    last = now;
    accumulator += elapsed;
    const view = { w: window.innerWidth, h: window.innerHeight };
    while (accumulator >= STEP) {
      stepMatch(match, STEP, view);
      accumulator -= STEP;
    }
    endStep();
    drawScene(ctx, match, layout, now / 1000);
    announce();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
