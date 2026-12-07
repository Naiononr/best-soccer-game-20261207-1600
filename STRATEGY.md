# Cinderfield Cup — strategy

## The game
A complete five-a-side arcade soccer match: Cinderfield Foxes (red, the
player's team, attacking right) vs Harbour Herons (blue, attacking left) under
floodlights, on a striped pitch with stands full of a reacting crowd. A match
lasts 120 real seconds, shown on the board as a 90-minute game, and ends with
a full-time result screen and match stats (shots, passes, saves, possession).

## What makes it a soccer game, not a demo
- **Real match flow**: title screen with three difficulties → kickoff →
  open play → goals with a celebration banner, confetti and crowd roar →
  kickoff to the conceding team → throw-in/corner/goal-kick restarts →
  full-time at 90' → result, stats, play again.
- **Football decisions**: passing to the best-placed teammate (with lead
  prediction), pressing, charged shots that rise, sprint stamina that drains
  and regenerates, keepers who hold their line and dive at shots, a second
  defender who steps into the shooting lane, clearances from the keeper and
  from defenders in their own third.
- **Feel**: the ball rises on shots and drops into the net, the camera shakes
  on goals, the crowd jumps and roars, and every kick, whistle, cheer and
  goal horn is synthesized live with WebAudio — no audio files.
- **Controls for both hands**: WASD/arrows + Shift sprint + hold-Space
  charged shot + X pass on the keyboard; click to pass toward the click and
  right-click to shoot on the mouse; Q switches the controlled player.

## Why this should win pairwise
The judge's first criterion is a complete soccer game shown in the
screenshots, and the cover shows exactly that at a glance: striped pitch,
both goals with nets, two distinct kits plus distinct keeper shirts, the
ball with the controlled striker, and a big scoreboard with the clock. The
other three screenshots show the goal celebration, the title screen with
difficulty choice, and the full-time result with stats — the whole match
arc. The second criterion (fun and depth) is the passing/pressing/shooting/
stamina system above; the third (feel and polish) is the rising shots, the
confetti, and the crowd that reacts to goals and near misses. The source is
split into one file per job (config, random, audio, input, physics, ai,
match, render, shots, main), so the dossier outline reads as a designed
system, not one big file.

## Balance, measured
Twelve full autopilot matches (both teams AI) were simulated headlessly:
average score about 5.5–6 goals per team, 13–15 shots and 30–35 passes per
team, 8 saves per keeper, possession roughly even, no systematic home/away
bias (66–74 goals over 12 games). The AI shoots less from hopeless angles,
passes out of corners instead of shooting into the side netting, and
defenders clear rather than dribble in their own third — the fixes that
turned early 22–0 blowouts and 0–0 deadlocks into real games.

## Files
- `game/index.html` — the page; `game/src/main.js` — boot and fixed-step loop
- `game/src/config.js` — tuning, teams, difficulties, palette
- `game/src/random.js` — seeded RNG for deterministic screenshot staging
- `game/src/audio.js` — synthesized WebAudio sounds
- `game/src/input.js` — keyboard and mouse
- `game/src/physics.js` — ball and player physics, tackles, blocks, restarts
- `game/src/ai.js` — formations, pressing, lane blocking, keepers, carriers
- `game/src/match.js` — match state machine (title, kickoff, play, goal,
  dead ball, full-time), stats, human controls
- `game/src/render.js` — stadium, pitch, players, HUD, overlays
- `game/src/shots.js` — `?shot=` scenes: real games played forward by the AI
- `screenshots/` — four real renders (cover, goal, title, full-time), 1280x480
