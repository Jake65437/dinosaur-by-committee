'use strict';
// Connects phones to the TV. GitHub Pages only serves files, so two free public
// services help the devices find each other:
//   1. PeerJS (WebRTC): phones talk straight to the TV. Fast, tried first.
//   2. MQTT brokers: messages are relayed. Used when a network blocks option 1.
// The TV listens on both at once; each phone uses whichever works.

const NET_PREFIX = 'dino-committee-';
const BROKERS = ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt'];
const enc = new TextEncoder(), dec = new TextDecoder();
const randomId = n => { const a = 'ABCDEFGHJKMNPQRSTUVWXYZ'; let s = ''; for (let i = 0; i < n; i++) s += a[Math.floor(Math.random() * a.length)]; return s; };
const parseMsg = s => { try { const m = JSON.parse(s); return m && typeof m === 'object' ? m : null; } catch (e) { return null; } };

// Just enough MQTT 3.1.1 for publish and subscribe over a WebSocket.
function Mqtt(url, subTopic, onReady, onMessage, onClose) {
  let ws, buf = new Uint8Array(0), ping, closed = false;
  const str = s => { const b = enc.encode(s); return [b.length >> 8, b.length & 255, ...b]; };
  const packet = (type, body) => {
    const out = [type]; let n = body.length;
    do { let b = n % 128; n = Math.floor(n / 128); if (n) b |= 128; out.push(b); } while (n);
    if (ws.readyState === 1) ws.send(new Uint8Array(out.concat(body)));
  };
  const end = () => { if (closed) return; closed = true; clearInterval(ping); try { ws.close(); } catch (e) { /* already closed */ } onClose(); };
  try { ws = new WebSocket(url, 'mqtt'); } catch (e) { setTimeout(end, 0); return { publish() {}, close() { closed = true; } }; }
  ws.binaryType = 'arraybuffer';
  ws.onopen = () => packet(0x10, [...str('MQTT'), 4, 2, 0, 60, ...str('dc' + randomId(14))]);
  ws.onclose = ws.onerror = end;
  ws.onmessage = ev => {
    const add = new Uint8Array(ev.data), all = new Uint8Array(buf.length + add.length);
    all.set(buf); all.set(add, buf.length); buf = all;
    for (;;) {
      let len = 0, mul = 1, p = 1, b;
      do { if (p >= buf.length) return; b = buf[p++]; len += (b & 127) * mul; mul *= 128; } while (b & 128);
      if (buf.length < p + len) return;
      const type = buf[0] >> 4, body = buf.slice(p, p + len);
      buf = buf.slice(p + len);
      if (type === 2) { if (body[1] !== 0) return end(); packet(0x82, [0, 1, ...str(subTopic), 0]); ping = setInterval(() => packet(0xC0, []), 30000); }
      else if (type === 9) onReady();
      else if (type === 3) { const t = (body[0] << 8) | body[1]; const m = parseMsg(dec.decode(body.slice(2 + t))); if (m) onMessage(m); }
    }
  };
  return {
    publish: (topic, msg) => packet(0x30, [...str(topic), ...enc.encode(JSON.stringify(msg))]),
    close() { closed = true; clearInterval(ping); try { ws.close(); } catch (e) { /* already closed */ } }
  };
}

// TV side. onMessage(playerId, message); onStatus({direct, relays})
function hostNet(room, onMessage, onStatus) {
  const routes = new Map(); // playerId -> function that sends to that phone
  const status = { direct: false, relays: 0 };
  const base = NET_PREFIX + room;
  const got = (m, reply) => {
    if (typeof m.pid !== 'string' || m.pid.length > 24) return;
    routes.set(m.pid, reply(m.pid));
    onMessage(m.pid, m);
  };
  const startPeer = () => {
    if (!window.Peer) return;
    const peer = new Peer(base, { debug: 0 });
    const flag = v => { status.direct = v; onStatus(status); };
    peer.on('open', () => flag(true));
    peer.on('connection', conn => conn.on('data', d => {
      const m = typeof d === 'string' ? parseMsg(d) : null;
      if (m) got(m, () => msg => { if (conn.open) conn.send(JSON.stringify(msg)); });
    }));
    peer.on('disconnected', () => { flag(false); setTimeout(() => { if (!peer.destroyed) peer.reconnect(); }, 2000); });
    peer.on('error', e => { if (e.type === 'unavailable-id' || peer.destroyed) { peer.destroy(); setTimeout(startPeer, 3000); } });
  };
  const startRelay = url => {
    let ready = false;
    const link = Mqtt(url, base + '/up', () => { ready = true; status.relays++; onStatus(status); },
      m => got(m, pid => msg => link.publish(`${base}/down/${pid}`, msg)),
      () => { if (ready) { status.relays--; onStatus(status); } setTimeout(() => startRelay(url), 5000); });
  };
  startPeer(); BROKERS.forEach(startRelay);
  return { send(pid, msg) { const r = routes.get(pid); if (r) r(msg); } };
}

// Phone side. Tries the direct route, then a relay alongside it moments later.
// Whichever reaches the TV first wins; if it goes quiet, the race starts again.
function phoneNet(room, pid, onMessage, onStatus) {
  const base = NET_PREFIX + room;
  let links = [], active = null, heard = 0, began = 0, tryNo = 0, late;
  const drop = l => { links = links.filter(x => x !== l); if (active === l) active = null; l.close(); };
  const got = (l, m) => {
    if (!active) { active = l; clearTimeout(late); links.slice().forEach(x => { if (x !== l) drop(x); }); }
    if (active !== l) return;
    heard = Date.now(); tryNo = 0; onStatus('ok'); onMessage(m);
  };
  const ready = (l, send) => { l.send = send; api.onRoute(); };
  function direct() {
    if (!window.Peer) return;
    const peer = new Peer({ debug: 0 }), l = { send: null, close: () => peer.destroy() };
    links.push(l);
    peer.on('open', () => {
      const conn = peer.connect(base, { reliable: true });
      conn.on('open', () => ready(l, m => { if (conn.open) conn.send(JSON.stringify(m)); }));
      conn.on('data', d => { const m = typeof d === 'string' ? parseMsg(d) : null; if (m) got(l, m); });
      conn.on('close', () => { if (active === l) attempt(); });
    });
    peer.on('error', () => { if (active !== l) drop(l); });
  }
  function relay() {
    const l = { send: null, close() {} };
    links.push(l);
    const q = Mqtt(BROKERS[tryNo % BROKERS.length], `${base}/down/${pid}`, () => ready(l, m => q.publish(base + '/up', m)), m => got(l, m), () => { if (active === l) attempt(); else drop(l); });
    l.close = () => q.close();
  }
  function attempt() {
    clearTimeout(late); active = null; links.slice().forEach(drop);
    onStatus(tryNo > 2 ? 'lost' : 'connecting');
    began = Date.now(); direct(); late = setTimeout(relay, window.Peer ? 2200 : 0); tryNo++;
  }
  setInterval(() => { const now = Date.now(); if (active ? now - heard > 6000 : began && now - began > 9000) attempt(); }, 1000);
  const api = {
    onRoute() {},
    send(m) { m.pid = pid; (active ? [active] : links).forEach(l => { if (l.send) l.send(m); }); },
    // Phones suspend pages in the background, so check straight away on return.
    wake() { if (began && Date.now() - heard > 4000) { tryNo = 0; attempt(); } }
  };
  setTimeout(attempt, 0);
  return api;
}
