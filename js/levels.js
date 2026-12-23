'use strict';
// The objectives. Each level has:
//   title, brief     shown and read aloud before it starts
//   len              world width; startX and face are optional
//   par              [seconds for 3 stars, seconds for 2 stars]
//   setup(g)         returns the level's own state
//   goal(g, s)       the one-line objective for the top of the TV
//   update(g, s, dt) set g.won = true when finished
//   back / front     draw behind / in front of the dino
// g gives access to: g.d (the dino), g.swap(), g.owner(partId), g.snap(caption)

const near = (a, b, r) => Math.hypot(a.x - b.x, a.y - b.y) < r;

// Can the jaws get at this? With the head right down, anything on the ground
// between the feet and the mouth counts, so items never get stuck under the chin.
function inReach(d, it, r) {
  const ahead = (it.x - d.x) * d.face;
  return near(mouthOf(d), it, r) || (d.neck < -0.5 && d.z <= 0 && it.y > GROUND - 60 && ahead > -40 && ahead < 200);
}

/* ---------- Scenery ---------- */
function scenery(c, cam, len, t) {
  c.fillStyle = '#c3e8e4'; c.fillRect(0, 0, W, H);
  oval(c, 1040 - cam * 0.03, 150, 62, 62, '#fff3c2');
  c.fillStyle = '#a5cfc6'; // volcano
  const vx = 700 - cam * 0.08;
  c.beginPath(); c.moveTo(vx - 330, 480); c.quadraticCurveTo(vx - 110, 400, vx - 62, 180); c.lineTo(vx + 62, 180); c.quadraticCurveTo(vx + 110, 400, vx + 330, 480); c.fill();
  oval(c, vx, 180, 62, 13, '#f09a7a');
  for (let i = 0; i < 4; i++) { const q = (t * 0.09 + i / 4) % 1; oval(c, vx + Math.sin(q * 5 + i) * 26 + q * 46, 165 - q * 130, 18 + q * 38, 14 + q * 28, `rgba(255,255,255,${0.75 * (1 - q)})`); }
  c.fillStyle = '#94c9ae';
  c.beginPath(); c.moveTo(0, 500);
  for (let x = -((cam * 0.22) % 320); x < W + 320; x += 320) { c.quadraticCurveTo(x + 80, 370, x + 160, 440); c.quadraticCurveTo(x + 240, 490, x + 320, 440); }
  c.lineTo(W, 560); c.lineTo(0, 560); c.fill();
  c.lineCap = 'round';
  const off = cam * 0.5; // palm trees
  for (let i = Math.floor(off / 290) - 1; i < (off + W) / 290 + 1; i++) {
    const x = i * 290 - off + ((i * 97) % 80), h = 190 + ((i * 53) % 90 + 90) % 90, lean = ((i * 31) % 40) - 20;
    c.strokeStyle = '#8fae86'; c.lineWidth = 20; c.beginPath(); c.moveTo(x, 560); c.quadraticCurveTo(x, 560 - h / 2, x + lean, 560 - h); c.stroke();
    c.strokeStyle = '#6fb08a'; c.lineWidth = 15;
    for (let k = 0; k < 6; k++) { const a = Math.PI + k * Math.PI / 5 + Math.sin(t + i) * 0.03, ex = Math.cos(a) * 88, ey = Math.sin(a) * 38; c.beginPath(); c.moveTo(x + lean, 560 - h); c.quadraticCurveTo(x + lean + ex * 0.6, 560 - h + ey - 26, x + lean + ex, 560 - h + ey + 34); c.stroke(); }
  }
  c.fillStyle = '#edd29a'; c.fillRect(0, 540, W, H - 540);
  c.fillStyle = '#7fbf6b'; c.fillRect(0, 536, W, 16);
  for (let i = Math.floor(cam / 34); i < (cam + W) / 34 + 1; i++) { const x = i * 34 - cam; c.beginPath(); c.moveTo(x, 552); c.lineTo(x + 17, 562); c.lineTo(x + 34, 552); c.fill(); }
  c.fillStyle = '#d9ba7d';
  for (let i = Math.floor(cam / 130); i < (cam + W) / 130 + 1; i++) { const x = i * 130 - cam, q = Math.abs(i * 71) % 90; oval(c, x + 40, 612 + q * 0.9, 22, 6, '#d9ba7d'); oval(c, x + 105, 690 - q * 0.5, 13, 4, '#d9ba7d'); }
}

/* ---------- Props ---------- */
const ink = (c, w = 5) => { c.strokeStyle = INK; c.lineWidth = w; c.lineJoin = c.lineCap = 'round'; c.stroke(); };
function drawItem(c, it) {
  const o = (x, y, a, b, f, r) => { oval(c, x, y, a, b, f, r); ink(c, 4); };
  switch (it.kind) {
    case 'cupcake':
      c.beginPath(); c.moveTo(-22, 0); c.lineTo(22, 0); c.lineTo(15, 26); c.lineTo(-15, 26); c.closePath(); c.fillStyle = '#e0a04c'; c.fill(); ink(c, 4);
      o(0, -6, 27, 15, '#ff9ecb'); o(0, -19, 17, 12, '#ffc3df'); o(0, -32, 7, 7, '#ff5147'); break;
    case 'broccoli': rr(c, -8, 0, 16, 28, 5); c.fillStyle = '#a7d68a'; c.fill(); ink(c, 4); o(-16, -6, 16, 14, '#3f9a4e'); o(16, -6, 16, 14, '#3f9a4e'); o(0, -18, 19, 16, '#4bae5b'); break;
    case 'drumstick': c.beginPath(); c.moveTo(4, 4); c.lineTo(32, 20); ink(c, 17); c.strokeStyle = '#fff'; c.lineWidth = 8; c.stroke(); o(-10, -8, 27, 21, '#c9702b', 0.5); break;
    case 'slippers': for (const x of [-15, 17]) { rr(c, x - 21, -8, 42, 22, 11); c.fillStyle = '#ff86c8'; c.fill(); ink(c, 4); oval(c, x - 9, -5, 9, 6, '#7c3a5c'); o(x + 12, -9, 7, 7, '#fff'); } break;
    case 'tie': drawTie(c); break;
    case 'book': rr(c, -30, -22, 60, 44, 5); c.fillStyle = '#a04dff'; c.fill(); ink(c, 4); c.fillStyle = '#fff'; c.fillRect(-24, 12, 50, 6); c.fillStyle = '#ffc814'; c.fillRect(-12, -10, 26, 8); break;
    case 'baby': drawBaby(c, it, 0, 24); break;
    case 'cake':
      rr(c, -46, -8, 92, 36, 7); c.fillStyle = '#ffe9c2'; c.fill(); ink(c, 4); c.fillStyle = '#ff86c8'; c.fillRect(-44, 6, 88, 7);
      rr(c, -31, -38, 62, 32, 7); c.fillStyle = '#ff86c8'; c.fill(); ink(c, 4);
      for (const x of [-18, 0, 18]) { c.fillStyle = '#2f86ff'; c.fillRect(x - 3, -56, 6, 18); if (it.lit) oval(c, x, -62 + Math.sin(performance.now() / 70 + x) * 1.5, 5, 8, '#ffc814'); }
  }
}
function drawBaby(c, it, x, y) {
  c.save(); c.translate(x, y); c.scale(it.face || 1, 1);
  const o = (a, b, rx, ry, f, r) => { oval(c, a, b, rx, ry, f, r); ink(c, 4); };
  c.beginPath(); c.moveTo(-10, -26); c.lineTo(-42, -16); c.lineTo(-10, -8); c.closePath(); c.fillStyle = it.color; c.fill(); ink(c, 4);
  o(-8, -3, 8, 5, it.color); o(9, -3, 8, 5, it.color); o(0, -20, 19, 17, it.color); o(8, -46, 23, 19, it.color);
  oval(c, 15, -50, 7, 8, '#fff'); oval(c, 17, -49, 3.5, 4.5, INK);
  c.beginPath(); c.arc(-3, -61, 11, Math.PI, 0); c.closePath(); c.fillStyle = '#fff8e0'; c.fill(); ink(c, 4);
  c.restore();
}
// A friendly extra dinosaur (Grandpa, the bride, the rival dancer...)
function drawPal(c, x, y, s, color, o = {}) {
  c.save(); c.translate(x, y); c.scale(s * (o.flip ? -1 : 1), s); if (o.rot) c.rotate(o.rot);
  const b = (px, py, rx, ry, f, r) => { oval(c, px, py, rx, ry, f, r); ink(c); };
  const bob = o.bob || 0;
  c.beginPath(); c.moveTo(-26, -76); c.quadraticCurveTo(-94, -50, -124, -12); c.quadraticCurveTo(-70, -8, -20, -24); c.closePath(); c.fillStyle = color; c.fill(); ink(c);
  b(-22, -8, 25, 12, color); b(24, -8, 25, 12, color); b(0, -58 - bob, 48, 52, color); oval(c, 10, -48 - bob, 26, 34, 'rgba(255,255,255,.4)');
  const ay = -72 - bob; c.beginPath(); c.moveTo(26, ay); c.lineTo(50, ay + (o.armsUp ? -24 : 12)); ink(c, 17); c.strokeStyle = color; c.lineWidth = 8; c.stroke();
  b(24, -134 - bob, 52, 36, color);
  const ey = -146 - bob;
  if (o.asleep) { c.beginPath(); c.arc(30, ey, 11, 0.2, Math.PI - 0.2); ink(c); } else { oval(c, 30, ey, 12, 13, '#fff'); ink(c, 4); oval(c, 34, ey, 6, 7, INK); }
  if (o.grumpy) { c.beginPath(); c.moveTo(12, ey - 20); c.lineTo(42, ey - 11); ink(c, 6); }
  if (o.laugh || o.open) { oval(c, 50, -120 - bob, 16, o.open ? 6 + o.open * 9 : 13, '#7c1f36'); ink(c, 4); } else { c.beginPath(); c.arc(46, -126 - bob, 17, 0.2, 2); ink(c); }
  if (o.glasses) { c.strokeStyle = INK; c.lineWidth = 4; c.beginPath(); c.arc(30, ey, 18, 0, TAU); c.moveTo(12, ey); c.lineTo(-16, ey - 5); c.stroke(); }
  if (o.beard) { c.fillStyle = '#fff'; c.beginPath(); c.moveTo(14, -112 - bob); c.quadraticCurveTo(36, -52 - bob, 66, -108 - bob); c.closePath(); c.fill(); ink(c, 4); }
  if (o.veil) { c.fillStyle = 'rgba(255,255,255,.82)'; c.beginPath(); c.moveTo(18, -174 - bob); c.quadraticCurveTo(-62, -160 - bob, -66, -40); c.lineTo(-16, -60); c.quadraticCurveTo(-22, -130, 18, -174 - bob); c.fill(); ink(c, 3); for (const q of [-4, 12, 28]) b(q, -172 - bob, 9, 9, '#ff86c8'); }
  if (o.hat) { c.beginPath(); c.moveTo(-6, -164 - bob); c.lineTo(20, -222 - bob); c.lineTo(44, -166 - bob); c.closePath(); c.fillStyle = o.hat; c.fill(); ink(c); b(20, -222 - bob, 8, 8, '#fff'); }
  if (o.shades) { rr(c, 10, ey - 12, 48, 20, 7); c.fillStyle = INK; c.fill(); }
  c.restore();
}
function drawLava(c, l, t) {
  c.fillStyle = '#8a5a35'; rr(c, l.x - l.w / 2 - 12, GROUND - 10, l.w + 24, 48, 22); c.fill();
  rr(c, l.x - l.w / 2, GROUND - 3, l.w, 36, 17); c.fillStyle = '#ff5b2e'; c.fill(); ink(c, 4);
  for (let i = 0; i < 4; i++) { const q = (t * 0.7 + i * 0.27) % 1; oval(c, l.x + (i - 1.5) * l.w * 0.2, GROUND + 15 - q * 8, 9 * (1 - q) + 3, 6 * (1 - q) + 2, '#ffc814'); }
}
function sign(c, x, text, w = 190) {
  c.fillStyle = '#9b6a43'; c.fillRect(x - 7, GROUND - 100, 14, 104);
  rr(c, x - w / 2, GROUND - 158, w, 66, 8); c.fillStyle = '#fff3cf'; c.fill(); ink(c);
  c.fillStyle = INK; c.font = `21px ${DISPLAY}`; c.textAlign = 'center'; c.textBaseline = 'middle';
  text.split('\n').forEach((l, i, a) => c.fillText(l, x, GROUND - 125 + (i - (a.length - 1) / 2) * 25));
}
const arrowAt = (c, x, y, t) => { const b = Math.sin(t * 6) * 8; c.beginPath(); c.moveTo(x - 20, y - 26 + b); c.lineTo(x + 20, y - 26 + b); c.lineTo(x, y + b); c.closePath(); c.fillStyle = '#ffc814'; c.fill(); ink(c); };
function drawTable(c, x, w, h) { c.fillStyle = '#9b6a43'; c.fillRect(x - w / 2 + 14, GROUND - h, 14, h); c.fillRect(x + w / 2 - 28, GROUND - h, 14, h); rr(c, x - w / 2, GROUND - h - 14, w, 20, 7); c.fillStyle = '#c98a4b'; c.fill(); ink(c); }

/* ---------- Shared rules ---------- */
function lavaRules(g, lavas) {
  const d = g.d;
  if (d.down) return;
  for (const l of lavas) if (d.z <= 0 && Math.abs(d.x - l.x) < l.w / 2 - 4) {
    const side = l.from === undefined ? -1 : l.from;
    d.z = 1; d.vz = 430; d.vx = 0; d.x = l.x + side * (l.w / 2 + 6); d.vx = side * 190; d.singe = 1.5; d.leanV = 0; d.lean *= 0.3;
    Sfx.play('splash'); FX.bump(8); FX.burst(d.x, GROUND - 40, ['#ff5147', '#ffc814'], 22, 330, 10);
    FX.word(d.x, GROUND - 230, pick(['HOT HOT HOT!', 'MY BOTTOM!', 'TOASTY!', 'OW OW OW!']), '#ffc814', 48); g.count('singed');
  } else if (d.z <= 0) l.from = Math.sign(d.x - l.x) || -1;
}
// Lets the jaws pick up, carry and drop things.
function carryRules(g, items) {
  const d = g.d, m = mouthOf(d);
  if (d.held && (!d.bite || d.down)) {
    const it = d.held; d.held = null; it.x = m.x; it.y = m.y; it.vy = 0; it.cool = 0.35; g.dropped = it;
  }
  for (const it of items) {
    if (it.gone || it === d.held) continue;
    it.cool = Math.max(0, (it.cool || 0) - 1 / 60);
    if (!it.fixed && it.y < GROUND - 24) { it.vy = (it.vy || 0) + 1300 / 60; it.y = Math.min(GROUND - 24, it.y + it.vy / 60); if (it.y >= GROUND - 24) { Sfx.play('plop'); it.vy = 0; } }
    if (!d.held && d.bite && !d.down && !it.cool && inReach(d, it, 66)) { d.held = it; it.fixed = false; Sfx.play('perfect'); FX.word(m.x, m.y - 60, 'Got it!', '#fff', 32); }
  }
  if (d.held) { d.held.x = m.x; d.held.y = m.y; }
}
const drawLoose = (c, items, d) => items.forEach(it => { if (it.gone || it === d.held) return; c.save(); c.translate(it.x, it.y); drawItem(c, it); c.restore(); });

/* ---------- The levels ---------- */
const LEVELS = [
  {
    id: 'breakfast', title: 'Breakfast, Probably', len: 2350, par: [85, 160],
    brief: 'You are one dinosaur. Sadly, you have several brains. Walk along and eat everything. Yes, the broccoli counts.',
    setup() {
      const f = [['cupcake', 560, 30], ['drumstick', 860, 125], ['cupcake', 1130, 30], ['broccoli', 1400, 235], ['drumstick', 1680, 30], ['cupcake', 1960, 150]];
      return { food: f.map(([kind, x, h]) => ({ kind, x, y: GROUND - h, h, fixed: true })), n: 0 };
    },
    goal: (g, s) => `Eat everything!  ${s.n} of ${s.food.length}`,
    update(g, s) {
      for (const it of s.food) if (!it.gone && g.d.bite && !g.d.down && inReach(g.d, it, 72)) {
        it.gone = true; s.n++; Sfx.play('chomp'); Sfx.play('coin');
        FX.burst(it.x, it.y, it.kind === 'broccoli' ? '#4bae5b' : ['#ff9ecb', '#e0a04c'], 18, 250, 8);
        FX.word(it.x, it.y - 60, it.kind === 'broccoli' ? 'Bleurgh!' : pick(['Yum!', 'Nom!', 'Delicious!']), '#fff', 42);
      }
      if (s.n === s.food.length) g.won = true;
    },
    back(c, g, s) {
      sign(c, 330, 'BREAKFAST\nTHIS WAY');
      for (const it of s.food) {
        if (it.h > 100) { c.strokeStyle = '#5d9a5b'; c.lineWidth = 7; c.beginPath(); c.moveTo(it.x + 6, -20); c.quadraticCurveTo(it.x - 20, it.y / 2, it.x, it.gone ? it.y - 70 : it.y - 22); c.stroke(); }
        if (!it.gone) arrowAt(c, it.x, it.y - 50, g.t);
      }
      drawLoose(c, s.food, g.d);
    }
  },
  {
    id: 'grandpa', title: 'Wake Up Grandpa', len: 1900, par: [80, 150],
    brief: 'Grandpa-saurus has been napping since the Jurassic. Walk right up to him and roar. Politely.',
    setup: () => ({ x: 1560, wake: 0, stage: 0, cool: 0, items: [{ kind: 'slippers', x: 760, y: GROUND - 24 }] }),
    goal: (g, s) => s.stage === 0 ? `Get close to Grandpa and roar!  ${s.wake} of 4` : g.d.held ? 'Carry the slippers back, then let go near Grandpa' : 'He wants his slippers. Turn around and fetch them!',
    update(g, s, dt) {
      const d = g.d; s.cool -= dt;
      if (d.x > s.x - 170) { d.x = s.x - 170; d.vx = Math.min(0, d.vx); }
      if (s.stage === 0) {
        if (d.ev.roar) {
          if (s.x - d.x > 420) FX.word(d.x, 190, 'Too far away!', '#fff', 36);
          else if (d.face < 0) FX.word(d.x, 190, 'Wrong way!', '#fff', 36);
          else { s.wake++; s.cool = 0.6; FX.word(s.x, 300, ['Zzz... what?', 'Five more minutes', 'Is it Tuesday?', 'I WAS RESTING MY EYES!'][s.wake - 1], '#fff', 34); }
          if (s.wake >= 4) { s.stage = 1; Sfx.play('ding'); }
        }
      } else {
        carryRules(g, s.items);
        const it = s.items[0];
        if (!d.held && s.x - it.x < 330) { it.gone = true; Sfx.play('win'); FX.word(s.x - 40, 280, 'Lovely and warm.', '#fff', 40); g.won = true; }
      }
    },
    back(c, g, s) {
      const y = GROUND, a = s.stage === 0;
      rr(c, s.x - 60, y - 190, 200, 186, 30); c.fillStyle = '#a5505e'; c.fill(); ink(c); // the armchair
      drawPal(c, s.x + 20, y - 34 + (a ? Math.sin(g.t * 2) * 3 : 0), 1, '#b7a7d9', { flip: true, asleep: a && s.cool <= 0, beard: true, glasses: true, grumpy: !a && !g.won, open: a ? (Math.sin(g.t * 2) + 1) / 2 : 0 });
      rr(c, s.x - 78, y - 92, 52, 92, 18); c.fillStyle = '#bd6472'; c.fill(); ink(c); rr(c, s.x - 78, y - 44, 230, 46, 14); c.fill(); ink(c);
      if (a) for (let i = 0; i < 3; i++) { const q = (g.t * 0.4 + i / 3) % 1; c.globalAlpha = 1 - q; label(c, 'Z', s.x - 60 - q * 60, 370 - q * 130, 30 + q * 28); c.globalAlpha = 1; }
      rr(c, 640, y - 12, 240, 24, 12); c.fillStyle = '#d98a96'; c.fill();
      drawLoose(c, s.items, g.d);
      if (!a && !g.d.held && !s.items[0].gone) arrowAt(c, s.items[0].x, s.items[0].y - 40, g.t);
    }
  },
  {
    id: 'lava', title: 'The Floor Is Lava', len: 2700, par: [90, 170],
    brief: 'Literally lava. Toot to jump over each puddle, tickle the guard, then cool your bottom in the paddling pool.',
    setup: () => ({ lava: [{ x: 620, w: 105 }, { x: 980, w: 120 }, { x: 1340, w: 135 }, { x: 2060, w: 145 }], guard: 1720, tickle: 0, gone: 0 }),
    goal: (g, s) => s.tickle < 8 && g.d.x > 1420 ? `Tickle the guard with your tiny arms!  ${s.tickle} of 8` : 'Jump the lava and reach the paddling pool!',
    update(g, s, dt) {
      const d = g.d; lavaRules(g, s.lava);
      if (s.tickle < 8) {
        if (d.x > s.guard - 135) { d.x = s.guard - 135; d.vx = Math.min(0, d.vx); }
        if (d.ev.arms && s.guard - d.x < 260) { s.tickle++; FX.word(s.guard + rnd(-40, 40), 330, pick(['Hee hee!', 'Ha!', 'Stop it!', 'Tee hee!']), '#fff', 34); if (s.tickle === 8) Sfx.play('win'); }
      } else s.gone = Math.min(1, s.gone + dt * 1.2);
      if (d.x > 2440) { g.won = true; Sfx.play('splash'); FX.burst(d.x, GROUND - 20, ['#fff', '#7fd4ff'], 50, 520, 13); FX.word(d.x, 230, 'Ahhhhh...', '#fff', 54); }
    },
    back(c, g, s) {
      sign(c, 330, 'PLEASE DO NOT\nCOOK YOURSELF', 230);
      s.lava.forEach(l => drawLava(c, l, g.t));
      drawPal(c, s.guard + s.gone * 60, GROUND - Math.sin(s.gone * Math.PI) * 60, 1.05 - s.gone * 0.25, '#e58f6b', { flip: true, grumpy: s.tickle === 0, laugh: s.tickle > 0, bob: s.tickle ? Math.abs(Math.sin(g.t * 12)) * 6 : 0, rot: s.gone * 1.45, hat: null });
      if (s.tickle < 8) label(c, 'STOP!', s.guard, GROUND - 235, 30, '#ff5147');
      oval(c, 2500, GROUND - 6, 140, 30, '#ff86c8'); ink(c); oval(c, 2500, GROUND - 12, 116, 19, '#7fd4ff');
    },
    front(c) { c.beginPath(); c.ellipse(2500, GROUND - 6, 140, 30, 0, 0, Math.PI); c.lineTo(2384, GROUND - 6); c.fillStyle = '#ff86c8'; c.fill(); ink(c); }
  },
  {
    id: 'library', title: 'The Overdue Book', len: 2200, par: [90, 170],
    brief: 'Your library book is 66 million years late. Carry it to the desk without making a sound. Whoever has the bottom: please, control yourself.',
    setup: () => ({ items: [{ kind: 'book', x: 420, y: GROUND - 78, fixed: true }], noise: 0, shh: 0, told: 0 }),
    goal: (g, s) => s.shh > 0 ? 'SHHHHHH!' : g.d.held ? 'Tiptoe to the desk, slowly and quietly' : 'Quietly bite the book, and keep holding it',
    update(g, s, dt) {
      const d = g.d, e = d.ev, book = s.items[0]; carryRules(g, s.items);
      s.shh = Math.max(0, s.shh - dt);
      s.noise = Math.max(0, s.noise - dt * 0.17);
      const loud = (e.step ? 0.085 : 0) + (e.stumble ? 0.13 : 0) + (e.toot ? 0.42 : 0) + (e.roar ? 0.7 : 0) + (e.fell ? 0.5 : 0) + (e.arms ? 0.04 : 0) + (e.land ? 0.1 : 0);
      if (s.shh <= 0) s.noise += loud;
      if (s.noise >= 1) {
        s.noise = 0; s.shh = 1.8; s.told++; Sfx.play('buzz'); Sfx.play('whoosh'); FX.bump(8);
        FX.word(d.x, 250, 'SHHHHHH!', '#fff', 70); if (!d.down) { d.vx = -420; d.leanV = 0; d.lean = 0; }
      }
      if (book.x > 1890) {
        d.held = null; book.x = 1950; book.y = GROUND - 128; book.fixed = true; g.won = true;
        Sfx.play('win'); FX.word(1900, 240, 'The fine is 9 billion dollars.', '#fff', 40);
      }
    },
    back(c, g, s) {
      for (let x = 700; x < 1800; x += 360) {
        rr(c, x, 250, 210, GROUND - 246, 6); c.fillStyle = '#8a5a35'; c.fill(); ink(c);
        for (let r = 0; r < 4; r++) { c.fillStyle = '#5f3c22'; c.fillRect(x + 12, 264 + r * 78, 186, 64); for (let b = 0; b < 9; b++) { const h = 40 + (b * 17 + r * 11 + x) % 20; c.fillStyle = COLORS[(b * 3 + r + x / 20) % 8 | 0]; c.globalAlpha = 0.75; c.fillRect(x + 15 + b * 20, 328 + r * 78 - h, 16, h); c.globalAlpha = 1; } }
      }
      sign(c, 250, 'QUIET\nPLEASE', 150);
      drawTable(c, 420, 110, 36);
      drawPal(c, 2070, GROUND, 1.05, '#9aa7d6', { flip: true, glasses: true, grumpy: s.noise > 0.45 || s.shh > 0, open: s.shh > 0 ? 1.2 : 0, bob: s.shh > 0 ? 10 : 0 });
      drawTable(c, 1950, 170, 90);
      drawLoose(c, s.items, g.d); if (!g.d.held && !g.won) arrowAt(c, s.items[0].x, s.items[0].y - 40, g.t);
    },
    overlay(c, g, s) {
      rr(c, 440, 88, 400, 34, 17); c.fillStyle = INK; c.fill();
      if (s.noise > 0.03) { rr(c, 446, 94, 388 * clamp(s.noise, 0, 1), 22, 11); c.fillStyle = s.noise > 0.65 ? '#ff5147' : s.noise > 0.35 ? '#ffc814' : '#7ddc7a'; c.fill(); }
      label(c, 'NOISE', 640, 142, 22);
    }
  },
  {
    id: 'wedding', title: 'Late for a Wedding', len: 2500, par: [95, 175],
    brief: 'Cousin Reggie is getting married and you are not wearing any pants. Bite the bow tie, poke your head into the hat, and jump into the giant undies.',
    setup: () => ({ tie: { kind: 'tie', x: 600, y: GROUND - 78, fixed: true }, hat: { x: 1050, y: GROUND - 268 }, und: { x: 1480, y: GROUND - 190 }, wish: 0 }),
    goal: (g, s) => {
      const w = g.d.worn, left = [!w.tie && 'bow tie', !w.hat && 'hat', !w.undies && 'giant undies'].filter(Boolean);
      return left.length ? 'Still to wear: ' + left.join(', ') : g.d.x > 1820 ? `Roar your congratulations!  ${s.wish} of 3` : 'Looking sharp! Get to the wedding!';
    },
    update(g, s) {
      const d = g.d, w = d.worn, m = mouthOf(d), ht = headTopOf(d);
      const wear = (k, msg) => { w[k] = true; Sfx.play('perfect'); FX.burst(d.x, 330, ['#ffc814', '#fff'], 20, 260, 8); FX.word(d.x, 220, msg, '#fff', 44); };
      if (!w.tie && d.bite && !d.down && near(m, s.tie, 76)) wear('tie', 'Very smart!');
      if (!w.hat && !d.down && near(ht, s.hat, 58)) wear('hat', 'Fancy!');
      if (!w.undies && d.z > 38 && Math.abs(d.x - s.und.x) < 85) wear('undies', 'They fit perfectly.');
      if (d.x > 1990) { d.x = 1990; d.vx = Math.min(0, d.vx); }
      if (w.tie && w.hat && w.undies && d.x > 1820 && d.ev.roar) { s.wish++; FX.word(2180, 260, ['Aww!', 'So loud!', 'I DO!'][s.wish - 1] || '', '#fff', 46); if (s.wish >= 3) { g.won = true; Sfx.play('win'); } }
    },
    back(c, g, s) {
      const w = g.d.worn;
      rr(c, s.tie.x - 50, GROUND - 48, 100, 54, 18); c.fillStyle = '#a9a294'; c.fill(); ink(c);
      if (!w.tie) { c.save(); c.translate(s.tie.x, s.tie.y); drawTie(c); c.restore(); arrowAt(c, s.tie.x, s.tie.y - 34, g.t); }
      c.beginPath(); c.moveTo(s.hat.x + 150, GROUND); c.quadraticCurveTo(s.hat.x + 150, 260, s.hat.x - 40, s.hat.y - 62); ink(c, 25); c.strokeStyle = '#a5794f'; c.lineWidth = 15; c.stroke();
      if (!w.hat) { c.fillStyle = '#2b3040'; rr(c, s.hat.x - 28, s.hat.y - 56, 56, 56, 5); c.fill(); ink(c); c.fillStyle = '#ff5147'; c.fillRect(s.hat.x - 26, s.hat.y - 18, 52, 11); rr(c, s.hat.x - 46, s.hat.y - 6, 92, 12, 6); c.fillStyle = '#2b3040'; c.fill(); ink(c); arrowAt(c, s.hat.x, s.hat.y - 66, g.t); }
      c.fillStyle = '#9b6a43'; c.fillRect(s.und.x - 160, 330, 13, GROUND - 326); c.fillRect(s.und.x + 147, 330, 13, GROUND - 326);
      c.beginPath(); c.moveTo(s.und.x - 154, 345); c.quadraticCurveTo(s.und.x, 372, s.und.x + 154, 345); ink(c, 4);
      if (!w.undies) { const x = s.und.x, y = 358 + Math.sin(g.t * 3) * 3; c.beginPath(); c.moveTo(x - 62, y); c.lineTo(x + 62, y); c.lineTo(x + 66, y + 62); c.lineTo(x + 24, y + 80); c.lineTo(x, y + 50); c.lineTo(x - 24, y + 80); c.lineTo(x - 66, y + 62); c.closePath(); c.fillStyle = '#fff'; c.fill(); ink(c); c.fillStyle = '#2f86ff'; c.fillRect(x - 60, y + 2, 120, 9); for (const [a, b] of [[-38, 32], [-6, 28], [30, 36], [-46, 56], [46, 58]]) oval(c, x + a, y + b, 6, 6, '#ff5147'); arrowAt(c, x, y - 12, g.t); }
      c.beginPath(); c.arc(2240, GROUND - 170, 140, Math.PI, 0); c.lineTo(2380, GROUND); c.moveTo(2100, GROUND - 170); c.lineTo(2100, GROUND); ink(c, 22); c.strokeStyle = '#fff'; c.lineWidth = 12; c.stroke();
      for (let i = 0; i < 9; i++) { const a = Math.PI + i * Math.PI / 8; oval(c, 2240 + Math.cos(a) * 140, GROUND - 170 + Math.sin(a) * 140, 15, 15, i % 2 ? '#ff86c8' : '#ffc814'); ink(c, 3); }
      const b = s.wish ? Math.abs(Math.sin(g.t * 6)) * 8 : 0;
      drawPal(c, 2290, GROUND, 0.92, '#8fb8e8', { flip: true, shades: true, bob: b }); drawPal(c, 2180, GROUND + 14, 0.92, '#f0a8c8', { flip: true, veil: true, bob: b });
    }
  },
  {
    id: 'goose', title: 'A Very Rude Goose', len: 2300, par: [70, 140],
    brief: 'This goose is loose, and it is not scared of you yet. Roar to chase it into the pen. Do not let it get close to your bottom.',
    setup: () => ({ x: 760, vx: 0, scare: 0, peck: 2, ph: 0, flap: 0, pen: 1890, in: false }),
    goal: () => 'Get close and ROAR the goose into its pen!',
    update(g, s, dt) {
      const d = g.d; s.ph += dt; s.scare -= dt; s.peck -= dt; s.flap = Math.max(0, s.flap - dt);
      const gap = s.x - d.x;
      if (d.ev.fell || d.ev.up) { s.peck = 4; s.vx = Math.max(s.vx, 260); } // even geese have manners
      if (d.ev.roar) {
        if (gap < 520 && d.face > 0) { s.vx = 560; s.scare = 1.5; s.flap = 1.1; FX.word(s.x, 380, pick(['HONK!!', 'HOOONK!', 'How rude!']), '#fff', 40); FX.burst(s.x, GROUND - 50, '#fff', 12, 240, 7, 200); }
        else FX.word(d.x, 200, d.face > 0 ? 'Get closer!' : 'The goose is behind you!', '#fff', 36);
      }
      s.vx *= Math.exp(-dt * 2.2);
      const chase = s.scare <= 0 && gap < 640 ? (s.peck <= 0 ? -120 : 40) : 0;
      s.x += (s.vx + chase) * dt;
      if (s.x < d.x + 130) s.x = d.x + 130;
      if (!d.down && s.peck <= 0 && s.x - d.x < 160) {
        s.peck = 4.6; s.vx = 260; s.flap = 0.5; d.vx = -390; d.leanV -= 0.12; d.lean *= 0.5; d.vz = 260; d.z = Math.max(1, d.z); Sfx.play('bonk'); FX.bump(8);
        FX.word(d.x + 40, 260, pick(['PECK!', 'HONK! Mine!', 'My knees!']), '#ffc814', 48); FX.burst(s.x - 40, GROUND - 70, '#fff', 14, 260, 7);
      }
      if (s.x > s.pen) { s.x = s.pen + 40; s.vx = 0; g.won = true; Sfx.play('win'); FX.word(s.pen, 300, 'honk.', '#fff', 40); }
    },
    back(c, g, s) {
      sign(c, 330, 'BEWARE OF\nTHE GOOSE', 190);
      const px = s.pen - 70; for (let i = 0; i < 5; i++) { rr(c, px + i * 62, GROUND - 120, 18, 122, 5); c.fillStyle = '#e8d0a0'; c.fill(); ink(c, 4); }
      rr(c, px, GROUND - 96, 270, 15, 5); c.fillStyle = '#e8d0a0'; c.fill(); ink(c, 4); rr(c, px, GROUND - 52, 270, 15, 5); c.fill(); ink(c, 4);
      sign(c, s.pen + 260, 'GOOSE\nJAIL', 130);
      const run = Math.abs(s.vx) > 60, y = GROUND - Math.abs(Math.sin(s.ph * (run ? 22 : 6))) * (run ? 14 : 4), away = s.vx > 60 ? 1 : -1;
      c.save(); c.translate(s.x, y); c.scale(-away * 1.15, 1.15); // drawn facing left
      const b = (x, yy, a, h, f, r) => { oval(c, x, yy, a, h, f, r); ink(c, 4); };
      c.beginPath(); c.moveTo(-6, -22); c.lineTo(-8, 0); c.lineTo(-20, 0); c.moveTo(12, -22); c.lineTo(12, 0); c.lineTo(0, 0); c.strokeStyle = '#ff8f1f'; c.lineWidth = 6; c.stroke();
      c.beginPath(); c.moveTo(-22, -46); c.quadraticCurveTo(-46, -70, -34, -104); ink(c, 23); c.strokeStyle = '#fff'; c.lineWidth = 15; c.stroke();
      b(6, -42, 40, 25, '#fff', 0.15); b(12, -46 - s.flap * 10, 24, 14, '#e9eef5', 0.3 + Math.sin(s.ph * 34) * (s.flap > 0 ? 0.9 : 0));
      const open = s.flap > 0 || s.peck < 0.4 ? 7 : 1;
      c.fillStyle = '#ff8f1f'; c.beginPath(); c.moveTo(-46, -112 - open); c.lineTo(-74, -106 - open); c.lineTo(-46, -102); c.closePath(); c.fill(); ink(c, 4); c.beginPath(); c.moveTo(-46, -104); c.lineTo(-68, -99 + open); c.lineTo(-44, -96); c.closePath(); c.fill(); ink(c, 4);
      b(-35, -108, 17, 15, '#fff'); oval(c, -40, -111, 3.5, 4.5, INK); c.beginPath(); c.moveTo(-50, -122); c.lineTo(-34, -117); ink(c, 4);
      c.restore();
    }
  },
  {
    id: 'babies', title: 'Babysitting', len: 1900, startX: 850, par: [110, 200],
    brief: 'The babies have escaped again. Pick each one up gently in your terrifying mouth and drop them in the nest.',
    setup: () => ({ nest: 950, saved: 0, items: [[520, '#ffc814'], [1290, '#7fd4ff'], [1500, '#ff9ecb']].map(([x, color], i) => ({ kind: 'baby', x, home: x, y: GROUND - 24, color, ph: i * 2, face: 1 })) }),
    goal: (g, s) => g.d.held ? 'Carry the baby to the nest and let go!' : `Pick up a baby!  ${s.saved} of 3 in the nest`,
    update(g, s, dt) {
      const d = g.d; carryRules(g, s.items);
      if (g.dropped) { const it = g.dropped; g.dropped = null; it.home = it.x; if (Math.abs(it.x - s.nest) > 140) FX.word(it.x, it.y - 80, pick(['Again! Again!', 'Wheee!', 'Boing!']), '#fff', 32); }
      for (const it of s.items) {
        if (it.gone || it === d.held) continue;
        if (it.y < GROUND - 26 && Math.abs(it.x - s.nest) > 130) continue;
        if (Math.abs(it.x - s.nest) < 140) { it.gone = true; s.saved++; Sfx.play('ding'); FX.word(s.nest, 330, pick(['Safe!', 'Nap time!', 'Good baby!']), '#fff', 44); FX.burst(s.nest, GROUND - 60, ['#ffc814', '#fff'], 20, 260, 8); continue; }
        it.ph += dt; const nx = clamp(it.home + Math.sin(it.ph * 0.9) * 55, 60, 1840); it.face = nx > it.x ? 1 : -1; it.x = nx; it.hop = Math.abs(Math.sin(it.ph * 7)) * 9;
      }
      if (s.saved === 3) g.won = true;
    },
    back(c, g, s) {
      const x = s.nest, y = GROUND;
      oval(c, x, y - 28, 128, 26, '#7a5230'); ink(c);
      s.items.filter(i => i.gone).forEach((it, k) => drawBaby(c, it, x - 62 + k * 62, y - 20 - Math.abs(Math.sin(g.t * 5 + k)) * 6));
      c.beginPath(); c.moveTo(x - 132, y - 32); c.quadraticCurveTo(x, y + 6, x + 132, y - 32); c.quadraticCurveTo(x + 118, y + 14, x, y + 16); c.quadraticCurveTo(x - 118, y + 14, x - 132, y - 32); c.fillStyle = '#a5794f'; c.fill(); ink(c);
      for (let i = -4; i < 5; i++) { c.beginPath(); c.moveTo(x + i * 24 - 16, y - 2); c.lineTo(x + i * 24 + 14, y - 14 + Math.abs(i) * -2); c.strokeStyle = '#7a5230'; c.lineWidth = 4; c.stroke(); }
      s.items.forEach(it => { if (it.gone || it === g.d.held) return; drawBaby(c, it, it.x, it.y + 24 - (it.hop || 0)); if (!g.d.held) arrowAt(c, it.x, it.y - 62, g.t); });
      if (g.d.held) arrowAt(c, x, y - 110, g.t);
    }
  },
  {
    id: 'dance', title: 'Dance-Off', len: W, startX: 420, locked: true, par: [48, 75],
    brief: 'Terry the T. rex says you can\'t dance. Do the move on the screen, only that move, and make Terry cry.',
    setup() {
      const m = [['roar', 'ROAR', 'voice'], ['arms', 'WIGGLE', 'arms'], ['toot', 'TOOT', 'bum'], ['legL', 'LEFT LEG', 'legL'], ['bite', 'BITE', 'jaws'], ['tail', 'SWING THE TAIL', 'tail'], ['legR', 'RIGHT LEG', 'legR'], ['neck', 'MOVE THE NECK', 'neck'], ['turn', 'TURN AROUND', 'voice']];
      return { moves: m, queue: shuffle(m).concat(shuffle(m)), hits: 0, t: 0, dur: 6, pause: 1, cheer: 0, sad: 0 };
    },
    need: 14,
    goal: (g, s) => `Out-dance Terry!  ${s.hits} of 14 moves`,
    update(g, s, dt) {
      const e = g.d.ev; s.cheer = Math.max(0, s.cheer - dt); s.sad = Math.max(0, s.sad - dt);
      if (s.pause > 0) { s.pause -= dt; if (s.pause <= 0) { s.t = 0; s.dur = Math.max(3, 6 - s.hits * 0.22); s.armed = false; } return; }
      const [k] = s.queue[0]; s.t += dt;
      // Tail and neck are held down, so make them let go before it counts again.
      const on = !!e[k]; if (!on || (k !== 'tail' && k !== 'neck')) s.armed = true;
      if (on && s.armed) {
        s.hits++; s.cheer = 0.9; s.pause = 0.75; Sfx.play('perfect'); s.queue.push(s.queue.shift());
        FX.word(640, 300, pick(['GROOVY!', 'SMOOTH!', 'FABULOUS!', 'YES!', 'HOT MOVES!']), '#ffc814', 56); FX.burst(g.d.x, 330, COLORS, 26, 360, 9);
        if (s.hits >= 14) { g.won = true; Sfx.play('win'); }
        return;
      }
      const wrong = ['roar', 'arms', 'toot', 'legL', 'legR', 'turn', 'bite'].find(q => q !== k && e[q]);
      if (wrong && s.sad <= 0) { s.sad = 1; Sfx.play('buzz'); FX.word(g.d.x, 210, pick(['Not that!', 'Wrong bit!', 'Who was that?']), '#fff', 34); s.dur -= 0.3; }
      if (s.t > s.dur) { s.pause = 0.9; s.sad = 1; Sfx.play('buzz'); s.queue.push(s.queue.shift()); FX.word(640, 300, pick(['Too slow!', 'Terry is laughing', 'Awkward...']), '#fff', 44); }
    },
    back(c, g, s) {
      for (let i = 0; i < 16; i++) { c.fillStyle = COLORS[(i * 3 + Math.floor(g.t * 2.4)) % 8]; c.globalAlpha = 0.85; c.fillRect(i * 80, GROUND - 8, 80, 60); c.globalAlpha = 1; }
      c.strokeStyle = INK; c.lineWidth = 5; c.strokeRect(-10, GROUND - 8, W + 20, 60);
      for (const x of [70, W - 70]) { rr(c, x - 52, GROUND - 180, 104, 174, 10); c.fillStyle = '#454f6b'; c.fill(); ink(c); const p = 1 + Math.sin(g.t * 14) * 0.05; oval(c, x, GROUND - 58, 38 * p, 38 * p, '#c3cbe0'); ink(c); oval(c, x, GROUND - 134, 23 * p, 23 * p, '#c3cbe0'); ink(c); }
      const lose = g.won || s.cheer > 0;
      drawPal(c, 930, GROUND, 1.2, '#c06fd0', { flip: Math.sin(g.t * 3) > 0, shades: !lose, grumpy: lose, armsUp: Math.sin(g.t * 8) > 0, laugh: s.sad > 0, bob: Math.abs(Math.sin(g.t * 7)) * 12, rot: Math.sin(g.t * 3.5) * 0.12 });
    },
    overlay(c, g, s) {
      if (s.pause > 0 || g.won) return;
      const [, text, part] = s.queue[0], own = g.owner(part);
      const size = text.length > 9 ? 56 : 74;
      rr(c, 270, 140, 740, 128, 26); c.fillStyle = '#fff'; c.fill(); ink(c, 7);
      c.fillStyle = INK; c.font = `${size}px ${DISPLAY}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text + '!', 640, own && s.hits < 8 ? 187 : 200);
      if (own && s.hits < 8) label(c, own.name, 640, 235, 24, own.color);
      rr(c, 290, 280, 700, 18, 9); c.fillStyle = INK; c.fill(); rr(c, 293, 283, 694 * clamp(1 - s.t / s.dur, 0, 1), 12, 6); c.fillStyle = '#ffc814'; c.fill();
    }
  },
  {
    id: 'photo', title: 'Family Photo Day', len: W, startX: 560, locked: true, par: [60, 110],
    brief: 'Everybody strike the pose at the same time, and hold it. Good luck getting one nice picture.',
    setup: () => ({ i: 0, meter: 0, flash: 0, last: {}, wait: 0.5, poses: [
      { name: 'Majestic', need: ['neckU', 'bite', 'tailL'] },
      { name: 'Sneaky', need: ['neckD', 'arms', 'bite'] },
      { name: 'Rock star', need: ['neckU', 'roar', 'arms', 'tailR'] },
      { name: 'Proper family portrait', need: ['legL', 'legR', 'arms', 'roar', 'tailL'] }
    ] }),
    goal: (g, s) => `Photo ${Math.min(4, s.i + 1)} of 4: ${s.poses[Math.min(3, s.i)].name}`,
    checks(g, s) {
      const d = g.d, l = s.last, ago = k => l[k] !== undefined && g.t - l[k] < 1.1;
      return { neckU: d.neck > 0.55, neckD: d.neck < -0.55, bite: d.bite, tailL: d.ev.tail < 0, tailR: d.ev.tail > 0, arms: ago('arms'), roar: ago('roar'), legL: ago('legL'), legR: ago('legR') };
    },
    update(g, s, dt) {
      for (const k of ['arms', 'roar', 'legL', 'legR']) if (g.d.ev[k]) s.last[k] = g.t;
      s.flash = Math.max(0, s.flash - dt * 1.6);
      if (s.wait > 0) { s.wait -= dt; if (s.wait <= 0 && s.i >= 4) g.won = true; return; }
      const ok = this.checks(g, s), all = s.poses[s.i].need.every(k => ok[k]);
      s.meter = clamp(s.meter + (all ? dt / 0.9 : -dt * 0.8), 0, 1);
      if (s.meter >= 1) { g.snap(s.poses[s.i].name); Sfx.play('camera'); s.flash = 1; s.meter = 0; s.i++; s.wait = 1.6; FX.word(560, 200, pick(['Gorgeous!', 'Nobody blinked!', 'Frame it!', 'One for the fridge!']), '#ffc814', 48); }
    },
    back(c, g) {
      c.fillStyle = '#7a4fa0'; rr(c, 220, 90, 720, 500, 14); c.fill(); ink(c); c.fillStyle = '#8c5fb5'; for (let i = 0; i < 6; i++) c.fillRect(236 + i * 118, 96, 58, 488);
      c.fillStyle = '#ffc814'; for (const [x, y] of [[290, 160], [880, 190], [820, 130], [330, 330], [900, 400]]) { c.beginPath(); for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 - Math.PI / 2, r = i % 2 ? 9 : 20; c.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); } c.fill(); }
      drawPal(c, 1110, GROUND + 10, 0.9, '#7fc4c9', { flip: true, hat: '#ff5147' });
      rr(c, 1000, GROUND - 170, 74, 54, 10); c.fillStyle = INK; c.fill(); oval(c, 1000, GROUND - 143, 18, 21, '#9fb3d0'); ink(c);
    },
    overlay(c, g, s) {
      if (s.i < 4 && s.wait <= 0) {
        const names = { neckU: 'Neck up', neckD: 'Neck down', bite: 'Hold the bite', tailL: 'Hold lean ◀', tailR: 'Hold lean ▶', arms: 'Keep wiggling', roar: 'Keep roaring', legL: 'Tap left leg', legR: 'Tap right leg' };
        const ok = this.checks(g, s), need = s.poses[s.i].need;
        need.forEach((k, i) => {
          const y = 150 + i * 62, own = g.owner(BTN_PART[k]);
          rr(c, 24, y, 268, 52, 14); c.fillStyle = ok[k] ? '#7ddc7a' : '#fff'; c.fill(); ink(c);
          c.fillStyle = own ? own.color : '#ccc'; rr(c, 34, y + 10, 14, 32, 6); c.fill(); ink(c, 3);
          c.fillStyle = INK; c.font = `22px ${DISPLAY}`; c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillText(names[k], 60, y + 27, 222);
        });
        const y = 156 + need.length * 62; rr(c, 24, y, 268, 24, 12); c.fillStyle = INK; c.fill();
        if (s.meter > 0.02) { rr(c, 28, y + 4, 260 * s.meter, 16, 8); c.fillStyle = '#ffc814'; c.fill(); }
      }
      if (s.flash > 0) { c.globalAlpha = CALM ? s.flash * 0.3 : s.flash; c.fillStyle = '#fff'; c.fillRect(0, 0, W, H); c.globalAlpha = 1; }
    }
  },
  {
    id: 'cake', title: 'Do Not Drop the Cake', len: 2600, par: [120, 210],
    brief: 'It is Baby Rex\'s birthday. Carry the cake to the party. Halfway there, everyone will forget which body part they are.',
    setup: () => ({ items: [{ kind: 'cake', x: 430, y: GROUND - 88, fixed: true, lit: true }], lava: [{ x: 850, w: 105 }, { x: 1680, w: 115 }], swapped: false, blow: 0, stage: 0, drops: 0 }),
    goal: (g, s) => s.stage ? `ROAR to blow out the candles!  ${s.blow} of 3` : g.d.held ? 'Take the cake to the party table!' : s.drops ? 'Five second rule! Pick the cake back up!' : 'Bite the cake, and keep biting!',
    update(g, s) {
      const d = g.d, cake = s.items[0]; lavaRules(g, s.lava);
      if (s.stage === 0) {
        carryRules(g, s.items);
        if (g.dropped) {
          g.dropped = null; s.drops++;
          for (const l of s.lava) if (Math.abs(cake.x - l.x) < l.w / 2 + 40) cake.x = l.x - l.w / 2 - 70;
          cake.x = clamp(cake.x, 120, 2500);
          if (cake.x < 2150) FX.word(cake.x, cake.y - 100, pick(['The cake!', 'Nobody saw that', 'Still good!']), '#fff', 38);
        }
        if (!s.swapped && d.held && d.x > 1180) { s.swapped = true; g.swap(); }
        if (cake.x > 2170) { d.held = null; cake.x = 2290; cake.y = GROUND - 132; cake.fixed = true; s.stage = 1; Sfx.play('win'); FX.word(2250, 220, 'It made it!', '#fff', 48); }
      } else {
        if (d.x > 2110) { d.x = 2110; d.vx = Math.min(0, d.vx); }
        if (d.ev.roar && d.x > 1800) { s.blow++; FX.word(2290, 260, ['Whoosh!', 'Nearly!', 'HAPPY BIRTHDAY!'][s.blow - 1] || '', '#ffc814', 44); if (s.blow >= 3) { cake.lit = false; g.won = true; Sfx.play('win'); } }
      }
    },
    back(c, g, s) {
      drawTable(c, 430, 130, 46); s.lava.forEach(l => drawLava(c, l, g.t));
      if (!s.swapped) sign(c, 1250, 'BRAIN SWAP\nAHEAD!', 180);
      drawPal(c, 2160, GROUND - 4, 0.62, '#ffc814', { hat: '#2f86ff', bob: Math.abs(Math.sin(g.t * 5)) * 6 });
      drawPal(c, 2420, GROUND - 4, 0.95, '#b7a7d9', { flip: true, hat: '#ff86c8', glasses: true, beard: true });
      drawTable(c, 2290, 200, 92);
      c.strokeStyle = INK; c.lineWidth = 3; c.beginPath(); c.moveTo(2060, 250); c.quadraticCurveTo(2290, 330, 2520, 250); c.stroke();
      for (let i = 0; i < 10; i++) { const x = 2080 + i * 46, q = (x - 2290) / 230, y = 291 - q * q * 38; c.beginPath(); c.moveTo(x - 15, y); c.lineTo(x + 15, y); c.lineTo(x, y + 32); c.closePath(); c.fillStyle = COLORS[i % 8]; c.fill(); }
      drawLoose(c, s.items, g.d);
      if (!s.stage && !g.d.held) arrowAt(c, s.items[0].x, s.items[0].y - 76, g.t); else if (!s.stage) arrowAt(c, 2290, GROUND - 130, g.t);
    }
  }
];
