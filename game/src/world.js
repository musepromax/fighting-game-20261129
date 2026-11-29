// The fight: two combatants, physics, strikes, hitboxes, flying shots, the round
// clock and best-of-three rounds. Pure simulation — the same inputs always give
// the same fight, which is what makes the screenshot scenes repeatable.
// Nothing random happens in here.
//
// Shape of the code: each fighter is an object with one method per mode, and the
// step hands the fighter its input and lets the current mode's method run it.
// Modes are looked up in a table instead of a switch, so adding a mode is one
// entry, not one more case.

import { ARENA, BODY, CAST, ROUNDS_NEEDED, ROUND_TIME, TICK } from './config.js';

export const HIT = 1;
export const BLOCKED = 2;
export const SPECIAL_CAST = 4;
export const ROUND_DONE = 8;
export const MATCH_DONE = 16;
export const TIME_UP = 32;

const EDGE = { left: 50, right: ARENA.width - 50 };
const INTRO_LEN = 1.6;
const END_LEN = 2.0;
const DOWN_LEN = 0.9;

class Fighter {
  constructor(cast, x, dir) {
    this.cast = cast;
    this.x = x;
    this.y = ARENA.floorY;
    this.vx = 0;
    this.vy = 0;
    this.dir = dir;
    this.grounded = true;
    this.hp = BODY.maxHp;
    this.energy = 0;
    this.rounds = 0;
    this.mode = 'idle';
    this.modeT = 0;
    this.move = null;
    this.struck = false;
    this.stun = 10;
    this.flashT = 0;
    this.down = false;
    // Edge-trigger memory for this fighter's buttons.
    this.last = { jump: false, punch: false, kick: false, special: false };
  }

  get tall() {
    return this.mode === 'block' ? BODY.crouchH : BODY.h;
  }

  box() {
    return { x: this.x - BODY.w / 2, y: this.y - this.tall, w: BODY.w, h: this.tall };
  }

  fresh(x, dir) {
    this.x = x;
    this.y = ARENA.floorY;
    this.vx = 0;
    this.vy = 0;
    this.dir = dir;
    this.grounded = true;
    this.hp = BODY.maxHp;
    this.energy = 0;
    this.mode = 'idle';
    this.modeT = 0;
    this.move = null;
    this.struck = false;
    this.stun = 10;
    this.flashT = 0;
    this.down = false;
    this.last = { jump: false, punch: false, kick: false, special: false };
  }

  taps(input) {
    const was = this.last;
    this.last = { jump: input.jump, punch: input.punch, kick: input.kick, special: input.special };
    return {
      jump: input.jump && !was.jump,
      punch: input.punch && !was.punch,
      kick: input.kick && !was.kick,
      special: input.special && !was.special,
    };
  }

  face(foe) {
    if (this.mode === 'idle' || this.mode === 'walk') {
      this.dir = foe.x >= this.x ? 1 : -1;
    }
  }

  begin(kind) {
    this.mode = kind;
    this.modeT = 0;
    this.move = { kind, spec: BODY[kind] };
    this.struck = false;
  }

  beginSpecial() {
    this.energy -= BODY.specialPrice;
    this.mode = 'special';
    this.modeT = 0;
    this.move = { kind: 'special', spec: BODY.special };
    this.struck = false;
  }

  strike() {
    const spec = this.move.spec;
    const front = this.x + (this.dir * BODY.w) / 2;
    const top = this.y - (this.move.kind === 'punch' ? 118 : 132);
    return {
      x: this.dir === 1 ? front : front - spec.reach,
      y: top,
      w: spec.reach,
      h: this.move.kind === 'punch' ? 46 : 60,
    };
  }

  land(foe, spec) {
    const guarding = foe.mode === 'block' && foe.dir === -this.dir;
    if (guarding) {
      foe.hp = Math.max(0, foe.hp - BODY.chip);
      foe.vx = this.dir * 60;
      foe.mode = 'block';
      foe.modeT = 0;
      this.energy = Math.min(BODY.maxEnergy, this.energy + 4);
      return BLOCKED;
    }
    foe.hp = Math.max(0, foe.hp - spec.dmg);
    foe.vx = this.dir * spec.push;
    foe.mode = 'hit';
    foe.modeT = 0;
    foe.move = null;
    foe.stun = spec.stun;
    foe.flashT = BODY.flashTime;
    this.energy = Math.min(BODY.maxEnergy, this.energy + spec.gain);
    foe.energy = Math.min(BODY.maxEnergy, foe.energy + 4);
    if (foe.hp <= 0) {
      foe.down = true;
      foe.mode = 'ko';
      foe.modeT = 0;
    }
    return HIT;
  }

  fall() {
    // Gravity and the floor.
    if (!this.grounded) {
      this.vy += BODY.grav * TICK;
      this.y += this.vy * TICK;
      if (this.y >= ARENA.floorY) {
        this.y = ARENA.floorY;
        this.vy = 0;
        this.grounded = true;
        if (this.mode === 'jump') this.mode = 'idle';
      }
    }
    this.x += this.vx * TICK;
    // Friction on the ground for knockback.
    if (this.grounded && (this.mode === 'hit' || this.mode === 'block' || this.mode === 'ko')) this.vx *= 0.86;
    this.x = clampX(this.x);
  }
}

function clampX(x) {
  return Math.max(EDGE.left, Math.min(EDGE.right, x));
}

function touches(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

// One method per mode. Each returns the events it caused (0 when none).
const MODES = {
  idle(f, foe, input, tapped) {
    f.vx = input.move * BODY.walk;
    f.mode = input.move !== 0 ? 'walk' : 'idle';
    if (tapped.jump && f.grounded) {
      f.vy = -BODY.jumpV;
      f.grounded = false;
      f.mode = 'jump';
    } else if (input.block) {
      f.mode = 'block';
      f.vx = 0;
    } else if (tapped.punch) f.begin('punch');
    else if (tapped.kick) f.begin('kick');
    else if (tapped.special && f.energy >= BODY.specialPrice) f.beginSpecial();
    return 0;
  },

  walk(f, foe, input, tapped) {
    return MODES.idle(f, foe, input, tapped);
  },

  block(f, foe, input, tapped) {
    f.vx = 0;
    if (!input.block) f.mode = 'idle';
    else if (tapped.jump && f.grounded) {
      f.vy = -BODY.jumpV;
      f.grounded = false;
      f.mode = 'jump';
    }
    return 0;
  },

  jump(f, foe, input) {
    f.vx = input.move * BODY.walk * 0.85;
    if (f.grounded) f.mode = 'idle';
    return 0;
  },

  punch(f, foe) {
    return strike(f, foe);
  },

  kick(f, foe) {
    return strike(f, foe);
  },

  special(f, foe, input, tapped, fire) {
    f.vx = 0;
    const spec = f.move.spec;
    if (!f.struck && f.modeT === spec.windup) {
      f.struck = true;
      fire(f);
      return SPECIAL_CAST;
    }
    if (f.modeT >= spec.windup + spec.recover) f.mode = 'idle';
    return 0;
  },

  hit(f) {
    if (f.modeT >= f.stun) {
      f.mode = 'idle';
      f.modeT = 0;
    }
    return 0;
  },

  ko(f) {
    f.vx = 0;
    return 0;
  },
};

function strike(f, foe) {
  f.vx = 0;
  const spec = f.move.spec;
  const total = spec.windup + spec.active + spec.recover;
  if (!f.struck && f.modeT >= spec.windup && f.modeT < spec.windup + spec.active) {
    if (touches(f.strike(), foe.box()) && !foe.down) {
      f.struck = true;
      const ev = f.land(foe, spec);
      if (f.modeT >= total) f.mode = 'idle';
      return ev;
    }
  }
  if (f.modeT >= total) f.mode = 'idle';
  return 0;
}

export function newWorld() {
  const state = {
    pair: [new Fighter(CAST[0], 420, 1), new Fighter(CAST[1], 860, -1)],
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
    state.pair[0].fresh(420, 1);
    state.pair[1].fresh(860, -1);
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

  function fire(f) {
    state.shots.push({
      x: f.x + (f.dir * (BODY.w / 2 + 18)),
      y: f.y - 96,
      vx: f.dir * BODY.shotSpeed,
      owner: state.pair.indexOf(f),
      color: f.cast.shotColor,
      name: f.cast.special,
    });
  }

  function advanceFighter(f, foe, input) {
    const tapped = f.taps(input);
    f.modeT += 1;
    if (f.flashT > 0) f.flashT -= TICK;
    f.face(foe);
    const ev = MODES[f.mode](f, foe, input, tapped, fire);
    f.fall();
    return ev;
  }

  function advanceShots() {
    let events = 0;
    for (const p of state.shots) p.x += p.vx * TICK;
    // Opposing shots cancel each other out.
    const live = state.shots;
    for (let i = 0; i < live.length; i += 1) {
      for (let j = i + 1; j < live.length; j += 1) {
        const a = live[i];
        const b = live[j];
        if (a.owner !== b.owner && Math.abs(a.x - b.x) < 36 && Math.abs(a.y - b.y) < 40) {
          a.dead = true;
          b.dead = true;
        }
      }
    }
    for (const p of live) {
      if (p.dead) continue;
      const foe = state.pair[1 - p.owner];
      const owner = state.pair[p.owner];
      const inReach = Math.abs(p.x - foe.x) < BODY.w / 2 + 16;
      const inHeight = p.y > foe.y - BODY.h && p.y < foe.y;
      if (!foe.down && inReach && inHeight) {
        p.dead = true;
        events |= owner.land(foe, BODY.special);
      } else if (p.x < EDGE.left - 40 || p.x > EDGE.right + 40) {
        p.dead = true;
      }
    }
    state.shots = live.filter((p) => !p.dead);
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
      a.x = clampX(a.x - shove * dir);
      b.x = clampX(b.x + shove * dir);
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
        if (demo || state.stageT >= INTRO_LEN) {
          state.stage = 'fight';
          state.stageT = 0;
        }
        return events;
      }
      if (state.stage === 'matchEnd') return events;
      if (state.stage === 'roundEnd') {
        if (state.stageT >= END_LEN) {
          const done = state.pair[0].rounds >= ROUNDS_NEEDED || state.pair[1].rounds >= ROUNDS_NEEDED;
          if (done) {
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
      if (a.down || b.down) {
        if (!state.downAt) state.downAt = state.elapsed;
        if (state.elapsed - state.downAt >= DOWN_LEN) {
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
