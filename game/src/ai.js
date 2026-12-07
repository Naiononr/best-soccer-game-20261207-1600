// Team AI: formations that shift with the ball, pressing, support runs, keepers
// who hold their line and dive at shots, and carriers who dribble, pass under
// pressure and shoot when the goal opens up. The human's team uses the same
// brains for everyone except the one player under the human's control.

import { PASS, PITCH, SHOOT } from './config.js';
import { attackGoal, movePlayer, nearestOutfield, nearestPlayer, passBall, shootBall } from './physics.js';
import { angleTo, clamp, distance, rng, rngRange } from './random.js';

/** Formation spots (fractions of the pitch), from each team's own goal. */
const FORMATION = {
  GK: { x: 0.045, y: 0.5 },
  DF: { x: 0.26, y: 0.5 },
  MF: { x: 0.4, y: 0.5 },
  FW1: { x: 0.68, y: 0.3 },
  FW2: { x: 0.68, y: 0.7 },
};

/** How far each role's shape slides toward the ball. */
const SHIFT = { GK: 0.12, DF: 0.3, MF: 0.45, FW1: 0.55, FW2: 0.55 };

/** Where a role stands when its team has the ball (push up, spread wide). */
const ATTACK_SHIFT = { GK: 0.05, DF: 0.5, MF: 0.68, FW1: 0.8, FW2: 0.8 };

/** Where a role stands in the team shape, shifted toward the ball. Exported for kickoff placement. */
export function homeSpot(player, ball, hasBall) {
  const base = FORMATION[player.role];
  const dir = player.team.attackX;
  const centre = PITCH.width / 2;
  // How far the ball has travelled toward this team's attacking goal: the
  // shape slides upfield with it (attackX flips the sign for the away team).
  const ballPull = ((ball.x - centre) / (PITCH.width / 2)) * dir;
  const shift = (hasBall ? ATTACK_SHIFT[player.role] : SHIFT[player.role]) * ballPull;
  const fx = clamp(base.x + shift * 0.42, 0.04, 0.96);
  const x = dir > 0 ? fx * PITCH.width : (1 - fx) * PITCH.width;
  let y = base.y * PITCH.height;
  // Widen the shape when the ball is on the opposite flank.
  const flank = (ball.y - PITCH.height / 2) / (PITCH.height / 2);
  if (player.role !== 'GK') y += flank * 46 * (player.role === 'DF' ? 0.5 : 1);
  return { x, y: clamp(y, 40, PITCH.height - 40) };
}

/** Score a passing option: forward progress plus room from the nearest marker. */
export function scorePassOption(players, passer, mate, ball) {
  const progress = (mate.x - ball.x) * passer.team.attackX;
  let nearestMarker = Infinity;
  for (const other of players) {
    if (other.team === passer.team) continue;
    nearestMarker = Math.min(nearestMarker, distance(other.x, other.y, mate.x, mate.y));
  }
  const dist = distance(ball.x, ball.y, mate.x, mate.y);
  return progress * 1.2 + Math.min(nearestMarker, 220) * 0.8 - dist * 0.3;
}

/** The best teammate to pass to, or null when nobody is open. */
export function choosePassTarget(players, passer, ball, minScore = 25) {
  let best = null;
  let bestScore = minScore;
  for (const mate of players) {
    if (mate.team !== passer.team || mate === passer || mate.role === 'GK') continue;
    const score = scorePassOption(players, passer, mate, ball);
    if (score > bestScore) {
      bestScore = score;
      best = mate;
    }
  }
  return best;
}

/** Where the ball will cross a goal line, for a keeper deciding whether to dive. */
function shotIntercept(ball, goalX) {
  if (ball.vx === 0) return null;
  const time = (goalX - ball.x) / ball.vx;
  if (time <= 0 || time > 1.6) return null;
  const speed = Math.hypot(ball.vx, ball.vy);
  if (speed < 320) return null;
  return { y: clamp(ball.y + ball.vy * time, 0, PITCH.height), time };
}

function keeperUpdate(world, keeper, dt) {
  const { ball } = world;
  const ownGoalX = keeper.team.attackX > 0 ? 0 : PITCH.width;
  const goalCentreY = PITCH.height / 2;
  // A shot is coming at this keeper's goal: sprint to cut it off.
  const incoming = shotIntercept(ball, ownGoalX);
  if (ball.owner === null && incoming !== null) {
    const diveX = ownGoalX + (keeper.team.attackX > 0 ? 26 : -26);
    movePlayer(keeper, diveX, incoming.y, dt, true);
    return;
  }
  // Otherwise hold the arc between the ball and the centre of the goal.
  const dx = ownGoalX - ball.x;
  const dy = goalCentreY - ball.y;
  const dist = Math.hypot(dx, dy) || 1;
  const standOff = 58 + Math.min(90, dist * 0.12);
  const keeperX = clamp(ownGoalX + (keeper.team.attackX > 0 ? standOff : -standOff), 30, PITCH.width - 30);
  const y = clamp(goalCentreY + (dy / dist) * standOff * 0.55, 60, PITCH.height - 60);
  movePlayer(keeper, keeperX, y, dt, false);
}

function carrierUpdate(world, carrier, dt) {
  const { ball, difficulty, players } = world;
  const goal = attackGoal(carrier.team);
  const goalDist = distance(ball.x, ball.y, goal.x, PITCH.height / 2);
  carrier.aiThink -= dt;
  if (carrier.aiThink <= 0) {
    carrier.aiThink = difficulty.aiReaction * rngRange(0.7, 1.3);
    const presser = nearestPlayer(players, carrier.team.key === 'home' ? 'away' : 'home', ball.x, ball.y);
    const pressure = presser ? distance(presser.x, presser.y, ball.x, ball.y) : Infinity;
    const inRange = goalDist < SHOOT.closeRange + 10;
    // Pinned in the corner by the goal line and a touchline, the angle to
    // goal is hopeless: never shoot from there, work the ball back infield.
    const inCorner = Math.abs(ball.x - goal.x) < 130
      && (ball.y < 90 || ball.y > PITCH.height - 90);
    // A defender who wins the ball in their own third clears it upfield
    // instead of dribbling into trouble.
    const ownGoalX = carrier.team.attackX > 0 ? 0 : PITCH.width;
    if (carrier.role === 'DF' && Math.abs(ball.x - ownGoalX) < 320) {
      const clearX = carrier.team.attackX > 0 ? PITCH.width - 140 : 140;
      const clearY = ball.y < PITCH.height / 2 ? PITCH.height - 130 : 130;
      passBall(ball, carrier, clearX, clearY);
      world.stats.passes[carrier.team.key] += 1;
      return;
    }
    // A good pass beats a speculative shot: work the opening first.
    const mate = choosePassTarget(players, carrier, ball);
    const mateScore = mate !== null ? scorePassOption(players, carrier, mate, ball) : -Infinity;
    if (mate !== null && mateScore > 90 && rng() < 0.8) {
      const leadX = mate.x + mate.vx * PASS.leadTime;
      const leadY = mate.y + mate.vy * PASS.leadTime;
      passBall(ball, carrier, leadX, leadY);
      world.stats.passes[carrier.team.key] += 1;
      return;
    }
    // A clean look at goal: usually take it, sometimes work the pass instead.
    if (inRange && !inCorner && pressure > 55 && rng() < 0.7) {
      const power = clamp(0.45 + (1 - goalDist / (SHOOT.closeRange + 60)) * 0.55, 0, 1);
      shootBall(ball, carrier, power, difficulty.aiError);
      world.stats.shots[carrier.team.key] += 1;
      return;
    }
    if (pressure < 85 && rng() < 0.75) {
      if (mate !== null) {
        const leadX = mate.x + mate.vx * PASS.leadTime;
        const leadY = mate.y + mate.vy * PASS.leadTime;
        passBall(ball, carrier, leadX, leadY);
        world.stats.passes[carrier.team.key] += 1;
        return;
      }
    }
    if (inRange && !inCorner && rng() < 0.4) {
      const power = clamp(0.45 + (1 - goalDist / (SHOOT.closeRange + 60)) * 0.55, 0, 1);
      shootBall(ball, carrier, power, difficulty.aiError);
      world.stats.shots[carrier.team.key] += 1;
      return;
    }
    // Stuck with the ball for too long: give it to someone, anyone.
    if (carrier.holdTime > 2.5) {
      const anyone = choosePassTarget(players, carrier, ball, -Infinity);
      if (anyone !== null) {
        const leadX = anyone.x + anyone.vx * PASS.leadTime;
        const leadY = anyone.y + anyone.vy * PASS.leadTime;
        passBall(ball, carrier, leadX, leadY);
        world.stats.passes[carrier.team.key] += 1;
        return;
      }
    }
  }
  // Dribble: toward the goal, steering away from the nearest marker. Burst
  // into open space when nobody is close. From a corner, carry it infield.
  const presser = nearestPlayer(players, carrier.team.key === 'home' ? 'away' : 'home', ball.x, ball.y);
  const presserDist = presser ? distance(presser.x, presser.y, ball.x, ball.y) : Infinity;
  const cornered = Math.abs(ball.x - goal.x) < 130
    && (ball.y < 90 || ball.y > PITCH.height - 90);
  let tx = goal.x;
  let ty = PITCH.height / 2;
  if (cornered) {
    tx = ball.x - carrier.team.attackX * 220;
    ty = PITCH.height / 2;
  } else if (presserDist < 110) {
    const away = angleTo(presser.x, presser.y, ball.x, ball.y);
    tx = ball.x + Math.cos(away) * 130 + carrier.team.attackX * 160;
    ty = clamp(ball.y + Math.sin(away) * 130, 50, PITCH.height - 50);
    // Pinned against a touchline: turn back infield instead of hugging the wall.
    if (ball.y < 90 || ball.y > PITCH.height - 90) ty = PITCH.height / 2;
  } else if (goalDist > 240) {
    // Pick a lane: drift toward the emptier flank.
    const upSpace = ball.y;
    const downSpace = PITCH.height - ball.y;
    ty = upSpace > downSpace ? ball.y - 60 : ball.y + 60;
    ty = clamp(ty, 50, PITCH.height - 50);
  }
  movePlayer(carrier, tx, ty, dt, presserDist > 130 && goalDist > 200);
}

function defenderUpdate(world, player, dt, pressing, blockLane) {
  const { ball } = world;
  if (pressing) {
    // Press the carrier, aiming a step ahead of the ball. Sprint to close
    // down from distance, then jockey at matching speed up close.
    const lead = 0.12;
    const dist = distance(player.x, player.y, ball.x, ball.y);
    movePlayer(player, ball.x + ball.vx * lead, ball.y + ball.vy * lead, dt, dist > 90);
    return;
  }
  if (blockLane) {
    // Step into the shooting lane: between the ball and our own goal.
    const ownGoalX = player.team.attackX > 0 ? 0 : PITCH.width;
    const tx = ball.x + (ownGoalX - ball.x) * 0.3;
    const ty = PITCH.height / 2 + (ball.y - PITCH.height / 2) * 0.7;
    movePlayer(player, tx, ty, dt, false);
    return;
  }
  // Otherwise hold the team shape, goal-side of the ball.
  const spot = homeSpot(player, ball, false);
  movePlayer(player, spot.x, spot.y, dt, false);
}

function supporterUpdate(world, player, dt, hasBall) {
  const { ball } = world;
  const spot = homeSpot(player, ball, hasBall);
  movePlayer(player, spot.x, spot.y, dt, false);
}

/** The second-closest outfield defender to the ball (the lane blocker). */
function secondDefender(players, teamKey, ball, presser) {
  const ownGoalX = teamKey === 'home' ? 0 : PITCH.width;
  if (Math.abs(ball.x - ownGoalX) > 340) return null;
  let second = null;
  let secondDist = Infinity;
  for (const player of players) {
    if (player.team.key !== teamKey || player.role === 'GK' || player === presser) continue;
    const d = distance(player.x, player.y, ball.x, ball.y);
    if (d < secondDist) {
      secondDist = d;
      second = player;
    }
  }
  return second;
}

/**
 * Drive every AI-controlled player one step. `world` carries the players, the
 * ball, the difficulty, the human-controlled player (or null) and the stats.
 */
export function updateAI(world, dt) {
  const { ball, players, controlled } = world;
  const owner = ball.owner;
  const homeHasBall = owner !== null && owner.team.key === 'home';
  const awayHasBall = owner !== null && owner.team.key === 'away';
  // Who presses: the closest outfield player of each defending team to the ball.
  const homePresser = owner !== null && owner.team.key !== 'home'
    ? nearestOutfield(players, 'home', ball.x, ball.y) : null;
  const awayPresser = owner !== null && owner.team.key !== 'away'
    ? nearestOutfield(players, 'away', ball.x, ball.y) : null;
  // Who blocks the lane: the second-closest defender, when the ball is near
  // their goal and a shot is on.
  const homeBlocker = secondDefender(players, 'home', ball, homePresser);
  const awayBlocker = secondDefender(players, 'away', ball, awayPresser);
  // When the ball is loose, the nearest player of each team chases it.
  const homeChaser = owner === null ? nearestOutfield(players, 'home', ball.x, ball.y) : null;
  const awayChaser = owner === null ? nearestOutfield(players, 'away', ball.x, ball.y) : null;
  for (const player of players) {
    if (player === controlled) continue;
    if (player.role === 'GK') {
      keeperUpdate(world, player, dt);
      continue;
    }
    if (owner === player) {
      carrierUpdate(world, player, dt);
      continue;
    }
    const teamHasBall = player.team.key === 'home' ? homeHasBall : awayHasBall;
    if (owner === null) {
      const chaser = player.team.key === 'home' ? homeChaser : awayChaser;
      if (player === chaser) {
        movePlayer(player, ball.x, ball.y, dt, true);
      } else {
        supporterUpdate(world, player, dt, false);
      }
      continue;
    }
    if (teamHasBall) {
      supporterUpdate(world, player, dt, true);
    } else {
      const presser = player.team.key === 'home' ? homePresser : awayPresser;
      const blocker = player.team.key === 'home' ? homeBlocker : awayBlocker;
      defenderUpdate(world, player, dt, player === presser, player === blocker);
    }
  }
}
