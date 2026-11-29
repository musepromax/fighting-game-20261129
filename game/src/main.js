// Boot and the one loop: input is read every frame, the world advances in fixed
// 1/60 s steps (several in a slow frame, none in a fast one), and the renderer
// paints what is there. The game moves between four screens: title, play, paused
// and match over.
//
// ?seed=N fixes the random pattern. ?shot=start|play|special|end (with &seed=N)
// stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { RECORD_KEY, STEP } from './config.js';
import { createWorld, EVENT_BLOCK, EVENT_HIT, EVENT_MATCH, EVENT_ROUND, EVENT_SPECIAL, EVENT_TIMEOUT } from './world.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, ACTION_RESTART, createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { createSound } from './sound.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld();
const renderer = createRenderer(canvas);
const sound = createSound();

function readRecord() {
  try {
    const raw = window.localStorage.getItem(RECORD_KEY);
    if (!raw) return { wins1: 0, wins2: 0 };
    const parsed = JSON.parse(raw);
    return { wins1: parsed.wins1 | 0, wins2: parsed.wins2 | 0 };
  } catch {
    return { wins1: 0, wins2: 0 };
  }
}

function saveRecord(record) {
  try {
    window.localStorage.setItem(RECORD_KEY, JSON.stringify(record));
  } catch {
    // Storage can be off (private windows): the record then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, readRecord());
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let record = readRecord();
  let accumulator = 0;
  let last = performance.now();

  // Screen readers (and anyone watching the page's text) hear the screen changes.
  function announce(message) {
    status.textContent = message;
  }

  function startMatch() {
    world.resetMatch();
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce('Round 1. Ember versus Tide. Fight!');
  }

  function handleEvents(events) {
    const [a, b] = world.state.fighters;
    if (events & EVENT_HIT) {
      const hitFoe = a.state === 'hit' ? a : b;
      renderer.burst(hitFoe.x, hitFoe.y - 90, '#ffd23e', 10);
      renderer.shake(3);
      sound.punch();
    }
    if (events & EVENT_BLOCK) {
      sound.block();
    }
    if (events & EVENT_SPECIAL) {
      sound.special();
    }
    if (events & EVENT_ROUND) {
      if (world.state.winner >= 0) sound.ko();
      renderer.shake(6);
    }
    if (events & EVENT_MATCH) {
      const w = world.state.matchWinner;
      if (w === 0) record.wins1 += 1;
      else if (w === 1) record.wins2 += 1;
      saveRecord(record);
      screen = SCREEN_OVER;
      announce(w >= 0 ? `${world.state.fighters[w].def.name} wins the match.` : 'Draw.');
    }
    if (events & EVENT_TIMEOUT) {
      announce('Time up.');
    }
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      const muted = sound.toggleMute();
      announce(muted ? 'Muted.' : 'Sound on.');
    }
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) startMatch();
    else if (actions & ACTION_RESTART && screen === SCREEN_OVER) startMatch();
    else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
  }

  function step() {
    const events = world.step(STEP, input.p1(), input.p2());
    handleEvents(events);
    if (world.state.phase === 'matchEnd' && screen === SCREEN_PLAY) {
      screen = SCREEN_OVER;
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_PLAY) {
      while (accumulator >= STEP && screen === SCREEN_PLAY) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, record);
  }

  // Leaving the tab pauses a running game rather than letting the timer run unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Ember Clash. Press Enter or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
