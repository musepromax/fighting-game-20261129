// Ember Clash — every tuning number and colour lives here.
// The arena is a fixed 1280x720 logical space; the painter scales it to fit the
// window, so nothing below depends on the screen size.
//
// Shape of the code: a move is built by one helper from its eight numbers in a
// fixed order (windup, active, recover, reach, damage, stun, meter, push), so
// the three moves read as three rows of a table instead of three objects.

export const ARENA = { width: 1280, height: 720, floorY: 612 };

/** One simulation tick: 60 ticks a second, whatever the display rate. */
export const TICK = 1 / 60;

/** Seconds in a round; the healthier fighter wins when the clock runs out. */
export const ROUND_TIME = 60;
/** First to this many round wins takes the match. */
export const ROUNDS_NEEDED = 2;

function move(windup, active, recover, reach, dmg, stun, gain, push) {
  return { windup, active, recover, reach, dmg, stun, gain, push };
}

export const BODY = {
  w: 64,
  h: 148,
  crouchH: 96,
  walk: 320,
  jumpV: 1020,
  grav: 2800,
  maxHp: 100,
  maxEnergy: 100,
  specialPrice: 50,
  // Jab: quick, short reach. Boot: slower, longer reach, heavier hit.
  punch: move(4, 4, 9, 92, 6, 10, 8, 90),
  kick: move(8, 5, 15, 128, 10, 16, 12, 190),
  // Special: a fireball or wave. It leaves once the windup frames pass.
  special: move(12, 0, 20, 0, 12, 14, 0, 140),
  shotSpeed: 560,
  chip: 1,
  flashTime: 0.12,
};

/** The two combatants: name, colours and the special each one throws. */
export const CAST = [
  {
    id: 'ember',
    name: 'EMBER',
    title: 'the Ember Fox',
    coat: '#e8641f',
    belly: '#ffb37a',
    shade: '#8f2f08',
    trim: '#ffd23e',
    aura: '#ff7a2f',
    special: 'Foxfire',
    shotColor: '#ff9a3d',
  },
  {
    id: 'tide',
    name: 'TIDE',
    title: 'the Tide Serpent',
    coat: '#1f8fe8',
    belly: '#9fd8ff',
    shade: '#0a4d8f',
    trim: '#5cf2e0',
    aura: '#3fb8ff',
    special: 'Riptide',
    shotColor: '#4fc3ff',
  },
];

export const COLORS = {
  skyA: '#2b1055',
  skyB: '#7b2d5e',
  skyC: '#e8641f',
  sun: '#ffd23e',
  sunHalo: 'rgba(255, 210, 62, 0.35)',
  sea: '#1c3d5a',
  seaLine: '#2e6b8f',
  stone: '#4a3b2f',
  stoneTop: '#6b543d',
  stoneEdge: '#2e241b',
  flame: '#ff9a3d',
  shade: 'rgba(12, 10, 24, 0.72)',
  ink: '#f5efe4',
  dim: '#b8a894',
  gold: '#ffd23e',
  ember: '#ff7a2f',
  tide: '#3fb8ff',
};

export const TYPEFACE = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the win record lives between visits (this browser only). */
export const SAVE_KEY = 'ember-clash.record';
