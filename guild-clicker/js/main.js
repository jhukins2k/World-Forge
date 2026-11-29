// Guild Clicker — game controller, scenes, main menu
(function (GC) {
  'use strict';
  const U = GC.U, esc = U.esc, UI = GC.UI;
  const $ = (s) => document.querySelector(s);
  GC.CONFIG_DEFAULT = U.deepClone(GC.CONFIG);

  const Game = {
    state: null, scene: 'menu', settings: {}, last: 0, saveClock: 0
  };
  GC.Game = Game;

  Game.loadSettings = function () {
    try { Game.settings = JSON.parse(localStorage.getItem('guildclicker.settings') || '{}'); } catch (e) { Game.settings = {}; }
    if (Game.settings.debug) Object.assign(GC.debug, Game.settings.debug);
  };
  Game.saveSettings = function () { try { localStorage.setItem('guildclicker.settings', JSON.stringify(Game.settings)); } catch (e) { /* ignore */ } };

  Game.init = function () {
    Game.loadSettings();
    UI.init();
    Game.showMenu();
    Game.last = performance.now();
    setInterval(Game.loop, 100);
    window.addEventListener('beforeunload', () => { if (Game.scene === 'game') Game.save(); });
    document.addEventListener('visibilitychange', () => { if (document.hidden && Game.scene === 'game') Game.save(); });
  };

  Game.loop = function () {
    const now = performance.now();
    let dt = (now - Game.last) / 1000;
    Game.last = now;
    if (Game.scene !== 'game' || !Game.state) return;
    dt = Math.min(dt, 5); // background tabs: catch up in bounded chunks
    if (GC.Net.role === 'guest') GC.Sim.predict(Game.state, dt);
    else {
      GC.Sim.tick(Game.state, dt);
      Game.saveClock += dt;
      if (Game.saveClock > GC.CONFIG.autosaveSec) { Game.saveClock = 0; Game.save(); }
    }
    UI.render();
  };

  // all mutations go through here
  Game.act = function (type, p) {
    if (!Game.state) return Promise.resolve(null);
    if (GC.Net.role === 'guest') return GC.Net.sendAct(type, p);
    const r = GC.runAction(Game.state, type, p, GC.Net.role === 'host' ? GC.Net.me.name : null);
    if (GC.Net.role === 'host') GC.Net.scheduleSync();
    if (r.reload) Game.afterReset();
    return Promise.resolve(r);
  };

  Game.save = function () {
    if (!Game.state || GC.Net.role === 'guest') return false;
    return GC.Save.write(Game.state);
  };

  // ------------------------------------------------------------ scenes
  function fade(fn) {
    const f = $('#fade');
    f.classList.add('on');
    setTimeout(() => { fn(); setTimeout(() => f.classList.remove('on'), 60); }, 320);
  }
  Game.showScene = function (name) {
    Game.scene = name;
    $('#scene-menu').hidden = name !== 'menu';
    $('#scene-game').hidden = name !== 'game';
  };
  Game.showMenu = function () {
    Game.state = null;
    UI.popups = []; UI.renderPopups(true); UI.hint = null; UI.renderHint();
    Game.showScene('menu');
    GC.MenuUI.render();
  };
  Game.toMenu = function () {
    Game.save();
    fade(() => { UI.close(true); Game.showMenu(); });
  };
  Game.enterGame = function () {
    Game.showScene('game');
    UI.ctx = {};
    UI.buildGame();
    UI.netChanged();
    $('#guest-banner').hidden = GC.Net.role !== 'guest';
    if (GC.Net.role === 'guest') $('#guest-banner').textContent = 'Co-op guest in ' + Game.state.meta.guildName + ' — the host keeps the save.';
  };
  Game.loadState = function (s) {
    Game.state = s;
    GC.Sim.ensureSlots(s);
    Game.saveClock = 0;
    Game.enterGame();
    Game.save();
  };
  Game.startNew = function (slot, guildName, master, sign) {
    const s = GC.newState(slot, guildName, master, sign);
    for (const id of Object.values(sign)) if (!s.cosmetics.owned.includes(id)) s.cosmetics.owned.push(id);
    GC.feed(s, `${guildName} is founded on a crumbling plot.`, 'tier');
    fade(() => { Game.loadState(s); setTimeout(() => UI.showHint('welcome'), 600); });
  };
  Game.loadSlot = function (slot) {
    const s = GC.Save.read(slot);
    if (!s) return;
    const off = GC.Sim.offline(s);
    fade(() => {
      Game.loadState(s);
      if (off && off.gold > 0) UI.showPopup('offline', off);
      if (!UI.hintSeen('welcome')) setTimeout(() => UI.showHint('welcome'), 600);
    });
  };
  // after a prestige the state object was rebuilt in place
  Game.afterReset = function () { UI.ctx = {}; UI.close(true); UI.buildGame(); };

  // ------------------------------------------------------------ guest
  Game.startGuest = function (snap) {
    UI.closePopup('join');
    Game.state = snap;
    fade(() => { Game.enterGame(); UI.toast('Joined ' + snap.meta.guildName + '!', 'good'); });
  };
  Game.applySnapshot = function (snap) {
    if (GC.Net.role !== 'guest' || !snap) return;
    Game.state = snap;
  };
  Game.onDisconnected = function (msg) {
    if (Game.scene === 'game' && !Game.state) return;
    if (Game.scene === 'game') {
      fade(() => { UI.close(true); Game.showMenu(); UI.showPopup('notice', { title: 'Session ended', text: msg }); });
    } else GC.MenuUI.netStatus();
  };

  // ================================================================= MAIN MENU
  const M = {};
  GC.MenuUI = M;
  M.render = function () {
    const slots = [0, 1, 2].map((i) => {
      const sm = GC.Save.summary(i);
      if (!sm) return `<div class="slotcard empty"><span class="slot-n">Slot ${i + 1}</span><p class="muted">An empty plot of land.</p><button class="btn" data-act="menuNew" data-slot="${i}">Found a guild</button></div>`;
      return `<div class="slotcard"><span class="slot-n">Slot ${i + 1}</span><div class="row gap">${GC.Art.guildSign(sm.cosmetics.equipped, 44)}<div><h3>${esc(sm.guildName)}</h3>
        <div class="small muted">${esc(sm.master)} · ${esc(sm.tier)} · Day ${sm.day}</div><div class="small">${U.fmt(sm.gold)} gold · ${sm.heroes} hero${sm.heroes === 1 ? '' : 'es'}</div>
        <div class="small muted">Last played ${new Date(sm.lastSave).toLocaleString()}</div></div></div>
        <div class="row gap"><button class="btn gold" data-act="menuLoad" data-slot="${i}">Continue</button><button class="btn ghost sm" data-act="menuDelete" data-slot="${i}">Delete</button></div></div>`;
    }).join('');
    const sky = GC.Art.sky(0.45);
    $('#menu-art').innerHTML = `<svg viewBox="0 0 400 290" class="menu-svg"><defs><linearGradient id="m-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${sky.top}"/><stop offset="1" stop-color="${sky.bot}"/></linearGradient></defs>
      <rect width="400" height="290" fill="url(#m-sky)"/>${sky.body}${sky.clouds}${GC.Art.building(4, false, '#8e2b2b', 'emb_sword')}</svg>`;
    $('#menu-slots').innerHTML = slots;
    M.netStatus();
  };
  M.netStatus = function () { if (UI.popups.some((p) => p.key === 'join')) UI.renderPopups(false); };

  UI.handlers.menuNew = (el, d) => UI.showPopup('register', { slot: Number(d.slot), banner: 'ban_crim', emblem: 'emb_shield' });
  UI.handlers.menuLoad = (el, d) => Game.loadSlot(Number(d.slot));
  UI.handlers.menuDelete = (el, d) => UI.confirm('Delete this guild?', 'The save in slot ' + (Number(d.slot) + 1) + ' will be erased forever.', 'Delete', () => { GC.Save.remove(Number(d.slot)); M.render(); });
  UI.handlers.menuJoin = () => UI.showPopup('join', {});
  UI.handlers.menuHelp = () => UI.showPopup('help', {});

  GC.Popups.register = {
    title: 'Register your guild',
    render(s, c) {
      const banners = ['ban_parch', 'ban_crim', 'ban_forest', 'ban_royal'], emblems = ['emb_shield', 'emb_sword', 'emb_bow', 'emb_staff'];
      const pick = (kind, ids) => ids.map((id) => {
        const prev = { banner: kind === 'banner' ? id : c.banner, emblem: kind === 'emblem' ? id : c.emblem, frame: 'frm_rope' };
        return `<button class="cos-pick ${c[kind] === id ? 'on' : ''}" data-act="regPick" data-kind="${kind}" data-id="${id}" aria-label="${esc(GC.SIGN_COSMETICS.find((x) => x.id === id).name)}">${GC.Art.guildSign(prev, 38)}</button>`;
      }).join('');
      return `<div class="reg"><div class="center">${GC.Art.guildSign({ banner: c.banner, emblem: c.emblem, frame: 'frm_rope' }, 90)}</div>
        <div><label>Guild name <input id="reg-name" maxlength="28" placeholder="The Gilded Lantern" autofocus></label>
        <label>Your name, Guildmaster <input id="reg-master" maxlength="20" placeholder="Guildmaster" value="${esc(Game.settings.playerName || '')}"></label>
        <h4>Banner</h4><div class="row gap">${pick('banner', banners)}</div><h4>Emblem</h4><div class="row gap">${pick('emblem', emblems)}</div></div></div>
        <div class="row end gap"><button class="btn ghost" data-act="closePopup" data-key="register">Cancel</button><button class="btn gold" data-act="regGo">Found the guild</button></div>`;
    }
  };
  UI.handlers.regPick = (el, d) => { const p = UI.popups.find((x) => x.key === 'register'); p.ctx[d.kind] = d.id; UI.renderPopups(false); };
  UI.handlers.regGo = () => {
    const p = UI.popups.find((x) => x.key === 'register');
    const name = ($('#reg-name').value || '').trim() || 'The Gilded Lantern';
    const master = ($('#reg-master').value || '').trim() || 'Guildmaster';
    Game.settings.playerName = master; Game.saveSettings();
    UI.closePopup('register');
    Game.startNew(p.ctx.slot, name, master, { banner: p.ctx.banner, emblem: p.ctx.emblem, frame: 'frm_rope' });
  };

  GC.Popups.join = {
    title: 'Join a friend’s guild',
    render() {
      const N = GC.Net;
      return `<p class="small">Ask your friend to open <b>Co-op</b> in their guild and click Host. Then type their room code here. You’ll play in their guild; your own saves aren’t touched.</p>
        <label>Room code <input id="join-code" maxlength="5" placeholder="ABCDE" style="text-transform:uppercase;letter-spacing:.3em" autofocus data-enter="joinGo"></label>
        <label>Your name <input id="join-name" maxlength="20" value="${esc(Game.settings.playerName || '')}" placeholder="Adventurer" data-enter="joinGo"></label>
        ${N.status ? `<p class="status small">${esc(N.status)}</p>` : ''}
        <div class="row end gap"><button class="btn ghost" data-act="joinCancel">Cancel</button><button class="btn gold" data-act="joinGo">Join</button></div>`;
    }
  };
  UI.handlers.joinGo = () => {
    const code = $('#join-code').value, name = ($('#join-name').value || '').trim() || 'Adventurer';
    Game.settings.playerName = name; Game.saveSettings();
    GC.Net.status = '';
    GC.Net.join(code, name);
  };
  UI.handlers.joinCancel = () => { GC.Net.leave(true); GC.Net.status = ''; UI.closePopup('join'); };

  GC.Popups.notice = {
    title: (s, c) => c.title || 'Notice',
    render(s, c) { return `<p>${esc(c.text)}</p><div class="row end"><button class="btn" data-act="closePopup" data-key="notice" autofocus>OK</button></div>`; }
  };
  GC.Popups.help = {
    title: 'How to play', cls: 'wide',
    render() {
      return `<ol class="story">
        <li><b>Click the guild</b> to earn gold. Start a <b>Training Class</b>: it pays out on a timer and keeps running in the background.</li>
        <li>Spend gold in the <b>Store</b> on upgrades. Buy the <b>Donation Box</b> for passive income that piles up while you’re away.</li>
        <li>Gather renown and gold, then rank up in the <b>Guild Hall</b>. Bronze opens the <b>Job Board</b>, <b>Roster</b> and <b>Expeditions</b>.</li>
        <li>Open job slots and accept jobs: you’re paid immediately and a hero takes the work. After <b>3 jobs</b> a hero can be hired.</li>
        <li>Send hired heroes on <b>Expeditions</b> for gold, XP, materials and gear. Train them, equip them, promote them through Bronze, Iron, Steel, Mithril, Gold and Diamond.</li>
        <li>From Steel up, heroes draw a <b>daily salary</b>. Keep gold on hand or they go inactive.</li>
        <li>Invite friends with <b>Co-op</b>: they join your guild live. It works on GitHub Pages or any web host.</li></ol>`;
    }
  };

  document.addEventListener('DOMContentLoaded', Game.init);
})(window.GC);
