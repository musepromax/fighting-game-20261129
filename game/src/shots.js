// The screenshot scenes behind ?shot=start|play|special|end. Each one plays the
// real rules forward from a fresh world for a fixed number of steps, steered by a
// scripted autopilot (buttons pulsed, the way a player taps them), so the frame is
// what a real game looks like and the same seed always gives the same frame. The
// end scene's second fighter stands still, so the first knocks them out.

import { STEP } from './config.js';
import { EVENT_HIT, EVENT_MATCH, EVENT_ROUND } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const IDLE = { move: 0, jump: false, block: false, punch: false, kick: false, special: false };

// Pulse a button for the first 2 steps of every `period` steps.
function pulse(step, period, offset) {
  return ((step + offset) % period) < 2;
}

// Ember, the aggressor: walks in, then trades punches and kicks, and throws a
// special whenever the meter is full.
function scriptedP1(step, state) {
  const me = state.fighters[0];
  const foe = state.fighters[1];
  const dist = Math.abs(foe.x - me.x);
  const toward = foe.x > me.x ? 1 : -1;
  if (dist > 150) return { move: toward, jump: false, block: false, punch: false, kick: false, special: false };
  if (me.meter >= 50 && pulse(step, 120, 0)) return { move: 0, jump: false, block: false, punch: false, kick: false, special: true };
  if (pulse(step, 48, 0)) return { move: 0, jump: false, block: false, punch: true, kick: false, special: false };
  if (pulse(step, 48, 24)) return { move: 0, jump: false, block: false, punch: false, kick: true, special: false };
  if (pulse(step, 360, 300)) return { move: 0, jump: true, block: false, punch: false, kick: false, special: false };
  if ((step % 240) > 200) return { move: -toward, jump: false, block: true, punch: false, kick: false, special: false };
  return { move: 0, jump: false, block: false, punch: false, kick: false, special: false };
}

// Tide, answering: blocks, trades back, jumps clear, and throws a special too.
function scriptedP2(step, state) {
  const me = state.fighters[1];
  const foe = state.fighters[0];
  const dist = Math.abs(foe.x - me.x);
  const toward = foe.x > me.x ? 1 : -1;
  if (dist > 170) return { move: toward, jump: false, block: false, punch: false, kick: false, special: false };
  if (me.meter >= 50 && pulse(step, 150, 0)) return { move: 0, jump: false, block: false, punch: false, kick: false, special: true };
  if (pulse(step, 72, 36)) return { move: 0, jump: false, block: false, punch: true, kick: false, special: false };
  if (pulse(step, 72, 60)) return { move: 0, jump: false, block: false, punch: false, kick: true, special: false };
  if ((step % 240) > 120 && (step % 240) < 150) return { move: 0, jump: false, block: true, punch: false, kick: false, special: false };
  if (pulse(step, 300, 200)) return { move: 0, jump: true, block: false, punch: false, kick: false, special: false };
  return { move: 0, jump: false, block: false, punch: false, kick: false, special: false };
}

/**
 * Set `world` to the named scene and return the screen to draw over it.
 * start: the title screen over a fresh arena. play: mid-fight, both fighters trading
 * blows. special: a Foxfire mid-flight. end: the match over, Ember the winner.
 */
export function stageShot(name, world) {
  if (name !== 'play' && name !== 'special' && name !== 'end') {
    world.resetMatch();
    // Fighters stand wide apart, clear of the title text in the middle.
    world.state.fighters[0].x = 280;
    world.state.fighters[1].x = 1000;
    // A few steps of the intro so the arena is alive behind the title.
    for (let i = 0; i < 30; i += 1) world.step(STEP, IDLE, IDLE, true);
    return { screen: SCREEN_TITLE };
  }
  if (name === 'special') {
    world.resetMatch();
    // Stage it: Tide far across the arena and standing still, Ember with a full
    // meter. Ember walks to mid-arena and throws the Foxfire, and the frame is
    // taken while it flies across the middle — the projectile, the fighters and
    // the arena are all simulated forward from here by the real rules.
    world.state.fighters[1].x = 1020;
    world.state.fighters[0].meter = 100;
    let thrown = false;
    for (let i = 0; i < 60 * 20; i += 1) {
      const me = world.state.fighters[0];
      let input;
      if (me.x < 550) input = { move: 1, jump: false, block: false, punch: false, kick: false, special: false };
      else if (!thrown && me.meter >= 50) {
        input = { move: 0, jump: false, block: false, punch: false, kick: false, special: true };
        thrown = true;
      } else input = IDLE;
      const ev = world.step(STEP, input, IDLE, true);
      const p = world.state.projectiles[0];
      if (p && p.x > 750 && p.x < 850) break;
      if (ev & (EVENT_ROUND | EVENT_MATCH)) break;
    }
    return { screen: SCREEN_PLAY };
  }
  if (name === 'end') {
    world.resetMatch();
    // Tide stands still; Ember walks in and finishes the match.
    for (let i = 0; i < 60 * 120; i += 1) {
      const ev = world.step(STEP, scriptedP1(i, world.state), IDLE, true);
      if (world.state.phase === 'matchEnd' || (ev & EVENT_MATCH)) break;
      if (world.state.phase === 'roundEnd') {
        // Let the round banner finish, then keep going.
        for (let j = 0; j < 60 * 3 && world.state.phase === 'roundEnd'; j += 1) {
          world.step(STEP, IDLE, IDLE, true);
        }
      }
    }
    return { screen: SCREEN_OVER };
  }
  // play: about 14 seconds of a real exchange.
  world.resetMatch();
  for (let i = 0; i < 60 * 14; i += 1) {
    const ev = world.step(STEP, scriptedP1(i, world.state), scriptedP2(i, world.state), true);
    if (ev & (EVENT_ROUND | EVENT_MATCH)) break;
  }
  return { screen: SCREEN_PLAY };
}
