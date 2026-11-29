// Guild Clicker — co-op multiplayer over WebRTC (PeerJS public matchmaking server).
// The host's browser runs the real game. Guests send actions and render the host's snapshots.
(function (GC) {
  'use strict';
  const U = GC.U;
  const PEERJS_URL = 'https://unpkg.com/peerjs@1.5.4/dist/peerjs.min.js';
  const ID_PREFIX = 'guildclicker-v1-';
  const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const COLORS = ['#8e2b2b', '#2b4a8e', '#2f6a34', '#7b3fa0', '#b0702a', '#2a7f8a'];

  const Net = {
    role: 'solo', code: null, peer: null, conns: {}, hostConn: null,
    players: [], chat: [], status: '', me: { name: 'Guildmaster', color: COLORS[0] },
    pending: {}, rid: 0, clickQueue: 0, lastSync: 0, syncTimer: null, syncDirty: false, chatUnread: 0
  };

  Net.loadPeer = function () {
    if (window.Peer) return Promise.resolve();
    return new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = PEERJS_URL;
      s.onload = () => (window.Peer ? res() : rej(new Error('PeerJS failed to load')));
      s.onerror = () => rej(new Error('Could not load PeerJS. Multiplayer needs internet access and does not work inside the Claude preview.'));
      document.head.appendChild(s);
    });
  };
  const genCode = () => { let c = ''; for (let i = 0; i < 5; i++) c += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]; return c; };
  const changed = () => { if (GC.UI && GC.UI.netChanged) GC.UI.netChanged(); };
  const setStatus = (t) => { Net.status = t; changed(); };

  Net.supported = () => typeof RTCPeerConnection !== 'undefined';
  Net.explain = function (err) {
    const t = (err && (err.type || err.message)) || 'unknown';
    if (t === 'browser-incompatible') return 'This browser (or frame) does not allow WebRTC connections.';
    if (t === 'network' || t === 'server-error' || t === 'socket-error' || t === 'socket-closed')
      return 'Could not reach the matchmaking server (' + t + '). Check your connection. Multiplayer doesn’t work inside the Claude preview — use the GitHub Pages copy.';
    return 'Connection problem: ' + t;
  };

  // ------------------------------------------------------------ host
  Net.host = async function (name) {
    if (Net.role !== 'solo') return;
    if (!Net.supported()) { setStatus('This browser (or frame) does not allow WebRTC connections.'); return; }
    Net.me = { name: name || 'Host', color: COLORS[0] };
    setStatus('Loading multiplayer library…');
    try { await Net.loadPeer(); } catch (e) { setStatus(e.message); return; }
    const tryOpen = (attempt) => {
      const code = genCode();
      setStatus('Contacting matchmaking server…');
      const peer = new window.Peer(ID_PREFIX + code, { debug: 1 });
      peer.on('open', () => {
        Net.peer = peer; Net.code = code; Net.role = 'host';
        Net.players = [{ id: 'host', name: Net.me.name, color: Net.me.color, host: true }];
        setStatus('Hosting. Share the room code with friends.');
        Net.syncTimer = setInterval(() => Net.broadcastState(), 700);
        Net.sysChat(`Room ${code} is open.`);
      });
      peer.on('connection', (conn) => Net.acceptGuest(conn));
      peer.on('error', (err) => {
        GC.log('Net', 'host error', err.type, err);
        if (err.type === 'unavailable-id' && attempt < 4) { peer.destroy(); tryOpen(attempt + 1); return; }
        if (Net.role === 'host' && (err.type === 'peer-unavailable')) return;
        setStatus(Net.explain(err));
      });
      peer.on('disconnected', () => { if (Net.role === 'host') { setStatus('Lost the matchmaking server — reconnecting…'); try { peer.reconnect(); } catch (e) { /* ignore */ } } });
    };
    tryOpen(0);
  };

  Net.acceptGuest = function (conn) {
    conn.on('open', () => { Net.conns[conn.peer] = conn; GC.log('Net', 'guest open', conn.peer); });
    conn.on('data', (msg) => Net.hostReceive(conn, msg));
    conn.on('close', () => Net.dropGuest(conn.peer, 'left'));
    conn.on('error', () => Net.dropGuest(conn.peer, 'disconnected'));
  };
  Net.dropGuest = function (pid, why) {
    if (!Net.conns[pid]) return;
    delete Net.conns[pid];
    const p = Net.players.find((x) => x.id === pid);
    Net.players = Net.players.filter((x) => x.id !== pid);
    if (p) Net.sysChat(`${p.name} ${why}.`);
    Net.broadcast({ t: 'players', list: Net.players });
    changed();
  };
  Net.kick = function (pid) {
    const c = Net.conns[pid];
    if (!c) return;
    try { c.send({ t: 'kick' }); } catch (e) { /* ignore */ }
    setTimeout(() => { try { c.close(); } catch (e) { /* ignore */ } Net.dropGuest(pid, 'was removed'); }, 150);
  };

  Net.hostReceive = function (conn, msg) {
    if (!msg || typeof msg !== 'object') return;
    const s = GC.Game.state;
    const pl = Net.players.find((x) => x.id === conn.peer);
    switch (msg.t) {
      case 'hello': {
        if (Net.players.length >= 4) { conn.send({ t: 'full' }); setTimeout(() => conn.close(), 200); return; }
        const used = Net.players.map((p) => p.color);
        const color = COLORS.find((c) => !used.includes(c)) || U.pick(COLORS);
        const name = String(msg.name || 'Guest').slice(0, 20).trim() || 'Guest';
        Net.conns[conn.peer] = conn;
        Net.players.push({ id: conn.peer, name, color });
        conn.send({ t: 'welcome', you: conn.peer, color, state: s, players: Net.players, chat: Net.chat.slice(-30) });
        Net.broadcast({ t: 'players', list: Net.players });
        Net.sysChat(`${name} joined the guild.`);
        changed();
        break;
      }
      case 'act': {
        if (!pl) return;
        const r = GC.runAction(s, msg.type, msg.p, pl.name);
        conn.send({ t: 'res', rid: msg.rid, r: { ok: r.ok, msg: r.msg, silent: r.silent, gold: r.gold } });
        if (msg.type === 'click' && r.ok) Net.broadcast({ t: 'fx', kind: 'click', name: pl.name, color: pl.color, gold: r.gold }, conn.peer);
        if (r.reload) GC.Game.afterReset();
        Net.scheduleSync();
        break;
      }
      case 'chat': {
        if (!pl) return;
        Net.addChat(pl.name, pl.color, String(msg.text || '').slice(0, 200));
        break;
      }
    }
  };

  Net.broadcast = function (msg, exceptId) {
    for (const id in Net.conns) {
      if (id === exceptId) continue;
      try { Net.conns[id].send(msg); } catch (e) { GC.log('Net', 'send failed', e); }
    }
  };
  Net.broadcastState = function () {
    if (Net.role !== 'host' || !Object.keys(Net.conns).length) return;
    Net.broadcast({ t: 'state', s: GC.Game.state });
    Net.lastSync = performance.now();
    Net.syncDirty = false;
  };
  Net.scheduleSync = function () {
    if (Net.role !== 'host' || Net.syncDirty) return;
    Net.syncDirty = true;
    setTimeout(() => { if (Net.syncDirty) Net.broadcastState(); }, 120);
  };

  // ------------------------------------------------------------ guest
  Net.join = async function (code, name) {
    if (Net.role !== 'solo') return;
    code = String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (code.length !== 5) { setStatus('Room codes are 5 characters.'); return; }
    if (!Net.supported()) { setStatus('This browser (or frame) does not allow WebRTC connections.'); return; }
    Net.me = { name: (name || 'Guest').slice(0, 20), color: COLORS[1] };
    setStatus('Loading multiplayer library…');
    try { await Net.loadPeer(); } catch (e) { setStatus(e.message); return; }
    setStatus('Contacting matchmaking server…');
    const peer = new window.Peer({ debug: 1 });
    Net.peer = peer;
    const timeout = setTimeout(() => { if (Net.role !== 'guest') { setStatus('No answer from that room. Check the code, or the host’s network may block direct connections.'); Net.leave(true); } }, 15000);
    peer.on('open', () => {
      setStatus('Connecting to room ' + code + '…');
      const conn = peer.connect(ID_PREFIX + code, { reliable: true, serialization: 'json' });
      Net.hostConn = conn;
      conn.on('open', () => conn.send({ t: 'hello', name: Net.me.name }));
      conn.on('data', (msg) => Net.guestReceive(msg, code, timeout));
      conn.on('close', () => { if (Net.role === 'guest') { Net.leave(true); GC.Game.onDisconnected('The host closed the session.'); } });
      conn.on('error', () => { if (Net.role === 'guest') { Net.leave(true); GC.Game.onDisconnected('Connection to the host was lost.'); } });
    });
    peer.on('error', (err) => {
      GC.log('Net', 'guest error', err.type);
      clearTimeout(timeout);
      if (err.type === 'peer-unavailable') setStatus('No room with that code. Ask your host for the code again.');
      else setStatus(Net.explain(err));
      if (Net.role === 'guest') { Net.leave(true); GC.Game.onDisconnected('Connection to the host was lost.'); }
      else Net.leave(true);
    });
  };

  Net.guestReceive = function (msg, code, timeout) {
    if (!msg || typeof msg !== 'object') return;
    switch (msg.t) {
      case 'welcome':
        clearTimeout(timeout);
        Net.role = 'guest'; Net.code = code; Net.me.id = msg.you; Net.me.color = msg.color;
        Net.players = msg.players || []; Net.chat = msg.chat || [];
        setStatus('Connected to room ' + code + '.');
        GC.Game.startGuest(msg.state);
        Net.clickTimer = setInterval(Net.flushClicks, 150);
        break;
      case 'full': setStatus('That guild is full (4 players max).'); clearTimeout(timeout); break;
      case 'state': GC.Game.applySnapshot(msg.s); break;
      case 'players': Net.players = msg.list || []; changed(); break;
      case 'res': {
        const cb = Net.pending[msg.rid];
        delete Net.pending[msg.rid];
        if (cb) cb(msg.r);
        break;
      }
      case 'chat': Net.pushChat(msg.m); break;
      case 'fx': if (GC.UI && GC.UI.remoteClick) GC.UI.remoteClick(msg); break;
      case 'kick': Net.leave(true); GC.Game.onDisconnected('The host removed you from the session.'); break;
    }
  };

  Net.sendAct = function (type, p) {
    return new Promise((res) => {
      if (!Net.hostConn || !Net.hostConn.open) { res({ ok: false, msg: 'Not connected.' }); return; }
      const rid = ++Net.rid;
      Net.pending[rid] = res;
      Net.hostConn.send({ t: 'act', type, p, rid });
      setTimeout(() => { if (Net.pending[rid]) { delete Net.pending[rid]; res({ ok: false, msg: 'The host did not respond.' }); } }, 8000);
    });
  };
  Net.queueClicks = function (n) { Net.clickQueue += n; };
  Net.flushClicks = function () {
    if (!Net.clickQueue || Net.role !== 'guest') return;
    const n = Math.min(60, Net.clickQueue);
    Net.clickQueue -= n;
    Net.sendAct('click', { n });
  };

  // ------------------------------------------------------------ chat
  Net.pushChat = function (m) {
    Net.chat.push(m);
    if (Net.chat.length > 80) Net.chat.shift();
    if (!(GC.UI && GC.UI.openWindow === 'multiplayer')) Net.chatUnread++;
    changed();
  };
  Net.addChat = function (name, color, text) {
    if (!text) return;
    const m = { name, color, text, t: Date.now() };
    Net.pushChat(m);
    Net.broadcast({ t: 'chat', m });
  };
  Net.sysChat = (text) => Net.addChat('', '', text);
  Net.say = function (text) {
    text = String(text || '').trim().slice(0, 200);
    if (!text) return;
    if (Net.role === 'host') Net.addChat(Net.me.name, Net.me.color, text);
    else if (Net.role === 'guest' && Net.hostConn) Net.hostConn.send({ t: 'chat', text });
  };

  // ------------------------------------------------------------ leave
  Net.leave = function (quiet) {
    clearInterval(Net.syncTimer); clearInterval(Net.clickTimer);
    if (Net.role === 'host') Net.broadcast({ t: 'chat', m: { name: '', text: 'The host closed the session.', t: Date.now() } });
    for (const id in Net.conns) { try { Net.conns[id].close(); } catch (e) { /* ignore */ } }
    try { if (Net.peer) Net.peer.destroy(); } catch (e) { /* ignore */ }
    Object.assign(Net, { role: 'solo', code: null, peer: null, conns: {}, hostConn: null, players: [], pending: {}, clickQueue: 0 });
    if (!quiet) setStatus('Session closed.');
    changed();
  };

  GC.Net = Net;
})(window.GC);
