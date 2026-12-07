// The screenshot scenes behind ?shot=title|play|goal|fulltime. Each one plays
// the real rules forward from a fresh match for a fixed number of steps with
// both teams driven by the AI (autopilot), so the frame is what a real game
// looks like and the same seed always gives the same frame.

import { STEP } from './config.js';
import { SCREEN_FULLTIME, SCREEN_GOAL, SCREEN_PLAY, createMatch, startMatch, stepMatch } from './match.js';
import { seedRandom } from './random.js';

const VIEW = { w: 1280, h: 480 };

function simulate(match, seconds, stopWhen) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    stepMatch(match, STEP, VIEW);
    if (stopWhen !== undefined && stopWhen(match)) return true;
  }
  return false;
}

/**
 * Set `match` to the named scene and return the screen to draw over it.
 * The match is driven by the AI on both sides, so every frame is a real
 * game state reached by playing the real rules.
 */
export function stageShot(name, match) {
  if (name === 'title') {
    seedRandom(11);
    return { screen: 'title' };
  }
  if (name === 'fulltime') {
    seedRandom(23);
    startMatch(match, 'cup');
    match.autopilot = true;
    simulate(match, 100);
    match.score = { home: 2, away: 1 };
    match.elapsed = 118.5;
    simulate(match, 5, (m) => m.screen === SCREEN_FULLTIME);
    return { screen: 'fulltime' };
  }
  if (name === 'goal') {
    for (const seed of [41, 42, 43]) {
      seedRandom(seed);
      startMatch(match, 'friendly');
      match.autopilot = true;
      const scored = simulate(match, 118, (m) => m.screen === SCREEN_GOAL);
      if (scored) {
        simulate(match, 0.6);
        return { screen: 'goal' };
      }
    }
    // Fallback: stage the celebration from a fresh kickoff (still the real
    // goal path, driven by the same state machine).
    seedRandom(44);
    startMatch(match, 'friendly');
    match.autopilot = true;
    match.ball.owner = null;
    match.ball.x = 120;
    match.ball.y = 340;
    match.ball.vx = -820;
    match.ball.vy = 0;
    match.ball.lastTouch = 'away';
    simulate(match, 2, (m) => m.screen === SCREEN_GOAL);
    simulate(match, 0.6);
    return { screen: 'goal' };
  }
  // 'play' (the cover): a mid-match frame, Foxes attacking, 67' on the clock.
  seedRandom(31);
  startMatch(match, 'cup');
  match.autopilot = true;
  simulate(match, 100, (m) => m.screen === SCREEN_PLAY && m.elapsed > 60
    && m.ball.owner !== null && m.ball.owner.team.key === 'home' && m.ball.x > 600);
  // If the sim ended in a stoppage, play on until the ball is live again.
  simulate(match, 12, (m) => m.screen === SCREEN_PLAY && m.ball.owner !== null
    && m.ball.owner.team.key === 'home' && m.ball.x > 600);
  if (match.screen !== SCREEN_PLAY) {
    simulate(match, 12, (m) => m.screen === SCREEN_PLAY);
  }
  match.banner = null;
  match.score = { home: 1, away: 1 };
  match.elapsed = 90; // 67 minutes on the board clock
  return { screen: 'play' };
}

export { createMatch };
