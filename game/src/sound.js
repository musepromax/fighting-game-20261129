// Synthesised sound effects, no audio files: short oscillator blips through the
// Web Audio API. Everything is guarded, so a browser without audio (or a headless
// screenshot run) plays the game silently instead of crashing.
//
// Shape of the code: every effect is one spec — { f, d, type, g, to } — and one
// shared player reads the spec. An effect is one row in the table below.

export function newSound() {
  let ctx = null;
  let muted = false;

  function audio() {
    if (ctx) return ctx;
    try {
      const AC = window.AudioContext ?? window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    } catch {
      return null;
    }
    return ctx;
  }

  function play(spec) {
    if (muted) return;
    const ac = audio();
    if (!ac) return;
    try {
      if (ac.state === 'suspended') void ac.resume();
      const osc = ac.createOscillator();
      const g = ac.createGain();
      osc.type = spec.type;
      osc.frequency.setValueAtTime(spec.f, ac.currentTime);
      if (spec.to) osc.frequency.exponentialRampToValueAtTime(spec.to, ac.currentTime + spec.d);
      g.gain.setValueAtTime(spec.g, ac.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + spec.d);
      osc.connect(g);
      g.connect(ac.destination);
      osc.start();
      osc.stop(ac.currentTime + spec.d);
    } catch {
      // Audio is decoration; never let it break the game.
    }
  }

  const SPECS = {
    punch: { f: 180, d: 0.08, type: 'square', g: 0.12, to: 90 },
    kick: { f: 120, d: 0.12, type: 'square', g: 0.16, to: 55 },
    block: { f: 320, d: 0.05, type: 'triangle', g: 0.08, to: 260 },
    jump: { f: 280, d: 0.12, type: 'sine', g: 0.08, to: 560 },
    special: { f: 420, d: 0.3, type: 'sawtooth', g: 0.1, to: 1200 },
    ko: { f: 220, d: 0.7, type: 'sawtooth', g: 0.16, to: 40 },
    round: { f: 520, d: 0.15, type: 'sine', g: 0.1, to: 780 },
  };

  const api = {
    toggleMute() {
      muted = !muted;
      return muted;
    },
    isMuted() { return muted; },
  };
  for (const [name, spec] of Object.entries(SPECS)) {
    api[name] = () => play(spec);
  }
  return api;
}
