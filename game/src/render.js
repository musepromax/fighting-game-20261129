// Canvas painting: a sunset arena over the sea, two original fighters drawn from
// primitives, health and meter bars, the round clock and the placards. The playfield
// is a fixed 1280x720 logical area; the painter scales it to the window.
//
// Every round placard carries the live score ("Ember 1 · 0 Tide") and the round
// number, so a player can always tell where the match stands at a glance.
//
// Shape of the code: all drawing goes through a small `pen` of verbs (disc, box,
// stroke, text) built on the canvas context, and each fighter is painted part by
// part — tail, legs, torso, head, arms — by its own function.

import { ARENA, BODY, COLORS, TYPEFACE, ROUNDS_NEEDED } from './config.js';

export const VIEW_TITLE = 'title';
export const VIEW_FIGHT = 'play';
export const VIEW_PAUSED = 'paused';
export const VIEW_OVER = 'over';

function makePen(ctx) {
  function disc(x, y, rx, ry) {
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  function box(x, y, w, h, r) {
    const rad = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
    ctx.closePath();
    ctx.fill();
  }
  function seg(x1, y1, x2, y2) {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }
  function text(str, x, y) {
    ctx.fillText(str, x, y);
  }
  return { disc, box, seg, text };
}

function blend(hex, target, t) {
  const n = parseInt(hex.slice(1), 16);
  const m = parseInt(target.slice(1), 16);
  const r = Math.round(((n >> 16) & 255) + (((m >> 16) & 255) - ((n >> 16) & 255)) * t);
  const g = Math.round(((n >> 8) & 255) + (((m >> 8) & 255) - ((n >> 8) & 255)) * t);
  const b = Math.round((n & 255) + ((m & 255) - (n & 255)) * t);
  return `rgb(${r},${g},${b})`;
}

/** "Ember 1 · 0 Tide" — the live score, used in the round placards. */
function scoreText(world) {
  const [a, b] = world.pair;
  return `${a.cast.name} ${a.rounds} · ${b.rounds} ${b.cast.name}`;
}

export function newRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const pen = makePen(ctx);
  let sparks = [];
  let jolt = 0;
  let clock = 0;

  function burst(x, y, color, n, speed = 260) {
    for (let i = 0; i < n; i += 1) {
      const a = Math.random() * Math.PI * 2;
      const v = speed * (0.4 + Math.random() * 0.8);
      sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 120, life: 0.45, max: 0.45, color, size: 3 + Math.random() * 5 });
    }
  }

  function paintArena() {
    const g = ctx.createLinearGradient(0, 0, 0, ARENA.height);
    g.addColorStop(0, COLORS.skyA);
    g.addColorStop(0.45, COLORS.skyB);
    g.addColorStop(0.75, COLORS.skyC);
    g.addColorStop(1, '#3a1c40');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, ARENA.width, ARENA.height);

    // Sun with a halo, low over the sea.
    ctx.fillStyle = COLORS.sunHalo;
    pen.disc(640, 470, 150, 150);
    ctx.fillStyle = COLORS.sun;
    pen.disc(640, 470, 62, 62);

    // Drifting clouds.
    ctx.fillStyle = 'rgba(255, 190, 150, 0.16)';
    const clouds = [0, 1, 2, 3].map((i) => ({
      x: ((i * 340 + clock * 12) % 1500) - 110,
      y: 90 + i * 42,
    }));
    for (const c of clouds) {
      pen.disc(c.x, c.y, 90, 16);
      pen.disc(c.x + 55, c.y + 8, 60, 13);
    }

    // The sea, with slow waves.
    ctx.fillStyle = COLORS.sea;
    ctx.fillRect(0, 520, ARENA.width, 200);
    ctx.strokeStyle = COLORS.seaLine;
    ctx.lineWidth = 3;
    for (let row = 0; row < 4; row += 1) {
      const y = 548 + row * 40;
      ctx.beginPath();
      for (let x = 0; x <= ARENA.width; x += 16) {
        const yy = y + Math.sin(x / 90 + clock * 1.4 + row * 1.7) * 5;
        if (x === 0) ctx.moveTo(x, yy);
        else ctx.lineTo(x, yy);
      }
      ctx.stroke();
    }

    // The stone bridge the fight happens on.
    ctx.fillStyle = COLORS.stone;
    ctx.fillRect(0, ARENA.floorY, ARENA.width, ARENA.height - ARENA.floorY);
    ctx.fillStyle = COLORS.stoneTop;
    ctx.fillRect(0, ARENA.floorY, ARENA.width, 14);
    ctx.fillStyle = COLORS.stoneEdge;
    for (let x = 24; x < ARENA.width; x += 96) {
      ctx.fillRect(x, ARENA.floorY + 14, 4, ARENA.height - ARENA.floorY - 14);
    }

    // Torches at both ends, flames flickering.
    for (const tx of [70, ARENA.width - 70]) {
      ctx.fillStyle = '#3a2a1a';
      ctx.fillRect(tx - 4, ARENA.floorY - 64, 8, 64);
      const flick = Math.sin(clock * 9 + tx) * 4;
      ctx.fillStyle = COLORS.flame;
      ctx.beginPath();
      ctx.moveTo(tx - 12, ARENA.floorY - 62);
      ctx.quadraticCurveTo(tx - 16 + flick, ARENA.floorY - 92, tx, ARENA.floorY - 104 - Math.abs(flick));
      ctx.quadraticCurveTo(tx + 16 + flick, ARENA.floorY - 92, tx + 12, ARENA.floorY - 62);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 154, 61, 0.25)';
      pen.disc(tx, ARENA.floorY - 78, 34, 30);
    }
  }

  function paintTail(f, top, tall) {
    const d = f.cast;
    const dir = f.dir;
    ctx.fillStyle = d.coat;
    ctx.beginPath();
    if (d.id === 'ember') {
      // Bushy fox tail, flicking.
      const wag = Math.sin(clock * 5) * 6;
      ctx.moveTo(-dir * 16, top + 46);
      ctx.quadraticCurveTo(-dir * 66, top + 30 + wag, -dir * 58, top + 6 + wag);
      ctx.quadraticCurveTo(-dir * 30, top + 18, -dir * 14, top + 30);
    } else {
      // Serpent tail, curling on the ground.
      const wag = Math.sin(clock * 4) * 5;
      ctx.moveTo(-dir * 14, top + tall - 8);
      ctx.quadraticCurveTo(-dir * 70, top + tall - 2 + wag, -dir * 62, top + tall - 34 + wag);
      ctx.quadraticCurveTo(-dir * 34, top + tall - 22, -dir * 12, top + tall - 26);
    }
    ctx.closePath();
    ctx.fill();
  }

  function paintLegs(f) {
    const d = f.cast;
    const spread = f.mode === 'walk' ? Math.sin(clock * 12) * 10 : 0;
    ctx.fillStyle = d.shade;
    ctx.fillRect(-14 + spread * 0.4, -26, 12, 26);
    ctx.fillRect(4 - spread * 0.4, -26, 12, 26);
  }

  function paintTorso(f, top, tall, coat, belly) {
    ctx.fillStyle = coat;
    pen.box(-26, top + 18, 52, tall - 44, 16);
    ctx.fillStyle = belly;
    pen.box(-16, top + 44, 32, tall - 62, 12);
  }

  function paintHead(f, top, coat, shade) {
    const d = f.cast;
    const dir = f.dir;
    const headY = top + 8;
    ctx.fillStyle = coat;
    pen.disc(dir * 6, headY, 24, 22);
    if (d.id === 'ember') {
      // Fox ears.
      ctx.beginPath();
      ctx.moveTo(dir * 6 - 16, headY - 12);
      ctx.lineTo(dir * 6 - 22, headY - 38);
      ctx.lineTo(dir * 6 - 2, headY - 20);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(dir * 6 + 12, headY - 14);
      ctx.lineTo(dir * 6 + 20, headY - 38);
      ctx.lineTo(dir * 6 + 26, headY - 12);
      ctx.closePath();
      ctx.fill();
      // Ear tips, in the raw dark tone even while the fighter flashes.
      ctx.fillStyle = d.shade;
      ctx.beginPath();
      ctx.moveTo(dir * 6 - 17, headY - 18);
      ctx.lineTo(dir * 6 - 21, headY - 34);
      ctx.lineTo(dir * 6 - 8, headY - 22);
      ctx.closePath();
      ctx.fill();
    } else {
      // Serpent fin crest.
      ctx.fillStyle = d.trim;
      ctx.beginPath();
      ctx.moveTo(dir * 6 - 18, headY - 8);
      ctx.quadraticCurveTo(dir * 6 - 6, headY - 42, dir * 6 + 16, headY - 16);
      ctx.quadraticCurveTo(dir * 6 + 2, headY - 22, dir * 6 - 18, headY - 8);
      ctx.closePath();
      ctx.fill();
    }
    // Eye, looking toward the foe.
    ctx.fillStyle = '#ffffff';
    pen.disc(dir * 14, headY - 2, 6, 7);
    ctx.fillStyle = '#14101c';
    pen.disc(dir * 16, headY - 2, 3, 4);
    return headY;
  }

  function paintArms(f, top, coat, belly, shade) {
    const dir = f.dir;
    const armY = top + 44;
    ctx.strokeStyle = coat;
    ctx.lineWidth = 11;
    ctx.lineCap = 'round';
    const reach = (x1, y1, x2, y2) => pen.seg(x1, y1, x2, y2);
    if (f.mode === 'punch') {
      // Front arm extended, back arm tucked.
      reach(dir * 10, armY, dir * 62, armY - 6);
      ctx.fillStyle = belly;
      pen.disc(dir * 66, armY - 6, 9, 9);
      reach(-dir * 8, armY + 4, dir * 6, armY + 16);
    } else if (f.mode === 'kick') {
      // Front leg extended, arms back.
      ctx.strokeStyle = shade;
      ctx.lineWidth = 12;
      reach(dir * 8, -30, dir * 74, -58);
      ctx.fillStyle = belly;
      pen.disc(dir * 78, -58, 10, 8);
      ctx.strokeStyle = coat;
      ctx.lineWidth = 11;
      reach(dir * 10, armY, -dir * 14, armY + 10);
    } else if (f.mode === 'special') {
      // Both arms forward, gathering energy.
      reach(dir * 10, armY, dir * 44, armY - 14);
      reach(dir * 10, armY + 8, dir * 44, armY + 2);
      ctx.fillStyle = f.cast.aura;
      const pulse = 12 + Math.sin(clock * 14) * 3;
      pen.disc(dir * 52, armY - 6, pulse, pulse);
    } else if (f.mode === 'block') {
      // Guard up, crouched.
      reach(dir * 8, armY, dir * 26, armY - 22);
      reach(dir * 8, armY + 8, dir * 24, armY - 8);
    } else if (f.mode === 'hit') {
      // Recoiling, arms flailing back.
      reach(dir * 8, armY, -dir * 22, armY - 18);
      reach(dir * 8, armY + 8, -dir * 18, armY + 22);
    } else {
      // Idle / walk guard.
      const swing = f.mode === 'walk' ? Math.sin(clock * 12) * 6 : 0;
      reach(dir * 8, armY, dir * 26, armY + 6 + swing);
      reach(dir * 8, armY + 10, dir * 22, armY + 18 - swing);
    }
  }

  function paintFighter(f) {
    const d = f.cast;
    const dir = f.dir;
    const h = f.mode === 'block' ? BODY.crouchH : BODY.h;
    const bob = f.mode === 'idle' ? Math.sin(clock * 3 + f.x * 0.01) * 2 : 0;
    const struck = f.flashT > 0;
    // A hit lightens the fighter toward white instead of blanking it out, so the
    // character stays readable in the frame that catches the hit.
    const coat = struck ? blend(d.coat, '#ffffff', 0.55) : d.coat;
    const belly = struck ? blend(d.belly, '#ffffff', 0.55) : d.belly;
    const shade = struck ? blend(d.shade, '#ffffff', 0.55) : d.shade;

    ctx.save();
    ctx.translate(f.x, f.y);
    if (f.mode === 'ko') {
      // Lying flat on the bridge.
      ctx.translate(0, -14);
      ctx.rotate(dir * -Math.PI / 2 * 0.92);
    }
    const top = -h + bob;
    paintTail(f, top, h);
    paintLegs(f);
    paintTorso(f, top, h, coat, belly);
    paintHead(f, top, coat, shade);
    paintArms(f, top, coat, belly, shade);
    ctx.restore();
  }

  function paintShots(list) {
    for (const p of list) {
      ctx.save();
      // A short trail behind the shot.
      for (let i = 1; i <= 3; i += 1) {
        ctx.globalAlpha = 0.22 - i * 0.05;
        ctx.fillStyle = p.color;
        pen.disc(p.x - (p.vx > 0 ? i * 22 : -i * 22), p.y, 26 - i * 5, 18 - i * 4);
      }
      ctx.globalAlpha = 0.3;
      ctx.fillStyle = p.color;
      pen.disc(p.x, p.y, 40, 30);
      ctx.globalAlpha = 1;
      pen.disc(p.x, p.y, 22, 16);
      ctx.fillStyle = '#ffffff';
      pen.disc(p.x + (p.vx > 0 ? 5 : -5), p.y, 9, 7);
      ctx.restore();
    }
  }

  function meterBar(x, y, w, h, frac, fill, flip) {
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    pen.box(x - 2, y - 2, w + 4, h + 4, 5);
    const fw = Math.max(0, w * frac);
    ctx.fillStyle = fill;
    if (flip) pen.box(x + w - fw, y, fw, h, 4);
    else pen.box(x, y, fw, h, 4);
    // Low health flashes red.
    if (frac < 0.3) {
      ctx.fillStyle = `rgba(255, 60, 40, ${0.25 + 0.25 * Math.sin(clock * 8)})`;
      if (flip) pen.box(x + w - fw, y, fw, h, 4);
      else pen.box(x, y, fw, h, 4);
    }
  }

  function paintHud(world) {
    const [a, b] = world.pair;
    ctx.textBaseline = 'alphabetic';
    // Health bars.
    ctx.font = `700 22px ${TYPEFACE}`;
    ctx.textAlign = 'left';
    ctx.fillStyle = COLORS.ink;
    pen.text(a.cast.name, 40, 44);
    ctx.textAlign = 'right';
    pen.text(b.cast.name, ARENA.width - 40, 44);
    meterBar(40, 54, 480, 22, a.hp / BODY.maxHp, COLORS.ember, false);
    meterBar(ARENA.width - 520, 54, 480, 22, b.hp / BODY.maxHp, COLORS.tide, true);
    // Round pips.
    for (let i = 0; i < ROUNDS_NEEDED; i += 1) {
      ctx.fillStyle = i < a.rounds ? COLORS.gold : 'rgba(255,255,255,0.25)';
      pen.disc(56 + i * 26, 96, 8, 8);
      ctx.fillStyle = i < b.rounds ? COLORS.gold : 'rgba(255,255,255,0.25)';
      pen.disc(ARENA.width - 56 - i * 26, 96, 8, 8);
    }
    // Clock in the middle.
    ctx.fillStyle = COLORS.shade;
    pen.disc(ARENA.width / 2, 66, 42, 42);
    ctx.strokeStyle = COLORS.gold;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(ARENA.width / 2, 66, 42, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = COLORS.ink;
    ctx.font = `800 34px ${TYPEFACE}`;
    ctx.textAlign = 'center';
    pen.text(String(Math.ceil(world.clock)), ARENA.width / 2, 78);
    // Energy bars under the health.
    ctx.font = `700 13px ${TYPEFACE}`;
    ctx.textAlign = 'left';
    ctx.fillStyle = COLORS.dim;
    pen.text('METER', 40, 124);
    ctx.textAlign = 'right';
    pen.text('METER', ARENA.width - 40, 124);
    meterBar(40, 130, 300, 10, a.energy / BODY.maxEnergy, a.cast.aura, false);
    meterBar(ARENA.width - 340, 130, 300, 10, b.energy / BODY.maxEnergy, b.cast.aura, true);
    // Special names when the meter is full.
    if (a.energy >= BODY.specialPrice) {
      ctx.fillStyle = a.cast.aura;
      ctx.textAlign = 'left';
      pen.text(`${a.cast.special} READY  [H]`, 348, 158);
    }
    if (b.energy >= BODY.specialPrice) {
      ctx.fillStyle = b.cast.aura;
      ctx.textAlign = 'right';
      pen.text(`[/]  ${b.cast.special} READY`, ARENA.width - 348, 158);
    }
    // Round label.
    ctx.fillStyle = COLORS.dim;
    ctx.font = `700 15px ${TYPEFACE}`;
    ctx.textAlign = 'center';
    pen.text(`ROUND ${world.round}`, ARENA.width / 2, 140);
  }

  function placard(text, sub, color) {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(10, 8, 20, 0.45)';
    ctx.fillRect(0, 250, ARENA.width, 150);
    ctx.fillStyle = color ?? COLORS.gold;
    ctx.font = `900 92px ${TYPEFACE}`;
    ctx.shadowColor = 'rgba(0,0,0,0.6)';
    ctx.shadowBlur = 18;
    pen.text(text, ARENA.width / 2, 330);
    ctx.shadowBlur = 0;
    if (sub) {
      ctx.fillStyle = COLORS.ink;
      ctx.font = `700 26px ${TYPEFACE}`;
      pen.text(sub, ARENA.width / 2, 378);
    }
    ctx.restore();
  }

  function paintTitle(record) {
    ctx.fillStyle = 'rgba(10, 8, 20, 0.38)';
    ctx.fillRect(0, 0, ARENA.width, ARENA.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = COLORS.gold;
    ctx.font = `900 110px ${TYPEFACE}`;
    ctx.shadowColor = 'rgba(255, 122, 47, 0.55)';
    ctx.shadowBlur = 30;
    pen.text('EMBER CLASH', ARENA.width / 2, 250);
    ctx.shadowBlur = 0;
    ctx.fillStyle = COLORS.ink;
    ctx.font = `700 30px ${TYPEFACE}`;
    pen.text('Ember the fox  vs  Tide the serpent — first to 2 rounds', ARENA.width / 2, 300);
    ctx.font = `400 22px ${TYPEFACE}`;
    ctx.fillStyle = COLORS.dim;
    pen.text('A two-player fighting game. Same keyboard, two fighters.', ARENA.width / 2, 344);
    // Controls, two columns with short lines so they never run into each other.
    const columns = [
      { x: 200, head: 'PLAYER 1 — EMBER', color: COLORS.ember, lines: ['A / D — move', 'W — jump · S — block', 'F — punch · G — kick · H — Foxfire'] },
      { x: 780, head: 'PLAYER 2 — TIDE', color: COLORS.tide, lines: ['← / → — move', '↑ — jump · ↓ — block', ', — punch · . — kick · / — Riptide'] },
    ];
    ctx.textAlign = 'left';
    for (const col of columns) {
      ctx.font = `700 20px ${TYPEFACE}`;
      ctx.fillStyle = col.color;
      pen.text(col.head, col.x, 420);
      ctx.fillStyle = COLORS.ink;
      ctx.font = `400 19px ${TYPEFACE}`;
      col.lines.forEach((line, i) => pen.text(line, col.x, 452 + i * 28));
    }
    ctx.textAlign = 'center';
    ctx.font = `700 26px ${TYPEFACE}`;
    ctx.fillStyle = Math.sin(clock * 4) > 0 ? COLORS.gold : COLORS.ink;
    pen.text('Press Enter, Space or click to fight', ARENA.width / 2, 580);
    ctx.font = `400 18px ${TYPEFACE}`;
    ctx.fillStyle = COLORS.dim;
    pen.text('P — pause      M — mute      R — restart after a match', ARENA.width / 2, 616);
    if (record && (record.wins1 > 0 || record.wins2 > 0)) {
      pen.text(`Match record — Ember ${record.wins1} : ${record.wins2} Tide`, ARENA.width / 2, 650);
    }
  }

  function paintPaused() {
    ctx.fillStyle = 'rgba(10, 8, 20, 0.6)';
    ctx.fillRect(0, 0, ARENA.width, ARENA.height);
    placard('PAUSED', 'Press P or Enter to keep fighting');
  }

  function paintOver(world) {
    const w = world.matchWinner;
    const name = w >= 0 ? world.pair[w].cast.name : '';
    const sub = w >= 0 ? `${world.pair[w].cast.title} takes the match · ${scoreText(world)}` : 'A draw';
    placard(w >= 0 ? `${name} WINS` : 'DRAW', `${sub} — press Enter or R for a rematch`, w === 0 ? COLORS.ember : COLORS.tide);
  }

  return {
    burst(x, y, color, n, speed) {
      burst(x, y, color, n, speed);
    },
    shake(amount) {
      jolt = Math.max(jolt, amount);
    },
    /** Paint one frame. `view` is one of the VIEW_* constants. */
    paint(world, view, record) {
      const scale = Math.min(canvas.width / ARENA.width, canvas.height / ARENA.height);
      const ox = (canvas.width - ARENA.width * scale) / 2;
      const oy = (canvas.height - ARENA.height * scale) / 2;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.setTransform(scale, 0, 0, scale, ox, oy);
      clock += 1 / 60;

      // Sparks age every frame.
      for (const p of sparks) {
        p.x += p.vx / 60;
        p.y += p.vy / 60;
        p.vy += 500 / 60;
        p.life -= 1 / 60;
      }
      sparks = sparks.filter((p) => p.life > 0);
      if (jolt > 0.2) jolt *= 0.88;
      else jolt = 0;
      const shx = jolt > 0 ? (Math.random() - 0.5) * jolt : 0;
      const shy = jolt > 0 ? (Math.random() - 0.5) * jolt : 0;

      ctx.save();
      ctx.translate(shx, shy);
      paintArena();
      for (const f of world.pair) paintFighter(f);
      paintShots(world.shots);
      for (const p of sparks) {
        ctx.globalAlpha = Math.max(0, p.life / p.max);
        ctx.fillStyle = p.color;
        pen.disc(p.x, p.y, p.size, p.size);
      }
      ctx.globalAlpha = 1;
      ctx.restore();

      paintHud(world);

      if (view === VIEW_TITLE) paintTitle(record);
      else if (view === VIEW_PAUSED) paintPaused();
      else if (view === VIEW_OVER) paintOver(world);
      else if (world.stage === 'intro') {
        // Round placard with the live score, so the match state is clear at a glance.
        placard(`ROUND ${world.round}`, `${scoreText(world)} · first to ${ROUNDS_NEEDED} rounds`);
      } else if (world.stage === 'roundEnd') {
        if (world.roundWinner >= 0) {
          const name = world.pair[world.roundWinner].cast.name;
          placard('K.O.!', `${name} takes round ${world.round} · ${scoreText(world)}`, world.roundWinner === 0 ? COLORS.ember : COLORS.tide);
        } else {
          placard('DRAW', `Round ${world.round} is replayed · ${scoreText(world)}`);
        }
      } else if (world.stage === 'matchEnd') {
        paintOver(world);
      } else if (world.stage === 'fight' && world.stageT < 0.7) {
        placard('FIGHT!', `Round ${world.round} · ${scoreText(world)}`);
      }
    },
  };
}
