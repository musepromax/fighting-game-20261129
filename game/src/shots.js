// The screenshot scenes behind ?shot=start|play|special|end. Each one plays the
// real rules forward from a fresh world for a fixed number of ticks, steered by a
// scripted autopilot (buttons tapped, the way a player taps them), so the frame is
// what a real game looks like and the same seed always gives the same frame. The
// end scene's second fighter stands still, so the first knocks them out.

import { TICK } from './config.js';
import { HIT, MATCH_DONE, ROUND_DONE } from './world.js';
import { VIEW_OVER, VIEW_FIGHT, VIEW_TITLE } from './render.js';

const IDLE = { move: 0, jump: false, block: false, punch: false, kick: false, special: false };

// Tap a button for the first 2 ticks of every `period` ticks.
function tap(tick, period, offset) {
  return ((tick + offset) % period) < 2;
}

// Ember, the aggressor: walks in, then trades jabs and boots, and throws a
// special whenever the meter is full.
function driveEmber(tick, state) {
  const me = state.pair[0];
  const foe = state.pair[1];
  const dist = Math.abs(foe.x - me.x);
  const toward = foe.x > me.x ? 1 : -1;
  if (dist > 150) return { move: toward, jump: false, block: false, punch: false, kick: false, special: false };
  if (me.energy >= 50 && tap(tick, 120, 0)) return { move: 0, jump: false, block: false, punch: false, kick: false, special: true };
  if (tap(tick, 48, 0)) return { move: 0, jump: false, block: false, punch: true, kick: false, special: false };
  if (tap(tick, 48, 24)) return { move: 0, jump: false, block: false, punch: false, kick: true, special: false };
  if (tap(tick, 360, 300)) return { move: 0, jump: true, block: false, punch: false, kick: false, special: false };
  if ((tick % 240) > 200) return { move: -toward, jump: false, block: true, punch: false, kick: false, special: false };
  return { move: 0, jump: false, block: false, punch: false, kick: false, special: false };
}

// Tide, answering: blocks, trades back, jumps clear, and throws a special too.
function driveTide(tick, state) {
  const me = state.pair[1];
  const foe = state.pair[0];
  const dist = Math.abs(foe.x - me.x);
  const toward = foe.x > me.x ? 1 : -1;
  if (dist > 170) return { move: toward, jump: false, block: false, punch: false, kick: false, special: false };
  if (me.energy >= 50 && tap(tick, 150, 0)) return { move: 0, jump: false, block: false, punch: false, kick: false, special: true };
  if (tap(tick, 72, 36)) return { move: 0, jump: false, block: false, punch: true, kick: false, special: false };
  if (tap(tick, 72, 60)) return { move: 0, jump: false, block: false, punch: false, kick: true, special: false };
  if ((tick % 240) > 120 && (tick % 240) < 150) return { move: 0, jump: false, block: true, punch: false, kick: false, special: false };
  if (tap(tick, 300, 200)) return { move: 0, jump: true, block: false, punch: false, kick: false, special: false };
  return { move: 0, jump: false, block: false, punch: false, kick: false, special: false };
}

/**
 * Set `world` to the named scene and return the view to paint over it.
 * start: the title view over a fresh arena. play: mid-fight, both fighters trading
 * blows. special: a Foxfire mid-flight. end: the match over, Ember the winner.
 */
export function poseShot(name, world) {
  if (name !== 'play' && name !== 'special' && name !== 'end') {
    world.resetMatch();
    // Fighters stand wide apart, clear of the title text in the middle.
    world.state.pair[0].x = 280;
    world.state.pair[1].x = 1000;
    // A few ticks of the intro so the arena is alive behind the title.
    for (let i = 0; i < 30; i += 1) world.step(TICK, IDLE, IDLE, true);
    return { view: VIEW_TITLE };
  }
  if (name === 'special') {
    world.resetMatch();
    // Stage it: Tide far across the arena and standing still, Ember with a full
    // meter. Ember walks to mid-arena and throws the Foxfire, and the frame is
    // taken while it flies across the middle — the projectile, the fighters and
    // the arena are all simulated forward from here by the real rules.
    world.state.pair[1].x = 1020;
    world.state.pair[0].energy = 100;
    let thrown = false;
    for (let i = 0; i < 60 * 20; i += 1) {
      const me = world.state.pair[0];
      let input;
      if (me.x < 550) input = { move: 1, jump: false, block: false, punch: false, kick: false, special: false };
      else if (!thrown && me.energy >= 50) {
        input = { move: 0, jump: false, block: false, punch: false, kick: false, special: true };
        thrown = true;
      } else input = IDLE;
      const ev = world.step(TICK, input, IDLE, true);
      const p = world.state.shots[0];
      if (p && p.x > 750 && p.x < 850) break;
      if (ev & (ROUND_DONE | MATCH_DONE)) break;
    }
    return { view: VIEW_FIGHT };
  }
  if (name === 'end') {
    world.resetMatch();
    // Tide stands still; Ember walks in and finishes the match.
    for (let i = 0; i < 60 * 120; i += 1) {
      const ev = world.step(TICK, driveEmber(i, world.state), IDLE, true);
      if (world.state.stage === 'matchEnd' || (ev & MATCH_DONE)) break;
      if (world.state.stage === 'roundEnd') {
        // Let the round placard finish, then keep going.
        for (let j = 0; j < 60 * 3 && world.state.stage === 'roundEnd'; j += 1) {
          world.step(TICK, IDLE, IDLE, true);
        }
      }
    }
    return { view: VIEW_OVER };
  }
  // play: about 14 seconds of a real exchange.
  world.resetMatch();
  for (let i = 0; i < 60 * 14; i += 1) {
    const ev = world.step(TICK, driveEmber(i, world.state), driveTide(i, world.state), true);
    if (ev & (ROUND_DONE | MATCH_DONE)) break;
  }
  return { view: VIEW_FIGHT };
}
