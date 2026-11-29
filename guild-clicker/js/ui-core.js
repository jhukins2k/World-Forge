// Guild Clicker — UI core: window manager, live bindings, popups, tooltips & hints, toasts, hotbar
(function (GC) {
  'use strict';
  const U = GC.U, esc = U.esc;
  const $ = (sel, root) => (root || document).querySelector(sel);

  const UI = {
    openWindow: null, ctx: {}, popups: [], lastVersion: -1, lastPollAt: 0, lastFeedSeq: null,
    buildingKey: '', handlers: {}, live: {}, prog: {}, liveHtml: {}
  };
  GC.UI = UI;
  const S = () => GC.Game.state;

  // ------------------------------------------------------------ init
  UI.init = function () {
    document.addEventListener('click', UI.onClick);
    document.addEventListener('input', UI.onInput);
    document.addEventListener('keydown', UI.onKey);
    UI.initTooltips();
  };

  UI.buildGame = function () {
    $('#hotbar').innerHTML = GC.HOTBAR.map((b, i) => `
      <button class="hb" data-act="toggleWindow" data-key="${b.key}" id="hb-${b.key}" aria-label="${esc(b.name)}">
        ${GC.Art.icon(b.key)}<span class="hb-label">${esc(b.name)}</span><span class="hb-badge" data-live="badge" data-arg="${b.key}"></span>
        <span class="hb-lock">${GC.Art.icon('lock')}</span>${i < 9 ? `<kbd>${i + 1}</kbd>` : ''}
      </button>`).join('');
    document.querySelectorAll('[data-icon]').forEach((el) => { el.innerHTML = GC.Art.icon(el.dataset.icon, el.dataset.icon); });
    UI.lastVersion = -1; UI.buildingKey = ''; UI.skyKey = null; UI.lastFeedSeq = null;
    UI.close(true);
    UI.render(true);
  };

  // ------------------------------------------------------------ actions/events
  UI.onClick = function (e) {
    const t = e.target.closest('[data-act]');
    if (!t) return;
    if (t.disabled || t.classList.contains('disabled')) return;
    const act = t.dataset.act;
    GC.log('UI', 'click', act, t.dataset);
    const h = UI.handlers[act];
    if (h) { e.preventDefault(); h(t, t.dataset, e); }
  };
  UI.onInput = function (e) {
    const t = e.target.closest('[data-input]');
    if (!t) return;
    const h = UI.handlers[t.dataset.input];
    if (h) h(t, t.dataset, e);
  };
  UI.onKey = function (e) {
    if (!GC.Game.state || GC.Game.scene !== 'game') return;
    if (e.target.matches('input, textarea, select')) {
      if (e.key === 'Enter' && e.target.dataset.enter) { const h = UI.handlers[e.target.dataset.enter]; if (h) h(e.target, e.target.dataset, e); }
      return;
    }
    if (e.key === 'Escape') { if (UI.popups.length) UI.closePopup(); else UI.close(); return; }
    const n = parseInt(e.key, 10);
    if (n >= 1 && n <= 9) { const b = GC.HOTBAR[n - 1]; if (b) UI.toggle(b.key); }
  };

  // act helper: runs through Game.act and toasts results
  UI.act = function (type, p, quiet) {
    return GC.Game.act(type, p).then((r) => {
      if (!r) return r;
      if (!r.ok && r.msg) UI.toast(r.msg, 'bad');
      else if (r.ok && r.msg && !r.silent && !quiet) UI.toast(r.msg, 'good');
      if (r.ok) UI.render(true);
      return r;
    });
  };

  // ------------------------------------------------------------ windows (one at a time)
  UI.toggle = function (key) {
    const s = S();
    const hb = GC.HOTBAR.find((b) => b.key === key);
    if (hb && !GC.isUnlocked(s, hb.unlock)) { UI.toast(UI.lockReason(hb), 'bad'); return; }
    if (UI.openWindow === key) UI.close(); else UI.open(key);
  };
  UI.open = function (key, ctx) {
    const def = GC.Win[key];
    if (!def) return;
    UI.openWindow = key;
    UI.ctx[key] = Object.assign(UI.ctx[key] || {}, def.defaults ? def.defaults() : {}, ctx || {});
    if (key === 'multiplayer') GC.Net.chatUnread = 0;
    if (def.onOpen) def.onOpen(S(), UI.ctx[key]);
    UI.renderWindow(true);
    document.querySelectorAll('.hb').forEach((b) => b.classList.toggle('active', b.dataset.key === key));
  };
  UI.close = function (silent) {
    UI.openWindow = null;
    const host = $('#window-host');
    if (host) { host.innerHTML = ''; host.classList.remove('open'); }
    document.querySelectorAll('.hb').forEach((b) => b.classList.remove('active'));
    UI.hideTip();
    UI.layoutGuild();
  };
  UI.ctxOf = (key) => (UI.ctx[key] = UI.ctx[key] || {});

  // Preserve inputs, focus & scroll positions across re-renders
  function snapshotDom(root) {
    const snap = { inputs: {}, scroll: {}, focus: null, sel: null };
    root.querySelectorAll('input[id], textarea[id], select[id]').forEach((el) => { snap.inputs[el.id] = el.type === 'checkbox' ? el.checked : el.value; });
    root.querySelectorAll('[data-scroll]').forEach((el) => { snap.scroll[el.dataset.scroll] = el.scrollTop; });
    const a = document.activeElement;
    if (a && root.contains(a) && a.id) { snap.focus = a.id; try { snap.sel = [a.selectionStart, a.selectionEnd]; } catch (e) { /* ignore */ } }
    return snap;
  }
  function restoreDom(root, snap) {
    for (const id in snap.inputs) { const el = root.querySelector('#' + CSS.escape(id)); if (el && !el.dataset.noRestore) { if (el.type === 'checkbox') el.checked = snap.inputs[id]; else el.value = snap.inputs[id]; } }
    root.querySelectorAll('[data-scroll]').forEach((el) => { if (snap.scroll[el.dataset.scroll] !== undefined) el.scrollTop = snap.scroll[el.dataset.scroll]; });
    if (snap.focus) { const el = root.querySelector('#' + CSS.escape(snap.focus)); if (el) { el.focus(); try { if (snap.sel) el.setSelectionRange(snap.sel[0], snap.sel[1]); } catch (e) { /* ignore */ } } }
  }

  UI.renderWindow = function (fresh) {
    const key = UI.openWindow;
    const host = $('#window-host');
    if (!host) return;
    if (!key) { host.innerHTML = ''; host.classList.remove('open'); return; }
    const def = GC.Win[key], s = S(), ctx = UI.ctxOf(key);
    const snap = fresh ? null : snapshotDom(host);
    let body;
    try { body = def.render(s, ctx); } catch (e) { console.error(e); body = `<p class="muted">This window hit an error: ${esc(e.message)}</p>`; }
    host.className = 'open' + (def.wide ? ' wide' : '');
    host.innerHTML = `<section class="win${fresh ? ' anim' : ''}" role="dialog" aria-label="${esc(typeof def.title === 'function' ? def.title(s, ctx) : def.title)}">
      <header class="win-head"><span class="win-icon">${GC.Art.icon(def.icon || key)}</span><h2>${esc(typeof def.title === 'function' ? def.title(s, ctx) : def.title)}</h2>
      <button class="x" data-act="closeWindow" aria-label="Close">${GC.Art.icon('close')}</button></header>
      <div class="win-body">${body}</div></section>`;
    if (snap) restoreDom(host, snap);
    UI.updateLive(host);
    if (def.after) def.after(s, ctx, host);
    if (fresh) UI.layoutGuild();
  };
  // shrink the guild picture to the area the docked window leaves visible
  UI.layoutGuild = function () {
    const svg = $('#guild-svg'), gv = $('#guildview'), host = $('#window-host');
    if (!svg || !gv) return;
    let w = gv.clientWidth;
    if (UI.openWindow && host.classList.contains('open')) {
      const free = host.getBoundingClientRect().left - gv.getBoundingClientRect().left - 8;
      if (free > 220) w = free;
    }
    svg.style.width = w + 'px';
  };
  window.addEventListener('resize', () => UI.layoutGuild && UI.layoutGuild());

  // ------------------------------------------------------------ popups
  UI.showPopup = function (key, ctx) {
    UI.popups = UI.popups.filter((p) => p.key !== key);
    UI.popups.push({ key, ctx: ctx || {} });
    UI.renderPopups(true);
  };
  UI.closePopup = function (key) {
    if (key) UI.popups = UI.popups.filter((p) => p.key !== key);
    else UI.popups.pop();
    UI.renderPopups(true);
  };
  UI.renderPopups = function (fresh) {
    const host = $('#popup-host');
    const snap = fresh ? null : snapshotDom(host);
    if (!UI.popups.length) { host.innerHTML = ''; host.classList.remove('open'); return; }
    host.classList.add('open');
    const s = S();
    host.innerHTML = UI.popups.map((p, i) => {
      const def = GC.Popups[p.key];
      let html;
      try { html = def.render(s, p.ctx); } catch (e) { console.error(e); html = '<p>Error: ' + esc(e.message) + '</p>'; }
      const title = typeof def.title === 'function' ? def.title(s, p.ctx) : def.title;
      return `<div class="pop-veil" style="z-index:${50 + i}"><section class="pop ${def.cls || ''}${fresh && i === UI.popups.length - 1 ? ' anim' : ''}" role="dialog" aria-label="${esc(title)}">
        <header class="win-head"><h2>${esc(title)}</h2>${def.noClose ? '' : `<button class="x" data-act="closePopup" data-key="${p.key}" aria-label="Close">${GC.Art.icon('close')}</button>`}</header>
        <div class="pop-body">${html}</div></section></div>`;
    }).join('');
    if (snap) restoreDom(host, snap);
    const top = UI.popups[UI.popups.length - 1];
    if (fresh) { const f = host.querySelector('.pop-veil:last-child [autofocus]'); if (f) f.focus(); }
    const def = GC.Popups[top.key];
    if (def.after) def.after(s, top.ctx, host);
    UI.updateLive(host);
  };
  // generic confirm popup
  UI.confirm = function (title, text, label, fn, danger) {
    UI.showPopup('confirm', { title, text, label, fn, danger });
  };

  // ------------------------------------------------------------ toasts
  UI.toast = function (msg, kind) {
    const host = $('#toast-host');
    if (!host) return;
    const el = document.createElement('div');
    el.className = 'toast ' + (kind || '');
    el.textContent = msg;
    host.appendChild(el);
    while (host.children.length > 5) host.removeChild(host.firstChild);
    setTimeout(() => el.classList.add('out'), 3200);
    setTimeout(() => el.remove(), 3800);
  };

  // ------------------------------------------------------------ tooltips (0.5s hover) — TooltipHintComponent, tooltip mode
  let tipTimer = null, tipTarget = null;
  UI.initTooltips = function () {
    document.addEventListener('mouseover', (e) => {
      const t = e.target.closest('[data-tip]');
      if (t === tipTarget) return;
      UI.hideTip();
      if (!t) return;
      tipTarget = t;
      tipTimer = setTimeout(() => UI.showTip(t), 500);
    });
    document.addEventListener('mousemove', (e) => { UI.mouse = { x: e.clientX, y: e.clientY }; const tip = $('#tooltip'); if (tip && tip.classList.contains('show')) UI.placeTip(); });
    document.addEventListener('mousedown', () => UI.hideTip());
  };
  UI.showTip = function (t) {
    if (!document.body.contains(t)) return;
    const tip = $('#tooltip');
    const entries = t.dataset.tip.split('||').map((e) => e.split('::'));
    tip.innerHTML = entries.map(([l, d]) => `<div class="tip-e"><b>${esc(l)}</b>${d ? `<span>${esc(d)}</span>` : ''}</div>`).join('');
    tip.classList.add('show');
    UI.placeTip();
  };
  UI.placeTip = function () {
    const tip = $('#tooltip');
    const m = UI.mouse || { x: 0, y: 0 };
    const w = tip.offsetWidth, h = tip.offsetHeight;
    let x = m.x + 14, y = m.y + 16;
    if (x + w > innerWidth - 6) x = m.x - w - 10;
    if (y + h > innerHeight - 6) y = m.y - h - 10;
    tip.style.left = Math.max(4, x) + 'px'; tip.style.top = Math.max(4, y) + 'px';
  };
  UI.hideTip = function () { clearTimeout(tipTimer); tipTarget = null; const tip = $('#tooltip'); if (tip) tip.classList.remove('show'); };

  // ------------------------------------------------------------ hints (once per id, per save slot) — hint mode
  UI.hintSeen = function (id) {
    if (GC.Net.role === 'guest') { try { return localStorage.getItem('guildclicker.guestHint.' + id) === '1'; } catch (e) { return false; } }
    return !!S().hints[id];
  };
  UI.markHint = function (id) {
    if (GC.Net.role === 'guest') { try { localStorage.setItem('guildclicker.guestHint.' + id, '1'); } catch (e) { /* ignore */ } return; }
    S().hints[id] = true;
  };
  UI.hint = null;
  UI.showHint = function (id) {
    if (UI.hint || UI.hintSeen(id) || !GC.HINTS[id]) return;
    if (GC.Game.settings.hintsOff) return;
    UI.hint = { id, step: 0, shownAt: performance.now() };
    UI.renderHint();
  };
  UI.renderHint = function () {
    const host = $('#hint-host');
    if (!UI.hint) { host.innerHTML = ''; return; }
    const def = GC.HINTS[UI.hint.id];
    const st = def.steps[UI.hint.step];
    const last = UI.hint.step >= def.steps.length - 1;
    host.innerHTML = `<div class="hint" role="status">
      <div class="hint-text">${esc(st.text)}</div>
      <div class="hint-foot"><span class="muted">${def.steps.length > 1 ? (UI.hint.step + 1) + ' / ' + def.steps.length : ''}</span>
      <span><button class="btn ghost sm hint-skip" data-act="hintSkip" style="visibility:hidden">Skip</button>
      <button class="btn sm" data-act="hintNext">${last ? 'Got it' : 'Next'}</button></span></div></div>`;
    UI.hint.shownAt = performance.now();
    const skip = host.querySelector('.hint-skip');
    const delay = (st.skipAfter || 0) * 1000;
    if (!last) setTimeout(() => { if (skip && document.body.contains(skip)) skip.style.visibility = 'visible'; }, delay);
  };
  UI.endHint = function () {
    if (!UI.hint) return;
    UI.markHint(UI.hint.id);
    if (GC.Net.role !== 'guest') GC.Game.act('seeHint', { id: UI.hint.id });
    const el = $('#hint-host .hint');
    UI.hint = null;
    if (el) { el.classList.add('fade'); setTimeout(() => UI.renderHint(), 400); } else UI.renderHint();
  };
  UI.handlers.hintNext = () => {
    const def = GC.HINTS[UI.hint.id];
    if (UI.hint.step < def.steps.length - 1) { UI.hint.step++; UI.renderHint(); } else UI.endHint();
  };
  UI.handlers.hintSkip = () => UI.endHint();

  // ------------------------------------------------------------ live bindings (cheap per-frame updates)
  UI.updateLive = function (root) {
    const s = S();
    if (!s) return;
    root = root || document;
    root.querySelectorAll('[data-live]').forEach((el) => {
      const fn = UI.live[el.dataset.live];
      if (!fn) return;
      const v = fn(s, el.dataset.arg, el);
      if (v !== undefined && el.textContent !== String(v)) el.textContent = v;
    });
    root.querySelectorAll('[data-prog]').forEach((el) => {
      const fn = UI.prog[el.dataset.prog];
      if (!fn) return;
      const v = U.clamp(fn(s, el.dataset.arg) || 0, 0, 1);
      el.style.width = (v * 100).toFixed(1) + '%';
    });
    root.querySelectorAll('[data-livehtml]').forEach((el) => {
      const fn = UI.liveHtml[el.dataset.livehtml];
      if (!fn) return;
      const v = fn(s, el.dataset.arg);
      if (el._lh !== v) { el._lh = v; el.innerHTML = v; }
    });
    root.querySelectorAll('[data-afford]').forEach((el) => {
      const [g, matsJson] = el.dataset.afford.split('|');
      let can = s.gold >= Number(g);
      if (can && matsJson) { try { can = GC.Inv.hasMats(s, JSON.parse(matsJson)); } catch (e) { /* ignore */ } }
      el.classList.toggle('cant', !can);
    });
  };

  // ------------------------------------------------------------ frame render
  UI.render = function (force) {
    const s = S();
    if (!s || GC.Game.scene !== 'game') return;
    const vChanged = s.version !== UI.lastVersion;
    if (vChanged || force) {
      UI.lastVersion = s.version;
      UI.renderHotbarState();
      UI.renderLedger();
      if (UI.openWindow) UI.renderWindow(false);
      if (UI.popups.length) UI.renderPopups(false);
    } else if (UI.openWindow) {
      const def = GC.Win[UI.openWindow];
      if (def.poll && performance.now() - UI.lastPollAt > def.poll * 1000) { UI.lastPollAt = performance.now(); UI.renderWindow(false); }
    }
    UI.renderBuilding();
    UI.updateLive(document);
    UI.checkFeed();
    if (s.hintQueue && GC.Net.role !== 'guest') { const h = s.hintQueue; delete s.hintQueue; UI.showHint(h); }
  };

  // new feed entries → toasts
  UI.checkFeed = function () {
    const s = S();
    if (UI.lastFeedSeq === null) { UI.lastFeedSeq = s.feedSeq; return; }
    if (s.feedSeq <= UI.lastFeedSeq) return;
    for (const f of s.feed) if (f.id > UI.lastFeedSeq && f.toast) UI.toast(f.msg, f.kind === 'warn' ? 'bad' : 'info');
    UI.lastFeedSeq = s.feedSeq;
  };

  UI.lockReason = function (hb) {
    if (hb.unlock === 'donation') return 'Buy the Donation Box in the Store.';
    const t = GC.unlockTier(hb.unlock);
    return t >= 0 ? `Unlocks at ${GC.GUILD_TIERS[t].name}.` : 'Locked.';
  };
  UI.renderHotbarState = function () {
    const s = S();
    for (const b of GC.HOTBAR) {
      const el = document.getElementById('hb-' + b.key);
      if (!el) continue;
      const un = GC.isUnlocked(s, b.unlock);
      el.classList.toggle('locked', !un);
      el.dataset.tip = un ? b.name : b.name + '::' + UI.lockReason(b);
    }
  };

  // ------------------------------------------------------------ guild view
  UI.renderBuilding = function () {
    const s = S();
    const frac = s.time / GC.CONFIG.dayLengthSec;
    const sky = GC.Art.sky(frac);
    const ban = GC.SIGN_COSMETICS.find((x) => x.id === s.cosmetics.equipped.banner) || GC.SIGN_COSMETICS[0];
    const key = s.tier + '|' + sky.night + '|' + ban.id + '|' + s.cosmetics.equipped.emblem;
    const svg = $('#guild-svg');
    if (!svg) return;
    if (key !== UI.buildingKey) {
      UI.buildingKey = key;
      $('#g-building').innerHTML = GC.Art.building(s.tier, sky.night, ban.color, s.cosmetics.equipped.emblem);
      $('#guildview').classList.toggle('night', sky.night);
    }
    // sky changes slowly: update every ~2 seconds of game time
    const skyKey = Math.floor(frac * 150);
    if (skyKey !== UI.skyKey) {
      UI.skyKey = skyKey;
      $('#g-sky-top').setAttribute('stop-color', sky.top);
      $('#g-sky-bot').setAttribute('stop-color', sky.bot);
      $('#g-celestial').innerHTML = sky.body + sky.clouds;
      $('#guildview').style.background = `linear-gradient(${sky.top}, ${sky.bot})`;
    }
  };

  UI.spawnFloater = function (x, y, text, color) {
    const host = $('#floaters');
    if (!host) return;
    const el = document.createElement('div');
    el.className = 'floater';
    el.textContent = text;
    if (color) el.style.color = color;
    el.style.left = x + 'px'; el.style.top = y + 'px';
    host.appendChild(el);
    setTimeout(() => el.remove(), 1100);
    while (host.children.length > 40) host.removeChild(host.firstChild);
  };
  UI.remoteClick = function (m) {
    const gv = $('#guildview');
    if (!gv) return;
    const r = gv.getBoundingClientRect();
    UI.spawnFloater(r.width * (0.3 + Math.random() * 0.4), r.height * (0.35 + Math.random() * 0.3), m.name + ' +' + U.fmt(m.gold), m.color);
  };

  // ------------------------------------------------------------ ledger (left panel)
  UI.renderLedger = function () {
    const s = S();
    const el = $('#ledger-activity');
    if (!el) return;
    const rows = [];
    if (s.training.running) rows.push(`<div class="act-row" data-act="toggleWindow" data-key="training"><span>${esc(GC.calc.trainingClass(s).name)}</span><div class="bar sm"><i data-prog="training"></i></div></div>`);
    s.jobs.slots.forEach((sl, i) => {
      if (sl.state === 'active') rows.push(`<div class="act-row" data-act="toggleWindow" data-key="jobBoard"><span>${esc(sl.job.tier)}: ${esc((s.heroes[sl.job.heroId] || {}).name || '')}</span><div class="bar sm"><i data-prog="job" data-arg="${i}"></i></div></div>`);
    });
    if (GC.isUnlocked(s, 'jobBoard')) {
      const empty = s.jobs.slots.filter((x) => x.state !== 'active').length;
      if (empty) rows.push(`<div class="act-row cta" data-act="toggleWindow" data-key="jobBoard"><span>${empty} job slot${empty > 1 ? 's' : ''} open</span></div>`);
    }
    s.expeditions.forEach((e) => {
      const dg = GC.DUNGEONS.find((d) => d.id === e.dungeonId);
      rows.push(`<div class="act-row" data-act="toggleWindow" data-key="expeditions"><span>${esc(dg.name)}</span><div class="bar sm quest"><i data-prog="exp" data-arg="${e.id}"></i></div></div>`);
    });
    s.hall.slots.forEach((sl, i) => { if (sl.heroId) rows.push(`<div class="act-row" data-act="toggleWindow" data-key="heroTraining"><span>Training: ${esc((s.heroes[sl.heroId] || {}).name || '')}</span><div class="bar sm"><i data-prog="hall" data-arg="${i}"></i></div></div>`); });
    s.transmute.slots.forEach((sl, i) => { if (sl.recipeId) rows.push(`<div class="act-row" data-act="toggleWindow" data-key="transmutation"><span>${esc(GC.RECIPES.find((r) => r.id === sl.recipeId).name)}</span><div class="bar sm"><i data-prog="trans" data-arg="${i}"></i></div></div>`); });
    const ready = s.prospects.filter((id) => s.heroes[id] && s.heroes[id].jobsDone >= 3 && !s.heroes[id].busy).length;
    if (ready) rows.push(`<div class="act-row cta" data-act="openRecruit"><span>${ready} recruit${ready > 1 ? 's' : ''} ready to hire</span></div>`);
    el.innerHTML = rows.join('') || '<p class="muted small">Nothing underway. Start a training class!</p>';

    // co-op players
    const pl = $('#ledger-players');
    if (GC.Net.role !== 'solo') {
      pl.innerHTML = `<h3>In this guild</h3>` + GC.Net.players.map((p) => `<div class="player"><i style="background:${p.color}"></i>${esc(p.name)}${p.host ? ' <span class="muted small">host</span>' : ''}</div>`).join('');
      pl.hidden = false;
    } else pl.hidden = true;

    const fe = $('#ledger-feed');
    fe.innerHTML = s.feed.slice(-14).reverse().map((f) => `<li class="k-${f.kind}"><span class="muted small">D${f.day}</span> ${esc(f.msg)}</li>`).join('');
  };

  UI.netChanged = function () {
    if (GC.Game.scene === 'menu' && GC.MenuUI) GC.MenuUI.netStatus();
    if (GC.Game.scene !== 'game') return;
    UI.renderLedger();
    if (UI.openWindow === 'multiplayer') UI.renderWindow(false);
    const badge = $('#coop-badge');
    if (badge) {
      badge.hidden = GC.Net.role === 'solo';
      badge.textContent = GC.Net.role === 'host' ? 'Hosting ' + GC.Net.code + ' · ' + GC.Net.players.length + '/4' : GC.Net.role === 'guest' ? 'Co-op · ' + GC.Net.players.length + ' players' : '';
    }
  };

  // ------------------------------------------------------------ shared handlers
  UI.handlers.toggleWindow = (el, d) => UI.toggle(d.key);
  UI.handlers.closeWindow = () => UI.close();
  UI.handlers.closePopup = (el, d) => UI.closePopup(d.key);
  UI.handlers.openRecruit = () => UI.open('roster', { tab: 'recruit', sel: null });
  UI.handlers.do = (el, d) => {
    let p = {};
    try { p = d.p ? JSON.parse(d.p) : {}; } catch (e) { /* ignore */ }
    if (d.confirm) { UI.confirm(d.confirmTitle || 'Are you sure?', d.confirm, d.confirmLabel || 'Confirm', () => UI.act(d.type, p)); return; }
    UI.act(d.type, p);
  };
  UI.handlers.ctx = (el, d) => { // set a window ctx field: data-k, data-v (JSON)
    const ctx = UI.ctxOf(d.win || UI.openWindow);
    let v = d.v;
    try { v = JSON.parse(d.v); } catch (e) { /* string */ }
    ctx[d.k] = v;
    if (d.reset) d.reset.split(',').forEach((k) => { ctx[k] = null; });
    UI.renderWindow(false);
  };

  // building click → gold
  UI.handlers.clickGuild = (el, d, e) => {
    const s = S();
    const gv = $('#guildview').getBoundingClientRect();
    const v = GC.calc.clickValue(s);
    UI.spawnFloater(e.clientX - gv.left, e.clientY - gv.top, '+' + U.fmt(v), null);
    const b = $('#g-building');
    b.classList.remove('bump'); void b.getBoundingClientRect(); b.classList.add('bump');
    if (GC.Net.role === 'guest') { GC.Net.queueClicks(1); s.gold += v; }
    else GC.Game.act('click', { n: 1 });
  };

  // ------------------------------------------------------------ reusable fragments
  const F = {};
  UI.F = F;
  F.cost = function (s, cost) {
    const parts = [];
    if (cost.gold) parts.push(`<span class="cost ${s.gold >= cost.gold ? '' : 'short'}">${GC.Art.icon('gold', 'gold')}${U.fmt(cost.gold)}</span>`);
    for (const id in (cost.mats || {})) {
      const have = GC.Inv.countAll(s, id);
      parts.push(`<span class="cost ${have >= cost.mats[id] ? '' : 'short'}" data-tip="${esc(GC.MATERIALS[id].name)}::You have ${U.fmt(have)}">${GC.Art.matIcon(id)}${U.fmt(cost.mats[id])}</span>`);
    }
    return parts.join(' ') || '<span class="muted">Free</span>';
  };
  F.affordAttr = (cost) => `data-afford="${cost.gold || 0}|${esc(JSON.stringify(cost.mats || {}))}"`;
  F.doBtn = function (label, type, p, opts) {
    opts = opts || {};
    return `<button class="btn ${opts.cls || ''}" data-act="do" data-type="${type}" data-p='${esc(JSON.stringify(p || {}))}' ${opts.cost ? F.affordAttr(opts.cost) : ''}
      ${opts.disabled ? 'disabled' : ''} ${opts.tip ? `data-tip="${esc(opts.tip)}"` : ''} ${opts.confirm ? `data-confirm="${esc(opts.confirm)}"` : ''}>${label}</button>`;
  };
  F.bar = (prog, arg, cls) => `<div class="bar ${cls || ''}"><i data-prog="${prog}" ${arg !== undefined ? `data-arg="${esc(arg)}"` : ''}></i></div>`;
  F.staticBar = (frac, cls) => `<div class="bar ${cls || ''}"><i style="width:${(U.clamp(frac, 0, 1) * 100).toFixed(1)}%"></i></div>`;
  F.tabs = function (win, k, current, tabs) {
    return `<nav class="tabs">${tabs.map((t) => `<button class="tab ${current === t.id ? 'on' : ''}" data-act="ctx" data-win="${win}" data-k="${k}" data-v='${JSON.stringify(t.id)}' ${t.reset ? `data-reset="${t.reset}"` : ''} ${t.disabled ? 'disabled data-tip="' + esc(t.tip || '') + '"' : ''}>${esc(t.label)}</button>`).join('')}</nav>`;
  };
  F.gradeTag = (h) => `<span class="gtag" style="--gc:${GC.grade(h.grade).color}">${esc(h.grade)}${h.grade !== 'Normal' ? ' ' + h.level : ''}</span>`;
  F.stars = (n, special) => `<span class="stars">${[0, 1, 2].map((i) => `<i class="${i < n ? 'on' : ''} ${special ? 'sp' : ''}">${GC.Art.icon('star')}</i>`).join('')}</span>`;
  F.statRow = (s, h) => GC.STATS.map((st) => `<span class="st" data-tip="${st.name}::${st.desc}"><b>${st.short}</b> ${GC.Heroes.stat(s, h, st.key)}</span>`).join('');
  F.itemTile = function (s, it, opts) {
    opts = opts || {};
    const b = GC.ITEMS[it.baseId], r = GC.RARITIES[it.rarity];
    return `<button class="slot item ${opts.sel ? 'sel' : ''}" style="--rc:${r.color}" ${opts.act || ''} data-tip="${esc(GC.Inv.displayName(it))}::${esc(r.id + ' ' + GC.EQUIP_SLOTS.find((x) => x.key === b.slot).name + ' — ' + GC.Inv.itemSummary(it))}">
      ${GC.Art.icon(b.slot)}${it.up ? `<span class="up">+${it.up}</span>` : ''}${opts.count > 1 ? `<span class="qty">×${opts.count}</span>` : ''}</button>`;
  };
  F.matTile = function (s, id, qty, opts) {
    opts = opts || {};
    return `<button class="slot mat ${opts.sel ? 'sel' : ''}" ${opts.act || ''} data-tip="${esc(GC.MATERIALS[id].name)}::${esc(GC.MATERIALS[id].desc)}">${GC.Art.matIcon(id)}<span class="qty">${U.fmt(qty)}</span></button>`;
  };
  F.effectList = function (ids) {
    return ids.map((id) => { const e = GC.EFFECTS[id]; return e ? `<li data-tip="${esc(e.name)}::${esc(e.desc)}"><b>${esc(e.name)}</b> <span class="muted">${esc(e.desc)}</span></li>` : ''; }).join('');
  };
  F.itemDetail = function (s, it) {
    const b = GC.ITEMS[it.baseId], r = GC.RARITIES[it.rarity];
    const ses = [...(b.se || []), ...(it.xse || [])];
    const pws = [...(b.pwr || []), ...(it.xpwr || [])];
    return `<div class="idetail">
      <div class="ihead">${GC.Art.itemIcon(it)}<div><h3 style="color:${r.color}">${esc(GC.Inv.displayName(it))}</h3>
      <div class="muted small">${r.id} ${esc(GC.EQUIP_SLOTS.find((x) => x.key === b.slot).name)} · ${esc(GC.ARCHETYPES[b.arch].name)}</div></div></div>
      <p class="istats">${esc(GC.Inv.itemSummary(it)) || '<span class="muted">No stat bonuses</span>'}</p>
      ${ses.length ? `<h4>Special effects</h4><ul class="elist">${F.effectList(ses)}</ul>` : ''}
      ${pws.length ? `<h4>Grants powers</h4><ul class="elist">${pws.map((p) => `<li><b>${esc(GC.POWERS[p].name)}</b> <span class="muted">${esc(GC.POWERS[p].desc.replace('{v}', '…'))}</span></li>`).join('')}</ul>` : ''}
      <p class="muted small">Sells for ${U.fmt(GC.Inv.sellPrice(s, it))}g · Upgrades ${it.up || 0}/5</p></div>`;
  };
  F.heroMini = function (s, h, extra) {
    return `<span class="hmini">${GC.Art.portrait(h)}<span><b>${esc(h.name)}</b><br>${F.gradeTag(h)} ${extra || ''}</span></span>`;
  };

  // ------------------------------------------------------------ live functions
  const L = UI.live, PR = UI.prog, LH = UI.liveHtml;
  L.gold = (s) => U.fmt(s.gold);
  L.guildName = (s) => s.meta.guildName;
  L.clickVal = (s) => U.fmt(GC.calc.clickValue(s), 1);
  L.gps = (s) => { const g = GC.calc.passiveGps(s); return g ? '+' + U.fmt(g, 1) + '/s' : ''; };
  L.renown = (s) => U.fmt(GC.renown(s));
  L.day = (s) => 'Day ' + s.day;
  L.clock = (s) => GC.Sim.hourString(s);
  L.tier = (s) => GC.GUILD_TIERS[s.tier].name;
  L.badge = (s, key) => {
    switch (key) {
      case 'donation': return GC.up(s, 'donationUnlock') && s.donation.stored >= GC.calc.donationCap(s) * 0.999 ? '!' : '';
      case 'jobBoard': { if (!GC.isUnlocked(s, 'jobBoard')) return ''; const n = s.jobs.slots.filter((x) => x.state !== 'active').length; return n ? String(n) : ''; }
      case 'roster': { const n = s.prospects.filter((id) => s.heroes[id] && s.heroes[id].jobsDone >= 3 && !s.heroes[id].busy).length; const inactive = s.hired.some((id) => s.heroes[id] && s.heroes[id].inactive); return inactive ? '!' : n ? String(n) : ''; }
      case 'training': return GC.isUnlocked(s, 'training') && !s.training.running ? '!' : '';
      case 'guild': { const n = GC.calc.tierReq(s); return n && GC.renown(s) >= n.renown && s.gold >= n.gold ? '↑' : ''; }
      case 'multiplayer': return GC.Net.chatUnread ? String(GC.Net.chatUnread) : '';
      case 'expeditions': return GC.isUnlocked(s, 'expeditions') && s.hired.length && s.expeditions.length < GC.calc.expSlots(s) ? '' : '';
      default: return '';
    }
  };
  L.donationStored = (s) => U.fmt(Math.floor(s.donation.stored)) + ' / ' + U.fmt(GC.calc.donationCap(s));
  L.trainTime = (s) => { const d = GC.calc.trainingDur(s); return U.fmtTime(d - s.training.progress); };
  L.speedUpLabel = (s) => 'Speed up (−' + U.fmt(GC.calc.speedUpSec(s), 1) + 's)';
  L.jobLeft = (s, i) => { const sl = s.jobs.slots[i]; return sl && sl.job ? U.fmtTime(sl.job.left) : ''; };
  L.expLeft = (s, id) => { const e = s.expeditions.find((x) => x.id === id); return e ? U.fmtTime(e.left) : 'Returning…'; };
  L.hallLeft = (s, i) => { const sl = s.hall.slots[i]; return sl && sl.heroId ? U.fmtTime(sl.left) : ''; };
  L.transLeft = (s, i) => { const sl = s.transmute.slots[i]; return sl && sl.recipeId ? U.fmtTime(sl.left / GC.calc.transSpeed(s)) : ''; };
  L.buffLeft = (s, id) => { const t = GC.buffLeft(s, id); return t > 0 ? U.fmtTime(t) : ''; };
  L.injury = (s, id) => { const h = s.heroes[id]; return h && h.injured > 0 ? 'Injured ' + U.fmtTime(h.injured) : ''; };
  PR.training = (s) => s.training.running ? s.training.progress / GC.calc.trainingDur(s) : 0;
  PR.donation = (s) => s.donation.stored / GC.calc.donationCap(s);
  PR.job = (s, i) => { const sl = s.jobs.slots[i]; return sl && sl.job ? 1 - sl.job.left / sl.job.total : 0; };
  PR.exp = (s, id) => { const e = s.expeditions.find((x) => x.id === id); return e ? 1 - e.left / e.total : 1; };
  PR.hall = (s, i) => { const sl = s.hall.slots[i]; return sl && sl.heroId ? 1 - sl.left / sl.total : 0; };
  PR.trans = (s, i) => { const sl = s.transmute.slots[i]; return sl && sl.recipeId ? 1 - sl.left / sl.total : 0; };
  PR.skill = (s, name) => { const xp = s.skills[name] || 0, l = GC.skillLevel(xp); if (l >= 99) return 1; const a = GC.XP_TABLE[l], b = GC.XP_TABLE[l + 1]; return (xp - a) / (b - a); };
  PR.tierRenown = (s) => { const n = GC.calc.tierReq(s); return n ? GC.renown(s) / n.renown : 1; };
  PR.tierGold = (s) => { const n = GC.calc.tierReq(s); return n ? s.gold / n.gold : 1; };
  L.skillXp = (s, name) => { const xp = s.skills[name] || 0, l = GC.skillLevel(xp); return l >= 99 ? U.fmtInt(xp) + ' XP' : U.fmtInt(xp) + ' / ' + U.fmtInt(GC.XP_TABLE[l + 1]) + ' XP'; };
  LH.trainChat = (s) => s.training.chat.slice(-9).map((l) => `<li>${esc(l)}</li>`).join('');
  LH.chest = (s) => { const f = s.donation.stored / GC.calc.donationCap(s); return GC.Art.chest(f <= 0.01 ? 0 : f < 0.3 ? 1 : f < 0.6 ? 2 : f < 0.99 ? 3 : 4); };
  LH.clockIcon = (s) => GC.Art.icon(GC.Sim.isNight(s) ? 'moon' : 'sun');
  LH.sign = (s) => GC.Art.guildSign(s.cosmetics.equipped, 36);
})(window.GC);
