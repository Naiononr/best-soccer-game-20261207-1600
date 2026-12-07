// The match: teams, the clock, the score, kickoffs, stoppages, goals and the
// full-time result. One fixed step at a time; render.js draws whatever this
// module leaves in state, and main.js feeds it input.

import { DIFFICULTY, MATCH_SECONDS, PASS, PITCH, SCREEN_DEADBALL, SCREEN_FULLTIME, SCREEN_GOAL, SCREEN_KICKOFF, SCREEN_PLAY, SCREEN_TITLE, SHOOT, STOPPAGE, TEAMS } from './config.js';
import { playCheer, playCrowdOoh, playGoalHorn, playKick, playWhistle, toggleMute } from './audio.js';
import { choosePassTarget, homeSpot, updateAI } from './ai.js';
import {
  OUT_CORNER, OUT_GOAL_KICK, OUT_THROW_IN, contestBall, giveBall, makeBall, makePlayer,
  movePlayer, nearestOutfield, passBall, restartSpot, separatePlayers, shootBall, stepBall,
} from './physics.js';
import { anyPressed, drainClicks, keyPressed, moveVector, shootHeld, sprintHeld } from './input.js';
import { clamp, distance, rngRange } from './random.js';
import { titleButtons } from './render.js';

export { SCREEN_DEADBALL, SCREEN_FULLTIME, SCREEN_GOAL, SCREEN_KICKOFF, SCREEN_PLAY, SCREEN_TITLE } from './config.js';

const ROLES = ['GK', 'DF', 'MF', 'FW1', 'FW2'];
const NUMBERS = { GK: 1, DF: 4, MF: 8, FW1: 9, FW2: 11 };

export function createMatch() {
  const state = {
    screen: SCREEN_TITLE,
    paused: false,
    autopilot: false, // when true, the AI drives both teams (screenshot staging)
    difficultyKey: 'cup',
    difficulty: DIFFICULTY.cup,
    players: [],
    ball: makeBall(),
    controlled: null,
    manualUntil: 0,
    score: { home: 0, away: 0 },
    lastConceded: 'away',
    elapsed: 0,
    now: 0,
    stoppageTimer: 0,
    stoppageKind: 0,
    stoppageLabel: '',
    banner: null,
    charge: 0,
    charging: false,
    crowd: 0.25,
    shake: 0,
    particles: [],
    stats: {
      shots: { home: 0, away: 0 },
      passes: { home: 0, away: 0 },
      saves: { home: 0, away: 0 },
      possession: { home: 0, away: 0 },
    },
    result: null,
    shotFlash: 0,
  };
  buildTeams(state);
  return state;
}

function buildTeams(state) {
  state.players = [];
  for (const key of ['home', 'away']) {
    const team = TEAMS[key];
    for (const role of ROLES) {
      state.players.push(makePlayer(team, role, PITCH.width / 2, PITCH.height / 2, NUMBERS[role]));
    }
  }
  placeFormation(state, 'home');
}

/** Stand every player in their formation spot for the team that kicks off. */
function placeFormation(state, kickingTeam) {
  state.ball.x = PITCH.width / 2;
  state.ball.y = PITCH.height / 2;
  state.ball.vx = 0;
  state.ball.vy = 0;
  state.ball.z = 0;
  state.ball.vz = 0;
  for (const player of state.players) {
    const spot = homeSpot(player, state.ball, false);
    player.x = spot.x;
    player.y = spot.y;
    player.vx = 0;
    player.vy = 0;
    player.facing = player.team.attackX > 0 ? 0 : Math.PI;
    player.stamina = 100;
  }
  const taker = state.players.find((p) => p.team.key === kickingTeam && p.role === 'FW1');
  const partner = state.players.find((p) => p.team.key === kickingTeam && p.role === 'FW2');
  taker.x = PITCH.width / 2 - 14 * taker.team.attackX;
  taker.y = PITCH.height / 2;
  partner.x = PITCH.width / 2 - 52 * taker.team.attackX;
  partner.y = PITCH.height / 2 + 46;
  giveBall(state.ball, taker);
  state.controlled = taker;
}

export function startMatch(state, difficultyKey) {
  if (difficultyKey && DIFFICULTY[difficultyKey]) {
    state.difficultyKey = difficultyKey;
    state.difficulty = DIFFICULTY[difficultyKey];
  }
  state.score = { home: 0, away: 0 };
  state.elapsed = 0;
  state.now = 0;
  state.stats = {
    shots: { home: 0, away: 0 },
    passes: { home: 0, away: 0 },
    saves: { home: 0, away: 0 },
    possession: { home: 0, away: 0 },
  };
  state.result = null;
  state.banner = null;
  state.particles = [];
  state.crowd = 0.35;
  state.paused = false;
  placeFormation(state, 'home');
  state.screen = SCREEN_KICKOFF;
  state.stoppageTimer = STOPPAGE.kickoff;
  state.stoppageLabel = 'KICK OFF';
  playWhistle(false);
}

function kickoff(state, kickingTeam) {
  placeFormation(state, kickingTeam);
  state.screen = SCREEN_KICKOFF;
  state.stoppageTimer = STOPPAGE.kickoff;
  state.stoppageLabel = 'KICK OFF';
}

function spawnConfetti(state, x, y) {
  const colours = ['#ffd166', '#e63946', '#2a6fd6', '#f4f7fb', '#7fd4ff'];
  for (let i = 0; i < 90; i += 1) {
    state.particles.push({
      x, y,
      vx: rngRange(-260, 260), vy: rngRange(-420, -60),
      life: rngRange(1.2, 2.4),
      colour: colours[Math.floor(Math.random() * colours.length)],
      size: rngRange(3, 7), spin: rngRange(-6, 6), angle: rngRange(0, Math.PI * 2),
    });
  }
}

function onGoal(state, concededBy) {
  const scorer = concededBy === 'home' ? 'away' : 'home';
  state.score[scorer] += 1;
  state.lastConceded = concededBy;
  state.crowd = 1;
  state.shake = 14;
  const goalX = concededBy === 'home' ? 0 : PITCH.width;
  // Drop the ball into the net: a rising shot freezes mid-air otherwise.
  state.ball.z = 0;
  state.ball.vz = 0;
  state.ball.x = concededBy === 'home' ? -14 : PITCH.width + 14;
  spawnConfetti(state, goalX, PITCH.height / 2);
  state.banner = {
    text: 'GOAL!',
    sub: `${TEAMS[scorer].name} — ${state.score.home} : ${state.score.away}`,
    timer: STOPPAGE.goal,
  };
  state.screen = SCREEN_GOAL;
  state.stoppageTimer = STOPPAGE.goal;
  playGoalHorn();
  playCheer(true);
}

function onDeadBall(state, kind) {
  const spot = restartSpot(kind, state.ball, state.players);
  const label = kind === OUT_CORNER ? 'CORNER' : kind === OUT_GOAL_KICK ? 'GOAL KICK' : 'THROW-IN';
  state.ball.x = spot.x;
  state.ball.y = spot.y;
  state.ball.vx = 0;
  state.ball.vy = 0;
  state.ball.z = 0;
  state.ball.vz = 0;
  const taker = nearestOutfield(state.players, spot.team, spot.x, spot.y);
  taker.x = spot.x;
  taker.y = spot.y;
  giveBall(state.ball, taker);
  if (spot.team === 'home') state.controlled = taker;
  state.screen = SCREEN_DEADBALL;
  state.stoppageKind = kind;
  state.stoppageLabel = label;
  state.stoppageTimer = kind === OUT_CORNER ? STOPPAGE.corner : kind === OUT_GOAL_KICK ? STOPPAGE.goalKick : STOPPAGE.throwIn;
  playWhistle(false);
}

function onFullTime(state) {
  state.screen = SCREEN_FULLTIME;
  state.banner = null;
  const { home, away } = state.score;
  state.result = home === away
    ? 'DRAW'
    : home > away ? 'FOXES WIN' : 'HERONS WIN';
  playWhistle(true);
  playCheer(home !== away);
}

function updateParticles(state, dt) {
  for (const p of state.particles) {
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 520 * dt;
    p.angle += p.spin * dt;
  }
  state.particles = state.particles.filter((p) => p.life > 0);
}

function switchControlled(state) {
  if (state.now < state.manualUntil) return;
  const ball = state.ball;
  if (ball.owner !== null && ball.owner.team.key === 'home') {
    state.controlled = ball.owner;
    return;
  }
  const next = nearestOutfield(state.players, 'home', ball.x, ball.y);
  if (next !== null) state.controlled = next;
}

function humanPass(state, targetX, targetY) {
  const ball = state.ball;
  const owner = ball.owner;
  if (owner === null || owner.team.key !== 'home') return;
  let target = null;
  let bestDist = 300;
  for (const mate of state.players) {
    if (mate.team.key !== 'home' || mate === owner) continue;
    const d = distance(mate.x, mate.y, targetX, targetY);
    if (d < bestDist) {
      bestDist = d;
      target = mate;
    }
  }
  if (target !== null) {
    passBall(ball, owner, target.x + target.vx * PASS.leadTime, target.y + target.vy * PASS.leadTime);
  } else {
    passBall(ball, owner, targetX, targetY);
  }
  state.stats.passes.home += 1;
  playKick(0.35);
}

function humanShoot(state, power) {
  const ball = state.ball;
  const owner = ball.owner;
  if (owner === null || owner.team.key !== 'home') return;
  shootBall(ball, owner, power, 1);
  state.stats.shots.home += 1;
  state.shotFlash = 0.25;
  state.shake = Math.max(state.shake, 4 + power * 6);
  playKick(power);
}

function updateHuman(state, dt) {
  const ball = state.ball;
  const controlled = state.controlled;
  if (controlled === null) return;
  // Manual switch: Q cycles to the next closest Fox to the ball.
  if (keyPressed('KeyQ')) {
    const mates = state.players
      .filter((p) => p.team.key === 'home' && p.role !== 'GK')
      .sort((a, b) => distance(a.x, a.y, ball.x, ball.y) - distance(b.x, b.y, ball.x, ball.y));
    const index = mates.indexOf(controlled);
    state.controlled = mates[(index + 1) % mates.length];
    state.manualUntil = state.now + 1.5;
  }
  const move = moveVector();
  const sprint = sprintHeld();
  const hasBall = ball.owner === controlled;
  if (hasBall && shootHeld()) {
    state.charge = clamp(state.charge + dt / SHOOT.chargeTime, 0, 1);
    state.charging = true;
  } else if (state.charging) {
    humanShoot(state, Math.max(0.3, state.charge));
    state.charge = 0;
    state.charging = false;
  }
  // Move the controlled player toward the held direction (half speed while
  // charging a shot, so aiming costs a little ground).
  const targetX = controlled.x + move.x * 120;
  const targetY = controlled.y + move.y * 120;
  movePlayer(controlled, targetX, targetY, dt, sprint && !state.charging);
  if (state.charging) {
    controlled.vx *= 0.5;
    controlled.vy *= 0.5;
  }
  // Pass: X / K passes to the best-placed teammate; a mouse click passes
  // toward the click (left) or shoots at goal (right).
  if (keyPressed('KeyX') || keyPressed('KeyK')) {
    if (ball.owner !== null && ball.owner.team.key === 'home') {
      const mate = choosePassTarget(state.players, ball.owner, ball);
      if (mate !== null) humanPass(state, mate.x, mate.y);
    }
  }
  for (const click of drainClicks()) {
    if (ball.owner === null || ball.owner.team.key !== 'home') continue;
    if (click.button === 2) {
      humanShoot(state, 0.7);
    } else {
      humanPass(state, click.x, click.y);
    }
  }
}

function stepPlay(state, dt) {
  state.elapsed += dt;
  state.now += dt;
  const ball = state.ball;
  const ownerBefore = ball.owner;
  const looseSpeedBefore = ball.owner === null ? Math.hypot(ball.vx, ball.vy) : 0;
  const lastTouchBefore = ball.lastTouch;
  if (ball.owner !== null) {
    state.stats.possession[ball.owner.team.key] += dt;
  }
  if (!state.autopilot) {
    switchControlled(state);
    updateHuman(state, dt);
  }
  const world = {
    players: state.players,
    ball,
    difficulty: state.difficulty,
    controlled: state.autopilot ? null : state.controlled,
    stats: state.stats,
  };
  updateAI(world, dt);
  separatePlayers(state.players);
  const outcome = stepBall(ball, dt);
  const contest = contestBall(ball, state.players);
  // A keeper claiming a fast loose ball, or blocking a shot, is a save.
  const gained = contest !== null && contest.kind !== 'block' ? contest.player : null;
  if (contest !== null && contest.player.role === 'GK' && ownerBefore === null
    && looseSpeedBefore > 300 && lastTouchBefore !== null && lastTouchBefore !== contest.player.team.key) {
    state.stats.saves[contest.player.team.key] += 1;
    state.crowd = Math.max(state.crowd, 0.65);
  }
  if (gained !== null && gained.team.key === 'home') state.controlled = gained;
  if (state.crowd > 0.25) state.crowd = Math.max(0.25, state.crowd - dt / 6);
  if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 30);
  if (state.shotFlash > 0) state.shotFlash -= dt;
  updateParticles(state, dt);
  if (outcome === 'home' || outcome === 'away') {
    onGoal(state, outcome);
    return;
  }
  if (outcome === OUT_CORNER || outcome === OUT_GOAL_KICK || outcome === OUT_THROW_IN) {
    // A shot that flies out over the line gets an "ooh" from the crowd.
    if (looseSpeedBefore > 420) {
      playCrowdOoh();
      state.crowd = Math.max(state.crowd, 0.55);
    }
    onDeadBall(state, outcome);
    return;
  }
  if (state.elapsed >= MATCH_SECONDS) {
    onFullTime(state);
  }
}

function stepTitle(state, dt, view) {
  state.now += dt;
  updateParticles(state, dt);
  if (state.crowd > 0.25) state.crowd = Math.max(0.25, state.crowd - dt / 6);
  if (anyPressed(['Digit1'])) state.difficultyKey = 'friendly';
  if (anyPressed(['Digit2'])) state.difficultyKey = 'cup';
  if (anyPressed(['Digit3'])) state.difficultyKey = 'pro';
  state.difficulty = DIFFICULTY[state.difficultyKey];
  for (const click of drainClicks()) {
    const buttons = titleButtons(view.w, view.h);
    for (const button of buttons.difficulties) {
      if (click.sx >= button.x && click.sx <= button.x + button.w && click.sy >= button.y && click.sy <= button.y + button.h) {
        state.difficultyKey = button.key;
        state.difficulty = DIFFICULTY[button.key];
      }
    }
    const kick = buttons.kickoff;
    if (click.sx >= kick.x && click.sx <= kick.x + kick.w && click.sy >= kick.y && click.sy <= kick.y + kick.h) {
      startMatch(state, state.difficultyKey);
      return;
    }
  }
  if (keyPressed('Enter') || keyPressed('Space')) {
    startMatch(state, state.difficultyKey);
  }
}

function stepFullTime(state, view) {
  for (const click of drainClicks()) {
    const buttons = titleButtons(view.w, view.h, 'fulltime');
    const kick = buttons.kickoff;
    if (click.sx >= kick.x && click.sx <= kick.x + kick.w && click.sy >= kick.y && click.sy <= kick.y + kick.h) {
      startMatch(state, state.difficultyKey);
      return;
    }
  }
  if (keyPressed('KeyR') || keyPressed('Enter') || keyPressed('Space')) {
    startMatch(state, state.difficultyKey);
  }
}

/** Advance the match one fixed step. `view` is the canvas size in CSS pixels. */
export function stepMatch(state, dt, view) {
  if (keyPressed('KeyM')) toggleMute();
  if (state.screen === SCREEN_TITLE) {
    stepTitle(state, dt, view);
    return;
  }
  if (state.screen === SCREEN_FULLTIME) {
    stepFullTime(state, view);
    return;
  }
  if (keyPressed('KeyP') || keyPressed('Escape')) {
    if (state.screen === SCREEN_PLAY) state.paused = !state.paused;
  }
  if (state.paused) return;
  if (state.screen === SCREEN_KICKOFF || state.screen === SCREEN_GOAL || state.screen === SCREEN_DEADBALL) {
    state.now += dt;
    state.stoppageTimer -= dt;
    if (state.banner !== null) state.banner.timer -= dt;
    separatePlayers(state.players);
    updateParticles(state, dt);
    if (state.crowd > 0.25) state.crowd = Math.max(0.25, state.crowd - dt / 6);
    if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 30);
    if (state.stoppageTimer <= 0) {
      if (state.screen === SCREEN_GOAL) {
        state.banner = null;
        kickoff(state, state.lastConceded);
      } else {
        state.screen = SCREEN_PLAY;
      }
    }
    return;
  }
  if (state.screen === SCREEN_PLAY) {
    stepPlay(state, dt);
  }
}
