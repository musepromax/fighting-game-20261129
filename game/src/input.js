// Keyboard input for two players on one keyboard, plus the one-shot presses
// (start, pause, rematch) that the loop takes once, so a press between two
// frames is never lost and never counted twice.
//
// Player 1 (left): A/D move, W jump, S block, F punch, G kick, H special.
// Player 2 (right): arrows move/jump/block, , punch, . kick, / special.
// Shared: Enter/Space/click confirm, P/Esc pause, M mute, R restart after a match.
//
// Shape of the code: each player's keys are one table of [action, code] pairs,
// and the one-shot presses are another table of [code, bit] pairs. The tables
// build the lookup sets, so adding a key is one row, not one more branch.

export const ACT_START = 1;
export const ACT_PAUSE = 2;
export const ACT_AGAIN = 4;
export const ACT_MUTE = 8;

const P1_TABLE = [
  ['left', 'KeyA'], ['right', 'KeyD'], ['jump', 'KeyW'], ['block', 'KeyS'],
  ['punch', 'KeyF'], ['kick', 'KeyG'], ['special', 'KeyH'],
];
const P2_TABLE = [
  ['left', 'ArrowLeft'], ['right', 'ArrowRight'], ['jump', 'ArrowUp'], ['block', 'ArrowDown'],
  ['punch', 'Comma'], ['kick', 'Period'], ['special', 'Slash'],
];
const PRESS_TABLE = [
  ['Enter', ACT_START], ['Space', ACT_START],
  ['KeyP', ACT_PAUSE], ['Escape', ACT_PAUSE],
  ['KeyR', ACT_AGAIN],
  ['KeyM', ACT_MUTE],
];

function tableToMap(table) {
  const map = {};
  for (const [action, code] of table) map[action] = code;
  return map;
}

const KEYS_P1 = tableToMap(P1_TABLE);
const KEYS_P2 = tableToMap(P2_TABLE);
const PRESS_BITS = new Map(PRESS_TABLE);
const GAME_KEYS = new Set([
  ...P1_TABLE.map(([, code]) => code),
  ...P2_TABLE.map(([, code]) => code),
  ...PRESS_TABLE.map(([code]) => code),
]);

export function newInput(target) {
  const held = new Set();
  let presses = 0;

  window.addEventListener('keydown', (event) => {
    if (!GAME_KEYS.has(event.code)) return;
    event.preventDefault();
    held.add(event.code);
    if (event.repeat) return;
    presses |= PRESS_BITS.get(event.code) ?? 0;
  });
  window.addEventListener('keyup', (event) => {
    held.delete(event.code);
  });
  // A key released while the tab is hidden never sends keyup: let go of everything on blur.
  window.addEventListener('blur', () => {
    held.clear();
  });
  target.addEventListener('pointerdown', () => {
    presses |= ACT_START;
  });

  // The held state of one player, as the world reads it each tick.
  function readPlayer(keys) {
    const down = (action) => held.has(keys[action]);
    return {
      move: (down('right') ? 1 : 0) - (down('left') ? 1 : 0),
      jump: down('jump'),
      block: down('block'),
      punch: down('punch'),
      kick: down('kick'),
      special: down('special'),
    };
  }

  return {
    p1() { return readPlayer(KEYS_P1); },
    p2() { return readPlayer(KEYS_P2); },
    /** The one-shot presses since the last call, as ACT_* flags. */
    takePresses() {
      const taken = presses;
      presses = 0;
      return taken;
    },
  };
}
