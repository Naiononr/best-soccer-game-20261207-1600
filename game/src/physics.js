// Ball and player physics: fixed-step movement, dribbling, tackles, shots and
// passes, plus the goal-line and touchline rules. Nothing here draws anything;
// render.js reads the state this module moves.

import { BALL, PASS, PITCH, PLAYER, SHOOT } from './config.js';
import { clamp, distance, rng, rngRange } from './random.js';

export const OUT_NONE = 0;
export const OUT_THROW_IN = 1;
export const OUT_CORNER = 2;
export const OUT_GOAL_KICK = 3;

export function makeBall() {
  return {
    x: PITCH.width / 2, y: PITCH.height / 2,
    vx: 0, vy: 0, z: 0, vz: 0,
    owner: null, // the player currently dribbling the ball, or null when loose
    lastTouch: null, // team key of the last player to touch the ball
    blockedBy: null, // the player who last blocked a fast ball, if any
    kickCooldown: 0,
  };
}

export function makePlayer(team, role, homeX, homeY, number) {
  return {
    team, role, number,
    homeX, homeY,
    x: homeX, y: homeY,
    vx: 0, vy: 0,
    facing: team.attackX > 0 ? 0 : Math.PI,
    speed: 0,
    stamina: 100,
    sprinting: false,
    tackleTimer: 0,
    stealCooldown: 0,
    holdTime: 0, // how long this player has owned the ball
    kickFlash: 0,
    aiThink: 0,
    aiTargetX: homeX, aiTargetY: homeY,
    aiAction: null,
    aiActionTimer: 0,
  };
}

/** The two goal mouths, in pitch coordinates. */
export function goalMouth(teamKey) {
  const top = (PITCH.height - PITCH.goalWidth) / 2;
  const bottom = (PITCH.height + PITCH.goalWidth) / 2;
  if (teamKey === 'home') return { x: 0, top, bottom, centreY: PITCH.height / 2 };
  return { x: PITCH.width, top, bottom, centreY: PITCH.height / 2 };
}

/** The goal a team attacks (the opposite team's goal). */
export function attackGoal(team) {
  return goalMouth(team.key === 'home' ? 'away' : 'home');
}

/** Give the ball to a player: it rides just ahead of them while they dribble. */
export function giveBall(ball, player) {
  ball.owner = player;
  ball.lastTouch = player.team.key;
  ball.vx = 0;
  ball.vy = 0;
  ball.z = 0;
  ball.vz = 0;
  player.holdTime = 0;
}

export function releaseBall(ball) {
  ball.owner = null;
  ball.kickCooldown = 0.12;
}

/** Launch the ball with a velocity and a little height (a rising shot). */
export function kickBall(ball, vx, vy, lift) {
  releaseBall(ball);
  ball.vx = vx;
  ball.vy = vy;
  ball.vz = lift;
  ball.kickCooldown = 0.08;
}

export function shootBall(ball, shooter, power, errorScale) {
  const goal = attackGoal(shooter.team);
  const targetY = goal.centreY + rngRange(-1, 1) * SHOOT.aimError * PITCH.goalWidth * errorScale;
  const dx = goal.x - ball.x;
  const dy = targetY - ball.y;
  const length = Math.hypot(dx, dy) || 1;
  const speed = SHOOT.minSpeed + (SHOOT.maxSpeed - SHOOT.minSpeed) * power;
  const wobble = rngRange(-1, 1) * 0.05 * errorScale;
  const angle = Math.atan2(dy, dx) + wobble;
  kickBall(ball, Math.cos(angle) * speed, Math.sin(angle) * speed, 260 + 420 * power);
  ball.lastTouch = shooter.team.key;
  shooter.kickFlash = 0.18;
  return speed;
}

export function passBall(ball, passer, targetX, targetY) {
  const dx = targetX - ball.x;
  const dy = targetY - ball.y;
  const length = Math.hypot(dx, dy) || 1;
  const speed = Math.min(PASS.maxSpeed, PASS.speed + length * 0.45);
  kickBall(ball, (dx / length) * speed, (dy / length) * speed, 40);
  ball.lastTouch = passer.team.key;
  passer.kickFlash = 0.18;
}

/**
 * Move one player toward a target at up to `maxSpeed`, with acceleration and
 * sprint stamina. Returns the player's speed this step.
 */
export function movePlayer(player, tx, ty, dt, wantSprint) {
  const dx = tx - player.x;
  const dy = ty - player.y;
  const dist = Math.hypot(dx, dy);
  let maxSpeed = PLAYER.maxSpeed;
  if (wantSprint && player.stamina > 1) {
    maxSpeed = PLAYER.sprintSpeed;
    player.stamina = Math.max(0, player.stamina - PLAYER.sprintDrain * dt);
    player.sprinting = true;
  } else {
    player.stamina = Math.min(PLAYER.staminaMax, player.stamina + PLAYER.staminaRegen * dt);
    player.sprinting = false;
  }
  if (player.stamina < 12) maxSpeed = Math.min(maxSpeed, PLAYER.tiredSpeed);
  if (player.role === 'GK' && !wantSprint) maxSpeed *= 0.92;
  let vx = 0;
  let vy = 0;
  if (dist > 4) {
    vx = (dx / dist) * maxSpeed;
    vy = (dy / dist) * maxSpeed;
  }
  const blend = Math.min(1, PLAYER.accel * dt / Math.max(1, maxSpeed));
  player.vx += (vx - player.vx) * blend;
  player.vy += (vy - player.vy) * blend;
  player.x = clamp(player.x + player.vx * dt, PLAYER.radius, PITCH.width - PLAYER.radius);
  player.y = clamp(player.y + player.vy * dt, PLAYER.radius, PITCH.height - PLAYER.radius);
  player.speed = Math.hypot(player.vx, player.vy);
  if (player.speed > 12) player.facing = Math.atan2(player.vy, player.vx);
  if (player.tackleTimer > 0) player.tackleTimer -= dt;
  if (player.stealCooldown > 0) player.stealCooldown -= dt;
  if (player.kickFlash > 0) player.kickFlash -= dt;
  return player.speed;
}

/** Keep two players from overlapping: push them apart along their centres. */
export function separatePlayers(players) {
  for (let i = 0; i < players.length; i += 1) {
    for (let j = i + 1; j < players.length; j += 1) {
      const a = players[i];
      const b = players[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      const min = PLAYER.radius * 2 - 2;
      if (dist > 0.01 && dist < min) {
        const push = (min - dist) / 2;
        const nx = dx / dist;
        const ny = dy / dist;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
      }
    }
  }
}

function ballGoalCheck(ball) {
  // The ball crossed a goal line inside the mouth: a goal for the attacking team.
  const top = (PITCH.height - PITCH.goalWidth) / 2;
  const bottom = (PITCH.height + PITCH.goalWidth) / 2;
  if (ball.x < -PITCH.goalDepth - 6) return null;
  if (ball.x < 0 && ball.y > top && ball.y < bottom) return 'home';
  if (ball.x > PITCH.width && ball.y > top && ball.y < bottom) return 'away';
  return null;
}

/**
 * Step the ball one fixed step. Returns 'home' / 'away' on a goal (the team
 * whose goal was scored in), an OUT_* code when the ball leaves play, or null.
 */
export function stepBall(ball, dt) {
  if (ball.owner !== null) {
    const owner = ball.owner;
    owner.holdTime += dt;
    ball.x = owner.x + Math.cos(owner.facing) * 20;
    ball.y = owner.y + Math.sin(owner.facing) * 20;
    ball.z = 0;
    return null;
  }
  if (ball.kickCooldown > 0) ball.kickCooldown -= dt;
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  const drag = Math.max(0, 1 - BALL.friction * dt);
  ball.vx *= drag;
  ball.vy *= drag;
  if (Math.hypot(ball.vx, ball.vy) < 8) {
    ball.vx = 0;
    ball.vy = 0;
  }
  // Height: a little gravity arc for shots, so the ball rises and lands.
  if (ball.z > 0 || ball.vz !== 0) {
    ball.z += ball.vz * dt;
    ball.vz -= 900 * dt;
    if (ball.z <= 0) {
      ball.z = 0;
      ball.vz = 0;
    }
  }
  const goal = ballGoalCheck(ball);
  if (goal !== null) return goal;
  // Touchlines bounce (indoor-style boards keep the game flowing).
  if (ball.y < BALL.radius) {
    ball.y = BALL.radius;
    ball.vy = Math.abs(ball.vy) * BALL.wallBounce;
  } else if (ball.y > PITCH.height - BALL.radius) {
    ball.y = PITCH.height - BALL.radius;
    ball.vy = -Math.abs(ball.vy) * BALL.wallBounce;
  }
  // Goal lines outside the mouth: the ball is out of play.
  if (ball.x < -BALL.radius) {
    if (ball.lastTouch === 'home') return OUT_CORNER;
    return OUT_GOAL_KICK;
  }
  if (ball.x > PITCH.width + BALL.radius) {
    if (ball.lastTouch === 'away') return OUT_CORNER;
    return OUT_GOAL_KICK;
  }
  return null;
}

/**
 * Let nearby players win a loose ball, let a defender steal from a carrier
 * who dawdles, and let a player block a fast ball (a keeper's save, an
 * interception). Returns { player, kind } with kind 'claim', 'steal' or
 * 'block', or null. A block is recorded on the ball for the match to count.
 */
export function contestBall(ball, players) {
  if (ball.kickCooldown > 0) return null;
  ball.blockedBy = null;
  const speed = Math.hypot(ball.vx, ball.vy);
  if (ball.owner !== null) {
    const owner = ball.owner;
    let best = null;
    let bestDist = PLAYER.stealRadius;
    for (const player of players) {
      if (player === owner || player.team.key === owner.team.key) continue;
      if (player.role === 'GK') continue;
      if (player.stealCooldown > 0) continue;
      const d = distance(player.x, player.y, ball.x, ball.y);
      if (d < bestDist) {
        bestDist = d;
        best = player;
      }
    }
    // A carrier keeps the ball for a beat after receiving it: the tackler has
    // to stay tight to win it, so a dribble can beat a press.
    if (best !== null && owner.holdTime > 0.6) {
      best.stealCooldown = PLAYER.tackleCooldown;
      giveBall(ball, best);
      return { player: best, kind: 'steal' };
    }
    return null;
  }
  let best = null;
  let bestDist = Infinity;
  for (const player of players) {
    // Keepers reach further: they throw themselves at the ball.
    const reach = player.role === 'GK' ? PLAYER.controlRadius + 16 : PLAYER.controlRadius + 6;
    const d = distance(player.x, player.y, ball.x, ball.y);
    if (d < reach && d < bestDist) {
      bestDist = d;
      best = player;
    }
  }
  if (best === null) return null;
  // A fast ball is trapped by a teammate, but blocked by an opponent.
  if (speed > 430 && best.team.key !== ball.lastTouch) {
    const nx = (ball.x - best.x) / (bestDist || 1);
    const ny = (ball.y - best.y) / (bestDist || 1);
    const dot = ball.vx * nx + ball.vy * ny;
    if (dot < 0) {
      if (best.role === 'GK') {
        // A keeper's save is a clearance: parried high and upfield, so the
        // rebound is not a tap-in and the attack has to build again.
        const upfield = best.team.attackX;
        ball.vx = upfield * rngRange(480, 620);
        ball.vy = (ball.y < PITCH.height / 2 ? 1 : -1) * rngRange(140, 300);
        ball.vz = 280;
      } else {
        ball.vx = (ball.vx - 2 * dot * nx) * 0.55;
        ball.vy = (ball.vy - 2 * dot * ny) * 0.55;
        ball.vz = Math.max(ball.vz, 130);
      }
    }
    ball.x = best.x + nx * (PLAYER.radius + BALL.radius + 2);
    ball.y = best.y + ny * (PLAYER.radius + BALL.radius + 2);
    ball.lastTouch = best.team.key;
    ball.kickCooldown = best.role === 'GK' ? 0.5 : 0.15;
    ball.blockedBy = best;
    return { player: best, kind: 'block' };
  }
  giveBall(ball, best);
  return { player: best, kind: 'claim' };
}

/** Where a throw-in / corner / goal kick restarts, and who takes it. */
export function restartSpot(kind, ball, players) {
  if (kind === OUT_CORNER) {
    const leftSide = ball.x < PITCH.width / 2;
    const takerTeam = ball.lastTouch === 'home' ? 'away' : 'home';
    const x = leftSide ? 24 : PITCH.width - 24;
    const y = ball.y < PITCH.height / 2 ? 24 : PITCH.height - 24;
    return { x, y, team: takerTeam };
  }
  if (kind === OUT_GOAL_KICK) {
    const leftSide = ball.x < PITCH.width / 2;
    const takerTeam = leftSide ? 'home' : 'away';
    const x = leftSide ? 90 : PITCH.width - 90;
    return { x, y: PITCH.height / 2, team: takerTeam };
  }
  return { x: clamp(ball.x, 40, PITCH.width - 40), y: clamp(ball.y, 40, PITCH.height - 40), team: ball.lastTouch === 'home' ? 'away' : 'home' };
}

/** The nearest outfield player of a team to a point (never the keeper). */
export function nearestOutfield(players, teamKey, x, y) {
  let best = null;
  let bestDist = Infinity;
  for (const player of players) {
    if (player.team.key !== teamKey || player.role === 'GK') continue;
    const d = distance(player.x, player.y, x, y);
    if (d < bestDist) {
      bestDist = d;
      best = player;
    }
  }
  return best;
}

/** The nearest player of a team to a point, keeper included. */
export function nearestPlayer(players, teamKey, x, y) {
  let best = null;
  let bestDist = Infinity;
  for (const player of players) {
    if (player.team.key !== teamKey) continue;
    const d = distance(player.x, player.y, x, y);
    if (d < bestDist) {
      bestDist = d;
      best = player;
    }
  }
  return best;
}
