'use strict';
// The dinosaur: which parts exist, how it moves, and how it is drawn.

const GROUND = 575;
const PARTS = {
  legL:  { name: 'Left leg',  btns: [['legL', 'STEP']], tip: 'Take turns with the right leg' },
  legR:  { name: 'Right leg', btns: [['legR', 'STEP']], tip: 'Take turns with the left leg' },
  tail:  { name: 'Tail',      btns: [['tailL', '◀ LEAN'], ['tailR', 'LEAN ▶']], tip: 'Stop us falling over' },
  neck:  { name: 'Neck',      btns: [['neckU', '▲ UP'], ['neckD', '▼ DOWN']], tip: 'Hold to move the head' },
  jaws:  { name: 'Jaws',      btns: [['bite', 'BITE']], tip: 'Hold to grip, let go to drop' },
  arms:  { name: 'Tiny arms', btns: [['arms', 'WIGGLE']], tip: 'Small but important' },
  bum:   { name: 'Bottom',    btns: [['toot', 'TOOT']], tip: 'Toot to jump forward' },
  voice: { name: 'Big mouth', btns: [['roar', 'ROAR'], ['turn', 'TURN']], tip: 'Loud, and picks the direction' }
};
const PART_IDS = Object.keys(PARTS);
const BTN_PART = {};
PART_IDS.forEach(id => PARTS[id].btns.forEach(b => { BTN_PART[b[0]] = id; }));

function newDino(x) {
  return {
    x, z: 0, vx: 0, vz: 0, face: 1, lean: 0, leanV: 0, neck: 0.1, jaw: 0.35, tail: 0, bite: false,
    last: null, feet: { legL: { x: 18, t: 0 }, legR: { x: -18, t: 0 } },
    arms: 0, armT: 0, roarT: 0, tootCd: 0, turnCd: 0, down: false, mash: 0, need: 8, fallAmt: 0,
    locked: false, held: null, worn: {}, flip: 1, ev: {}, singe: 0, blink: 0, t: 0
  };
}

// inp.tap(btn) and inp.held(btn) already combine every player who owns that button.
function updateDino(d, dt, inp, mashers) {
  const ev = d.ev = {};
  d.t += dt;
  for (const k of ['armT', 'roarT', 'tootCd', 'turnCd', 'singe']) d[k] = Math.max(0, d[k] - dt);
  for (const k of ['legL', 'legR']) d.feet[k].t = Math.max(0, d.feet[k].t - dt * 5);
  d.flip += (d.face - d.flip) * Math.min(1, dt * 16);

  if (d.down) {
    d.fallAmt = Math.min(1, d.fallAmt + dt * 4); d.vx *= Math.exp(-dt * 5); d.x += d.vx * dt;
    d.z = Math.max(0, d.z - dt * 500); d.bite = false;
    d.mash = Math.max(0, d.mash + inp.anyTaps() - dt * 1.2);
    if (inp.anyTaps()) d.armT = 0.3;
    if (d.mash >= d.need) { d.down = false; d.lean = 0; d.leanV = 0; d.last = null; d.vz = 260; d.z = 1; ev.up = true; Sfx.play('hop'); }
    return;
  }
  d.fallAmt = Math.max(0, d.fallAmt - dt * 5);

  // Legs: alternating is a stride, repeating the same leg is a stumble.
  for (const k of ['legL', 'legR']) {
    if (!inp.tap(k)) continue;
    const other = k === 'legL' ? 'legR' : 'legL', good = d.last !== k;
    ev.step = k; ev[k] = true;
    d.feet[k].t = 1; Sfx.play('step', k === 'legL' ? 0 : 1);
    if (d.locked) { d.last = k; continue; }
    if (good) { d.vx += d.face * 165; d.leanV += d.face * 0.2; d.feet[k].x = 30; d.feet[other].x = -30; }
    else { d.vx += d.face * 55; d.leanV += d.face * 0.65; ev.stumble = k; }
    d.last = k;
    if (d.z <= 0) FX.burst(d.x + d.face * 20, GROUND, '#d9bb80', 4, 90, 6);
  }

  // Tail keeps the balance: small wobbles settle, big ones run away.
  const lean = (inp.held('tailR') ? 1 : 0) - (inp.held('tailL') ? 1 : 0);
  ev.tail = lean; d.tail += (lean - d.tail) * Math.min(1, dt * 9);
  if (d.locked) { d.lean += (lean * 0.28 - d.lean) * Math.min(1, dt * 6); d.leanV = 0; }
  else {
    const pull = Math.abs(d.lean) > 0.24 ? d.lean * 1.7 : -d.lean * 3;
    d.leanV += (pull + lean * 2.4 - d.leanV * 1.5) * dt; d.lean += d.leanV * dt;
    if (Math.abs(d.lean) > 0.85) {
      d.down = true; d.mash = 0; d.need = Math.max(8, mashers * 5); d.lean = Math.sign(d.lean) * 0.85; ev.fell = true;
      Sfx.play('fall'); FX.bump(16); FX.burst(d.x, GROUND - 10, '#d9bb80', 26, 330, 11);
      FX.word(d.x, GROUND - 210, pick(['TIMBER!', 'KERPLOP!', 'OOF!', 'WHOOPSIE!', 'WHO DID THAT?']), '#fff', 58);
      return;
    }
  }

  const nk = (inp.held('neckU') ? 1 : 0) - (inp.held('neckD') ? 1 : 0);
  ev.neck = nk; d.neck = clamp(d.neck + nk * dt * 1.9, -1, 1);

  const was = d.bite; d.bite = inp.held('bite') || inp.tap('bite');
  if (d.bite && !was) { ev.bite = true; Sfx.play('chomp'); }
  if (inp.tap('arms')) { ev.arms = true; d.armT = 0.45; Sfx.play('wiggle'); }
  d.arms += dt * (d.armT > 0 ? 34 : 3);

  if (inp.tap('roar') && d.roarT < 0.35) {
    ev.roar = true; d.roarT = 0.9; Sfx.play('roar'); FX.bump(9);
    const m = mouthOf(d); FX.word(m.x + d.face * 90, m.y - 20, pick(['ROAR!', 'RAAAWR!', 'GRAAAH!']), '#fff', 44);
  }
  if (inp.tap('turn') && d.turnCd <= 0) { ev.turn = true; d.face *= -1; d.turnCd = 0.3; Sfx.play('whoosh'); }
  if (inp.tap('toot') && d.tootCd <= 0) {
    ev.toot = true; d.tootCd = 0.45; Sfx.play('toot');
    const bx = d.x - d.face * 60, by = GROUND - d.z - 95;
    FX.burst(bx, by, ['#b9d86a', '#d8eda0'], 16, 190, 15, -60);
    FX.word(bx - d.face * 50, by - 30, pick(['PFFFT', 'TOOT!', 'PARP!', 'BRRRAP']), '#d8eda0', 34);
    if (d.z <= 0) { d.vz = 545; d.z = 1; if (!d.locked) d.vx += d.face * 215; }
  }
  d.jaw += ((d.roarT > 0.2 ? 1.1 : d.bite ? 0 : 0.35) - d.jaw) * Math.min(1, dt * 18);

  // Body
  const air = d.z > 0;
  if (air) { d.z += d.vz * dt; d.vz -= 1300 * dt; if (d.z <= 0) { d.z = 0; d.vz = 0; ev.land = true; Sfx.play('step'); FX.bump(4); } }
  d.vx = clamp(d.vx, -480, 480) * Math.exp(-dt * (air ? 0.7 : 3.1));
  if (d.locked) d.vx = 0;
  d.x += d.vx * dt;
}

// Falling on its face, the dino lifts its chin so the head stays above ground.
const neckAngle = d => lerp(lerp(1.12, -1.4, (d.neck + 1) / 2), -1.3, d.lean * d.face > 0 ? d.fallAmt : 0);
const hipHeight = d => 104 - 62 * d.fallAmt;
const tilt = d => d.lean * 0.62 + Math.sign(d.lean) * d.fallAmt * 0.75;

// Where a point on the body (relative to the hips, facing right) is in the world.
function bodyPoint(d, px, py) {
  const a = tilt(d) * d.face, cs = Math.cos(a), sn = Math.sin(a);
  return { x: d.x + d.face * (px * cs - py * sn), y: GROUND - d.z - hipHeight(d) + px * sn + py * cs };
}
function headLocal(d) {
  const a = neckAngle(d);
  return { x: 58 + Math.cos(a) * 98, y: -44 + Math.sin(a) * 98, rot: a * 0.42 };
}
function mouthOf(d) {
  const h = headLocal(d), cs = Math.cos(h.rot), sn = Math.sin(h.rot);
  return bodyPoint(d, h.x + 58 * cs - 6 * sn, h.y + 58 * sn + 6 * cs);
}
function headTopOf(d) { const h = headLocal(d); return bodyPoint(d, h.x, h.y - 46); }

const SKIN = '#8fcf6b';
// colors: { partId: colour }. Each part wears the colour of whoever controls it.
function drawDino(c, d, colors, itemDraw) {
  const col = id => colors[id] || SKIN, OUT = 5;
  c.save();
  c.lineJoin = c.lineCap = 'round';
  const hip = hipHeight(d);
  if (d.z < 200) oval(c, d.x, GROUND + 5, 82 - d.z * 0.2, 13, 'rgba(60,45,20,.25)');
  c.translate(d.x, GROUND - d.z);
  c.scale(Math.abs(d.flip) < 0.15 ? 0.15 * Math.sign(d.flip || 1) : d.flip, 1);
  const outline = w => { c.strokeStyle = INK; c.lineWidth = w || OUT; c.stroke(); };
  const blob = (x, y, rx, ry, f, r) => { oval(c, x, y, rx, ry, f, r); outline(); };

  const leg = (id, far) => {
    const f = d.feet[id], lift = Math.sin(f.t * Math.PI) * 30 + (d.z > 0 ? 14 : 0);
    const sx = far ? 12 : -10, hx = sx, hy = -hip + 12;
    let fx = f.x + sx * 0.6, fy = -lift;
    if (d.fallAmt > 0) { fx = lerp(fx, 70 + (far ? 24 : 0) + Math.sin(d.t * 14 + sx) * 10, d.fallAmt); fy = lerp(fy, -40 + sx, d.fallAmt); }
    const kx = (hx + fx) / 2 + 20, ky = (hy + fy) / 2 - 2;
    const path = () => { c.beginPath(); c.moveTo(hx, hy); c.quadraticCurveTo(kx + 8, ky, fx, fy - 12); };
    path(); c.strokeStyle = INK; c.lineWidth = 42; c.stroke();
    rr(c, fx - 20, fy - 20, 60, 22, 11); c.fillStyle = col(id); c.fill(); outline();
    path(); c.strokeStyle = col(id); c.lineWidth = 32; c.stroke();
    if (far) { path(); c.strokeStyle = 'rgba(31,42,68,.16)'; c.lineWidth = 32; c.stroke(); }
    c.fillStyle = '#fff'; for (let i = 0; i < 3; i++) { c.beginPath(); c.arc(fx + 14 + i * 10, fy - 5, 4, 0, TAU); c.fill(); }
  };

  leg('legR', true);
  c.save();
  c.translate(0, -hip); c.rotate(tilt(d) * d.face);

  // Tail
  const wag = d.tail * d.face * 62 + Math.sin(d.t * 3) * 7;
  c.beginPath(); c.moveTo(-14, -48); c.quadraticCurveTo(-110, -44 + wag * 0.3, -205, -34 + wag); c.quadraticCurveTo(-110, 26 + wag * 0.4, -14, 34); c.closePath();
  c.fillStyle = col('tail'); c.fill(); outline();
  // Back spikes
  c.fillStyle = '#ffeab0';
  for (const [x, y] of [[-30, -52], [2, -66], [34, -74]]) { c.beginPath(); c.moveTo(x - 13, y + 14); c.lineTo(x - 5, y - 14); c.lineTo(x + 15, y + 10); c.closePath(); c.fill(); outline(4); }
  const arm = (x, y) => {
    const w = Math.sin(d.arms + x) * (d.armT > 0 ? 0.8 : 0.12);
    c.save(); c.translate(x, y); c.rotate(0.5 + w);
    const p = () => { c.beginPath(); c.moveTo(0, 0); c.lineTo(15, 13); c.lineTo(30, 8); };
    p(); c.strokeStyle = INK; c.lineWidth = 19; c.stroke(); p(); c.strokeStyle = col('arms'); c.lineWidth = 10; c.stroke();
    c.restore();
  };
  arm(86, -26);
  blob(36, -26, 62, 48, SKIN);
  // Neck
  const h = headLocal(d), np = () => { c.beginPath(); c.moveTo(48, -40); c.quadraticCurveTo(66, -48, h.x - 4, h.y - 8); };
  np(); c.strokeStyle = INK; c.lineWidth = 58; c.stroke(); np(); c.strokeStyle = col('neck'); c.lineWidth = 48; c.stroke();
  oval(c, 52, -8, 38, 24, 'rgba(255,255,255,.35)', -0.3);
  blob(-14, -8, 60, 50, col('bum'));
  if (d.singe > 0) for (let i = 0; i < 3; i++) { c.beginPath(); const q = Math.sin(d.t * 25 + i * 2) * 8; c.moveTo(-70 + i * 14, -8); c.quadraticCurveTo(-84 + i * 14, -40, -62 + i * 14 + q, -58 - q); c.quadraticCurveTo(-46 + i * 14, -36, -52 + i * 14, -8); c.fillStyle = i % 2 ? '#ffc814' : '#ff5147'; c.fill(); }
  if (d.worn.undies) {
    c.save(); oval(c, -14, -8, 60, 50); c.clip(); c.fillStyle = '#fff'; c.fillRect(-80, -14, 140, 60);
    c.fillStyle = '#ff5147'; for (let i = 0; i < 12; i++) { c.beginPath(); c.arc(-66 + (i % 6) * 22 + (i > 5 ? 11 : 0), i > 5 ? 26 : 6, 5, 0, TAU); c.fill(); }
    c.fillStyle = '#2f86ff'; c.fillRect(-80, -18, 140, 9); c.restore(); oval(c, -14, -8, 60, 50); outline();
  }
  c.restore();
  leg('legL', false);
  c.save(); c.translate(0, -hip); c.rotate(tilt(d) * d.face);
  arm(66, -16);

  // Head
  c.translate(h.x, h.y); c.rotate(h.rot);
  if (d.held && itemDraw) { c.save(); c.translate(66, 12); c.rotate(-h.rot - tilt(d) * d.face); itemDraw(c, d.held); c.restore(); }
  c.save(); c.translate(-14, 2); c.rotate(d.jaw * 0.6);
  rr(c, -8, -4, 88, 24, 11); c.fillStyle = col('jaws'); c.fill(); outline();
  c.fillStyle = '#ff7c92'; rr(c, 6, -5, 58, 8, 4); c.fill();
  c.restore();
  c.fillStyle = '#fff';
  for (let i = 0; i < 6; i++) { c.beginPath(); c.moveTo(2 + i * 12, 2); c.lineTo(8 + i * 12, 15); c.lineTo(14 + i * 12, 2); c.closePath(); c.fill(); outline(2.5); }
  rr(c, -36, -46, 118, 52, 24); c.fillStyle = col('voice'); c.fill(); outline();
  c.fillStyle = INK; oval(c, 68, -30, 4, 5, INK);
  if (d.down) { c.beginPath(); c.moveTo(-6, -38); c.lineTo(12, -20); c.moveTo(12, -38); c.lineTo(-6, -20); outline(6); }
  else {
    const blink = d.t % 4 < 0.12, wide = d.roarT > 0 || Math.abs(d.lean) > 0.45 || d.singe > 0;
    if (blink) { c.beginPath(); c.moveTo(-10, -29); c.lineTo(14, -29); outline(6); }
    else { oval(c, 3, -30, wide ? 17 : 14, wide ? 18 : 14, '#fff'); outline(4); oval(c, 8, -29, wide ? 5 : 7, wide ? 5 : 8, INK); }
    c.beginPath(); c.moveTo(-12, wide ? -58 : -50); c.lineTo(20, wide ? -56 : -45); outline(6);
  }
  if (d.worn.hat) {
    c.save(); c.translate(-4, -46); c.rotate(-0.16); c.fillStyle = '#2b3040';
    rr(c, -28, -58, 56, 58, 5); c.fill(); outline(); c.fillStyle = '#ff5147'; c.fillRect(-26, -18, 52, 11); rr(c, -46, -7, 92, 12, 6); c.fillStyle = '#2b3040'; c.fill(); outline(); c.restore();
  }
  if (d.worn.tie) { c.save(); c.translate(-28, 22); drawTie(c); c.restore(); }
  c.restore();
  c.restore();
}
function drawTie(c) {
  c.fillStyle = '#ff5147'; c.strokeStyle = INK; c.lineWidth = 4;
  for (const s of [-1, 1]) { c.beginPath(); c.moveTo(0, 0); c.lineTo(s * 30, -18); c.lineTo(s * 30, 18); c.closePath(); c.fill(); c.stroke(); }
  oval(c, 0, 0, 8, 9, '#ffc814'); c.stroke();
}
