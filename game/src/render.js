// Canvas drawing: a sunset arena over the sea, two original fighters drawn from
// primitives, health and meter bars, the round timer and the banners. The playfield
// is a fixed 1280x720 logical area; the renderer scales it to the window.
//
// Improvement over the first build: every round banner now carries the live
// score ("Ember 1 · 0 Tide") and the round number, so a player can always tell
// where the match stands at a glance.

import { FIELD, FIGHTER, PALETTE, FONT, ROUNDS_TO_WIN } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

function rr(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function ellipse(ctx, x, y, rx, ry) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
}

function mix(hex, target, t) {
  const n = parseInt(hex.slice(1), 16);
  const m = parseInt(target.slice(1), 16);
  const r = Math.round(((n >> 16) & 255) + (((m >> 16) & 255) - ((n >> 16) & 255)) * t);
  const g = Math.round(((n >> 8) & 255) + (((m >> 8) & 255) - ((n >> 8) & 255)) * t);
  const b = Math.round((n & 255) + ((m & 255) - (n & 255)) * t);
  return `rgb(${r},${g},${b})`;
}

/** "Ember 1 · 0 Tide" — the live score, used in the round banners. */
function scoreLine(world) {
  const [a, b] = world.fighters;
  return `${a.def.name} ${a.roundsWon} · ${b.roundsWon} ${b.def.name}`;
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  let particles = [];
  let shake = 0;
  let time = 0;

  function burst(x, y, color, n, speed = 260) {
    for (let i = 0; i < n; i += 1) {
      const a = Math.random() * Math.PI * 2;
      const v = speed * (0.4 + Math.random() * 0.8);
      particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 120, life: 0.45, max: 0.45, color, size: 3 + Math.random() * 5 });
    }
  }

  function drawBackground() {
    const g = ctx.createLinearGradient(0, 0, 0, FIELD.height);
    g.addColorStop(0, PALETTE.skyTop);
    g.addColorStop(0.45, PALETTE.skyMid);
    g.addColorStop(0.75, PALETTE.skyLow);
    g.addColorStop(1, '#3a1c40');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);

    // Sun with a glow, low over the sea.
    ctx.fillStyle = PALETTE.sunGlow;
    ellipse(ctx, 640, 470, 150, 150);
    ctx.fillStyle = PALETTE.sun;
    ellipse(ctx, 640, 470, 62, 62);

    // Drifting clouds.
    ctx.fillStyle = 'rgba(255, 190, 150, 0.16)';
    for (let i = 0; i < 4; i += 1) {
      const cx = ((i * 340 + time * 12) % 1500) - 110;
      const cy = 90 + i * 42;
      ellipse(ctx, cx, cy, 90, 16);
      ellipse(ctx, cx + 55, cy + 8, 60, 13);
    }

    // The sea, with slow waves.
    ctx.fillStyle = PALETTE.sea;
    ctx.fillRect(0, 520, FIELD.width, 200);
    ctx.strokeStyle = PALETTE.seaLight;
    ctx.lineWidth = 3;
    for (let row = 0; row < 4; row += 1) {
      const y = 548 + row * 40;
      ctx.beginPath();
      for (let x = 0; x <= FIELD.width; x += 16) {
        const yy = y + Math.sin(x / 90 + time * 1.4 + row * 1.7) * 5;
        if (x === 0) ctx.moveTo(x, yy);
        else ctx.lineTo(x, yy);
      }
      ctx.stroke();
    }

    // The stone bridge the fight happens on.
    ctx.fillStyle = PALETTE.bridge;
    ctx.fillRect(0, FIELD.groundY, FIELD.width, FIELD.height - FIELD.groundY);
    ctx.fillStyle = PALETTE.bridgeTop;
    ctx.fillRect(0, FIELD.groundY, FIELD.width, 14);
    ctx.fillStyle = PALETTE.bridgeEdge;
    for (let x = 24; x < FIELD.width; x += 96) {
      ctx.fillRect(x, FIELD.groundY + 14, 4, FIELD.height - FIELD.groundY - 14);
    }

    // Torches at both ends, flames flickering.
    for (const tx of [70, FIELD.width - 70]) {
      ctx.fillStyle = '#3a2a1a';
      ctx.fillRect(tx - 4, FIELD.groundY - 64, 8, 64);
      const flick = Math.sin(time * 9 + tx) * 4;
      ctx.fillStyle = PALETTE.torch;
      ctx.beginPath();
      ctx.moveTo(tx - 12, FIELD.groundY - 62);
      ctx.quadraticCurveTo(tx - 16 + flick, FIELD.groundY - 92, tx, FIELD.groundY - 104 - Math.abs(flick));
      ctx.quadraticCurveTo(tx + 16 + flick, FIELD.groundY - 92, tx + 12, FIELD.groundY - 62);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 154, 61, 0.25)';
      ellipse(ctx, tx, FIELD.groundY - 78, 34, 30);
    }
  }

  function drawFighter(f) {
    const d = f.def;
    const dir = f.facing;
    const h = f.state === 'block' ? FIGHTER.crouchHeight : FIGHTER.height;
    const bob = f.state === 'idle' ? Math.sin(time * 3 + f.x * 0.01) * 2 : 0;
    const walkSwing = f.state === 'walk' ? Math.sin(time * 12) * 10 : 0;
    const flash = f.flash > 0;
    // A hit lightens the fighter toward white instead of blanking it out, so the
    // character stays readable in the frame that catches the hit.
    const body = flash ? mix(d.body, '#ffffff', 0.55) : d.body;
    const belly = flash ? mix(d.belly, '#ffffff', 0.55) : d.belly;
    const dark = flash ? mix(d.dark, '#ffffff', 0.55) : d.dark;

    ctx.save();
    ctx.translate(f.x, f.y);
    if (f.state === 'ko') {
      // Lying flat on the bridge.
      ctx.translate(0, -14);
      ctx.rotate(dir * -Math.PI / 2 * 0.92);
    }

    const bodyTop = -h + bob;
    const bodyH = h;

    // Tail, behind the body.
    ctx.fillStyle = d.body;
    ctx.beginPath();
    if (d.id === 'ember') {
      // Bushy fox tail, flicking.
      const wag = Math.sin(time * 5) * 6;
      ctx.moveTo(-dir * 16, bodyTop + 46);
      ctx.quadraticCurveTo(-dir * 66, bodyTop + 30 + wag, -dir * 58, bodyTop + 6 + wag);
      ctx.quadraticCurveTo(-dir * 30, bodyTop + 18, -dir * 14, bodyTop + 30);
    } else {
      // Serpent tail, curling on the ground.
      const wag = Math.sin(time * 4) * 5;
      ctx.moveTo(-dir * 14, bodyTop + bodyH - 8);
      ctx.quadraticCurveTo(-dir * 70, bodyTop + bodyH - 2 + wag, -dir * 62, bodyTop + bodyH - 34 + wag);
      ctx.quadraticCurveTo(-dir * 34, bodyTop + bodyH - 22, -dir * 12, bodyTop + bodyH - 26);
    }
    ctx.closePath();
    ctx.fill();

    // Legs.
    ctx.fillStyle = d.dark;
    const legSpread = f.state === 'walk' ? walkSwing : 0;
    ctx.fillRect(-14 + legSpread * 0.4, -26, 12, 26);
    ctx.fillRect(4 - legSpread * 0.4, -26, 12, 26);

    // Body.
    ctx.fillStyle = body;
    rr(ctx, -26, bodyTop + 18, 52, bodyH - 44, 16);
    ctx.fill();
    // Belly patch.
    ctx.fillStyle = belly;
    rr(ctx, -16, bodyTop + 44, 32, bodyH - 62, 12);
    ctx.fill();

    // Head.
    const headY = bodyTop + 8;
    ctx.fillStyle = body;
    ellipse(ctx, dir * 6, headY, 24, 22);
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
      ctx.fillStyle = d.dark;
      ctx.beginPath();
      ctx.moveTo(dir * 6 - 17, headY - 18);
      ctx.lineTo(dir * 6 - 21, headY - 34);
      ctx.lineTo(dir * 6 - 8, headY - 22);
      ctx.closePath();
      ctx.fill();
    } else {
      // Serpent fin crest.
      ctx.fillStyle = d.accent;
      ctx.beginPath();
      ctx.moveTo(dir * 6 - 18, headY - 8);
      ctx.quadraticCurveTo(dir * 6 - 6, headY - 42, dir * 6 + 16, headY - 16);
      ctx.quadraticCurveTo(dir * 6 + 2, headY - 22, dir * 6 - 18, headY - 8);
      ctx.closePath();
      ctx.fill();
    }

    // Eye, looking toward the foe.
    ctx.fillStyle = '#ffffff';
    ellipse(ctx, dir * 14, headY - 2, 6, 7);
    ctx.fillStyle = '#14101c';
    ellipse(ctx, dir * 16, headY - 2, 3, 4);

    // Arms, by state.
    ctx.strokeStyle = body;
    ctx.lineWidth = 11;
    ctx.lineCap = 'round';
    const armY = bodyTop + 44;
    if (f.state === 'punch') {
      // Front arm extended.
      ctx.beginPath();
      ctx.moveTo(dir * 10, armY);
      ctx.lineTo(dir * 62, armY - 6);
      ctx.stroke();
      ctx.fillStyle = belly;
      ellipse(ctx, dir * 66, armY - 6, 9, 9);
      // Back arm tucked.
      ctx.beginPath();
      ctx.moveTo(-dir * 8, armY + 4);
      ctx.lineTo(dir * 6, armY + 16);
      ctx.stroke();
    } else if (f.state === 'kick') {
      // Front leg extended, arms back.
      ctx.strokeStyle = dark;
      ctx.lineWidth = 12;
      ctx.beginPath();
      ctx.moveTo(dir * 8, -30);
      ctx.lineTo(dir * 74, -58);
      ctx.stroke();
      ctx.fillStyle = belly;
      ellipse(ctx, dir * 78, -58, 10, 8);
      ctx.strokeStyle = body;
      ctx.lineWidth = 11;
      ctx.beginPath();
      ctx.moveTo(dir * 10, armY);
      ctx.lineTo(-dir * 14, armY + 10);
      ctx.stroke();
    } else if (f.state === 'special') {
      // Both arms forward, gathering energy.
      ctx.beginPath();
      ctx.moveTo(dir * 10, armY);
      ctx.lineTo(dir * 44, armY - 14);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(dir * 10, armY + 8);
      ctx.lineTo(dir * 44, armY + 2);
      ctx.stroke();
      ctx.fillStyle = d.glow;
      ellipse(ctx, dir * 52, armY - 6, 12 + Math.sin(time * 14) * 3, 12 + Math.sin(time * 14) * 3);
    } else if (f.state === 'block') {
      // Guard up, crouched.
      ctx.beginPath();
      ctx.moveTo(dir * 8, armY);
      ctx.lineTo(dir * 26, armY - 22);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(dir * 8, armY + 8);
      ctx.lineTo(dir * 24, armY - 8);
      ctx.stroke();
    } else if (f.state === 'hit') {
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
      const swing = f.state === 'walk' ? Math.sin(time * 12) * 6 : 0;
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

  function drawProjectiles(projectiles) {
    for (const p of projectiles) {
      ctx.save();
      // A short trail behind the shot.
      for (let i = 1; i <= 3; i += 1) {
        ctx.globalAlpha = 0.22 - i * 0.05;
        ctx.fillStyle = p.color;
        ellipse(ctx, p.x - (p.vx > 0 ? i * 22 : -i * 22), p.y, 26 - i * 5, 18 - i * 4);
      }
      ctx.globalAlpha = 0.3;
      ctx.fillStyle = p.color;
      ellipse(ctx, p.x, p.y, 40, 30);
      ctx.globalAlpha = 1;
      ellipse(ctx, p.x, p.y, 22, 16);
      ctx.fillStyle = '#ffffff';
      ellipse(ctx, p.x + (p.vx > 0 ? 5 : -5), p.y, 9, 7);
      ctx.restore();
    }
  }

  function bar(x, y, w, h, frac, fill, flip) {
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    rr(ctx, x - 2, y - 2, w + 4, h + 4, 5);
    ctx.fill();
    const fw = Math.max(0, w * frac);
    ctx.fillStyle = fill;
    if (flip) rr(ctx, x + w - fw, y, fw, h, 4);
    else rr(ctx, x, y, fw, h, 4);
    ctx.fill();
    // Low health flashes red.
    if (frac < 0.3) {
      ctx.fillStyle = `rgba(255, 60, 40, ${0.25 + 0.25 * Math.sin(time * 8)})`;
      if (flip) rr(ctx, x + w - fw, y, fw, h, 4);
      else rr(ctx, x, y, fw, h, 4);
      ctx.fill();
    }
  }

  function drawHUD(world) {
    const [a, b] = world.fighters;
    ctx.textBaseline = 'alphabetic';
    // Health bars.
    ctx.font = `700 22px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillStyle = PALETTE.text;
    ctx.fillText(a.def.name, 40, 44);
    ctx.textAlign = 'right';
    ctx.fillText(b.def.name, FIELD.width - 40, 44);
    bar(40, 54, 480, 22, a.health / FIGHTER.maxHealth, PALETTE.p1, false);
    bar(FIELD.width - 520, 54, 480, 22, b.health / FIGHTER.maxHealth, PALETTE.p2, true);
    // Round pips.
    for (let i = 0; i < ROUNDS_TO_WIN; i += 1) {
      ctx.fillStyle = i < a.roundsWon ? PALETTE.gold : 'rgba(255,255,255,0.25)';
      ellipse(ctx, 56 + i * 26, 96, 8, 8);
      ctx.fillStyle = i < b.roundsWon ? PALETTE.gold : 'rgba(255,255,255,0.25)';
      ellipse(ctx, FIELD.width - 56 - i * 26, 96, 8, 8);
    }
    // Timer in the middle.
    ctx.fillStyle = PALETTE.panel;
    ellipse(ctx, FIELD.width / 2, 66, 42, 42);
    ctx.strokeStyle = PALETTE.gold;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(FIELD.width / 2, 66, 42, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = PALETTE.text;
    ctx.font = `800 34px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(String(Math.ceil(world.timer)), FIELD.width / 2, 78);
    // Meter bars under the health.
    ctx.font = `700 13px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('METER', 40, 124);
    ctx.textAlign = 'right';
    ctx.fillText('METER', FIELD.width - 40, 124);
    bar(40, 130, 300, 10, a.meter / FIGHTER.maxMeter, a.def.glow, false);
    bar(FIELD.width - 340, 130, 300, 10, b.meter / FIGHTER.maxMeter, b.def.glow, true);
    // Special names when the meter is full.
    if (a.meter >= FIGHTER.specialCost) {
      ctx.fillStyle = a.def.glow;
      ctx.textAlign = 'left';
      ctx.fillText(`${a.def.specialName} READY  [H]`, 348, 158);
    }
    if (b.meter >= FIGHTER.specialCost) {
      ctx.fillStyle = b.def.glow;
      ctx.textAlign = 'right';
      ctx.fillText(`[/]  ${b.def.specialName} READY`, FIELD.width - 348, 158);
    }
    // Round label.
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `700 15px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(`ROUND ${world.round}`, FIELD.width / 2, 140);
  }

  function banner(text, sub, color) {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(10, 8, 20, 0.45)';
    ctx.fillRect(0, 250, FIELD.width, 150);
    ctx.fillStyle = color ?? PALETTE.gold;
    ctx.font = `900 92px ${FONT}`;
    ctx.shadowColor = 'rgba(0,0,0,0.6)';
    ctx.shadowBlur = 18;
    ctx.fillText(text, FIELD.width / 2, 330);
    ctx.shadowBlur = 0;
    if (sub) {
      ctx.fillStyle = PALETTE.text;
      ctx.font = `700 26px ${FONT}`;
      ctx.fillText(sub, FIELD.width / 2, 378);
    }
    ctx.restore();
  }

  function drawTitle(record) {
    ctx.fillStyle = 'rgba(10, 8, 20, 0.38)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.gold;
    ctx.font = `900 110px ${FONT}`;
    ctx.shadowColor = 'rgba(255, 122, 47, 0.55)';
    ctx.shadowBlur = 30;
    ctx.fillText('EMBER CLASH', FIELD.width / 2, 250);
    ctx.shadowBlur = 0;
    ctx.fillStyle = PALETTE.text;
    ctx.font = `700 30px ${FONT}`;
    ctx.fillText('Ember the fox  vs  Tide the serpent — first to 2 rounds', FIELD.width / 2, 300);
    ctx.font = `400 22px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('A two-player fighting game. Same keyboard, two fighters.', FIELD.width / 2, 344);
    // Controls, two columns with short lines so they never run into each other.
    ctx.textAlign = 'left';
    const lx = 200;
    const rx = 780;
    ctx.font = `700 20px ${FONT}`;
    ctx.fillStyle = PALETTE.p1;
    ctx.fillText('PLAYER 1 — EMBER', lx, 420);
    ctx.fillStyle = PALETTE.p2;
    ctx.fillText('PLAYER 2 — TIDE', rx, 420);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `400 19px ${FONT}`;
    ctx.fillText('A / D — move', lx, 452);
    ctx.fillText('W — jump · S — block', lx, 480);
    ctx.fillText('F — punch · G — kick · H — Foxfire', lx, 508);
    ctx.fillText('← / → — move', rx, 452);
    ctx.fillText('↑ — jump · ↓ — block', rx, 480);
    ctx.fillText(', — punch · . — kick · / — Riptide', rx, 508);
    ctx.textAlign = 'center';
    ctx.font = `700 26px ${FONT}`;
    ctx.fillStyle = Math.sin(time * 4) > 0 ? PALETTE.gold : PALETTE.text;
    ctx.fillText('Press Enter, Space or click to fight', FIELD.width / 2, 580);
    ctx.font = `400 18px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('P — pause      M — mute      R — restart after a match', FIELD.width / 2, 616);
    if (record && (record.wins1 > 0 || record.wins2 > 0)) {
      ctx.fillText(`Match record — Ember ${record.wins1} : ${record.wins2} Tide`, FIELD.width / 2, 650);
    }
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(10, 8, 20, 0.6)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    banner('PAUSED', 'Press P or Enter to keep fighting');
  }

  function drawOver(world) {
    const w = world.matchWinner;
    const name = w >= 0 ? world.fighters[w].def.name : '';
    const sub = w >= 0 ? `${world.fighters[w].def.title} takes the match · ${scoreLine(world)}` : 'A draw';
    banner(w >= 0 ? `${name} WINS` : 'DRAW', `${sub} — press Enter or R for a rematch`, w === 0 ? PALETTE.p1 : PALETTE.p2);
  }

  return {
    burst(x, y, color, n, speed) {
      burst(x, y, color, n, speed);
    },
    shake(amount) {
      shake = Math.max(shake, amount);
    },
    /** Paint one frame. `screen` is one of the SCREEN_* constants. */
    draw(world, screen, record) {
      const scale = Math.min(canvas.width / FIELD.width, canvas.height / FIELD.height);
      const ox = (canvas.width - FIELD.width * scale) / 2;
      const oy = (canvas.height - FIELD.height * scale) / 2;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.setTransform(scale, 0, 0, scale, ox, oy);
      time += 1 / 60;

      // Particles age every frame.
      for (const p of particles) {
        p.x += p.vx / 60;
        p.y += p.vy / 60;
        p.vy += 500 / 60;
        p.life -= 1 / 60;
      }
      particles = particles.filter((p) => p.life > 0);
      if (shake > 0.2) shake *= 0.88;
      else shake = 0;
      const shx = shake > 0 ? (Math.random() - 0.5) * shake : 0;
      const shy = shake > 0 ? (Math.random() - 0.5) * shake : 0;

      ctx.save();
      ctx.translate(shx, shy);
      drawBackground();
      for (const f of world.fighters) drawFighter(f);
      drawProjectiles(world.projectiles);
      for (const p of particles) {
        ctx.globalAlpha = Math.max(0, p.life / p.max);
        ctx.fillStyle = p.color;
        ellipse(ctx, p.x, p.y, p.size, p.size);
      }
      ctx.globalAlpha = 1;
      ctx.restore();

      drawHUD(world);

      if (screen === SCREEN_TITLE) drawTitle(record);
      else if (screen === SCREEN_PAUSED) drawPaused();
      else if (screen === SCREEN_OVER) drawOver(world);
      else if (world.phase === 'intro') {
        // Round banner with the live score, so the match state is clear at a glance.
        banner(`ROUND ${world.round}`, `${scoreLine(world)} · first to ${ROUNDS_TO_WIN} rounds`);
      } else if (world.phase === 'roundEnd') {
        if (world.winner >= 0) {
          const name = world.fighters[world.winner].def.name;
          banner('K.O.!', `${name} takes round ${world.round} · ${scoreLine(world)}`, world.winner === 0 ? PALETTE.p1 : PALETTE.p2);
        } else {
          banner('DRAW', `Round ${world.round} is replayed · ${scoreLine(world)}`);
        }
      } else if (world.phase === 'matchEnd') {
        drawOver(world);
      } else if (world.phase === 'fight' && world.phaseTime < 0.7) {
        banner('FIGHT!', `Round ${world.round} · ${scoreLine(world)}`);
      }
    },
  };
}
