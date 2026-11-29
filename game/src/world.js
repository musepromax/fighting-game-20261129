// The fight: two combatants, physics, strikes, hitboxes, flying shots, the round
// clock and best-of-three rounds. Pure simulation — the same inputs always give
// the same fight, which is what makes the screenshot scenes repeatable.
// Nothing random happens in here.

import { ARENA, BODY, CAST, ROUNDS_NEEDED, ROUND_TIME, TICK } from './config.js';

export const HIT = 1;
export const BLOCKED = 2;
export const SPECIAL_CAST = 4;
export const ROUND_DONE = 8;
export const MATCH_DONE = 16;
export const TIME_UP = 32;

const EDGE_LEFT = 50;
const EDGE_RIGHT = ARENA.width - 50;
const INTRO_TIME = 1.6;
const ROUND_END_TIME = 2.0;
const DOWN_WAIT = 0.9;

function spawn(cast, x, dir) {
  return {
    cast,
    x,
    y: ARENA.floorY,
    vx: 0,
    vy: 0,
    dir,
    grounded: true,
    hp: BODY.maxHp,
    energy: 0,
    rounds: 0,
    mode: 'idle',
    modeT: 0,
    move: null,
    struck: false,
    stun: 10,
    flashT: 0,
    down: false,
    // Edge-trigger memory for this fighter's buttons.
    last: { jump: false, punch: false, kick: false, special: false },
  };
}

function frameBox(f) {
  const h = f.mode === 'block' ? BODY.crouchH : BODY.h;
  return { x: f.x - BODY.w / 2, y: f.y - h, w: BODY.w, h };
}

function hits(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

export function newWorld() {
  const state = {
    pair: [spawn(CAST[0], 420, 1), spawn(CAST[1], 860, -1)],
    shots: [],
    stage: 'intro', // intro -> fight -> roundEnd -> (intro | matchEnd)
    stageT: 0,
    clock: ROUND_TIME,
    round: 1,
    roundWinner: -1, // index of the round winner, -1 for a draw
    matchWinner: -1,
    elapsed: 0,
    downAt: 0,
  };

  function freshRound() {
    const [a, b] = state.pair;
    a.x = 420;
    b.x = 860;
    for (const f of state.pair) {
      f.y = ARENA.floorY;
      f.vx = 0;
      f.vy = 0;
      f.hp = BODY.maxHp;
      f.energy = 0;
      f.mode = 'idle';
      f.modeT = 0;
      f.move = null;
      f.struck = false;
      f.stun = 10;
      f.flashT = 0;
      f.down = false;
      f.grounded = true;
      f.last = { jump: false, punch: false, kick: false, special: false };
    }
    a.dir = 1;
    b.dir = -1;
    state.shots = [];
    state.stage = 'intro';
    state.stageT = 0;
    state.clock = ROUND_TIME;
    state.roundWinner = -1;
    state.downAt = 0;
  }

  function freshMatch() {
    for (const f of state.pair) f.rounds = 0;
    state.round = 1;
    state.matchWinner = -1;
    freshRound();
  }

  function beginMove(f, kind) {
    const spec = BODY[kind];
    f.mode = kind;
    f.modeT = 0;
    f.move = { kind, spec };
    f.struck = false;
  }

  function beginSpecial(f) {
    f.energy -= BODY.specialPrice;
    f.mode = 'special';
    f.modeT = 0;
    f.move = { kind: 'special', spec: BODY.special };
    f.struck = false;
  }

  function strikeBox(f) {
    const spec = f.move.spec;
    const front = f.x + (f.dir * BODY.w) / 2;
    const reach = spec.reach;
    const top = f.y - (f.move.kind === 'punch' ? 118 : 132);
    return {
      x: f.dir === 1 ? front : front - reach,
      y: top,
      w: reach,
      h: f.move.kind === 'punch' ? 46 : 60,
    };
  }

  function dealHit(attacker, defender, dmg, stun, push, gain) {
    const guarding = defender.mode === 'block' && defender.dir === -attacker.dir;
    if (guarding) {
      defender.hp = Math.max(0, defender.hp - BODY.chip);
      defender.vx = attacker.dir * 60;
      defender.mode = 'block';
      defender.modeT = 0;
      attacker.energy = Math.min(BODY.maxEnergy, attacker.energy + 4);
      return BLOCKED;
    }
    defender.hp = Math.max(0, defender.hp - dmg);
    defender.vx = attacker.dir * push;
    defender.mode = 'hit';
    defender.modeT = 0;
    defender.move = null;
    defender.stun = stun;
    defender.flashT = BODY.flashTime;
    attacker.energy = Math.min(BODY.maxEnergy, attacker.energy + gain);
    defender.energy = Math.min(BODY.maxEnergy, defender.energy + 4);
    if (defender.hp <= 0) {
      defender.down = true;
      defender.mode = 'ko';
      defender.modeT = 0;
    }
    return HIT;
  }

  // Move one fighter one tick; returns the events this fighter caused.
  function advanceFighter(f, foe, input) {
    let events = 0;
    const last = f.last;
    const tapped = {
      jump: input.jump && !last.jump,
      punch: input.punch && !last.punch,
      kick: input.kick && !last.kick,
      special: input.special && !last.special,
    };
    f.last = { jump: input.jump, punch: input.punch, kick: input.kick, special: input.special };
    f.modeT += 1;
    if (f.flashT > 0) f.flashT -= TICK;

    // Turn to face the foe whenever free to act.
    if (f.mode === 'idle' || f.mode === 'walk') {
      f.dir = foe.x >= f.x ? 1 : -1;
    }

    switch (f.mode) {
      case 'idle':
      case 'walk': {
        f.vx = input.move * BODY.walk;
        f.mode = input.move !== 0 ? 'walk' : 'idle';
        if (tapped.jump && f.grounded) {
          f.vy = -BODY.jumpV;
          f.grounded = false;
          f.mode = 'jump';
        } else if (input.block) {
          f.mode = 'block';
          f.vx = 0;
        } else if (tapped.punch) beginMove(f, 'punch');
        else if (tapped.kick) beginMove(f, 'kick');
        else if (tapped.special && f.energy >= BODY.specialPrice) beginSpecial(f);
        break;
      }
      case 'block': {
        f.vx = 0;
        if (!input.block) f.mode = 'idle';
        else if (tapped.jump && f.grounded) {
          f.vy = -BODY.jumpV;
          f.grounded = false;
          f.mode = 'jump';
        }
        break;
      }
      case 'jump': {
        f.vx = input.move * BODY.walk * 0.85;
        if (f.grounded) f.mode = 'idle';
        break;
      }
      case 'punch':
      case 'kick': {
        f.vx = 0;
        const spec = f.move.spec;
        const total = spec.windup + spec.active + spec.recover;
        if (!f.struck && f.modeT >= spec.windup && f.modeT < spec.windup + spec.active) {
          if (hits(strikeBox(f), frameBox(foe)) && !foe.down) {
            f.struck = true;
            events |= dealHit(f, foe, spec.dmg, spec.stun, spec.push, spec.gain);
          }
        }
        if (f.modeT >= total) f.mode = 'idle';
        break;
      }
      case 'special': {
        f.vx = 0;
        const spec = f.move.spec;
        if (!f.struck && f.modeT === spec.windup) {
          f.struck = true;
          state.shots.push({
            x: f.x + (f.dir * (BODY.w / 2 + 18)),
            y: f.y - 96,
            vx: f.dir * BODY.shotSpeed,
            owner: state.pair.indexOf(f),
            color: f.cast.shotColor,
            name: f.cast.special,
          });
          events |= SPECIAL_CAST;
        }
        if (f.modeT >= spec.windup + spec.recover) f.mode = 'idle';
        break;
      }
      case 'hit': {
        if (f.modeT >= f.stun) {
          f.mode = 'idle';
          f.modeT = 0;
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
    if (!f.grounded) {
      f.vy += BODY.grav * TICK;
      f.y += f.vy * TICK;
      if (f.y >= ARENA.floorY) {
        f.y = ARENA.floorY;
        f.vy = 0;
        f.grounded = true;
        if (f.mode === 'jump') f.mode = 'idle';
      }
    }
    f.x += f.vx * TICK;
    // Friction on the ground for knockback.
    if (f.grounded && (f.mode === 'hit' || f.mode === 'block' || f.mode === 'ko')) f.vx *= 0.86;
    f.x = Math.max(EDGE_LEFT, Math.min(EDGE_RIGHT, f.x));
    return events;
  }

  function advanceShots() {
    let events = 0;
    for (const p of state.shots) p.x += p.vx * TICK;
    // Opposing shots cancel each other out.
    for (let i = 0; i < state.shots.length; i += 1) {
      for (let j = i + 1; j < state.shots.length; j += 1) {
        const a = state.shots[i];
        const b = state.shots[j];
        if (a.owner !== b.owner && Math.abs(a.x - b.x) < 36 && Math.abs(a.y - b.y) < 40) {
          a.dead = true;
          b.dead = true;
        }
      }
    }
    for (const p of state.shots) {
      if (p.dead) continue;
      const foe = state.pair[1 - p.owner];
      const owner = state.pair[p.owner];
      if (!foe.down && Math.abs(p.x - foe.x) < BODY.w / 2 + 16 && p.y > foe.y - BODY.h && p.y < foe.y) {
        p.dead = true;
        events |= dealHit(owner, foe, BODY.special.dmg, BODY.special.stun, BODY.special.push, 0);
      } else if (p.x < EDGE_LEFT - 40 || p.x > EDGE_RIGHT + 40) {
        p.dead = true;
      }
    }
    state.shots = state.shots.filter((p) => !p.dead);
    return events;
  }

  function keepApart() {
    const [a, b] = state.pair;
    if (a.down || b.down) return;
    const minGap = BODY.w * 0.9;
    const gap = b.x - a.x;
    if (Math.abs(gap) < minGap) {
      const shove = (minGap - Math.abs(gap)) / 2;
      const dir = gap >= 0 ? 1 : -1;
      a.x = Math.max(EDGE_LEFT, a.x - shove * dir);
      b.x = Math.min(EDGE_RIGHT, b.x + shove * dir);
    }
  }

  function closeRound(winner) {
    state.roundWinner = winner;
    state.stage = 'roundEnd';
    state.stageT = 0;
    if (winner >= 0) state.pair[winner].rounds += 1;
    return ROUND_DONE;
  }

  return {
    state,
    resetMatch: freshMatch,
    resetRound: freshRound,
    /** Advance the simulation one fixed tick. `demo` skips the intro placard (shots). */
    step(dt, input1, input2, demo = false) {
      let events = 0;
      state.elapsed += dt;
      state.stageT += dt;

      if (state.stage === 'intro') {
        if (demo || state.stageT >= INTRO_TIME) {
          state.stage = 'fight';
          state.stageT = 0;
        }
        return events;
      }
      if (state.stage === 'matchEnd') return events;
      if (state.stage === 'roundEnd') {
        if (state.stageT >= ROUND_END_TIME) {
          if (state.pair[0].rounds >= ROUNDS_NEEDED || state.pair[1].rounds >= ROUNDS_NEEDED) {
            state.matchWinner = state.pair[0].rounds > state.pair[1].rounds ? 0 : 1;
            state.stage = 'matchEnd';
            state.stageT = 0;
            events |= MATCH_DONE;
          } else {
            state.round += 1;
            freshRound();
          }
        }
        return events;
      }

      // Fight stage.
      state.clock -= dt;
      const [a, b] = state.pair;
      events |= advanceFighter(a, b, input1);
      events |= advanceFighter(b, a, input2);
      events |= advanceShots();
      keepApart();

      // KO or time.
      const down = a.down || b.down;
      if (down) {
        if (!state.downAt) state.downAt = state.elapsed;
        if (state.elapsed - state.downAt >= DOWN_WAIT) {
          const winner = a.down && b.down ? -1 : a.down ? 1 : 0;
          events |= closeRound(winner);
          state.downAt = 0;
        }
      } else if (state.clock <= 0) {
        state.clock = 0;
        const winner = a.hp === b.hp ? -1 : a.hp > b.hp ? 0 : 1;
        events |= closeRound(winner);
        events |= TIME_UP;
      }
      return events;
    },
  };
}
