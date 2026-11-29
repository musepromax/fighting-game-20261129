// The fight: two fighters, physics, attacks, hitboxes, projectiles, the round
// timer and best-of-three rounds. Pure simulation — the same inputs always give
// the same fight, which is what makes the screenshot scenes repeatable.
// No randomness anywhere in here.

import { FIELD, FIGHTER, FIGHTERS, ROUNDS_TO_WIN, ROUND_SECONDS, STEP } from './config.js';

export const EVENT_HIT = 1;
export const EVENT_BLOCK = 2;
export const EVENT_SPECIAL = 4;
export const EVENT_ROUND = 8;
export const EVENT_MATCH = 16;
export const EVENT_TIMEOUT = 32;

const ARENA_LEFT = 50;
const ARENA_RIGHT = FIELD.width - 50;
const INTRO_SECONDS = 1.6;
const ROUND_END_SECONDS = 2.0;
const KO_DELAY_SECONDS = 0.9;

function newFighter(def, x, facing) {
  return {
    def,
    x,
    y: FIELD.groundY,
    vx: 0,
    vy: 0,
    facing,
    onGround: true,
    health: FIGHTER.maxHealth,
    meter: 0,
    roundsWon: 0,
    state: 'idle',
    stateTime: 0,
    attack: null,
    hitDone: false,
    hitStunFrames: 10,
    flash: 0,
    ko: false,
    // Edge-trigger memory for this fighter's buttons.
    prev: { jump: false, punch: false, kick: false, special: false },
  };
}

function bodyBox(f) {
  const h = f.state === 'block' ? FIGHTER.crouchHeight : FIGHTER.height;
  return { x: f.x - FIGHTER.width / 2, y: f.y - h, w: FIGHTER.width, h };
}

function overlap(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

export function createWorld() {
  const state = {
    fighters: [newFighter(FIGHTERS[0], 420, 1), newFighter(FIGHTERS[1], 860, -1)],
    projectiles: [],
    phase: 'intro', // intro -> fight -> roundEnd -> (intro | matchEnd)
    phaseTime: 0,
    timer: ROUND_SECONDS,
    round: 1,
    winner: -1, // fighter index of the round winner, -1 for a draw
    matchWinner: -1,
    time: 0,
    koAt: 0,
  };

  function resetRound() {
    const [a, b] = state.fighters;
    a.x = 420;
    b.x = 860;
    for (const f of state.fighters) {
      f.y = FIELD.groundY;
      f.vx = 0;
      f.vy = 0;
      f.health = FIGHTER.maxHealth;
      f.meter = 0;
      f.state = 'idle';
      f.stateTime = 0;
      f.attack = null;
      f.hitDone = false;
      f.hitStunFrames = 10;
      f.flash = 0;
      f.ko = false;
      f.onGround = true;
      f.prev = { jump: false, punch: false, kick: false, special: false };
    }
    a.facing = 1;
    b.facing = -1;
    state.projectiles = [];
    state.phase = 'intro';
    state.phaseTime = 0;
    state.timer = ROUND_SECONDS;
    state.winner = -1;
    state.koAt = 0;
  }

  function resetMatch() {
    for (const f of state.fighters) f.roundsWon = 0;
    state.round = 1;
    state.matchWinner = -1;
    resetRound();
  }

  function beginAttack(f, kind) {
    const spec = FIGHTER[kind];
    f.state = kind;
    f.stateTime = 0;
    f.attack = { kind, spec };
    f.hitDone = false;
  }

  function beginSpecial(f) {
    f.meter -= FIGHTER.specialCost;
    f.state = 'special';
    f.stateTime = 0;
    f.attack = { kind: 'special', spec: FIGHTER.special };
    f.hitDone = false;
  }

  function attackBox(f) {
    const spec = f.attack.spec;
    const front = f.x + (f.facing * FIGHTER.width) / 2;
    const reach = spec.range;
    const top = f.y - (f.attack.kind === 'punch' ? 118 : 132);
    return {
      x: f.facing === 1 ? front : front - reach,
      y: top,
      w: reach,
      h: f.attack.kind === 'punch' ? 46 : 60,
    };
  }

  function landHit(attacker, defender, damage, hitstun, knock, meterGain) {
    const blocking = defender.state === 'block' && defender.facing === -attacker.facing;
    if (blocking) {
      defender.health = Math.max(0, defender.health - FIGHTER.blockChip);
      defender.vx = attacker.facing * 60;
      defender.state = 'block';
      defender.stateTime = 0;
      attacker.meter = Math.min(FIGHTER.maxMeter, attacker.meter + 4);
      return EVENT_BLOCK;
    }
    defender.health = Math.max(0, defender.health - damage);
    defender.vx = attacker.facing * knock;
    defender.state = 'hit';
    defender.stateTime = 0;
    defender.attack = null;
    defender.hitStunFrames = hitstun;
    defender.flash = FIGHTER.hitFlash;
    attacker.meter = Math.min(FIGHTER.maxMeter, attacker.meter + meterGain);
    defender.meter = Math.min(FIGHTER.maxMeter, defender.meter + 4);
    if (defender.health <= 0) {
      defender.ko = true;
      defender.state = 'ko';
      defender.stateTime = 0;
    }
    return EVENT_HIT;
  }

  // Advance one fighter one step; returns the events this fighter caused.
  function stepFighter(f, foe, input) {
    let events = 0;
    const prev = f.prev;
    const pressed = {
      jump: input.jump && !prev.jump,
      punch: input.punch && !prev.punch,
      kick: input.kick && !prev.kick,
      special: input.special && !prev.special,
    };
    f.prev = { jump: input.jump, punch: input.punch, kick: input.kick, special: input.special };
    f.stateTime += 1;
    if (f.flash > 0) f.flash -= STEP;

    // Face the foe whenever free to act.
    if (f.state === 'idle' || f.state === 'walk') {
      f.facing = foe.x >= f.x ? 1 : -1;
    }

    switch (f.state) {
      case 'idle':
      case 'walk': {
        f.vx = input.move * FIGHTER.walkSpeed;
        f.state = input.move !== 0 ? 'walk' : 'idle';
        if (pressed.jump && f.onGround) {
          f.vy = -FIGHTER.jumpSpeed;
          f.onGround = false;
          f.state = 'jump';
        } else if (input.block) {
          f.state = 'block';
          f.vx = 0;
        } else if (pressed.punch) beginAttack(f, 'punch');
        else if (pressed.kick) beginAttack(f, 'kick');
        else if (pressed.special && f.meter >= FIGHTER.specialCost) beginSpecial(f);
        break;
      }
      case 'block': {
        f.vx = 0;
        if (!input.block) f.state = 'idle';
        else if (pressed.jump && f.onGround) {
          f.vy = -FIGHTER.jumpSpeed;
          f.onGround = false;
          f.state = 'jump';
        }
        break;
      }
      case 'jump': {
        f.vx = input.move * FIGHTER.walkSpeed * 0.85;
        if (f.onGround) f.state = 'idle';
        break;
      }
      case 'punch':
      case 'kick': {
        f.vx = 0;
        const spec = f.attack.spec;
        const total = spec.startup + spec.active + spec.recover;
        if (!f.hitDone && f.stateTime >= spec.startup && f.stateTime < spec.startup + spec.active) {
          if (overlap(attackBox(f), bodyBox(foe)) && !foe.ko) {
            f.hitDone = true;
            events |= landHit(f, foe, spec.damage, spec.hitstun, spec.knock, spec.meter);
          }
        }
        if (f.stateTime >= total) f.state = 'idle';
        break;
      }
      case 'special': {
        f.vx = 0;
        const spec = f.attack.spec;
        if (!f.hitDone && f.stateTime === spec.startup) {
          f.hitDone = true;
          state.projectiles.push({
            x: f.x + (f.facing * (FIGHTER.width / 2 + 18)),
            y: f.y - 96,
            vx: f.facing * FIGHTER.projectileSpeed,
            owner: state.fighters.indexOf(f),
            color: f.def.specialColor,
            name: f.def.specialName,
          });
          events |= EVENT_SPECIAL;
        }
        if (f.stateTime >= spec.startup + spec.recover) f.state = 'idle';
        break;
      }
      case 'hit': {
        if (f.stateTime >= f.hitStunFrames) {
          f.state = 'idle';
          f.stateTime = 0;
        }
        break;
      }
      case 'ko': {
        f.vx = 0;
        break;
      }
      default:
        break;
    }

    // Gravity and the floor.
    if (!f.onGround) {
      f.vy += FIGHTER.gravity * STEP;
      f.y += f.vy * STEP;
      if (f.y >= FIELD.groundY) {
        f.y = FIELD.groundY;
        f.vy = 0;
        f.onGround = true;
        if (f.state === 'jump') f.state = 'idle';
      }
    }
    f.x += f.vx * STEP;
    // Friction on the ground for knockback.
    if (f.onGround && (f.state === 'hit' || f.state === 'block' || f.state === 'ko')) f.vx *= 0.86;
    f.x = Math.max(ARENA_LEFT, Math.min(ARENA_RIGHT, f.x));
    return events;
  }

  function stepProjectiles() {
    let events = 0;
    for (const p of state.projectiles) p.x += p.vx * STEP;
    // Opposing projectiles cancel each other out.
    for (let i = 0; i < state.projectiles.length; i += 1) {
      for (let j = i + 1; j < state.projectiles.length; j += 1) {
        const a = state.projectiles[i];
        const b = state.projectiles[j];
        if (a.owner !== b.owner && Math.abs(a.x - b.x) < 36 && Math.abs(a.y - b.y) < 40) {
          a.dead = true;
          b.dead = true;
        }
      }
    }
    for (const p of state.projectiles) {
      if (p.dead) continue;
      const foe = state.fighters[1 - p.owner];
      const owner = state.fighters[p.owner];
      if (!foe.ko && Math.abs(p.x - foe.x) < FIGHTER.width / 2 + 16 && p.y > foe.y - FIGHTER.height && p.y < foe.y) {
        p.dead = true;
        events |= landHit(owner, foe, FIGHTER.special.damage, FIGHTER.special.hitstun, FIGHTER.special.knock, 0);
      } else if (p.x < ARENA_LEFT - 40 || p.x > ARENA_RIGHT + 40) {
        p.dead = true;
      }
    }
    state.projectiles = state.projectiles.filter((p) => !p.dead);
    return events;
  }

  function keepApart() {
    const [a, b] = state.fighters;
    if (a.ko || b.ko) return;
    const minGap = FIGHTER.width * 0.9;
    const gap = b.x - a.x;
    if (Math.abs(gap) < minGap) {
      const push = (minGap - Math.abs(gap)) / 2;
      const dir = gap >= 0 ? 1 : -1;
      a.x = Math.max(ARENA_LEFT, a.x - push * dir);
      b.x = Math.min(ARENA_RIGHT, b.x + push * dir);
    }
  }

  function endRound(winner) {
    state.winner = winner;
    state.phase = 'roundEnd';
    state.phaseTime = 0;
    if (winner >= 0) state.fighters[winner].roundsWon += 1;
    return EVENT_ROUND;
  }

  return {
    state,
    resetMatch,
    resetRound,
    /** Advance the simulation one fixed step. `demo` skips the intro banner (shots). */
    step(dt, input1, input2, demo = false) {
      let events = 0;
      state.time += dt;
      state.phaseTime += dt;

      if (state.phase === 'intro') {
        if (demo || state.phaseTime >= INTRO_SECONDS) {
          state.phase = 'fight';
          state.phaseTime = 0;
        }
        return events;
      }
      if (state.phase === 'matchEnd') return events;
      if (state.phase === 'roundEnd') {
        if (state.phaseTime >= ROUND_END_SECONDS) {
          if (state.fighters[0].roundsWon >= ROUNDS_TO_WIN || state.fighters[1].roundsWon >= ROUNDS_TO_WIN) {
            state.matchWinner = state.fighters[0].roundsWon > state.fighters[1].roundsWon ? 0 : 1;
            state.phase = 'matchEnd';
            state.phaseTime = 0;
            events |= EVENT_MATCH;
          } else {
            state.round += 1;
            resetRound();
          }
        }
        return events;
      }

      // Fight phase.
      state.timer -= dt;
      const [a, b] = state.fighters;
      events |= stepFighter(a, b, input1);
      events |= stepFighter(b, a, input2);
      events |= stepProjectiles();
      keepApart();

      // KO or time.
      const ko = a.ko || b.ko;
      if (ko) {
        if (!state.koAt) state.koAt = state.time;
        if (state.time - state.koAt >= KO_DELAY_SECONDS) {
          const winner = a.ko && b.ko ? -1 : a.ko ? 1 : 0;
          events |= endRound(winner);
          state.koAt = 0;
        }
      } else if (state.timer <= 0) {
        state.timer = 0;
        const winner = a.health === b.health ? -1 : a.health > b.health ? 0 : 1;
        events |= endRound(winner);
        events |= EVENT_TIMEOUT;
      }
      return events;
    },
  };
}
