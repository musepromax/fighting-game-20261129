// Keyboard input for two players on one keyboard, plus the one-shot actions
// (start, pause, rematch) that the loop takes once, so a press between two
// frames is never lost and never counted twice.
//
// Player 1 (left): A/D move, W jump, S block, F punch, G kick, H special.
// Player 2 (right): arrows move/jump/block, , punch, . kick, / special.
// Shared: Enter/Space/click confirm, P/Esc pause, M mute, R restart after a match.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_RESTART = 4;
export const ACTION_MUTE = 8;

const P1 = {
  left: 'KeyA', right: 'KeyD', jump: 'KeyW', block: 'KeyS',
  punch: 'KeyF', kick: 'KeyG', special: 'KeyH',
};
const P2 = {
  left: 'ArrowLeft', right: 'ArrowRight', jump: 'ArrowUp', block: 'ArrowDown',
  punch: 'Comma', kick: 'Period', special: 'Slash',
};
const CONFIRM = new Set(['Enter', 'Space']);
const PAUSE = new Set(['KeyP', 'Escape']);
const RESTART = new Set(['KeyR']);
const MUTE = new Set(['KeyM']);

const GAME_KEYS = new Set([
  ...Object.values(P1), ...Object.values(P2),
  ...CONFIRM, ...PAUSE, ...RESTART, ...MUTE,
]);

export function createInput(target) {
  const held = new Set();
  let actions = 0;

  window.addEventListener('keydown', (event) => {
    if (!GAME_KEYS.has(event.code)) return;
    event.preventDefault();
    held.add(event.code);
    if (event.repeat) return;
    if (CONFIRM.has(event.code)) actions |= ACTION_CONFIRM;
    else if (PAUSE.has(event.code)) actions |= ACTION_PAUSE;
    else if (RESTART.has(event.code)) actions |= ACTION_RESTART;
    else if (MUTE.has(event.code)) actions |= ACTION_MUTE;
  });
  window.addEventListener('keyup', (event) => {
    held.delete(event.code);
  });
  // A key released while the tab is hidden never sends keyup: let go of everything on blur.
  window.addEventListener('blur', () => {
    held.clear();
  });
  target.addEventListener('pointerdown', () => {
    actions |= ACTION_CONFIRM;
  });

  // The held state of one player, as the world reads it each step.
  function playerState(keys) {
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
    p1() { return playerState(P1); },
    p2() { return playerState(P2); },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
