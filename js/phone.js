'use strict';
// The phone: big buttons for whichever body parts you've been given.

function startPhone(room) {
  const store = (k, v) => { try { if (v === undefined) return sessionStorage.getItem(k); sessionStorage.setItem(k, v); } catch (e) { return null; } };
  const pid = store('dc-pid') || randomId(12); store('dc-pid', pid);
  const held = new Map();             // pointerId -> button name
  const counts = {};
  let net = null, state = null, shown = '', joined = false, status = 'connecting';
  $('phone').hidden = false;
  try { $('nameInput').value = localStorage.getItem('dc-name') || ''; } catch (e) { /* fine */ }

  LEVELS.forEach((l, i) => { const o = document.createElement('option'); o.value = i; o.textContent = `${i + 1}. ${l.title}`; $('levelPick').append(o); });

  $('nameForm').onsubmit = e => {
    e.preventDefault();
    const name = $('nameInput').value.trim() || 'Mystery';
    try { localStorage.setItem('dc-name', name); } catch (err) { /* fine */ }
    $('nameInput').blur(); $('nameForm').hidden = true; $('pad').hidden = false; $('padName').textContent = name; message();
    keepAwake();
    const hello = () => net.send({ t: 'hello', name });
    net = phoneNet(room, pid, m => {
      if (m.t === 'who') return hello();
      if (m.t === 'full') { joined = false; status = 'full'; return message(); }
      if (m.t === 's' && Array.isArray(m.parts)) { joined = true; state = m; render(); }
    }, st => { if (st !== status && !(status === 'full' && st === 'ok')) { status = st; message(); } });
    net.onRoute = hello;
    setInterval(() => { if (joined) sendInput(); else hello(); }, 1000);
  };
  document.addEventListener('visibilitychange', () => { if (document.hidden) letGo(); else if (net) net.wake(); });
  addEventListener('blur', letGo);

  const sendInput = () => { if (net) net.send({ t: 'i', h: Array.from(new Set(held.values())), c: counts }); };
  function letGo() { if (!held.size) return; held.clear(); document.querySelectorAll('.key.on').forEach(k => k.classList.remove('on')); sendInput(); }

  function makeKey(btn, text, cls) {
    const k = document.createElement('button');
    k.type = 'button'; k.className = 'key' + (cls ? ' ' + cls : ''); k.textContent = text;
    const down = id => { held.set(id, btn); counts[btn] = (counts[btn] || 0) + 1; k.classList.add('on'); if (navigator.vibrate) navigator.vibrate(18); sendInput(); };
    const up = id => { if (held.get(id) !== btn) return; held.delete(id); if (!Array.from(held.values()).includes(btn)) k.classList.remove('on'); sendInput(); };
    k.onpointerdown = e => { e.preventDefault(); try { k.setPointerCapture(e.pointerId); } catch (err) { /* synthetic */ } down(e.pointerId); };
    k.onpointerup = k.onpointercancel = k.onlostpointercapture = e => up(e.pointerId);
    k.onkeydown = e => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); down('key'); } };
    k.onkeyup = e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); up('key'); } };
    k.oncontextmenu = e => e.preventDefault();
    return k;
  }

  function render() {
    message();
    const st = state, key = JSON.stringify([st.parts, st.down, st.color, st.swap]);
    document.documentElement.style.setProperty('--mine', st.color);
    $('padName').textContent = st.name;
    if (key !== shown) {
      const moved = shown && st.swap; shown = key; letGo();
      const box = $('parts'); box.textContent = ''; box.className = !st.down && st.parts.length > 3 ? 'many' : '';
      if (st.down) { box.append(makeKey('up', 'GET UP! Tap tap tap!', 'up')); if (navigator.vibrate) navigator.vibrate([90, 60, 180]); }
      else for (const id of st.parts) {
        const p = PARTS[id]; if (!p) continue;
        const d = document.createElement('section'), h = document.createElement('h2'), tip = document.createElement('small'), row = document.createElement('div');
        d.className = 'part' + (p.btns.length > 1 ? ' wide' : ''); row.className = 'keys'; tip.textContent = p.tip; h.append(p.name, tip);
        p.btns.forEach(b => row.append(makeKey(b[0], b[1]))); d.append(h, row); box.append(d);
      }
      if (moved && navigator.vibrate) navigator.vibrate([60, 40, 60, 40, 200]);
      drawMini();
    }
    const main = { lobby: 'Start', brief: 'Go!', clear: 'Next', end: 'Play again' }[st.phase];
    $('captain').hidden = !st.cap || st.phase === 'won'; $('mainBtn').hidden = !main; if (main) $('mainBtn').textContent = main;
    $('levelRow').hidden = st.phase !== 'lobby'; $('skipBtn').hidden = st.phase !== 'play';
    if (st.phase !== 'play') armSkip(false);
    if (document.activeElement !== $('levelPick')) $('levelPick').value = String(st.li);
  }
  function message() {
    const st = state, el = $('padMsg');
    if (status === 'full') el.textContent = 'The dinosaur is full: eight brains already. Hang on for a spare bit.';
    else if (status === 'lost') el.textContent = `Can't find the TV. Is code ${room} still on the screen?`;
    else if (status !== 'ok' || !st) el.textContent = 'Finding the dinosaur...';
    else if (st.swap) el.textContent = 'BRAIN SWAP! You are now: ' + names(st);
    else if (st.phase === 'lobby') el.textContent = st.cap ? `You're captain. Press Start when everyone is in (${st.n} so far).` : `You're in! Try your buttons and watch the TV.`;
    else if (st.phase === 'brief') el.textContent = 'You are: ' + names(st) + '. Have a practice!';
    else if (st.phase === 'play') el.textContent = 'You are: ' + names(st);
    else el.textContent = st.cap ? 'Carry on when everyone is ready.' : `Waiting for ${st.capName}.`;
  }
  const names = st => st.parts.map(id => PARTS[id] ? PARTS[id].name.toLowerCase() : '').join(' + ');

  // A little dinosaur with only your parts coloured in.
  function drawMini() {
    const cv = $('mini'), c = cv.getContext('2d'), col = {};
    PART_IDS.forEach(id => { col[id] = state.parts.includes(id) ? state.color : '#dfe3ea'; });
    c.clearRect(0, 0, cv.width, cv.height); c.save(); c.scale(0.72, 0.72); c.translate(208, -268);
    const d = newDino(0); d.neck = 0.4; drawDino(c, d, col); c.restore();
  }

  let skipArmed = false, skipTimer;
  function armSkip(on) { skipArmed = on; $('skipBtn').textContent = on ? 'Tap again to skip' : 'Skip this one'; clearTimeout(skipTimer); if (on) skipTimer = setTimeout(() => armSkip(false), 3000); }
  $('mainBtn').onclick = () => net.send({ t: 'go' });
  $('skipBtn').onclick = () => { if (skipArmed) { net.send({ t: 'skip' }); armSkip(false); } else armSkip(true); };
  $('levelPick').onchange = e => { net.send({ t: 'level', n: Number(e.target.value) }); e.target.blur(); };
}

/* ---------- Which screen is this? ---------- */
(function boot() {
  const code = location.hash.slice(1).toUpperCase();
  if (/^[A-Z]{5}$/.test(code)) return startPhone(code);
  $('home').hidden = false;
  const c = $('homeDino').getContext('2d'), d = newDino(0), col = {};
  PART_IDS.forEach((id, i) => { col[id] = COLORS[i]; });
  d.neck = 0.5; d.jaw = 0.9; d.armT = 1; d.feet.legL.x = 30; d.feet.legR.x = -30;
  (function loop() { if ($('home').hidden) return; d.t += 1 / 60; d.arms += 0.15; d.tail = Math.sin(d.t * 2) * 0.6; c.clearRect(0, 0, 760, 560); c.save(); c.scale(1.72, 1.72); c.translate(218, -272); drawDino(c, d, col); c.restore(); requestAnimationFrame(loop); })();
  $('hostBtn').onclick = () => { Sfx.unlock(); startHost(); };
  $('codeForm').onsubmit = e => { e.preventDefault(); const v = $('codeInput').value.trim().toUpperCase(); if (/^[A-Z]{5}$/.test(v)) { location.hash = v; location.reload(); } else $('codeInput').focus(); };
})();
