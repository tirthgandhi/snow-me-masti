// Procedural Web Audio for SNOW ME MASTI. No audio files are shipped:
// music, wind, carving, boost and UI feedback are all synthesized live.

const NOTE = Object.freeze({
  C2: 65.41, D2: 73.42, E2: 82.41, F2: 87.31, G2: 98.0, A2: 110.0, Bb2: 116.54, B2: 123.47,
  C3: 130.81, D3: 146.83, E3: 164.81, F3: 174.61, G3: 196.0, A3: 220.0, Bb3: 233.08, B3: 246.94,
  C4: 261.63, D4: 293.66, E4: 329.63, F4: 349.23, G4: 392.0, A4: 440.0, Bb4: 466.16, B4: 493.88,
  C5: 523.25, D5: 587.33, E5: 659.25, F5: 698.46, G5: 783.99, A5: 880.0, B5: 987.77, C6: 1046.5, D6: 1174.66, E6: 1318.51,
});

// Four bars each, a bright winter-synth progression: Am -> F -> C -> G.
const PROGRESSION = [
  { bass: NOTE.A2, chord: [NOTE.A3, NOTE.C4, NOTE.E4], arp: [NOTE.A4, NOTE.C5, NOTE.E5, NOTE.C5, NOTE.A4, NOTE.E5, NOTE.C5, NOTE.G5] },
  { bass: NOTE.F2, chord: [NOTE.F3, NOTE.A3, NOTE.C4], arp: [NOTE.A4, NOTE.C5, NOTE.F5, NOTE.C5, NOTE.A4, NOTE.F5, NOTE.C5, NOTE.A5] },
  { bass: NOTE.C3, chord: [NOTE.C3, NOTE.E3, NOTE.G3], arp: [NOTE.G4, NOTE.C5, NOTE.E5, NOTE.C5, NOTE.G4, NOTE.E5, NOTE.C5, NOTE.G5] },
  { bass: NOTE.G2, chord: [NOTE.G3, NOTE.B3, NOTE.D4], arp: [NOTE.B4, NOTE.D5, NOTE.G5, NOTE.D5, NOTE.B4, NOTE.G5, NOTE.D5, NOTE.B5] },
];

const BPM = 102;
const STEP_DUR = 60 / BPM / 4; // sixteenth note
const STEPS_PER_BAR = 16;

function midiToFreq(midi) {
  return 440 * 2 ** ((midi - 69) / 12);
}

class GameAudio {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.musicBus = null;
    this.sfxBus = null;
    this.reverb = null;
    this.noiseBuffer = null;
    this.volumes = { master: 80, music: 55, effects: 85 };
    this.duckMusic = false;
    this.musicTimer = null;
    this.nextNoteTime = 0;
    this.step = 0;
    this.musicStarted = false;
    this.ride = null;
    this.ready = false;
  }

  ensure() {
    if (typeof window === "undefined") return null;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      this.ctx = new AudioCtx({ latencyHint: "interactive" });
      this.master = this.ctx.createGain();
      this.musicBus = this.ctx.createGain();
      this.sfxBus = this.ctx.createGain();
      this.musicBus.connect(this.master);
      this.sfxBus.connect(this.master);
      this.master.connect(this.ctx.destination);
      this.master.gain.value = this.volumeToGain(this.volumes.master);
      this.musicBus.gain.value = this.musicGainTarget();
      this.sfxBus.gain.value = this.volumeToGain(this.volumes.effects);
      this.noiseBuffer = this.makeNoiseBuffer(2.2);
      this.ready = true;
    }
    if (this.ctx.state === "suspended") this.ctx.resume().catch(() => {});
    return this.ctx;
  }

  volumeToGain(value) {
    const v = Math.max(0, Math.min(100, Number(value) || 0)) / 100;
    return v <= 0 ? 0 : v ** 1.7;
  }

  musicGainTarget() {
    return this.volumeToGain(this.volumes.music) * (this.duckMusic ? 0.5 : 1);
  }

  setVolumes({ master, music, effects } = {}) {
    if (Number.isFinite(master)) this.volumes.master = master;
    if (Number.isFinite(music)) this.volumes.music = music;
    if (Number.isFinite(effects)) this.volumes.effects = effects;
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(this.volumeToGain(this.volumes.master), t, 0.04);
    this.sfxBus.gain.setTargetAtTime(this.volumeToGain(this.volumes.effects), t, 0.04);
    this.musicBus.gain.setTargetAtTime(this.musicGainTarget(), t, 0.08);
  }

  setDucking(ducking) {
    if (this.duckMusic === ducking) return;
    this.duckMusic = ducking;
    if (this.ctx) {
      this.musicBus.gain.setTargetAtTime(this.musicGainTarget(), this.ctx.currentTime, 0.25);
    }
  }

  makeNoiseBuffer(seconds = 2) {
    const length = Math.floor(this.ctx.sampleRate * seconds);
    const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let b0 = 0; let b1 = 0; let b2 = 0;
    for (let i = 0; i < length; i += 1) {
      const white = Math.random() * 2 - 1;
      // Cheap pink-ish filtering keeps snow/wind noise soft on the ears.
      b0 = 0.99765 * b0 + white * 0.099046;
      b1 = 0.963 * b1 + white * 0.2965164;
      b2 = 0.57 * b2 + white * 1.0526913;
      data[i] = (b0 + b1 + b2 + white * 0.1848) * 0.22;
    }
    return buffer;
  }

  // ---------- Music ----------

  startMusic() {
    const ctx = this.ensure();
    if (!ctx || this.musicStarted) return;
    this.musicStarted = true;
    this.nextNoteTime = ctx.currentTime + 0.12;
    this.step = 0;
    this.musicTimer = window.setInterval(() => this.scheduleMusic(), 60);
    if (ctx.state === "suspended") {
      const resume = () => {
        if (ctx.state === "running") {
          this.nextNoteTime = ctx.currentTime + 0.1;
          window.removeEventListener("pointerdown", resume);
          window.removeEventListener("keydown", resume);
        }
      };
      window.addEventListener("pointerdown", resume, { passive: true });
      window.addEventListener("keydown", resume);
    }
  }

  stopMusic() {
    if (this.musicTimer) window.clearInterval(this.musicTimer);
    this.musicTimer = null;
    this.musicStarted = false;
  }

  scheduleMusic() {
    const ctx = this.ctx;
    if (!ctx) return;
    if (this.volumes.music <= 0 || ctx.state !== "running") {
      this.nextNoteTime = ctx.currentTime + 0.08;
      return;
    }
    // If the tab was backgrounded or the timer stalled, skip ahead instead of bursting.
    if (this.nextNoteTime < ctx.currentTime - 0.25) this.nextNoteTime = ctx.currentTime + 0.05;
    while (this.nextNoteTime < ctx.currentTime + 0.2) {
      this.scheduleStep(this.step, this.nextNoteTime);
      this.nextNoteTime += STEP_DUR;
      this.step += 1;
    }
  }

  scheduleStep(step, time) {
    const bar = Math.floor(step / STEPS_PER_BAR) % PROGRESSION.length;
    const s = step % STEPS_PER_BAR;
    const chord = PROGRESSION[bar];

    if (s === 0) {
      this.playPad(chord.chord, time, STEP_DUR * STEPS_PER_BAR * 0.98);
    }
    // Kick on 1, 2-and, 3, 4-and style pattern (four on the floor + pickup).
    if (s === 0 || s === 4 || s === 8 || s === 12 || s === 14) this.playKick(time, s === 14 ? 0.25 : 0.5);
    if (s === 4 || s === 12) this.playClap(time, 0.2);
    if (s % 2 === 0) this.playHat(time, s % 4 === 2 ? 0.14 : 0.07);
    // Bass line: pulsing eighths with an octave jump.
    if (s % 2 === 0) {
      const freq = s % 8 === 6 ? chord.bass * 2 : chord.bass;
      this.playBass(freq, time, STEP_DUR * 1.7);
    }
    // Sparkling arp enters after the first bar.
    if (step >= 16 && s % 2 === 0) {
      const freq = chord.arp[(s / 2) % chord.arp.length];
      this.playPluck(freq * 2, time, 0.09 + (s % 4 === 0 ? 0.03 : 0));
    }
  }

  playPad(frequencies, time, duration) {
    const ctx = this.ctx;
    const gain = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(650, time);
    filter.frequency.linearRampToValueAtTime(1500, time + duration * 0.5);
    filter.frequency.linearRampToValueAtTime(600, time + duration);
    filter.Q.value = 0.7;
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(0.085, time + duration * 0.22);
    gain.gain.linearRampToValueAtTime(0.0001, time + duration);
    filter.connect(gain).connect(this.musicBus);

    for (const freq of frequencies) {
      for (const detune of [-6, 7]) {
        const osc = ctx.createOscillator();
        osc.type = detune < 0 ? "sawtooth" : "triangle";
        osc.frequency.value = freq;
        osc.detune.value = detune;
        osc.connect(filter);
        osc.start(time);
        osc.stop(time + duration + 0.05);
      }
    }
  }

  playKick(time, amount = 0.5) {
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(150, time);
    osc.frequency.exponentialRampToValueAtTime(44, time + 0.12);
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(amount, time + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.2);
    osc.connect(gain).connect(this.musicBus);
    osc.start(time);
    osc.stop(time + 0.22);
  }

  playClap(time, amount = 0.2) {
    const ctx = this.ctx;
    const source = ctx.createBufferSource();
    source.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = 1700;
    filter.Q.value = 1.1;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(amount, time);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.14);
    source.connect(filter).connect(gain).connect(this.musicBus);
    source.start(time, Math.random());
    source.stop(time + 0.16);
  }

  playHat(time, amount = 0.1) {
    const ctx = this.ctx;
    const source = ctx.createBufferSource();
    source.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = "highpass";
    filter.frequency.value = 7000;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(amount, time);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.05);
    source.connect(filter).connect(gain).connect(this.musicBus);
    source.start(time, Math.random());
    source.stop(time + 0.06);
  }

  playBass(freq, time, duration) {
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    const sub = ctx.createOscillator();
    const gain = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    osc.type = "sawtooth";
    sub.type = "sine";
    osc.frequency.value = freq;
    sub.frequency.value = freq / 2;
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(560, time);
    filter.frequency.exponentialRampToValueAtTime(180, time + duration);
    filter.Q.value = 3;
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(0.2, time + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + duration);
    osc.connect(filter);
    sub.connect(filter);
    filter.connect(gain).connect(this.musicBus);
    osc.start(time);
    sub.start(time);
    osc.stop(time + duration + 0.02);
    sub.stop(time + duration + 0.02);
  }

  playPluck(freq, time, amount = 0.1) {
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(amount, time + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.32);
    osc.connect(gain).connect(this.musicBus);
    osc.start(time);
    osc.stop(time + 0.34);
  }

  // ---------- One-shot sound effects ----------

  tone({ freq, endFreq = freq, type = "sine", duration = 0.18, amount = 0.2, delay = 0, bus = null }) {
    const ctx = this.ensure();
    if (!ctx || ctx.state !== "running" || this.volumes.effects <= 0) return;
    const start = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, freq), start);
    if (endFreq !== freq) osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), start + duration);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(amount, start + Math.min(0.02, duration * 0.25));
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    osc.connect(gain).connect(bus || this.sfxBus);
    osc.start(start);
    osc.stop(start + duration + 0.03);
  }

  noise({ duration = 0.3, amount = 0.2, from = 400, to = 2400, q = 1, type = "bandpass", delay = 0 }) {
    const ctx = this.ensure();
    if (!ctx || ctx.state !== "running" || this.volumes.effects <= 0) return;
    const start = ctx.currentTime + delay;
    const source = ctx.createBufferSource();
    source.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.Q.value = q;
    filter.frequency.setValueAtTime(from, start);
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, to), start + duration);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(amount, start + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    source.connect(filter).connect(gain).connect(this.sfxBus);
    source.start(start, Math.random());
    source.stop(start + duration + 0.03);
  }

  ui(kind = "click") {
    switch (kind) {
      case "hover": this.tone({ freq: 880, type: "sine", duration: 0.045, amount: 0.035 }); break;
      case "confirm": this.tone({ freq: 660, type: "triangle", duration: 0.09, amount: 0.12 }); this.tone({ freq: 990, type: "triangle", duration: 0.14, amount: 0.1, delay: 0.07 }); break;
      case "error": this.tone({ freq: 220, endFreq: 130, type: "square", duration: 0.2, amount: 0.08 }); break;
      case "purchase": [660, 880, 1320].forEach((freq, i) => this.tone({ freq, type: "triangle", duration: 0.16, amount: 0.12, delay: i * 0.07 })); break;
      case "equip": this.tone({ freq: 520, endFreq: 780, type: "sine", duration: 0.14, amount: 0.12 }); break;
      default: this.tone({ freq: 620, endFreq: 760, type: "sine", duration: 0.06, amount: 0.08 }); break;
    }
  }

  countdownBeep(final = false) {
    this.tone({ freq: final ? 1320 : 660, type: "triangle", duration: final ? 0.5 : 0.18, amount: final ? 0.28 : 0.22 });
    if (final) this.tone({ freq: 1980, type: "sine", duration: 0.5, amount: 0.12, delay: 0.03 });
  }

  jump() {
    this.tone({ freq: 240, endFreq: 640, type: "sine", duration: 0.18, amount: 0.18 });
    this.noise({ duration: 0.16, amount: 0.14, from: 1400, to: 3200, q: 1.4 });
  }

  land() {
    this.tone({ freq: 130, endFreq: 48, type: "sine", duration: 0.2, amount: 0.3 });
    this.noise({ duration: 0.24, amount: 0.2, from: 900, to: 200, q: 0.8 });
  }

  boost() {
    this.noise({ duration: 0.55, amount: 0.26, from: 300, to: 3400, q: 1.5 });
    this.tone({ freq: 180, endFreq: 720, type: "sawtooth", duration: 0.45, amount: 0.11 });
    this.tone({ freq: 1200, endFreq: 2400, type: "sine", duration: 0.3, amount: 0.07, delay: 0.04 });
  }

  collide(intensity = 1) {
    const amount = Math.min(0.35, 0.16 + intensity * 0.14);
    this.tone({ freq: 140, endFreq: 50, type: "sine", duration: 0.22, amount });
    this.noise({ duration: 0.18, amount: amount * 0.8, from: 500, to: 140, q: 0.7 });
  }

  checkpoint() {
    this.tone({ freq: 880, type: "triangle", duration: 0.12, amount: 0.12 });
    this.tone({ freq: 1320, type: "triangle", duration: 0.2, amount: 0.1, delay: 0.07 });
  }

  lap() {
    [784, 988, 1175, 1568].forEach((freq, i) => this.tone({ freq, type: "triangle", duration: 0.22, amount: 0.14, delay: i * 0.08 }));
  }

  finish() {
    [523.25, 659.25, 783.99, 1046.5, 1318.51].forEach((freq, i) => {
      this.tone({ freq, type: "triangle", duration: 0.55, amount: 0.16, delay: i * 0.11 });
      this.tone({ freq: freq / 2, type: "sine", duration: 0.6, amount: 0.1, delay: i * 0.11 });
    });
  }

  achievement() {
    [1046.5, 1318.51, 1567.98, 2093].forEach((freq, i) => this.tone({ freq, type: "sine", duration: 0.3, amount: 0.09, delay: i * 0.06 }));
  }

  // ---------- Continuous riding soundscape ----------

  startRide() {
    const ctx = this.ensure();
    if (!ctx || this.ride) return this.ride;
    const makeNoiseLoop = (filterType, frequency, q) => {
      const source = ctx.createBufferSource();
      source.buffer = this.noiseBuffer;
      source.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = filterType;
      filter.frequency.value = frequency;
      filter.Q.value = q;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      source.connect(filter).connect(gain).connect(this.sfxBus);
      source.start();
      return { source, filter, gain };
    };

    const wind = makeNoiseLoop("lowpass", 420, 0.6);
    const carve = makeNoiseLoop("bandpass", 2100, 1.2);
    // Spatial layers: gust swells, rival proximity whoosh, plaza crowd, ice hiss.
    const gust = makeNoiseLoop("bandpass", 520, 0.55);
    const rival = makeNoiseLoop("bandpass", 1650, 1.8);
    const crowd = makeNoiseLoop("bandpass", 760, 0.45);
    const ice = makeNoiseLoop("highpass", 5200, 0.7);
    const boostOsc = ctx.createOscillator();
    const boostFilter = ctx.createBiquadFilter();
    const boostGain = ctx.createGain();
    boostOsc.type = "sawtooth";
    boostOsc.frequency.value = 70;
    boostFilter.type = "lowpass";
    boostFilter.frequency.value = 520;
    boostFilter.Q.value = 4;
    boostGain.gain.value = 0;
    boostOsc.connect(boostFilter).connect(boostGain).connect(this.sfxBus);
    boostOsc.start();

    this.ride = { wind, carve, gust, rival, crowd, ice, boostOsc, boostFilter, boostGain };
    return {
      update: (state) => this.updateRide(state),
      stop: () => this.stopRide(),
    };
  }

  updateRide(state = {}) {
    if (!this.ride || !this.ctx) return;
    const t = this.ctx.currentTime;
    const playing = this.ctx.state === "running";
    const speedRatio = Math.max(0, Math.min(1.35, (Number(state.speed) || 0) / 370));
    const grounded = !state.airborne;
    const windTarget = playing ? speedRatio ** 1.5 * 0.4 : 0;
    this.ride.wind.gain.gain.setTargetAtTime(windTarget, t, 0.08);
    this.ride.wind.filter.frequency.setTargetAtTime(260 + speedRatio * 950, t, 0.1);

    const carveAmount = grounded
      ? Math.min(1, Math.abs(Number(state.slip) || 0) * 1.8 + (state.drifting ? 0.55 : 0.06))
      : 0;
    const carveTarget = playing ? carveAmount * (0.12 + speedRatio * 0.32) : 0;
    this.ride.carve.gain.gain.setTargetAtTime(carveTarget, t, 0.06);
    this.ride.carve.filter.frequency.setTargetAtTime(1400 + speedRatio * 1900 + (state.drifting ? 500 : 0), t, 0.08);

    const boostTarget = playing ? (state.boosting ? 0.17 : 0) : 0;
    this.ride.boostGain.gain.setTargetAtTime(boostTarget, t, 0.06);
    this.ride.boostOsc.frequency.setTargetAtTime(65 + speedRatio * 95 + (state.boosting ? 45 : 0), t, 0.1);

    // Gust swells: slow breathing bandpass that rises with wind and speed.
    const gustAmount = Math.max(0, Math.min(1, Number(state.wind) || 0));
    const gustTarget = playing ? gustAmount * (0.05 + speedRatio * 0.12) * (0.75 + Math.sin(t * 0.9) * 0.25) : 0;
    this.ride.gust.gain.gain.setTargetAtTime(gustTarget, t, 0.3);
    this.ride.gust.filter.frequency.setTargetAtTime(380 + gustAmount * 520 + speedRatio * 240, t, 0.35);

    // Rival proximity: airy whoosh that swells as another racer draws alongside.
    const nearby = Math.max(0, Math.min(1, Number(state.nearby) || 0));
    const rivalTarget = playing ? nearby * nearby * (0.06 + speedRatio * 0.16) : 0;
    this.ride.rival.gain.gain.setTargetAtTime(rivalTarget, t, 0.09);
    this.ride.rival.filter.frequency.setTargetAtTime(1250 + speedRatio * 1500 + nearby * 380, t, 0.12);

    // Plaza / finish crowd murmur swells near spectators.
    const crowdAmount = Math.max(0, Math.min(1, Number(state.crowd) || 0));
    const crowdWobble = 0.85 + Math.sin(t * 1.7) * 0.08 + Math.sin(t * 2.9 + 1.1) * 0.07;
    const crowdTarget = playing ? crowdAmount * 0.11 * crowdWobble : 0;
    this.ride.crowd.gain.gain.setTargetAtTime(crowdTarget, t, 0.35);
    this.ride.crowd.filter.frequency.setTargetAtTime(620 + crowdAmount * 420 + Math.sin(t * 0.7) * 90, t, 0.4);

    // Hard ice adds a thin skate hiss under the regular carve layer.
    const iceAmount = state.surface === "ice" && grounded ? 1 : 0;
    const iceTarget = playing ? iceAmount * (0.025 + speedRatio * 0.085) : 0;
    this.ride.ice.gain.gain.setTargetAtTime(iceTarget, t, 0.1);
  }

  stopRide() {
    if (!this.ride) return;
    const { wind, carve, gust, rival, crowd, ice, boostOsc, boostGain } = this.ride;
    const t = this.ctx?.currentTime || 0;
    try {
      wind.gain.gain.setTargetAtTime(0, t, 0.05);
      carve.gain.gain.setTargetAtTime(0, t, 0.05);
      gust.gain.gain.setTargetAtTime(0, t, 0.05);
      rival.gain.gain.setTargetAtTime(0, t, 0.05);
      crowd.gain.gain.setTargetAtTime(0, t, 0.05);
      ice.gain.gain.setTargetAtTime(0, t, 0.05);
      boostGain.gain.setTargetAtTime(0, t, 0.05);
      window.setTimeout(() => {
        try {
          wind.source.stop();
          carve.source.stop();
          gust.source.stop();
          rival.source.stop();
          crowd.source.stop();
          ice.source.stop();
          boostOsc.stop();
        } catch { /* already stopped */ }
      }, 350);
    } catch {
      // ignore teardown races
    }
    this.ride = null;
  }
}

export const gameAudio = new GameAudio();

export { NOTE, midiToFreq };
