// Boot and the one loop: input is read every frame, the world advances in fixed
// 1/60 s ticks (several in a slow frame, none in a fast one), and the painter
// draws what is there. The game moves between four views: title, fight, paused
// and match over.
//
// ?seed=N fixes the random pattern. ?shot=start|play|special|end (with &seed=N)
// stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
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
  let view = VIEW_TITLE;
  let record = loadRecord();
  let leftover = 0;
  let last = performance.now();

  // Screen readers (and anyone watching the page's text) hear the view changes.
  function say(message) {
    status.textContent = message;
  }

  function beginMatch() {
    world.resetMatch();
    leftover = 0;
    view = VIEW_FIGHT;
    say('Round 1. Ember versus Tide. Fight!');
  }

  function onEvents(events) {
    const [a, b] = world.state.pair;
    if (events & HIT) {
      const hitFoe = a.mode === 'hit' ? a : b;
      renderer.burst(hitFoe.x, hitFoe.y - 90, '#ffd23e', 10);
      renderer.shake(3);
      sound.punch();
    }
    if (events & BLOCKED) {
      sound.block();
    }
    if (events & SPECIAL_CAST) {
      sound.special();
    }
    if (events & ROUND_DONE) {
      if (world.state.roundWinner >= 0) sound.ko();
      renderer.shake(6);
    }
    if (events & MATCH_DONE) {
      const w = world.state.matchWinner;
      if (w === 0) record.wins1 += 1;
      else if (w === 1) record.wins2 += 1;
      keepRecord(record);
      view = VIEW_OVER;
      say(w >= 0 ? `${world.state.pair[w].cast.name} wins the match.` : 'Draw.');
    }
    if (events & TIME_UP) {
      say('Time up.');
    }
  }

  function onPresses() {
    const presses = input.takePresses();
    if (presses & ACT_MUTE) {
      const muted = sound.toggleMute();
      say(muted ? 'Muted.' : 'Sound on.');
    }
    if (presses & ACT_START && (view === VIEW_TITLE || view === VIEW_OVER)) beginMatch();
    else if (presses & ACT_AGAIN && view === VIEW_OVER) beginMatch();
    else if (presses & ACT_PAUSE && view === VIEW_FIGHT) {
      view = VIEW_PAUSED;
      say('Paused.');
    } else if (presses & (ACT_PAUSE | ACT_START) && view === VIEW_PAUSED) {
      view = VIEW_FIGHT;
      say('Playing.');
    }
  }

  function tick() {
    const before = world.state.stage;
    const events = world.step(TICK, input.p1(), input.p2());
    onEvents(events);
    // A new round's intro begins: ring the round-start jingle.
    if (world.state.stage === 'intro' && before !== 'intro') sound.round();
    if (world.state.stage === 'matchEnd' && view === VIEW_FIGHT) {
      view = VIEW_OVER;
    }
  }

  function loop(now) {
    requestAnimationFrame(loop);
    leftover += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    onPresses();
    if (view === VIEW_FIGHT) {
      while (leftover >= TICK && view === VIEW_FIGHT) {
        tick();
        leftover -= TICK;
      }
    } else {
      leftover = 0;
    }
    renderer.paint(world.state, view, record);
  }

  // Leaving the tab pauses a running game rather than letting the clock run unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && view === VIEW_FIGHT) {
      view = VIEW_PAUSED;
      say('Paused.');
    }
  });

  say('Ember Clash. Press Enter or click to start.');
  requestAnimationFrame(loop);
}

if (shot) showShot(shot);
else playGame();
