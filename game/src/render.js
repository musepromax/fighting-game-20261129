// Canvas painting: a sunset arena over the sea, two original fighters drawn from
// primitives, health and meter bars, the round clock and the placards. The playfield
// is a fixed 1280x720 logical area; the painter scales it to the window.
//
// Every round placard carries the live score ("Ember 1 · 0 Tide") and the round
// number, so a player can always tell where the match stands at a glance.

import { ARENA, BODY, COLORS, TYPEFACE, ROUNDS_NEEDED } from './config.js';

export const VIEW_TITLE = 'title';
export const VIEW_FIGHT = 'play';
export const VIEW_PAUSED = 'paused';
export const VIEW_OVER = 'over';

function roundRect(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function oval(ctx, x, y, rx, ry) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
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
    oval(ctx, 640, 470, 150, 150);
    ctx.fillStyle = COLORS.sun;
    oval(ctx, 640, 470, 62, 62);

    // Drifting clouds.
    ctx.fillStyle = 'rgba(255, 190, 150, 0.16)';
    for (let i = 0; i < 4; i += 1) {
      const cx = ((i * 340 + clock * 12) % 1500) - 110;
      const cy = 90 + i * 42;
      oval(ctx, cx, cy, 90, 16);
      oval(ctx, cx + 55, cy + 8, 60, 13);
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
      oval(ctx, tx, ARENA.floorY - 78, 34, 30);
    }
  }

  function paintFighter(f) {
    const d = f.cast;
    const dir = f.dir;
    const h = f.mode === 'block' ? BODY.crouchH : BODY.h;
    const bob = f.mode === 'idle' ? Math.sin(clock * 3 + f.x * 0.01) * 2 : 0;
    const stepSwing = f.mode === 'walk' ? Math.sin(clock * 12) * 10 : 0;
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
    const tall = h;

    // Tail, behind the body.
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

    // Legs.
    ctx.fillStyle = d.shade;
    const spread = f.mode === 'walk' ? stepSwing : 0;
    ctx.fillRect(-14 + spread * 0.4, -26, 12, 26);
    ctx.fillRect(4 - spread * 0.4, -26, 12, 26);

    // Body.
    ctx.fillStyle = coat;
    roundRect(ctx, -26, top + 18, 52, tall - 44, 16);
    ctx.fill();
    // Belly patch.
    ctx.fillStyle = belly;
    roundRect(ctx, -16, top + 44, 32, tall - 62, 12);
    ctx.fill();

    // Head.
    const headY = top + 8;
    ctx.fillStyle = coat;
    oval(ctx, dir * 6, headY, 24, 22);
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
      // Ear tips.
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
    oval(ctx, dir * 14, headY - 2, 6, 7);
    ctx.fillStyle = '#14101c';
    oval(ctx, dir * 16, headY - 2, 3, 4);

    // Arms, by mode.
    ctx.strokeStyle = coat;
    ctx.lineWidth = 11;
    ctx.lineCap = 'round';
    const armY = top + 44;
    if (f.mode === 'punch') {
      // Front arm extended.
      ctx.beginPath();
      ctx.moveTo(dir * 10, armY);
      ctx.lineTo(dir * 62, armY - 6);
      ctx.stroke();
      ctx.fillStyle = belly;
      oval(ctx, dir * 66, armY - 6, 9, 9);
      // Back arm tucked.
      ctx.beginPath();
      ctx.moveTo(-dir * 8, armY + 4);
      ctx.lineTo(dir * 6, armY + 16);
      ctx.stroke();
    } else if (f.mode === 'kick') {
      // Front leg extended, arms back.
      ctx.strokeStyle = shade;
      ctx.lineWidth = 12;
      ctx.beginPath();
      ctx.moveTo(dir * 8, -30);
      ctx.lineTo(dir * 74, -58);
      ctx.stroke();
      ctx.fillStyle = belly;
      oval(ctx, dir * 78, -58, 10, 8);
      ctx.strokeStyle = coat;
      ctx.lineWidth = 11;
      ctx.beginPath();
      ctx.moveTo(dir * 10, armY);
      ctx.lineTo(-dir * 14, armY + 10);
      ctx.stroke();
    } else if (f.mode === 'special') {
      // Both arms forward, gathering energy.
      ctx.beginPath();
      ctx.moveTo(dir * 10, armY);
      ctx.lineTo(dir * 44, armY - 14);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(dir * 10, armY + 8);
      ctx.lineTo(dir * 44, armY + 2);
      ctx.stroke();
      ctx.fillStyle = d.aura;
      oval(ctx, dir * 52, armY - 6, 12 + Math.sin(clock * 14) * 3, 12 + Math.sin(clock * 14) * 3);
    } else if (f.mode === 'block') {
      // Guard up, crouched.
      ctx.beginPath();
      ctx.moveTo(dir * 8, armY);
      ctx.lineTo(dir * 26, armY - 22);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(dir * 8, armY + 8);
      ctx.lineTo(dir * 24, armY - 8);
      ctx.stroke();
    } else if (f.mode === 'hit') {
      // Recoiling, arms flailing back.
      ctx.beginPath();
      ctx.moveTo(dir * 8, armY);
      ctx.lineTo(-dir * 22, armY - 18);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(dir * 8, armY + 8);
      ctx.lineTo(-dir * 18, armY + 22);
      ctx.stroke();
    } else {
      // Idle / walk guard.
      const swing = f.mode === 'walk' ? Math.sin(clock * 12) * 6 : 0;
      ctx.beginPath();
      ctx.moveTo(dir * 8, armY);
      ctx.lineTo(dir * 26, armY + 6 + swing);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(dir * 8, armY + 10);
      ctx.lineTo(dir * 22, armY + 18 - swing);
      ctx.stroke();
    }
    ctx.restore();
  }

  function paintShots(list) {
    for (const p of list) {
      ctx.save();
      // A short trail behind the shot.
      for (let i = 1; i <= 3; i += 1) {
        ctx.globalAlpha = 0.22 - i * 0.05;
        ctx.fillStyle = p.color;
        oval(ctx, p.x - (p.vx > 0 ? i * 22 : -i * 22), p.y, 26 - i * 5, 18 - i * 4);
      }
      ctx.globalAlpha = 0.3;
      ctx.fillStyle = p.color;
      oval(ctx, p.x, p.y, 40, 30);
      ctx.globalAlpha = 1;
      oval(ctx, p.x, p.y, 22, 16);
      ctx.fillStyle = '#ffffff';
      oval(ctx, p.x + (p.vx > 0 ? 5 : -5), p.y, 9, 7);
      ctx.restore();
    }
  }

  function meterBar(x, y, w, h, frac, fill, flip) {
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    roundRect(ctx, x - 2, y - 2, w + 4, h + 4, 5);
    ctx.fill();
    const fw = Math.max(0, w * frac);
    ctx.fillStyle = fill;
    if (flip) roundRect(ctx, x + w - fw, y, fw, h, 4);
    else roundRect(ctx, x, y, fw, h, 4);
    ctx.fill();
    // Low health flashes red.
    if (frac < 0.3) {
      ctx.fillStyle = `rgba(255, 60, 40, ${0.25 + 0.25 * Math.sin(clock * 8)})`;
      if (flip) roundRect(ctx, x + w - fw, y, fw, h, 4);
      else roundRect(ctx, x, y, fw, h, 4);
      ctx.fill();
    }
  }

  function paintHud(world) {
    const [a, b] = world.pair;
    ctx.textBaseline = 'alphabetic';
    // Health bars.
    ctx.font = `700 22px ${TYPEFACE}`;
    ctx.textAlign = 'left';
    ctx.fillStyle = COLORS.ink;
    ctx.fillText(a.cast.name, 40, 44);
    ctx.textAlign = 'right';
    ctx.fillText(b.cast.name, ARENA.width - 40, 44);
    meterBar(40, 54, 480, 22, a.hp / BODY.maxHp, COLORS.ember, false);
    meterBar(ARENA.width - 520, 54, 480, 22, b.hp / BODY.maxHp, COLORS.tide, true);
    // Round pips.
    for (let i = 0; i < ROUNDS_NEEDED; i += 1) {
      ctx.fillStyle = i < a.rounds ? COLORS.gold : 'rgba(255,255,255,0.25)';
      oval(ctx, 56 + i * 26, 96, 8, 8);
      ctx.fillStyle = i < b.rounds ? COLORS.gold : 'rgba(255,255,255,0.25)';
      oval(ctx, ARENA.width - 56 - i * 26, 96, 8, 8);
    }
    // Clock in the middle.
    ctx.fillStyle = COLORS.shade;
    oval(ctx, ARENA.width / 2, 66, 42, 42);
    ctx.strokeStyle = COLORS.gold;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(ARENA.width / 2, 66, 42, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = COLORS.ink;
    ctx.font = `800 34px ${TYPEFACE}`;
    ctx.textAlign = 'center';
    ctx.fillText(String(Math.ceil(world.clock)), ARENA.width / 2, 78);
    // Energy bars under the health.
    ctx.font = `700 13px ${TYPEFACE}`;
    ctx.textAlign = 'left';
    ctx.fillStyle = COLORS.dim;
    ctx.fillText('METER', 40, 124);
    ctx.textAlign = 'right';
    ctx.fillText('METER', ARENA.width - 40, 124);
    meterBar(40, 130, 300, 10, a.energy / BODY.maxEnergy, a.cast.aura, false);
    meterBar(ARENA.width - 340, 130, 300, 10, b.energy / BODY.maxEnergy, b.cast.aura, true);
    // Special names when the meter is full.
    if (a.energy >= BODY.specialPrice) {
      ctx.fillStyle = a.cast.aura;
      ctx.textAlign = 'left';
      ctx.fillText(`${a.cast.special} READY  [H]`, 348, 158);
    }
    if (b.energy >= BODY.specialPrice) {
      ctx.fillStyle = b.cast.aura;
      ctx.textAlign = 'right';
      ctx.fillText(`[/]  ${b.cast.special} READY`, ARENA.width - 348, 158);
    }
    // Round label.
    ctx.fillStyle = COLORS.dim;
    ctx.font = `700 15px ${TYPEFACE}`;
    ctx.textAlign = 'center';
    ctx.fillText(`ROUND ${world.round}`, ARENA.width / 2, 140);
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
    ctx.fillText(text, ARENA.width / 2, 330);
    ctx.shadowBlur = 0;
    if (sub) {
      ctx.fillStyle = COLORS.ink;
      ctx.font = `700 26px ${TYPEFACE}`;
      ctx.fillText(sub, ARENA.width / 2, 378);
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
    ctx.fillText('EMBER CLASH', ARENA.width / 2, 250);
    ctx.shadowBlur = 0;
    ctx.fillStyle = COLORS.ink;
    ctx.font = `700 30px ${TYPEFACE}`;
    ctx.fillText('Ember the fox  vs  Tide the serpent — first to 2 rounds', ARENA.width / 2, 300);
    ctx.font = `400 22px ${TYPEFACE}`;
    ctx.fillStyle = COLORS.dim;
    ctx.fillText('A two-player fighting game. Same keyboard, two fighters.', ARENA.width / 2, 344);
    // Controls, two columns with short lines so they never run into each other.
    ctx.textAlign = 'left';
    const lx = 200;
    const rx = 780;
    ctx.font = `700 20px ${TYPEFACE}`;
    ctx.fillStyle = COLORS.ember;
    ctx.fillText('PLAYER 1 — EMBER', lx, 420);
    ctx.fillStyle = COLORS.tide;
    ctx.fillText('PLAYER 2 — TIDE', rx, 420);
    ctx.fillStyle = COLORS.ink;
    ctx.font = `400 19px ${TYPEFACE}`;
    ctx.fillText('A / D — move', lx, 452);
    ctx.fillText('W — jump · S — block', lx, 480);
    ctx.fillText('F — punch · G — kick · H — Foxfire', lx, 508);
    ctx.fillText('← / → — move', rx, 452);
    ctx.fillText('↑ — jump · ↓ — block', rx, 480);
    ctx.fillText(', — punch · . — kick · / — Riptide', rx, 508);
    ctx.textAlign = 'center';
    ctx.font = `700 26px ${TYPEFACE}`;
    ctx.fillStyle = Math.sin(clock * 4) > 0 ? COLORS.gold : COLORS.ink;
    ctx.fillText('Press Enter, Space or click to fight', ARENA.width / 2, 580);
    ctx.font = `400 18px ${TYPEFACE}`;
    ctx.fillStyle = COLORS.dim;
    ctx.fillText('P — pause      M — mute      R — restart after a match', ARENA.width / 2, 616);
    if (record && (record.wins1 > 0 || record.wins2 > 0)) {
      ctx.fillText(`Match record — Ember ${record.wins1} : ${record.wins2} Tide`, ARENA.width / 2, 650);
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
        oval(ctx, p.x, p.y, p.size, p.size);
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
