// Boot and the one loop: input is read every frame, the world advances in fixed
// 1/60 s ticks (several in a slow frame, none in a fast one), and the painter
// draws what is there. The game moves between four views: title, fight, paused
// and match over.
//
// ?seed=N fixes the random pattern. ?shot=start|play|special|end (with &seed=N)
// stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
//
// Shape of the code: world events and key presses are both handled by small
// lookup tables — an event bit maps to a handler, a view maps to what a press
// does there — instead of long if-chains.
import { SAVE_KEY, TICK } from './config.js';
import { newWorld, BLOCKED, HIT, MATCH_DONE, ROUND_DONE, SPECIAL_CAST, TIME_UP } from './world.js';
import { ACT_START, ACT_MUTE, ACT_PAUSE, ACT_AGAIN, newInput } from './input.js';
import { newRenderer, VIEW_OVER, VIEW_PAUSED, VIEW_FIGHT, VIEW_TITLE } from './render.js';
import { newSound } from './sound.js';
import { poseShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = newWorld();
const renderer = newRenderer(canvas);
const sound = newSound();

function loadRecord() {
  try {
    const raw = window.localStorage.getItem(SAVE_KEY);
    if (!raw) return { wins1: 0, wins2: 0 };
    const parsed = JSON.parse(raw);
    return { wins1: parsed.wins1 | 0, wins2: parsed.wins2 | 0 };
  } catch {
    return { wins1: 0, wins2: 0 };
  }
}

function keepRecord(record) {
  try {
    window.localStorage.setItem(SAVE_KEY, JSON.stringify(record));
  } catch {
    // Storage can be off (private windows): the record then lasts this visit only.
  }
}

function showShot(name) {
  const scene = poseShot(name, world);
  let painted = 0;
  function paint() {
    renderer.paint(world.state, scene.view, loadRecord());
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function playGame() {
  const input = newInput(canvas);
  const game = {
    view: VIEW_TITLE,
    record: loadRecord(),
    leftover: 0,
    last: performance.now(),
  };

  // Screen readers (and anyone watching the page's text) hear the view changes.
  function say(message) {
    status.textContent = message;
  }

  function beginMatch() {
    world.resetMatch();
    game.leftover = 0;
    game.view = VIEW_FIGHT;
    say('Round 1. Ember versus Tide. Fight!');
  }

  // One handler per event bit; the loop runs each bit that is set.
  const onEvent = {
    [HIT](g) {
      const [a, b] = world.state.pair;
      const hitFoe = a.mode === 'hit' ? a : b;
      renderer.burst(hitFoe.x, hitFoe.y - 90, '#ffd23e', 10);
      renderer.shake(3);
      sound.punch();
    },
    [BLOCKED]() {
      sound.block();
    },
    [SPECIAL_CAST]() {
      sound.special();
    },
    [ROUND_DONE]() {
      if (world.state.roundWinner >= 0) sound.ko();
      renderer.shake(6);
    },
    [MATCH_DONE](g) {
      const w = world.state.matchWinner;
      if (w === 0) g.record.wins1 += 1;
      else if (w === 1) g.record.wins2 += 1;
      keepRecord(g.record);
      g.view = VIEW_OVER;
      say(w >= 0 ? `${world.state.pair[w].cast.name} wins the match.` : 'Draw.');
    },
    [TIME_UP]() {
      say('Time up.');
    },
  };

  function tick() {
    const before = world.state.stage;
    const events = world.step(TICK, input.p1(), input.p2());
    for (const bit of [HIT, BLOCKED, SPECIAL_CAST, ROUND_DONE, MATCH_DONE, TIME_UP]) {
      if (events & bit) onEvent[bit](game);
    }
    // A new round's intro begins: ring the round-start jingle.
    if (world.state.stage === 'intro' && before !== 'intro') sound.round();
    if (world.state.stage === 'matchEnd' && game.view === VIEW_FIGHT) {
      game.view = VIEW_OVER;
    }
  }

  // What one press does depends on the view the game is in.
  const onPress = {
    [VIEW_TITLE](presses) {
      if (presses & ACT_START) beginMatch();
    },
    [VIEW_FIGHT](presses) {
      if (presses & ACT_PAUSE) {
        game.view = VIEW_PAUSED;
        say('Paused.');
      }
    },
    [VIEW_PAUSED](presses) {
      if (presses & (ACT_PAUSE | ACT_START)) {
        game.view = VIEW_FIGHT;
        say('Playing.');
      }
    },
    [VIEW_OVER](presses) {
      if (presses & (ACT_START | ACT_AGAIN)) beginMatch();
    },
  };

  function loop(now) {
    requestAnimationFrame(loop);
    game.leftover += Math.min((now - game.last) / 1000, MAX_FRAME);
    game.last = now;
    const presses = input.takePresses();
    if (presses & ACT_MUTE) {
      const muted = sound.toggleMute();
      say(muted ? 'Muted.' : 'Sound on.');
    }
    onPress[game.view](presses);
    if (game.view === VIEW_FIGHT) {
      while (game.leftover >= TICK && game.view === VIEW_FIGHT) {
        tick();
        game.leftover -= TICK;
      }
    } else {
      game.leftover = 0;
    }
    renderer.paint(world.state, game.view, game.record);
  }

  // Leaving the tab pauses a running game rather than letting the clock run unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && game.view === VIEW_FIGHT) {
      game.view = VIEW_PAUSED;
      say('Paused.');
    }
  });

  say('Ember Clash. Press Enter or click to start.');
  requestAnimationFrame(loop);
}

if (shot) showShot(shot);
else playGame();
