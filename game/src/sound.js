// Synthesised sound effects, no audio files: short oscillator blips through the
// Web Audio API. Everything is guarded, so a browser without audio (or a headless
// screenshot run) plays the game silently instead of crashing.

export function createSound() {
  let ctx = null;
  let muted = false;

  function ensure() {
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

  function tone(freq, dur, type, gain, slideTo) {
    if (muted) return;
    const ac = ensure();
    if (!ac) return;
    try {
      if (ac.state === 'suspended') void ac.resume();
      const osc = ac.createOscillator();
      const g = ac.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, ac.currentTime);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, ac.currentTime + dur);
      g.gain.setValueAtTime(gain, ac.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + dur);
      osc.connect(g);
      g.connect(ac.destination);
      osc.start();
      osc.stop(ac.currentTime + dur);
    } catch {
      // Audio is decoration; never let it break the game.
    }
  }

  return {
    punch() { tone(180, 0.08, 'square', 0.12, 90); },
    kick() { tone(120, 0.12, 'square', 0.16, 55); },
    block() { tone(320, 0.05, 'triangle', 0.08, 260); },
    jump() { tone(280, 0.12, 'sine', 0.08, 560); },
    special() { tone(420, 0.3, 'sawtooth', 0.1, 1200); },
    ko() { tone(220, 0.7, 'sawtooth', 0.16, 40); },
    round() { tone(520, 0.15, 'sine', 0.1, 780); },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    isMuted() { return muted; },
  };
}
