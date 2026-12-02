// All sound is synthesised with WebAudio: an engine hum that follows speed,
// a skid noise, countdown beeps and a finish fanfare. No audio files.
import { clamp } from './rng.js';

export function createAudio() {
  let ctx = null;
  let engineOsc = null;
  let engineOsc2 = null;
  let engineGain = null;
  let skidSrc = null;
  let skidGain = null;
  let muted = false;
  let started = false;

  function ensure() {
    if (started) {
      if (ctx && ctx.state === 'suspended') ctx.resume();
      return;
    }
    started = true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      ctx = new AC();
      engineOsc = ctx.createOscillator();
      engineOsc.type = 'sawtooth';
      engineOsc.frequency.value = 60;
      engineOsc2 = ctx.createOscillator();
      engineOsc2.type = 'square';
      engineOsc2.frequency.value = 90;
      engineGain = ctx.createGain();
      engineGain.gain.value = 0;
      const low = ctx.createBiquadFilter();
      low.type = 'lowpass';
      low.frequency.value = 900;
      engineOsc.connect(low);
      engineOsc2.connect(low);
      low.connect(engineGain);
      engineGain.connect(ctx.destination);
      engineOsc.start();
      engineOsc2.start();

      const len = ctx.sampleRate * 1;
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
      skidSrc = ctx.createBufferSource();
      skidSrc.buffer = buf;
      skidSrc.loop = true;
      const band = ctx.createBiquadFilter();
      band.type = 'bandpass';
      band.frequency.value = 1100;
      band.Q.value = 0.8;
      skidGain = ctx.createGain();
      skidGain.gain.value = 0;
      skidSrc.connect(band);
      band.connect(skidGain);
      skidGain.connect(ctx.destination);
      skidSrc.start();
    } catch {
      ctx = null;
    }
  }

  function tone(freq, dur, type, vol, when) {
    if (!ctx || muted) return;
    const t = ctx.currentTime + (when || 0);
    const osc = ctx.createOscillator();
    osc.type = type || 'sine';
    osc.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + dur + 0.05);
  }

  return {
    ensure,
    toggleMute() {
      muted = !muted;
      if (engineGain) engineGain.gain.value = muted ? 0 : engineGain.gain.value;
      if (skidGain) skidGain.gain.value = 0;
      return muted;
    },
    get muted() {
      return muted;
    },
    /** Engine pitch and volume follow speed; called every frame while racing. */
    setEngine(speedRatio, drifting, racing) {
      if (!ctx || muted) return;
      const target = racing ? 0.045 + speedRatio * 0.075 : 0;
      engineGain.gain.setTargetAtTime(target, ctx.currentTime, 0.08);
      const f = 55 + speedRatio * 165 + (drifting ? 18 : 0);
      engineOsc.frequency.setTargetAtTime(f, ctx.currentTime, 0.05);
      engineOsc2.frequency.setTargetAtTime(f * 1.5, ctx.currentTime, 0.05);
      skidGain.gain.setTargetAtTime(drifting && racing ? 0.05 : 0, ctx.currentTime, 0.06);
    },
    beep(final) {
      ensure();
      tone(final ? 880 : 440, final ? 0.5 : 0.18, 'square', 0.12);
    },
    click() {
      ensure();
      tone(660, 0.06, 'sine', 0.06);
    },
    boost() {
      ensure();
      tone(300, 0.25, 'sawtooth', 0.08);
      tone(600, 0.3, 'sawtooth', 0.06, 0.08);
    },
    fanfare() {
      ensure();
      const notes = [523, 659, 784, 1047];
      notes.forEach((n, i) => tone(n, 0.35, 'triangle', 0.14, i * 0.13));
      tone(1319, 0.6, 'triangle', 0.12, 0.55);
    },
    thud() {
      ensure();
      tone(90, 0.15, 'sine', 0.18);
    },
  };
}
