// audio.js: every sound the game makes, synthesised live with WebAudio — no
// audio files. A tiny step sequencer plays a bassline and arpeggio that
// changes mood per reef; effects are short oscillator/noise bursts.

const NOTES = { C2: 65.41, D2: 73.42, E2: 82.41, F2: 87.31, G2: 98.0, A2: 110.0, B2: 123.47, C3: 130.81, D3: 146.83, E3: 164.81, F3: 174.61, G3: 196.0, A3: 220.0, B3: 246.94, C4: 261.63, E4: 329.63, G4: 392.0, A4: 440.0, C5: 523.25, E5: 659.25, G5: 783.99 };

// One 8-step bassline + 8-step sparkle per mood; deeper reefs go darker.
const MOODS = [
  { bass: ['C2', 'G2', 'A2', 'F2', 'C2', 'G2', 'E2', 'G2'], arp: ['C4', 'E4', 'G4', 'C5', 'A4', 'G4', 'E4', 'G4'], bpm: 112 },
  { bass: ['A2', 'E2', 'F2', 'G2', 'A2', 'E2', 'D2', 'G2'], arp: ['A3', 'C4', 'E4', 'A4', 'G4', 'E4', 'C4', 'E4'], bpm: 118 },
  { bass: ['D2', 'A2', 'B2', 'G2', 'D2', 'A2', 'C3', 'G2'], arp: ['D4', 'F4', 'A4', 'D5', 'C5', 'A4', 'F4', 'A4'], bpm: 124 },
  { bass: ['E2', 'B2', 'C3', 'G2', 'E2', 'B2', 'A2', 'G2'], arp: ['E4', 'G4', 'B4', 'E5', 'D5', 'B4', 'G4', 'B4'], bpm: 128 },
];

export class SoundBank {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.musicGain = null;
    this.muted = false;
    this.mood = 0;
    this.step = 0;
    this.nextNoteTime = 0;
    this.musicTimer = null;
  }

  // Called on the first user gesture; never before, so the browser allows it.
  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      this.ctx = new Ctx();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.5;
      this.master.connect(this.ctx.destination);
      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = 0.16;
      this.musicGain.connect(this.master);
    } catch {
      this.ctx = null;
    }
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master) this.master.gain.value = muted ? 0 : 0.5;
  }

  setMood(index) {
    this.mood = index % MOODS.length;
    this.step = 0;
  }

  startMusic() {
    if (!this.ctx || this.musicTimer) return;
    this.nextNoteTime = this.ctx.currentTime + 0.1;
    this.musicTimer = setInterval(() => this.scheduleMusic(), 40);
  }

  stopMusic() {
    if (this.musicTimer) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  scheduleMusic() {
    if (!this.ctx || this.muted) return;
    const mood = MOODS[this.mood];
    const stepDur = 60 / mood.bpm / 2;
    while (this.nextNoteTime < this.ctx.currentTime + 0.15) {
      const i = this.step % 8;
      this.tone(NOTES[mood.bass[i]], stepDur * 0.9, 'triangle', 0.5, this.nextNoteTime, this.musicGain);
      if (i % 2 === 0) this.tone(NOTES[mood.arp[i]], stepDur * 0.7, 'sine', 0.22, this.nextNoteTime, this.musicGain);
      this.step += 1;
      this.nextNoteTime += stepDur;
    }
  }

  tone(freq, dur, type, vol, when, dest) {
    if (!this.ctx) return;
    const t = when ?? this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(gain);
    gain.connect(dest ?? this.master);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  noise(dur, vol, filterFreq) {
    if (!this.ctx) return;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = filterFreq;
    const gain = this.ctx.createGain();
    gain.gain.value = vol;
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    src.start();
  }

  shoot() { this.tone(880, 0.07, 'square', 0.08); this.tone(1320, 0.05, 'square', 0.05); }
  enemyDie() { this.noise(0.18, 0.25, 900); this.tone(220, 0.16, 'sawtooth', 0.12); }
  hit() { this.noise(0.08, 0.15, 2400); }
  hurt() { this.tone(110, 0.3, 'sawtooth', 0.25); this.noise(0.25, 0.3, 500); }
  pickup() { this.tone(660, 0.09, 'sine', 0.15); this.tone(990, 0.12, 'sine', 0.15); }
  powerup() {
    this.tone(523, 0.1, 'sine', 0.18);
    setTimeout(() => this.tone(659, 0.1, 'sine', 0.18), 90);
    setTimeout(() => this.tone(784, 0.16, 'sine', 0.18), 180);
  }
  bomb() { this.noise(0.5, 0.4, 300); this.tone(55, 0.5, 'sine', 0.3); }
  bossRoar() {
    this.tone(65, 0.7, 'sawtooth', 0.3);
    this.tone(98, 0.7, 'sawtooth', 0.2);
    this.noise(0.6, 0.25, 400);
  }
  stageClear() {
    [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => this.tone(f, 0.18, 'triangle', 0.2), i * 120));
  }
  gameOver() {
    [392, 330, 262, 196].forEach((f, i) => setTimeout(() => this.tone(f, 0.3, 'triangle', 0.2), i * 180));
  }
}
