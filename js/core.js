'use strict';
// Shared helpers: maths, sound, particles and basic drawing.

const W = 1280, H = 720, TAU = Math.PI * 2;
const INK = '#1f2a44';
const DISPLAY = '"Bowlby One", "Arial Black", Impact, sans-serif';
const COLORS = ['#ff5147', '#2f86ff', '#ffc814', '#a04dff', '#ff86c8', '#14bfb4', '#ff8f1f', '#7ac52c'];
const MAX_PLAYERS = 8;

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = a => a[Math.floor(Math.random() * a.length)];
const shuffle = a => {
  a = a.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};
// Bell-ish random number, roughly -1..1
const wobble = () => (Math.random() + Math.random() + Math.random()) / 1.5 - 1;
const angDiff = (a, b) => { let d = (a - b) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };
const CALM = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- Sound ---------- */
const Sfx = {
  ctx: null, on: true, music: true, demo: false, timer: null, step: 0, next: 0,
  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.out = this.ctx.createGain();
      this.out.gain.value = 0.5;
      this.out.connect(this.ctx.destination);
      this.timer = setInterval(() => this.tickMusic(), 60);
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
  },
  tone(f, dur, type = 'sine', vol = 0.3, to = f, delay = 0) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime + delay, o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.out);
    o.start(t); o.stop(t + dur + 0.03);
  },
  noise(dur, vol = 0.3, freq = 1200) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const len = Math.floor(this.ctx.sampleRate * dur), b = this.ctx.createBuffer(1, len, this.ctx.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 2;
    const s = this.ctx.createBufferSource(), f = this.ctx.createBiquadFilter(), g = this.ctx.createGain();
    s.buffer = b; f.type = 'lowpass'; f.frequency.value = freq; g.gain.value = vol;
    s.connect(f).connect(g).connect(this.out); s.start();
  },
  play(name, v = 0) {
    if (!this.on || this.demo) return;
    const T = (...a) => this.tone(...a);
    switch (name) {
      case 'hop': T(320 + v * 45, 0.16, 'triangle', 0.28, 640 + v * 45); break;
      case 'flap': T(260 + v * 40, 0.09, 'triangle', 0.18, 420 + v * 40); break;
      case 'join': [0, 4, 7].forEach((n, i) => T(392 * 2 ** ((n + v) / 12), 0.18, 'triangle', 0.3, undefined, i * 0.07)); break;
      case 'coin': T(880, 0.07, 'square', 0.08); T(1320, 0.14, 'square', 0.08, 1320, 0.06); break;
      case 'bonk': T(190, 0.2, 'square', 0.18, 70); this.noise(0.12, 0.3, 700); break;
      case 'pop': this.noise(0.18, 0.8, 4000); T(500, 0.1, 'square', 0.15, 90); break;
      case 'splash': this.noise(0.45, 0.6, 1100); T(300, 0.25, 'sine', 0.2, 90); break;
      case 'plop': T(210, 0.11, 'sine', 0.4, 120); break;
      case 'perfect': T(660, 0.1, 'triangle', 0.25); T(990, 0.18, 'triangle', 0.25, 990, 0.08); break;
      case 'shake': T(180 + v * 30, 0.04, 'square', 0.06, 240); break;
      case 'whoosh': this.noise(0.3, 0.35, 2200); break;
      case 'bark': T(330, 0.12, 'sawtooth', 0.28, 170); T(300, 0.14, 'sawtooth', 0.28, 150, 0.17); break;
      case 'stir': T(500, 0.25, 'sine', 0.16, 720); break;
      case 'ding': T(1046, 0.3, 'triangle', 0.3); break;
      case 'buzz': T(120, 0.25, 'sawtooth', 0.18, 100); break;
      case 'count': T(440, 0.16, 'square', 0.12); break;
      case 'go': T(880, 0.4, 'square', 0.14); break;
      case 'done': [0, 5, 9, 12].forEach((n, i) => T(330 * 2 ** (n / 12), 0.25, 'triangle', 0.3, undefined, i * 0.1)); break;
      case 'win': [0, 4, 7, 12, 7, 12, 16].forEach((n, i) => T(392 * 2 ** (n / 12), 0.3, 'triangle', 0.32, undefined, i * 0.13)); break;
      case 'step': T(95 + v * 25, 0.12, 'sine', 0.6, 50); this.noise(0.06, 0.25, 400); break;
      case 'chomp': this.noise(0.06, 0.6, 3000); T(240, 0.07, 'square', 0.16, 120); break;
      case 'wiggle': T(700, 0.06, 'triangle', 0.18, 980); T(980, 0.06, 'triangle', 0.18, 700, 0.07); break;
      case 'toot': { const b = rnd(85, 135); for (let i = 0; i < 6; i++) T(b * rnd(0.85, 1.2), 0.07, 'sawtooth', 0.34, b * 0.75, i * 0.045); T(b * 1.6, 0.16, 'sawtooth', 0.2, b * 2.2, 0.28); break; }
      case 'roar': T(210, 0.75, 'sawtooth', 0.34, 62); T(140, 0.8, 'square', 0.2, 48); this.noise(0.75, 0.7, 900); break;
      case 'fall': T(700, 0.55, 'triangle', 0.25, 110); this.noise(0.4, 0.6, 300); T(60, 0.4, 'sine', 0.7, 35, 0.5); break;
      case 'camera': this.noise(0.05, 0.7, 6000); this.noise(0.12, 0.3, 2500); T(1500, 0.05, 'square', 0.06); break;
      case 'swap': [0, 6, 1, 7, 2, 8].forEach((n, i) => T(440 * 2 ** (n / 12), 0.12, 'square', 0.12, undefined, i * 0.08)); break;
      case 'click': T(600, 0.05, 'triangle', 0.2); break;
    }
  },
  // A small bouncy ukulele-ish loop, scheduled slightly ahead of time.
  tickMusic() {
    const c = this.ctx;
    if (!c || c.state !== 'running') return;
    if (!this.music || document.hidden) { this.next = 0; return; }
    if (this.next < c.currentTime) this.next = c.currentTime + 0.05;
    const beat = 0.21, chords = [[0, 4, 7], [9, 12, 16], [5, 9, 12], [7, 11, 14]];
    const tune = [12, -1, 16, 14, 12, -1, 7, -1, 9, -1, 12, 16, 14, 12, -1, -1, 17, -1, 16, 14, 12, -1, 9, -1, 14, 12, 11, -1, 7, 11, 14, -1];
    while (this.next < c.currentTime + 0.2) {
      const s = this.step % 32, ch = chords[s >> 3], at = this.next - c.currentTime, hz = n => 261.6 * 2 ** (n / 12);
      if (s % 4 === 0) this.tone(hz(ch[0] - 24), 0.3, 'triangle', 0.13, undefined, at);
      if (s % 4 === 2) ch.forEach((n, i) => this.tone(hz(n), 0.12, 'triangle', 0.035, undefined, at + i * 0.012));
      if (tune[s] >= 0 && (this.step >> 5) % 3 !== 2) this.tone(hz(tune[s]), 0.17, 'triangle', 0.06, undefined, at);
      this.next += beat; this.step++;
    }
  }
};

// Reads instructions out loud for players who can't read yet.
// Only uses voices that live on the device, so nothing is sent anywhere.
const Voice = {
  on: true,
  say(text) {
    if (!this.on || !window.speechSynthesis) return;
    speechSynthesis.cancel();
    const v = speechSynthesis.getVoices().filter(v => v.localService && /^en/i.test(v.lang));
    if (!v.length) return;
    const u = new SpeechSynthesisUtterance(text);
    u.voice = v.find(x => x.default) || v[0];
    u.rate = 1.02; u.pitch = 1.1;
    speechSynthesis.speak(u);
  },
  stop() { if (window.speechSynthesis) speechSynthesis.cancel(); }
};

/* ---------- Particles, pop-up words, screen shake ---------- */
const FX = {
  bits: [], words: [], shake: 0,
  reset() { this.bits = []; this.words = []; this.shake = 0; },
  burst(x, y, color, n = 14, speed = 240, size = 7, grav = 500) {
    if (CALM) n = Math.ceil(n / 3);
    for (let i = 0; i < n; i++) {
      const a = rnd(0, TAU), s = rnd(0.3, 1) * speed;
      this.bits.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - speed * 0.3, r: rnd(0.4, 1) * size, t: 0, life: rnd(0.4, 0.9), c: Array.isArray(color) ? pick(color) : color, g: grav });
    }
  },
  confetti(cam = 0) {
    for (let i = 0; i < (CALM ? 1 : 3); i++)
      this.bits.push({ x: cam + rnd(0, W), y: -10, vx: rnd(-40, 40), vy: rnd(90, 200), r: rnd(5, 10), t: 0, life: 4.5, c: pick(COLORS), g: 20, sq: rnd(0, TAU) });
  },
  word(x, y, text, color = '#fff', size = 30) { this.words.push({ x, y, text, color, size, t: 0 }); },
  bump(n) { if (!CALM) this.shake = Math.max(this.shake, n); },
  update(dt) {
    for (const b of this.bits) { b.t += dt; b.vy += b.g * dt; b.x += b.vx * dt; b.y += b.vy * dt; }
    for (const w of this.words) w.t += dt;
    this.bits = this.bits.filter(b => b.t < b.life);
    this.words = this.words.filter(w => w.t < 1);
    this.shake = Math.max(0, this.shake - dt * 40);
  },
  draw(c) {
    for (const b of this.bits) {
      c.globalAlpha = clamp((1 - b.t / b.life) * 2, 0, 1);
      c.fillStyle = b.c;
      if (b.sq !== undefined) {
        c.save(); c.translate(b.x, b.y); c.rotate(b.sq + b.t * 3); c.scale(1, Math.cos(b.t * 7 + b.sq));
        c.fillRect(-b.r, -b.r / 2, b.r * 2, b.r); c.restore();
      } else { c.beginPath(); c.arc(b.x, b.y, b.r, 0, TAU); c.fill(); }
    }
    for (const w of this.words) {
      c.globalAlpha = clamp((1 - w.t) * 3, 0, 1);
      label(c, w.text, w.x, w.y - w.t * 46, w.size * Math.min(1, 0.5 + w.t * 5), w.color);
    }
    c.globalAlpha = 1;
  }
};

/* ---------- Drawing helpers ---------- */
function label(c, text, x, y, size, color = '#fff', align = 'center') {
  c.font = `${size}px ${DISPLAY}`;
  c.textAlign = align; c.textBaseline = 'middle';
  c.lineJoin = 'round'; c.lineWidth = Math.max(4, size * 0.24); c.strokeStyle = INK;
  c.strokeText(text, x, y);
  c.fillStyle = color; c.fillText(text, x, y);
}
function rr(c, x, y, w, h, r) {
  r = Math.max(0, Math.min(r, w / 2, h / 2));
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r);
  c.closePath();
}
function oval(c, x, y, rx, ry, fill, rot = 0) {
  c.beginPath(); c.ellipse(x, y, Math.max(0, rx), Math.max(0, ry), rot, 0, TAU);
  if (fill) { c.fillStyle = fill; c.fill(); }
}
function shadow(c, x, y, r) { oval(c, x, y, r, r * 0.32, 'rgba(12,40,30,.28)'); }
