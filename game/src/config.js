// Cinderfield Cup — every tuning number, colour and team in one place.
// The pitch is a fixed logical rectangle (1050 x 680 units); the renderer maps it
// onto whatever window the game runs in, so no rule below depends on screen size.

export const PITCH = { width: 1050, height: 680, goalWidth: 190, goalDepth: 46 };

/** Fixed simulation step, in seconds: 60 updates a second whatever the display rate. */
export const STEP = 1 / 60;

/** A full match: 120 real seconds, shown on the clock as a 90-minute game. */
export const MATCH_SECONDS = 120;
export const MATCH_MINUTES = 90;

export const BALL = { radius: 9, friction: 0.55, wallBounce: 0.55, maxSpeed: 980 };

export const PLAYER = {
  radius: 16,
  keeperRadius: 18,
  accel: 1500,
  maxSpeed: 250,
  sprintSpeed: 315,
  dribbleSpeed: 225,
  staminaMax: 100,
  sprintDrain: 26,
  staminaRegen: 15,
  tiredSpeed: 195,
  controlRadius: 26,
  stealRadius: 40, // wider than the separation gap (30), or nobody can ever tackle
  tackleCooldown: 0.55,
};

export const SHOOT = {
  chargeTime: 0.85,
  minSpeed: 430,
  maxSpeed: 800,
  aimError: 0.22,
  closeRange: 290,
};

export const PASS = { speed: 520, leadTime: 0.35, maxSpeed: 720 };

/** How long each stoppage lasts before play resumes, in seconds. */
export const STOPPAGE = { goal: 2.2, throwIn: 1.1, corner: 1.2, goalKick: 1.2, kickoff: 1.0 };

/** Crowd excitement decays back to calm over this many seconds. */
export const CROWD_DECAY = 6;

export const TEAMS = {
  home: {
    key: 'home',
    name: 'Cinderfield Foxes',
    short: 'FOX',
    shirt: '#e63946',
    shirtDark: '#a8232e',
    keeperShirt: '#ffd166',
    shorts: '#ffffff',
    socks: '#e63946',
    accent: '#ffd166',
    attackX: 1, // attacks the right-hand goal
  },
  away: {
    key: 'away',
    name: 'Harbour Herons',
    short: 'HER',
    shirt: '#2a6fd6',
    shirtDark: '#1b4c96',
    keeperShirt: '#ff9f1c',
    shorts: '#0f2a52',
    socks: '#ffffff',
    accent: '#7fd4ff',
    attackX: -1, // attacks the left-hand goal
  },
};

/** Difficulty presets picked on the title screen. */
export const DIFFICULTY = {
  friendly: { label: 'Friendly', aiSpeed: 0.86, aiReaction: 0.55, aiError: 1.5, aiPress: 0.75 },
  cup: { label: 'Cup', aiSpeed: 0.97, aiReaction: 0.32, aiError: 1.0, aiPress: 1.0 },
  pro: { label: 'Pro', aiSpeed: 1.06, aiReaction: 0.16, aiError: 0.65, aiPress: 1.25 },
};

export const PALETTE = {
  pitchA: '#2fae4e',
  pitchB: '#2a9c46',
  pitchEdge: '#1d7a33',
  line: 'rgba(255,255,255,0.92)',
  stand: '#141a2e',
  standRoof: '#0e1322',
  crowdA: '#f4d35e',
  crowdB: '#ee964b',
  crowdC: '#f95738',
  crowdD: '#5aa9e6',
  crowdE: '#e8e8e8',
  board: '#10182b',
  boardEdge: '#2b3a55',
  text: '#f4f7fb',
  muted: '#aab6c8',
  gold: '#ffd166',
  shadow: 'rgba(0,0,0,0.28)',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
export const FONT_DISPLAY = '"Arial Black", "Segoe UI", system-ui, sans-serif';

/** Match screens, shared by the state machine and the renderer. */
export const SCREEN_TITLE = 'title';
export const SCREEN_KICKOFF = 'kickoff';
export const SCREEN_PLAY = 'play';
export const SCREEN_GOAL = 'goal';
export const SCREEN_DEADBALL = 'deadball';
export const SCREEN_FULLTIME = 'fulltime';

/** The minute shown on the clock: 120 real seconds play out as 90 minutes. */
export function matchMinute(state) {
  return Math.min(MATCH_MINUTES, Math.floor((state.elapsed / MATCH_SECONDS) * MATCH_MINUTES));
}

export function clockText(state) {
  return `${matchMinute(state)}'`;
}
