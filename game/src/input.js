// Keyboard input for two players on one keyboard, plus the one-shot presses
// (start, pause, rematch) that the loop takes once, so a press between two
// frames is never lost and never counted twice.
//
// Player 1 (left): A/D move, W jump, S block, F punch, G kick, H special.
// Player 2 (right): arrows move/jump/block, , punch, . kick, / special.
// Shared: Enter/Space/click confirm, P/Esc pause, M mute, R restart after a match.

export const ACT_START = 1;
export const ACT_PAUSE = 2;
export const ACT_AGAIN = 4;
export const ACT_MUTE = 8;

const KEYS_P1 = {
  left: 'KeyA', right: 'KeyD', jump: 'KeyW', block: 'KeyS',
  punch: 'KeyF', kick: 'KeyG', special: 'KeyH',
};
const KEYS_P2 = {
  left: 'ArrowLeft', right: 'ArrowRight', jump: 'ArrowUp', block: 'ArrowDown',
  punch: 'Comma', kick: 'Period', special: 'Slash',
};
const CONFIRM_KEYS = new Set(['Enter', 'Space']);
const PAUSE_KEYS = new Set(['KeyP', 'Escape']);
const AGAIN_KEYS = new Set(['KeyR']);
const MUTE_KEYS = new Set(['KeyM']);

const GAME_KEYS = new Set([
  ...Object.values(KEYS_P1), ...Object.values(KEYS_P2),
  ...CONFIRM_KEYS, ...PAUSE_KEYS, ...AGAIN_KEYS, ...MUTE_KEYS,
]);

export function newInput(target) {
  const held = new Set();
  let presses = 0;

  window.addEventListener('keydown', (event) => {
    if (!GAME_KEYS.has(event.code)) return;
    event.preventDefault();
    held.add(event.code);
    if (event.repeat) return;
    if (CONFIRM_KEYS.has(event.code)) presses |= ACT_START;
    else if (PAUSE_KEYS.has(event.code)) presses |= ACT_PAUSE;
    else if (AGAIN_KEYS.has(event.code)) presses |= ACT_AGAIN;
    else if (MUTE_KEYS.has(event.code)) presses |= ACT_MUTE;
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
    return {
      move: (held.has(keys.right) ? 1 : 0) - (held.has(keys.left) ? 1 : 0),
      jump: held.has(keys.jump),
      block: held.has(keys.block),
      punch: held.has(keys.punch),
      kick: held.has(keys.kick),
      special: held.has(keys.special),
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
