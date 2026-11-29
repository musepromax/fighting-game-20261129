// Ember Clash — tuning, fighters and colours in one place.
// The arena is a fixed 1280x720 logical space; the renderer scales it to the
// window, so no number here depends on the screen size.

export const FIELD = { width: 1280, height: 720, groundY: 612 };

/** Fixed simulation step: 60 updates a second, whatever the display rate. */
export const STEP = 1 / 60;

/** Seconds in a round; the healthier fighter wins when the clock runs out. */
export const ROUND_SECONDS = 60;
/** First to this many round wins takes the match. */
export const ROUNDS_TO_WIN = 2;

export const FIGHTER = {
  width: 64,
  height: 148,
  crouchHeight: 96,
  walkSpeed: 320,
  jumpSpeed: 1020,
  gravity: 2800,
  maxHealth: 100,
  maxMeter: 100,
  specialCost: 50,
  // Punch: fast jab, short reach. Kick: slower, longer reach, heavier hit.
  punch: { startup: 4, active: 4, recover: 9, range: 92, damage: 6, hitstun: 10, meter: 8, knock: 90 },
  kick: { startup: 8, active: 5, recover: 15, range: 128, damage: 10, hitstun: 16, meter: 12, knock: 190 },
  // Special: a projectile that leaves after the startup frames.
  special: { startup: 12, recover: 20, damage: 12, hitstun: 14, meter: 0, knock: 140 },
  projectileSpeed: 560,
  blockChip: 1,
  hitFlash: 0.12,
};

/** The two fighters: name, colours and the special each one throws. */
export const FIGHTERS = [
  {
    id: 'ember',
    name: 'EMBER',
    title: 'the Ember Fox',
    body: '#e8641f',
    belly: '#ffb37a',
    dark: '#8f2f08',
    accent: '#ffd23e',
    glow: '#ff7a2f',
    specialName: 'Foxfire',
    specialColor: '#ff9a3d',
  },
  {
    id: 'tide',
    name: 'TIDE',
    title: 'the Tide Serpent',
    body: '#1f8fe8',
    belly: '#9fd8ff',
    dark: '#0a4d8f',
    accent: '#5cf2e0',
    glow: '#3fb8ff',
    specialName: 'Riptide',
    specialColor: '#4fc3ff',
  },
];

export const PALETTE = {
  skyTop: '#2b1055',
  skyMid: '#7b2d5e',
  skyLow: '#e8641f',
  sun: '#ffd23e',
  sunGlow: 'rgba(255, 210, 62, 0.35)',
  sea: '#1c3d5a',
  seaLight: '#2e6b8f',
  bridge: '#4a3b2f',
  bridgeTop: '#6b543d',
  bridgeEdge: '#2e241b',
  torch: '#ff9a3d',
  panel: 'rgba(12, 10, 24, 0.72)',
  text: '#f5efe4',
  muted: '#b8a894',
  gold: '#ffd23e',
  p1: '#ff7a2f',
  p2: '#3fb8ff',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the match record lives between visits (this browser only). */
export const RECORD_KEY = 'ember-clash.record';
