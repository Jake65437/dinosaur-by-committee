'use strict';
// The TV: runs the game, owns all the rules, and tells each phone what to show.

const $ = id => document.getElementById(id);
const AWAY_MS = 7000;

function startHost() {
  const room = (() => { let r = null; try { r = sessionStorage.getItem('dc-room'); } catch (e) { /* private mode */ } if (!/^[A-Z]{5}$/.test(r || '')) { r = randomId(5); try { sessionStorage.setItem('dc-room', r); } catch (e) { /* fine */ } } return r; })();
  const url = location.href.split('#')[0].split('?')[0] + '#' + room;
  const stage = $('stage'), ctx = stage.getContext('2d');
  const players = [];                 // {pid, name, color, held:Set, counts, seen, away, flash, stats}
  let owners = {};                    // partId -> pid
  let phase = 'lobby', phaseAt = Date.now(), li = 0, captainPid = null;
  let taps = {}, total = 0;           // taps waiting for the next step
  const kbHeld = new Set();
  let g = null, s = null, L = null, cam = 0, freeze = 0, results = [], photos = [], falls = 0, wonT = 0;

  $('tv').hidden = false; $('home').hidden = true;
  $('roomCode').textContent = room; $('cornerCode').textContent = 'Join: ' + room;
  $('joinUrl').textContent = url.replace(/^https?:\/\//, '');
  drawQR(url);

  /* ---------- Players and body parts ---------- */
  const byId = pid => players.find(p => p.pid === pid);
  const active = () => players.filter(p => !p.away);
  const partsOf = pid => PART_IDS.filter(id => owners[id] === pid);
  const captain = () => { const c = byId(captainPid); if (c && !c.away) return c; const n = active()[0]; captainPid = n ? n.pid : null; return n; };

  // Hands out unowned parts and evens things up, moving as little as possible.
  function balance() {
    const a = active(); if (!a.length) return;
    const load = p => partsOf(p.pid).length, least = () => a.slice().sort((x, y) => load(x) - load(y))[0], most = () => a.slice().sort((x, y) => load(y) - load(x))[0];
    for (const id of PART_IDS) if (!a.some(p => p.pid === owners[id])) delete owners[id];
    for (const id of PART_IDS) if (!owners[id]) owners[id] = least().pid;
    while (load(most()) - load(least()) > 1) { const own = partsOf(most().pid); owners[own[own.length - 1]] = least().pid; }
    splitLegs(a);
  }
  // Two legs on one phone would be far too sensible.
  function splitLegs(a) {
    if (a.length < 2 || owners.legL !== owners.legR) return;
    const other = PART_IDS.find(id => owners[id] !== owners.legR);
    const t = owners[other]; owners[other] = owners.legR; owners.legR = t;
  }
  function deal() {
    const a = shuffle(active()); if (!a.length) return;
    owners = {};
    ['legL', 'legR'].concat(shuffle(PART_IDS.slice(2))).forEach((id, i) => { owners[id] = a[i % a.length].pid; });
    players.forEach(p => p.held.clear());
  }
  const colors = () => { const c = {}; for (const id of PART_IDS) { const p = byId(owners[id]); if (p) c[id] = p.color; } return c; };

  /* ---------- Messages from phones ---------- */
  const net = hostNet(room, (pid, m) => {
    let p = byId(pid);
    if (m.t === 'hello') {
      const name = String(m.name || '').replace(/\s+/g, ' ').trim().slice(0, 12) || 'Mystery';
      if (!p) {
        if (players.length >= MAX_PLAYERS) { const gone = players.findIndex(q => q.away); if (gone < 0) return net.send(pid, { t: 'full' }); players.splice(gone, 1); }
        p = { pid, name, color: COLORS.find(c => !players.some(q => q.color === c)), held: new Set(), counts: {}, seen: Date.now(), away: false, flash: 0, stats: {} };
        players.push(p); Sfx.play('join', players.length); balance(); chips();
      } else if (p.name !== name) { p.name = name; chips(); }
      p.last = '';
    }
    if (!p) return net.send(pid, { t: 'who' });
    p.seen = Date.now();
    if (p.away) { p.away = false; balance(); chips(); }
    if (m.t === 'i') input(p, m);
    else if (m.t === 'go' && captain() === p) advance();
    else if (m.t === 'skip' && captain() === p && phase === 'play') { results[li] = { stars: 0, time: 0 }; next(); }
    else if (m.t === 'level' && captain() === p && phase === 'lobby') li = clamp(Math.floor(Number(m.n)) || 0, 0, LEVELS.length - 1);
  }, st => {
    const ok = st.direct || st.relays > 0, el = $('netStatus');
    const local = location.protocol === 'file:';
    el.textContent = local ? 'Phones can only join once this is on a website, such as GitHub Pages.' : ok ? 'Ready for phones' : 'No connection. Check the internet on this device.';
    el.className = 'net' + (ok && !local ? '' : ' bad');
  });

  function input(p, m) {
    const held = Array.isArray(m.h) ? m.h : [], counts = m.c && typeof m.c === 'object' ? m.c : {};
    p.held = new Set(held.filter(b => BTN_PART[b] && owners[BTN_PART[b]] === p.pid));
    for (const b of Object.keys(BTN_PART).concat('up')) {
      const now = Number(counts[b]) || 0, was = p.counts[b] || 0; p.counts[b] = now;
      // A phone that reloads starts counting from zero again.
      const n = Math.min(4, now >= was ? now - was : now); if (!n) continue;
      total += n; p.flash = 0.18;
      if (b === 'up' || owners[BTN_PART[b]] !== p.pid) continue;
      taps[b] = (taps[b] || 0) + n; if (phase === 'play') p.stats[b] = (p.stats[b] || 0) + n;
    }
  }

  // What each phone should be showing. Sent when it changes, and every 2s as a heartbeat.
  let beat = 0;
  function tellPhones() {
    const now = Date.now(), cap = captain(), force = now - beat > 2000; if (force) beat = now;
    for (const p of players) {
      if (p.away) continue;
      const msg = { t: 's', phase, name: p.name, color: p.color, parts: partsOf(p.pid), cap: cap === p, capName: cap ? cap.name : '', down: !!(g && g.d.down && phase === 'play'), n: active().length, li, swap: freeze > 0 };
      const j = JSON.stringify(msg);
      if (force || j !== p.last) { p.last = j; net.send(p.pid, msg); }
    }
  }
  setInterval(() => {
    const now = Date.now(); let changed = false;
    for (const p of players) if (!p.away && now - p.seen > AWAY_MS) { p.away = true; p.held.clear(); changed = true; }
    if (phase === 'lobby') for (let i = players.length - 1; i >= 0; i--) if (players[i].away && now - players[i].seen > 25000) { players.splice(i, 1); changed = true; }
    if (changed) { balance(); chips(); }
    tellPhones();
  }, 100);

  /* ---------- Moving between screens ---------- */
  function show(name) {
    phase = name; phaseAt = Date.now(); taps = {}; total = 0;
    $('lobby').hidden = name !== 'lobby'; $('brief').hidden = name !== 'brief'; $('clear').hidden = name !== 'clear' && name !== 'end';
    $('goal').hidden = name !== 'play' && name !== 'won'; $('banner').hidden = true; $('cornerCode').hidden = name === 'lobby'; $('chips').hidden = name === 'end';
    $('tools').classList.toggle('quiet', name === 'play');
    chips();
  }
  function advance() {
    if (Date.now() - phaseAt < 700) return;
    Sfx.play('click');
    if (phase === 'lobby') { if (active().length || kbUsed) { results = []; photos = []; falls = 0; players.forEach(p => { p.stats = {}; }); brief(); } }
    else if (phase === 'brief') play();
    else if (phase === 'clear') next();
    else if (phase === 'end') { li = 0; lobby(); }
  }
  function idle(x) { L = null; s = null; g = { d: newDino(x), t: 0 }; g.d.locked = true; cam = 0; FX.reset(); }
  function lobby() { idle(820); show('lobby'); }
  function brief() {
    if (li > 0 || results.length) deal(); else balance();
    idle(930); show('brief');
    const l = LEVELS[li];
    $('briefNo').textContent = `Objective ${li + 1} of ${LEVELS.length}`; $('briefTitle').textContent = l.title; $('briefText').textContent = l.brief;
    Voice.say(l.title + '. ' + l.brief);
  }
  function play() {
    Voice.stop(); L = LEVELS[li]; FX.reset();
    g = {
      d: newDino(L.startX || 160), t: 0, won: false, dropped: null, grip: 0, counts: {},
      count(k) { this.counts[k] = (this.counts[k] || 0) + 1; },
      owner: part => byId(owners[part]),
      snap(caption) { this.shot = caption; },
      swap() {
        if (active().length > 1) deal();
        freeze = 4.5; this.grip = 2.5; Sfx.play('swap'); chips();
        $('banner').innerHTML = '<b>Brain swap!</b>Check your phone. You are a different bit now.'; $('banner').hidden = false;
      }
    };
    g.d.locked = !!L.locked; s = L.setup(g); cam = camTarget(); freeze = 0;
    show('play'); Sfx.play('go');
  }
  function next() { if (++li >= LEVELS.length) finale(); else brief(); }
  function starRow(n) { const el = $('stars'); el.textContent = ''; el.setAttribute('aria-label', n + ' of 3 stars'); for (let i = 0; i < 3; i++) { const e = document.createElement('span'); e.textContent = '★'; if (i >= n) e.className = 'off'; el.append(e); } }
  const mmss = t => Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0');
  function clear() {
    const stars = g.t <= L.par[0] ? 3 : g.t <= L.par[1] ? 2 : 1;
    results[li] = { stars, time: g.t };
    $('clearTitle').textContent = ['', 'We got there', 'Pretty good!', 'Magnificent!'][stars]; $('stars').hidden = false; starRow(stars);
    $('clearTime').textContent = `${L.title}: ${mmss(g.t)}` + (stars < 3 ? `. Three stars needs ${mmss(L.par[0])}` : '');
    $('nextBtn').textContent = li + 1 < LEVELS.length ? 'Next' : 'See the results';
    putPhotos(L.id === 'photo'); putAwards(3); show('clear');
  }
  function finale() {
    const got = results.reduce((m, r) => m + (r ? r.stars : 0), 0), time = results.reduce((m, r) => m + (r ? r.time : 0), 0);
    idle(640); $('clearTitle').textContent = 'You were a dinosaur!'; $('stars').hidden = true;
    $('clearTime').textContent = `${got} stars, ${mmss(time)} on the clock, and ${falls} ${falls === 1 ? 'fall' : 'falls'}`;
    $('nextBtn').textContent = 'Play again'; putPhotos(true); putAwards(4); show('end'); Sfx.play('win');
  }
  function putPhotos(on) {
    const el = $('photos'); el.textContent = ''; if (!on) return;
    photos.slice(-4).forEach(p => { const f = document.createElement('figure'), k = document.createElement('figcaption'); k.textContent = p.caption; f.append(p.canvas, k); el.append(f); });
  }
  function putAwards(max) {
    const sum = (p, ...b) => b.reduce((m, k) => m + (p.stats[k] || 0), 0), all = p => sum(p, ...Object.keys(BTN_PART));
    const list = [
      ['Gassiest', p => sum(p, 'toot'), n => `${n} toots`], ['Loudest', p => sum(p, 'roar'), n => `${n} roars`],
      ['Best stomper', p => sum(p, 'legL', 'legR'), n => `${n} steps`], ['Wiggliest', p => sum(p, 'arms'), n => `${n} wiggles`],
      ['Snappiest', p => sum(p, 'bite'), n => `${n} bites`], ['Most likely to trip us', p => p.stats.stumble || 0, n => `${n} double steps`],
      ['Most indecisive', p => sum(p, 'turn'), n => `turned around ${n} times`], ['Nosiest neck', p => sum(p, 'neckU', 'neckD'), n => `${n} neck moves`],
      ['Fastest thumbs', all, n => `${n} presses in total`]
    ];
    const el = $('awards'), used = new Set(); el.textContent = '';
    for (const [title, f, txt] of shuffle(list)) {
      if (el.children.length >= max) break;
      const best = players.filter(p => !used.has(p.pid)).sort((a, b) => f(b) - f(a))[0];
      if (!best || f(best) < 2 || players.some(p => f(p) > f(best))) continue; // only ever give an award to its true winner
      used.add(best.pid);
      const d = document.createElement('div'), b = document.createElement('b'); d.className = 'award'; d.style.background = best.color; b.textContent = best.name; d.append(title, b, txt(f(best))); el.append(d);
    }
  }

  /* ---------- On-screen bits ---------- */
  function chips() {
    const el = $('chips'); el.textContent = ''; el.className = players.length > 6 ? 'full' : '';
    for (const p of players) {
      const d = document.createElement('div'), b = document.createElement('b'), t = document.createElement('span');
      d.className = 'chip' + (p.away ? ' away' : ''); d.style.background = p.color; b.textContent = p.name;
      t.textContent = p.away ? 'Phone asleep' : partsOf(p.pid).map(id => PARTS[id].name).join(' + '); d.append(b, t); el.append(d); p.chip = d;
    }
    const n = active().length, c = captain();
    $('lobbyMsg').textContent = !n ? 'Point your phone camera at the code. Everyone gets a different bit of the dinosaur.' : n < 4 ? `${n} joined. Best with 4 to 8. Try your buttons while you wait!` : `${n} brains aboard! ${c.name} is captain and can press Start. Try your buttons!`;
    $('startBtn').hidden = !(n || kbUsed); $('briefWait').textContent = c ? `Find your bit and try it. ${c.name}, press Go when everyone is ready.` : 'Press Go when ready.';
    $('clearWait').textContent = c ? `${c.name}, you can carry on from your phone.` : '';
  }
  function drawQR(text) {
    const cv = $('qr'); if (!window.qrcode) { cv.hidden = true; return; }
    const q = qrcode(0, 'M'); q.addData(text); q.make();
    const n = q.getModuleCount(), k = 8, pad = 2; cv.width = cv.height = (n + pad * 2) * k;
    const c = cv.getContext('2d'); c.fillStyle = '#fff'; c.fillRect(0, 0, cv.width, cv.height); c.fillStyle = '#111827';
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) c.fillRect((x + pad) * k, (y + pad) * k, k, k);
  }

  /* ---------- Keyboard, for trying it alone ---------- */
  let kbUsed = false;
  const KEYS = { KeyA: 'legL', KeyD: 'legR', ArrowLeft: 'tailL', ArrowRight: 'tailR', ArrowUp: 'neckU', ArrowDown: 'neckD', Space: 'bite', KeyW: 'arms', KeyT: 'toot', KeyR: 'roar', KeyF: 'turn' };
  addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.code === 'Enter' && !e.repeat && e.target.tagName !== 'BUTTON') { Sfx.unlock(); return advance(); }
    const b = KEYS[e.code]; if (!b) return; e.preventDefault(); if (e.repeat) return;
    if (!kbUsed) { kbUsed = true; chips(); }
    kbHeld.add(b); taps[b] = (taps[b] || 0) + 1; total++;
  });
  addEventListener('keyup', e => { kbHeld.delete(KEYS[e.code]); if (KEYS[e.code]) e.preventDefault(); });
  addEventListener('blur', () => kbHeld.clear());

  /* ---------- Buttons ---------- */
  for (const id of ['startBtn', 'goBtn', 'nextBtn']) $(id).onclick = e => { e.currentTarget.blur(); advance(); };
  const prefs = { sound: true, music: true, voice: true };
  try { Object.assign(prefs, JSON.parse(localStorage.getItem('dc-prefs') || '{}')); } catch (e) { /* defaults */ }
  const applyPrefs = () => {
    Sfx.on = prefs.sound; Sfx.music = prefs.music; Voice.on = prefs.voice; if (!prefs.voice) Voice.stop();
    $('muteBtn').textContent = 'Sound ' + (prefs.sound ? 'on' : 'off'); $('musicBtn').textContent = 'Music ' + (prefs.music ? 'on' : 'off'); $('voiceBtn').textContent = 'Voice ' + (prefs.voice ? 'on' : 'off');
    try { localStorage.setItem('dc-prefs', JSON.stringify(prefs)); } catch (e) { /* fine */ }
  };
  for (const [id, k] of [['muteBtn', 'sound'], ['musicBtn', 'music'], ['voiceBtn', 'voice']]) $(id).onclick = e => { prefs[k] = !prefs[k]; applyPrefs(); e.currentTarget.blur(); };
  $('fullBtn').hidden = !document.documentElement.requestFullscreen;
  $('fullBtn').onclick = e => { e.currentTarget.blur(); if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen().catch(() => {}); };
  let quietTimer;
  addEventListener('pointermove', () => { $('tools').classList.remove('quiet'); clearTimeout(quietTimer); quietTimer = setTimeout(() => { if (phase === 'play') $('tools').classList.add('quiet'); }, 2500); });
  applyPrefs();
  addEventListener('pointerdown', () => Sfx.unlock());
  keepAwake();

  /* ---------- Game loop ---------- */
  const camTarget = () => clamp(g.d.x - W * 0.42 + g.d.face * 70, 0, Math.max(0, L.len - W));
  function step(dt) {
    const now = taps, any = total; taps = {}; total = 0;
    FX.update(dt); g.t += dt;
    const live = players.filter(p => !p.away);
    if (phase === 'play' && players.length && !live.length && !kbUsed) { g.t -= dt; return; } // every phone is asleep, so wait
    const inp = {
      tap: b => !!now[b], anyTaps: () => any,
      held: b => kbHeld.has(b) || (b === 'bite' && g.grip > 0) || live.some(p => p.held.has(b) && owners[BTN_PART[b]] === p.pid)
    };
    if (freeze > 0) { g.t -= dt; freeze -= dt; if (freeze <= 0) $('banner').hidden = true; return; }
    if (g.grip > 0) g.grip -= dt;
    const d = g.d;
    updateDino(d, dt, inp, Math.max(1, live.length));
    if (d.ev.fell && phase === 'play') falls++;
    if (d.ev.stumble && phase === 'play') { const p = byId(owners[d.ev.stumble]); if (p) p.stats.stumble = (p.stats.stumble || 0) + 1; }
    if (!L) return;
    const lim = clamp(d.x, 70, L.len - 70); if (lim !== d.x) { d.x = lim; d.vx = 0; }
    if (phase === 'play') { L.update(g, s, dt); if (g.won) { phase = 'won'; phaseAt = Date.now(); wonT = 2.8; Sfx.play('done'); } }
    else if (phase === 'won') { g.t -= dt; FX.confetti(cam); wonT -= dt; if (wonT <= 0) clear(); }
    cam += (camTarget() - cam) * Math.min(1, dt * 4);
  }
  function draw(k) {
    const c = ctx, d = g.d;
    c.setTransform(k, 0, 0, k, 0, 0);
    if (FX.shake > 0) c.translate(rnd(-1, 1) * FX.shake, rnd(-1, 1) * FX.shake);
    scenery(c, cam, L ? L.len : W, performance.now() / 1000);
    c.save(); c.translate(-cam, 0);
    if (L && L.back) L.back(c, g, s);
    drawDino(c, d, colors(), drawItem);
    if (L && L.front) L.front(c, g, s);
    if (g.shot) { takePhoto(k, g.shot); g.shot = null; }
    FX.draw(c);
    if (d.down) {
      const y = GROUND - 330, x = clamp(d.x, cam + 330, cam + W - 330); label(c, 'Everybody tap to get up!', x, y, 40, '#ffc814');
      rr(c, x - 160, y + 34, 320, 26, 13); c.fillStyle = INK; c.fill(); rr(c, x - 155, y + 39, 310 * clamp(d.mash / d.need, 0.05, 1), 16, 8); c.fillStyle = '#7ddc7a'; c.fill();
    } else if (Math.abs(d.lean) > 0.42 && !d.locked) label(c, d.lean > 0 ? '◀ Tail! Lean left!' : 'Tail! Lean right! ▶', clamp(d.x, cam + 290, cam + W - 290), 215, 38, '#ffc814');
    c.restore();
    if (L && L.overlay && phase !== 'clear') L.overlay(c, g, s);
    if (phase === 'end') FX.confetti(0);
  }
  function takePhoto(k, caption) {
    const cv = document.createElement('canvas'); cv.width = 360; cv.height = 250;
    cv.getContext('2d').drawImage(stage, 220 * k, 95 * k, 720 * k, 500 * k, 0, 0, 360, 250); photos.push({ canvas: cv, caption });
  }
  function resize() {
    const w = Math.min(innerWidth, innerHeight * W / H), h = w * H / W;
    for (const el of [stage, $('ui')]) { el.style.width = w + 'px'; el.style.height = h + 'px'; }
    $('tv').style.setProperty('--u', w / 100 + 'px');
    stage.width = Math.round(Math.min(1920, Math.max(640, w * Math.min(2, devicePixelRatio || 1)))); stage.height = Math.round(stage.width * H / W);
  }
  addEventListener('resize', resize); resize();
  let last = performance.now(), acc = 0, shownGoal = '', shownClock = '';
  function frame(t) {
    requestAnimationFrame(frame);
    acc = Math.min(0.1, acc + (t - last) / 1000); last = t;
    while (acc >= 1 / 60) { acc -= 1 / 60; step(1 / 60); }
    draw(stage.width / W);
    for (const p of players) { p.flash = Math.max(0, p.flash - 1 / 60); if (p.chip) p.chip.classList.toggle('on', p.flash > 0 || p.held.size > 0); }
    if (L && s && (phase === 'play' || phase === 'won')) {
      const q = phase === 'won' ? 'You did it!' : L.goal(g, s), m = mmss(g.t);
      if (q !== shownGoal) $('goalText').textContent = shownGoal = q; if (m !== shownClock) $('clock').textContent = shownClock = m;
    }
  }
  lobby(); requestAnimationFrame(frame);

  // For debugging from the console.
  window.DC = { players, step, draw, advance, get g() { return g; }, get s() { return s; }, get L() { return L; }, get phase() { return phase; }, get owners() { return owners; }, taps: b => { taps[b] = (taps[b] || 0) + 1; total++; }, held: kbHeld, room, jump(n) { li = n; results[n] = null; brief(); phaseAt = 0; advance(); }, clear, finale };
}

// Stops the TV or phone from dimming mid-game, where the browser allows it.
function keepAwake() {
  if (!navigator.wakeLock) return;
  const ask = () => { if (!document.hidden) navigator.wakeLock.request('screen').catch(() => {}); };
  ask(); document.addEventListener('visibilitychange', ask);
}
