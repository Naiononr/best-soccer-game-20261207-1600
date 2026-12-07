// Keyboard and mouse input, translated into pitch coordinates.
// The game reads a live snapshot each step; clicks are queued so a single
// click is never eaten by the fixed-step loop.

const KEYS = new Set();
const PRESSED = new Set();
const CLICK_QUEUE = [];
const MOUSE = { x: 0, y: 0, sx: 0, sy: 0, inside: false };

/** Keys the game handles itself, so the browser never scrolls on them. */
const HANDLED = new Set([
  'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space',
  'KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyJ', 'KeyK', 'KeyX', 'KeyZ',
  'ShiftLeft', 'ShiftRight', 'Enter', 'KeyR', 'KeyP', 'KeyM',
  'Escape', 'Digit1', 'Digit2', 'Digit3',
]);

export function attachInput(canvas, toPitch) {
  window.addEventListener('keydown', (event) => {
    if (HANDLED.has(event.code)) event.preventDefault();
    if (!event.repeat) {
      KEYS.add(event.code);
      PRESSED.add(event.code);
    }
  });
  window.addEventListener('keyup', (event) => {
    KEYS.delete(event.code);
    if (!event.repeat) RELEASED.add(event.code);
  });
  window.addEventListener('blur', () => {
    KEYS.clear();
  });
  canvas.addEventListener('mousemove', (event) => {
    const rect = canvas.getBoundingClientRect();
    MOUSE.sx = event.clientX - rect.left;
    MOUSE.sy = event.clientY - rect.top;
    const point = toPitch(MOUSE.sx, MOUSE.sy);
    MOUSE.x = point.x;
    MOUSE.y = point.y;
    MOUSE.inside = true;
  });
  canvas.addEventListener('mouseleave', () => {
    MOUSE.inside = false;
  });
  canvas.addEventListener('mousedown', (event) => {
    const rect = canvas.getBoundingClientRect();
    const sx = event.clientX - rect.left;
    const sy = event.clientY - rect.top;
    const point = toPitch(sx, sy);
    CLICK_QUEUE.push({ x: point.x, y: point.y, sx, sy, button: event.button, at: performance.now() });
  });
  canvas.addEventListener('contextmenu', (event) => {
    event.preventDefault();
  });
}

const RELEASED = new Set();

/** True once, on the step right after the key went up. */
export function keyReleased(code) {
  return RELEASED.has(code);
}

export function keyDown(code) {
  return KEYS.has(code);
}

/** True once, on the step right after the key went down. */
export function keyPressed(code) {
  return PRESSED.has(code);
}

export function anyPressed(codes) {
  return codes.some((code) => PRESSED.has(code));
}

/** Movement vector from WASD or the arrow keys, normalised. */
export function moveVector() {
  let x = 0;
  let y = 0;
  if (keyDown('KeyA') || keyDown('ArrowLeft')) x -= 1;
  if (keyDown('KeyD') || keyDown('ArrowRight')) x += 1;
  if (keyDown('KeyW') || keyDown('ArrowUp')) y -= 1;
  if (keyDown('KeyS') || keyDown('ArrowDown')) y += 1;
  if (x !== 0 && y !== 0) {
    x *= Math.SQRT1_2;
    y *= Math.SQRT1_2;
  }
  return { x, y };
}

export function sprintHeld() {
  return keyDown('ShiftLeft') || keyDown('ShiftRight');
}

export function shootHeld() {
  return keyDown('Space') || keyDown('KeyJ');
}

export function mousePosition() {
  return { x: MOUSE.x, y: MOUSE.y, inside: MOUSE.inside };
}

/** The mouse position in canvas pixels (for UI hit-testing). */
export function mouseScreen() {
  return { x: MOUSE.sx, y: MOUSE.sy, inside: MOUSE.inside };
}

/** Drain the queued clicks (called once per step). */
export function drainClicks() {
  if (CLICK_QUEUE.length === 0) return [];
  const clicks = CLICK_QUEUE.slice();
  CLICK_QUEUE.length = 0;
  return clicks;
}

/** Clear the once-per-step pressed/released sets (called at the end of each step). */
export function endStep() {
  PRESSED.clear();
  RELEASED.clear();
}
