// Guild Clicker — windows part A
(function (GC) {
  'use strict';
  const U = GC.U, esc = U.esc, UI = GC.UI, F = GC.UI.F;
  const Win = GC.Win = GC.Win || {};
  const Pop = GC.Popups = GC.Popups || {};
  const ART = () => GC.Art;

  function upgradeRow(s, id) {
    const def = GC.UPGRADES.find((u) => u.id === id);
    const lvl = GC.up(s, id);
    const maxed = lvl >= def.max;
    const cost = GC.calc.upgradeCost(s, def, lvl);
    const r = def.req || {};
    const locked = (r.tier && s.tier < r.tier) || (r.up && !GC.up(s, r.up));
    return `<div class="urow ${locked ? 'locked' : ''}">
      <div><b>${esc(def.name)}</b> <span class="muted small">${def.max > 1 ? `Lv ${lvl}/${def.max}` : maxed ? 'Owned' : ''}</span><div class="small muted">${esc(def.desc)}</div></div>
      <div class="ucost">${maxed ? '<span class="muted">Maxed</span>' : locked ? `<span class="muted small">${r.tier && s.tier < r.tier ? 'Requires ' + GC.GUILD_TIERS[r.tier].short : 'Locked'}</span>` : F.cost(s, cost)}</div>
      <div>${maxed || locked ? '' : F.doBtn('Buy', 'buyUpgrade', { id }, { cls: 'sm', cost })}</div></div>`;
  }
  Win.upgradeRow = upgradeRow;

  // ================================================================= TRAINING CLASSES
  Win.training = {
    title: 'Training Classes', icon: 'training',
    render(s) {
      const t = s.training, cur = GC.calc.trainingClass(s), ins = GC.sLvl(s, 'Instruction');
      const list = GC.TRAINING_CLASSES.map((c) => {
        const lockedTier = c.tier > s.tier, lockedSkill = ins < c.skillReq;
        const locked = lockedTier || lockedSkill;
        const pay = GC.calc.trainingPay(s, c), dur = GC.calc.trainingDur(s, c);
        return `<button class="cls ${c.id === cur.id ? 'on' : ''} ${locked ? 'locked' : ''}" ${locked ? 'disabled' : `data-act="do" data-type="startTraining" data-p='{"classId":"${c.id}"}'`}
          data-tip="${esc(c.name)}::${locked ? (lockedTier ? 'Requires ' + GC.GUILD_TIERS[c.tier].name : 'Requires Instruction ' + c.skillReq) : U.fmt(pay) + ' gold every ' + U.fmtTime(dur) + ', ' + c.xp + ' Instruction XP'}">
          <b>${esc(c.name)}</b><span class="small">${locked ? (lockedTier ? GC.GUILD_TIERS[c.tier].short + ' guild' : 'Instruction ' + c.skillReq) : U.fmt(pay) + 'g · ' + U.fmtTime(dur)}</span></button>`;
      }).join('');
      return `<div class="cols-2">
        <div class="stack-col"><h3>Classes</h3><div class="cls-list" data-scroll="cls">${list}</div></div>
        <div class="stack-col">
          <div class="card big-card">
            <h3>${esc(cur.name)}</h3>
            <p class="muted small">${t.running ? 'In session — runs even while this window is closed.' : 'Not running. Pick a class or press Start.'}</p>
            ${F.bar('training', undefined, 'tall')}
            <div class="row between"><span class="muted small">${t.running ? '<span data-live="trainTime"></span> left' : '—'}</span><span class="small">Pays <b>${U.fmt(GC.calc.trainingPay(s))}g</b> · ${cur.xp} XP</span></div>
            <div class="row gap">
              ${t.running ? F.doBtn('Stop', 'stopTraining', {}, { cls: 'ghost' }) : F.doBtn('Start class', 'startTraining', { classId: cur.id })}
              <button class="btn big gold" data-act="speedUp" ${t.running ? '' : 'disabled'}><span data-live="speedUpLabel"></span></button>
            </div>
            ${!GC.up(s, 'trainAuto') ? '<p class="small muted">Classes stop after each session. Buy an Enrollment Clerk to re-enroll automatically.</p>' : '<p class="small muted">Enrollment Clerk re-enrolls students automatically.</p>'}
          </div>
          <div class="card"><h4>Training hall chatter</h4><ul class="chat" data-livehtml="trainChat"></ul></div>
          <div class="card"><div class="row between"><h4>Instruction ${GC.sLvl(s, 'Instruction')}</h4><span class="small muted" data-live="skillXp" data-arg="Instruction"></span></div>${F.bar('skill', 'Instruction', 'xp')}</div>
          <div class="card"><h4>Upgrades</h4>${['trainStudents', 'trainSpeed', 'trainSpeedUp', 'trainAuto'].map((id) => upgradeRow(s, id)).join('')}</div>
        </div></div>`;
    }
  };
  UI.handlers.speedUp = (el, d, e) => {
    const s = GC.Game.state;
    if (GC.Net.role === 'guest') s.training.progress += GC.calc.speedUpSec(s);
    GC.Game.act('speedUp', { n: 1 });
    const r = el.getBoundingClientRect(), gv = document.getElementById('window-host').getBoundingClientRect();
    el.classList.remove('pulse'); void el.offsetWidth; el.classList.add('pulse');
  };

  // ================================================================= DONATION BOX
  Win.donation = {
    title: 'Donation Box', icon: 'donation',
    render(s) {
      return `<div class="cols-2">
        <div class="stack-col center">
          <div class="chest-wrap" data-livehtml="chest"></div>
          <div class="big-num" data-live="donationStored"></div>
          ${F.bar('donation', undefined, 'tall gold')}
          <p class="muted small">${U.fmt(GC.calc.donationRate(s), 2)} gold/sec. Fills while you’re away, up to the chest’s capacity.</p>
          ${F.doBtn('Collect', 'collectDonation', {}, { cls: 'big gold' })}
          ${GC.assignedHero(s, 'donationBox') ? `<p class="small">${F.heroMini(s, GC.assignedHero(s, 'donationBox'))} is guarding the box (+${Math.round((GC.assignBonus(s, 'donationBox') + GC.assignPowerPct(s, 'donationBox', 'donation')) * 100)}%)</p>` : ''}
        </div>
        <div class="stack-col"><div class="card"><h4>Upgrades</h4>${['donationRate', 'donationCap', 'autoCollect'].map((id) => upgradeRow(s, id)).join('')}</div></div>
      </div>`;
    }
  };

  // ================================================================= STORE
  Win.store = {
    title: 'General Store', icon: 'store', wide: true,
    defaults: () => ({}),
    render(s, ctx) {
      ctx.tab = ctx.tab || 'upgrades';
      const tabs = F.tabs('store', 'tab', ctx.tab, [
        { id: 'upgrades', label: 'Guild Upgrades', reset: 'sel' }, { id: 'equipment', label: 'Equipment', reset: 'sel' }, { id: 'sell', label: 'Sell', reset: 'sel' }
      ]);
      let grid = '', detail = '';
      if (ctx.tab === 'upgrades') {
        const cats = [...new Set(GC.UPGRADES.map((u) => u.cat))];
        grid = cats.map((c) => `<h4>${esc(c)}</h4><div class="sgrid">${GC.UPGRADES.filter((u) => u.cat === c).map((u) => {
          const lvl = GC.up(s, u.id), r = u.req || {};
          const locked = (r.tier && s.tier < r.tier) || (r.up && !GC.up(s, r.up));
          return `<button class="scard ${ctx.sel === u.id ? 'sel' : ''} ${locked ? 'locked' : ''} ${lvl >= u.max ? 'maxed' : ''}" data-act="ctx" data-k="sel" data-v='${JSON.stringify(u.id)}'>
            <b>${esc(u.name)}</b><span class="small muted">${lvl >= u.max ? 'Maxed' : locked ? 'Locked' : U.fmt(GC.calc.upgradeCost(s, u).gold) + 'g'}</span>${u.max > 1 ? `<span class="lv">${lvl}/${u.max}</span>` : ''}</button>`;
        }).join('')}</div>`).join('');
        const u = GC.UPGRADES.find((x) => x.id === ctx.sel);
        if (u) {
          const lvl = GC.up(s, u.id), r = u.req || {}, cost = GC.calc.upgradeCost(s, u);
          const reqs = [];
          if (r.tier) reqs.push(`<li class="${s.tier >= r.tier ? 'met' : ''}">${GC.GUILD_TIERS[r.tier].name}</li>`);
          if (r.up) reqs.push(`<li class="${GC.up(s, r.up) ? 'met' : ''}">${esc(GC.UPGRADES.find((x) => x.id === r.up).name)}</li>`);
          detail = `<h3>${esc(u.name)}</h3><p>${esc(u.desc)}</p><p class="muted small">Level ${lvl} / ${u.max}</p>
            ${reqs.length ? `<h4>Requirements</h4><ul class="reqs">${reqs.join('')}</ul>` : ''}
            ${lvl < u.max ? `<h4>Cost</h4><div class="costs">${F.cost(s, cost)}</div>${F.doBtn('Buy', 'buyUpgrade', { id: u.id }, { cls: 'big', cost })}` : '<p><b>Fully upgraded.</b></p>'}`;
        }
      } else if (ctx.tab === 'equipment') {
        const items = Object.keys(GC.ITEMS).filter((id) => GC.ITEMS[id].shop);
        grid = `<p class="muted small">The guild shop stocks Common and Uncommon gear. Rarer pieces come from expeditions.</p><div class="sgrid">${items.map((id) => {
          const b = GC.ITEMS[id], locked = b.tier > Math.max(1, s.tier);
          const it = { baseId: id, rarity: b.rarity, up: 0 };
          return `<button class="scard ${ctx.sel === id ? 'sel' : ''} ${locked ? 'locked' : ''}" data-act="ctx" data-k="sel" data-v='${JSON.stringify(id)}'>
            ${ART().itemIcon(it)}<b style="color:${GC.RARITIES[b.rarity].color}">${esc(b.name)}</b><span class="small muted">${locked ? 'Locked' : U.fmt(Math.round(b.value * 4 * GC.calc.storeDiscount(s))) + 'g'}</span></button>`;
        }).join('')}</div>`;
        const b = GC.ITEMS[ctx.sel];
        if (b) {
          const it = { baseId: ctx.sel, rarity: b.rarity, up: 0, xse: [], xpwr: [] };
          const price = Math.round(b.value * 4 * GC.calc.storeDiscount(s));
          const locked = b.tier > Math.max(1, s.tier);
          detail = F.itemDetail(s, it) + (locked ? `<p class="muted">Requires ${GC.GUILD_TIERS[b.tier].name}.</p>` : `<div class="costs">${F.cost(s, { gold: price })}</div>${F.doBtn('Buy', 'buyItem', { baseId: ctx.sel }, { cls: 'big', cost: { gold: price } })}`) +
            `<p class="muted small">Inventory: ${GC.Inv.used(s.inventory)} / ${GC.calc.invSlots(s)} slots</p>`;
        }
      } else {
        ctx.from = ctx.from || 'inv';
        const vaultOk = GC.isUnlocked(s, 'vault');
        if (ctx.from === 'vault' && !vaultOk) ctx.from = 'inv';
        const sub = F.tabs('store', 'from', ctx.from, [{ id: 'inv', label: 'From Inventory', reset: 'sel' }, { id: 'vault', label: 'From Vault', reset: 'sel', disabled: !vaultOk, tip: 'Unlocks at Iron Guild' }]);
        const box = ctx.from === 'vault' ? s.vault : s.inventory;
        const tiles = [];
        for (const id of Object.keys(box.stacks)) if (box.stacks[id] > 0) tiles.push(F.matTile(s, id, box.stacks[id], { sel: ctx.sel === 'm:' + id, act: `data-act="ctx" data-k="sel" data-v='${JSON.stringify('m:' + id)}'` }));
        if (ctx.from === 'vault') {
          const groups = {};
          for (const it of box.items) (groups[GC.Inv.groupKey(it)] = groups[GC.Inv.groupKey(it)] || []).push(it);
          for (const k in groups) tiles.push(F.itemTile(s, groups[k][0], { count: groups[k].length, sel: ctx.sel === 'g:' + k, act: `data-act="ctx" data-k="sel" data-v='${esc(JSON.stringify('g:' + k))}'` }));
        } else for (const it of box.items) tiles.push(F.itemTile(s, it, { sel: ctx.sel === 'i:' + it.uid, act: `data-act="ctx" data-k="sel" data-v='${JSON.stringify('i:' + it.uid)}'` }));
        grid = sub + (tiles.length ? `<div class="igrid">${tiles.join('')}</div>` : '<p class="muted">Nothing to sell here.</p>');
        detail = Win.sellDetail(s, ctx, box);
      }
      return `${tabs}<div class="split"><div class="split-main" data-scroll="store-grid">${grid}</div><aside class="split-side">${detail || '<p class="muted">Select something to see details.</p>'}</aside></div>`;
    }
  };
  Win.sellDetail = function (s, ctx, box) {
    if (!ctx.sel) return '';
    const [kind, ref] = [ctx.sel.slice(0, 1), ctx.sel.slice(2)];
    if (kind === 'm') {
      const have = box.stacks[ref] || 0;
      if (!have) return '';
      const unit = GC.Inv.matSellPrice(s, ref);
      return `<div class="ihead">${ART().matIcon(ref)}<div><h3>${esc(GC.MATERIALS[ref].name)}</h3><div class="muted small">You have ${U.fmtInt(have)} · ${U.fmt(unit, 1)}g each</div></div></div>
        <p class="small">${esc(GC.MATERIALS[ref].desc)}</p>${Win.qtySelector('sellqty', have, unit)}
        <button class="btn big" data-act="sellQty" data-mat="${ref}" data-from="${ctx.from}" data-max="${have}">Sell</button>`;
    }
    if (kind === 'i') {
      const it = box.items.find((x) => x.uid === ref);
      if (!it) return '';
      return F.itemDetail(s, it) + F.doBtn('Sell for ' + U.fmt(GC.Inv.sellPrice(s, it)) + 'g', 'sell', { uid: it.uid, from: ctx.from }, { cls: 'big' });
    }
    if (kind === 'g') {
      const items = box.items.filter((x) => GC.Inv.groupKey(x) === ref);
      if (!items.length) return '';
      return F.itemDetail(s, items[0]) + `<p class="small">${items.length} in vault</p>${Win.qtySelector('sellqty', items.length, GC.Inv.sellPrice(s, items[0]))}
        <button class="btn big" data-act="sellQty" data-group="${esc(ref)}" data-from="vault" data-max="${items.length}">Sell</button>`;
    }
    return '';
  };
  // quantity selector: 1/10/100/All/custom (typing more than you have sells the max)
  Win.qtySelector = function (id, max, unit) {
    return `<div class="qty-sel"><div class="row gap wrap">${[1, 10, 100].map((n) => `<button class="btn ghost sm" data-act="setQty" data-target="${id}" data-n="${n}">${n}</button>`).join('')}
      <button class="btn ghost sm" data-act="setQty" data-target="${id}" data-n="${max}">All</button></div>
      <label class="small">Quantity <input id="${id}" type="number" min="1" value="1" data-input="qtyPreview" data-unit="${unit}" data-max="${max}"></label>
      <div class="small muted">Total: <b id="${id}-total">${U.fmt(unit)}</b>g</div></div>`;
  };
  UI.handlers.setQty = (el, d) => { const inp = document.getElementById(d.target); if (inp) { inp.value = d.n; UI.handlers.qtyPreview(inp, inp.dataset); } };
  UI.handlers.qtyPreview = (el, d) => {
    const n = Math.min(Number(d.max), Math.max(1, Math.floor(Number(el.value) || 1)));
    const tot = document.getElementById(el.id + '-total');
    if (tot) tot.textContent = U.fmt(n * Number(d.unit));
  };
  UI.handlers.sellQty = (el, d) => {
    const inp = document.getElementById('sellqty');
    const q = Math.min(Number(d.max), Math.max(1, Math.floor(Number(inp && inp.value) || 1)));
    if (d.group) UI.act('sell', { groupKey: d.group, qty: q, from: 'vault' });
    else UI.act('sell', { matId: d.mat, qty: q, from: d.from });
  };

  // ================================================================= SKILLS
  Win.skills = {
    title: 'Guild Skills', icon: 'skills',
    render(s) {
      return `<p class="muted">Your guild’s skills grow as you run it. Each level grants a permanent bonus. Max level 99.</p>
        <div class="skill-grid">${Object.keys(GC.GUILD_SKILLS).map((k) => {
          const d = GC.GUILD_SKILLS[k];
          return `<div class="card skill"><div class="row between"><h3>${esc(k)}</h3><span class="lvl">${GC.sLvl(s, k)}</span></div>
            ${F.bar('skill', k, 'xp')}<div class="small muted" data-live="skillXp" data-arg="${k}"></div>
            <p class="small">${esc(d.desc)}</p><p class="small"><b>${esc(d.bonus)}</b></p></div>`;
        }).join('')}</div>`;
    }
  };

  // ================================================================= JOB BOARD
  Win.jobBoard = {
    title: 'Job Board', icon: 'jobBoard',
    render(s) {
      GC.Sim.ensureSlots(s);
      const asg = GC.assignedHero(s, 'jobBoard');
      const slots = s.jobs.slots.map((sl, i) => {
        if (sl.state === 'active') {
          const h = s.heroes[sl.job.heroId];
          const tier = GC.JOB_TIERS.find((t) => t.id === sl.job.tier);
          return `<div class="notice active"><span class="pin"></span><span class="jtier" style="--jc:${tier.color}">${esc(sl.job.tier)}</span>
            <h4>${esc(sl.job.title)}</h4><p class="small muted">for ${esc(sl.job.npc)} · paid ${U.fmt(sl.job.gold)}g</p>
            ${h ? F.heroMini(s, h, F.stars(h.jobsDone, h.special)) : ''}
            ${F.bar('job', i)}<div class="small muted right" data-live="jobLeft" data-arg="${i}"></div></div>`;
        }
        if (sl.state === 'choosing') {
          return `<div class="notice choosing"><span class="pin"></span><h4>Offers waiting</h4><p class="small muted">${sl.offers.length} clients posted jobs.</p>
            <button class="btn" data-act="showOffers" data-i="${i}">Choose a job</button></div>`;
        }
        return `<div class="notice empty"><span class="pin"></span><h4>Empty slot</h4><p class="small muted">Pin up a notice to attract clients.</p>
          <button class="btn" data-act="openSlot" data-i="${i}">Open slot</button></div>`;
      }).join('');
      return `<p class="muted">Clients pay the moment a hero accepts. Heroes who complete <b>3 jobs</b> can be hired. Slots stay empty until you refill them${asg ? '' : ' — or assign a hero to the Job Board to auto-fill them'}.</p>
        ${asg ? `<p class="small">${F.heroMini(s, asg)} is managing the board: auto-filling slots, +${Math.round((GC.assignBonus(s, 'jobBoard') + GC.assignPowerPct(s, 'jobBoard', 'jobPay')) * 100)}% payouts.</p>` : ''}
        <div class="board">${slots}</div>
        <div class="card"><h4>Upgrades</h4>${['jobSlots', 'jobSpeed'].map((id) => upgradeRow(s, id)).join('')}</div>`;
    }
  };
  UI.handlers.openSlot = (el, d) => UI.act('openJobSlot', { i: Number(d.i) }, true).then((r) => { if (r && r.ok) UI.showPopup('jobOffers', { i: Number(d.i) }); });
  UI.handlers.showOffers = (el, d) => UI.showPopup('jobOffers', { i: Number(d.i) });
  Pop.jobOffers = {
    title: 'Pick a job', cls: 'wide',
    render(s, ctx) {
      const sl = s.jobs.slots[ctx.i];
      if (sl && sl.state === 'empty') return '<p class="muted">Gathering offers…</p>';
      if (!sl || sl.state !== 'choosing') { setTimeout(() => UI.closePopup('jobOffers'), 0); return '<p>This slot was filled.</p>'; }
      const reroll = Math.round(25 * Math.pow(GC.CONFIG.jobBoard.tierGoldMult, Math.max(0, s.tier - 1)));
      return `<div class="offers">${sl.offers.map((o) => {
        const tier = GC.JOB_TIERS.find((t) => t.id === o.tier);
        return `<div class="offer"><span class="jtier" style="--jc:${tier.color}">${esc(o.tier)}</span>
          <div class="grow"><b>${esc(o.title)}</b><div class="small muted">Client: ${esc(o.npc)} · ${U.fmtTime(GC.Sim.offerTime(s, o))}</div></div>
          <div class="pay">${ART().icon('gold', 'gold')}${U.fmt(GC.Sim.offerGold(s, o))}</div>
          <button class="btn" data-act="acceptJob" data-i="${ctx.i}" data-o="${o.id}">Accept</button></div>`;
      }).join('')}</div>
      <div class="row between"><span class="small muted">A hero is chosen when you accept — returning prospects or a newcomer.</span>${F.doBtn('Reroll (' + U.fmt(reroll) + 'g)', 'rerollJobs', { i: ctx.i }, { cls: 'ghost sm', cost: { gold: reroll } })}</div>`;
    }
  };
  UI.handlers.acceptJob = (el, d) => UI.act('acceptJob', { i: Number(d.i), offerId: d.o }).then((r) => { if (r && r.ok) UI.closePopup('jobOffers'); });

  // ================================================================= GUILD HALL
  Win.guild = {
    title: 'Guild Hall', icon: 'guild', wide: true,
    render(s, ctx) {
      ctx.tab = ctx.tab || 'tier';
      const tabs = F.tabs('guild', 'tab', ctx.tab, [{ id: 'tier', label: 'Rank' }, { id: 'stats', label: 'Records' }, { id: 'dismissed', label: 'Dismissed log' }, { id: 'prestige', label: 'Re-founding' }]);
      let body = '';
      if (ctx.tab === 'tier') {
        const next = GC.calc.tierReq(s);
        body = `<div class="ladder">${GC.GUILD_TIERS.map((t, i) => `<div class="rung ${i < s.tier ? 'done' : i === s.tier ? 'cur' : ''}">
            <b>${esc(t.name)}</b><span class="small muted">${i === 0 ? 'Start' : U.fmt(t.renown) + ' renown · ' + U.fmt(t.gold) + 'g'}</span>
            <span class="small">${t.unlocks.filter((u) => !['store', 'skills', 'guild', 'settings', 'multiplayer', 'cosmetics'].includes(u)).map((u) => esc((GC.HOTBAR.find((h) => h.unlock === u) || { name: u === 'vault' ? 'Vault' : u === 'prestige' ? 'Re-founding' : u }).name)).join(', ')}</span></div>`).join('')}</div>
          ${next ? `<div class="card"><h3>Next: ${esc(next.name)}</h3>
            <div class="req-row"><span>Renown <b data-live="renown"></b> / ${U.fmt(next.renown)}</span>${F.bar('tierRenown', undefined, 'gold')}</div>
            <div class="req-row"><span>Gold <b data-live="gold"></b> / ${U.fmt(next.gold)}</span>${F.bar('tierGold', undefined, 'gold')}</div>
            ${F.doBtn('Rank up the guild', 'tierUp', {}, { cls: 'big gold', cost: { gold: next.gold } })}
            <p class="small muted">Renown comes from lifetime gold (logarithmic), jobs, hires, expeditions, promotions and the tavern.</p></div>` : '<div class="card"><h3>Your guild is legendary.</h3><p>See Re-founding to start again stronger.</p></div>'}`;
      } else if (ctx.tab === 'stats') {
        const st = s.stats;
        body = `<div class="statgrid">
          ${[['Lifetime gold', U.fmt(s.lifetimeGold)], ['Renown (permanent)', U.fmt(Math.floor(s.renownPerm))], ['Renown (dynamic)', U.fmt(GC.renownDynamic(s))], ['Clicks', U.fmtInt(st.clicks)], ['Gold from clicks', U.fmt(st.goldFromClicks)],
            ['Jobs completed', U.fmtInt(st.jobsDone)], ['Expeditions won', U.fmtInt(st.dungeonsCleared)], ['Heroes hired', U.fmtInt(st.heroesHired)], ['Days', s.day], ['Legacy', s.legacy || 0], ['Re-foundings', s.prestiges || 0],
            ['Gold per click', U.fmt(GC.calc.clickValue(s), 1)], ['Passive gold/sec', U.fmt(GC.calc.passiveGps(s), 1)]].map(([a, b]) => `<div><span class="muted small">${a}</span><b>${b}</b></div>`).join('')}
          </div>${Object.keys(s.coop.contrib).length ? `<h4>Co-op click contributions</h4><ul class="plain">${Object.entries(s.coop.contrib).map(([n, g]) => `<li>${esc(n)}: ${U.fmt(g)}g</li>`).join('')}</ul>` : ''}`;
      } else if (ctx.tab === 'dismissed') {
        body = s.dismissed.length ? `<table class="tbl stack"><thead><tr><th>Name</th><th>Grade</th><th>Role</th><th>Stats</th><th>Powers</th><th>Day</th></tr></thead><tbody>${s.dismissed.map((d) => `<tr><td>${esc(d.name)}</td><td>${esc(d.grade)} ${d.level}</td><td>${esc(GC.ARCHETYPES[d.arch].name)}</td>
          <td class="small">${GC.STATS.map((x) => x.short + ' ' + d.stats[x.key]).join(' · ')}</td><td class="small">${d.powers.map((p) => esc(GC.POWERS[p].name)).join(', ') || '—'}</td><td>${d.day}</td></tr>`).join('')}</tbody></table>` : '<p class="muted">No one has been dismissed. Dismissed heroes’ full records are kept here.</p>';
      } else {
        const unlocked = GC.isUnlocked(s, 'prestige');
        const gain = GC.calc.prestigeLegacy(s);
        const prot = s.hired.map((id) => s.heroes[id]).filter((h) => h && h.protected);
        body = `<div class="card"><h3>Re-found the guild</h3>
          <p>At Diamond rank you can tear it all down and build again. You keep <b>legacy</b> (+10% to all gold income per point), cosmetics, 10% of permanent renown, and any <b>protected</b> heroes (they return as Bronze level 1 with +50% base stats).</p>
          <p>Legacy now: <b>${s.legacy || 0}</b> · Legacy you would gain: <b>${gain}</b> (√(lifetime gold ÷ 10M))</p>
          <p>Protected heroes: ${prot.length ? prot.map((h) => esc(h.name)).join(', ') : '<span class="muted">none</span>'}. Protect max-level heroes from their Stats panel in the Roster (${U.fmt(GC.CONFIG.prestigeHeroCost)}g each).</p>
          ${unlocked ? F.doBtn('Re-found the guild', 'prestige', {}, { cls: 'big danger', confirm: 'Everything except legacy, cosmetics and protected heroes resets. This cannot be undone.' }) : '<p class="muted">Unlocks at Diamond Guild.</p>'}</div>`;
      }
      return tabs + body;
    }
  };

  // ================================================================= GUILD SIGN (cosmetics)
  Win.cosmetics = {
    title: 'Guild Sign', icon: 'cosmetics',
    render(s) {
      const eq = s.cosmetics.equipped;
      const sec = (kind, label) => `<h4>${label}</h4><div class="cos-grid">${GC.SIGN_COSMETICS.filter((c) => c.kind === kind).map((c) => {
        const own = s.cosmetics.owned.includes(c.id), on = eq[kind] === c.id, locked = c.tier && s.tier < c.tier;
        const prev = Object.assign({}, eq, { [kind]: c.id });
        return `<div class="cos ${on ? 'on' : ''} ${locked ? 'locked' : ''}">${ART().guildSign(prev, 44)}<b class="small">${esc(c.name)}</b>
          ${own ? (on ? '<span class="small muted">Equipped</span>' : F.doBtn('Equip', 'equipCosmetic', { id: c.id }, { cls: 'sm ghost' }))
            : locked ? `<span class="small muted">${GC.GUILD_TIERS[c.tier].short}</span>` : F.doBtn(U.fmt(c.cost) + 'g', 'buyCosmetic', { id: c.id }, { cls: 'sm', cost: { gold: c.cost } })}</div>`;
      }).join('')}</div>`;
      return `<div class="cols-2"><div class="stack-col center"><div class="sign-preview">${ART().guildSign(eq, 150)}</div>
        <h3>${esc(s.meta.guildName)}</h3><p class="muted small">Your sign flies on the guild building and the resource bar${GC.Net.role !== 'solo' ? ' — co-op guests see it too' : ''}.</p></div>
        <div class="stack-col">${sec('banner', 'Banner')}${sec('emblem', 'Emblem')}${sec('frame', 'Frame')}</div></div>`;
    }
  };

  // ================================================================= CO-OP
  Win.multiplayer = {
    title: 'Co-op', icon: 'multiplayer',
    onOpen() { if (GC.Net.role === 'solo') setTimeout(() => UI.showHint('coop'), 300); },
    render(s) {
      const N = GC.Net;
      const status = N.status ? `<p class="status small">${esc(N.status)}</p>` : '';
      if (N.role === 'solo') {
        return `<div class="cols-2"><div class="stack-col"><div class="card"><h3>Host a co-op session</h3>
          <p>Friends join <b>your</b> guild and play alongside you in real time: clicking, running jobs, managing heroes. Your browser runs the game and keeps the save.</p>
          <label>Your name <input id="mp-name" maxlength="20" value="${esc(GC.Game.settings.playerName || s.meta.masterName)}"></label>
          <button class="btn big" data-act="mpHost">Host session</button>${status}</div></div>
          <div class="stack-col"><div class="card"><h3>How it works</h3><ul class="plain small">
            <li>Click <b>Host</b> to get a 5-letter room code. Friends open the same page, choose <b>Join a friend’s guild</b> on the main menu, and type the code.</li>
            <li>Best with 2–4 players. Guests may feel a little delay depending on their connection.</li>
            <li>Some strict networks (school or office Wi-Fi) block direct browser-to-browser connections.</li>
            <li>Multiplayer doesn’t work inside the Claude preview. It does on GitHub Pages or any normal web host.</li></ul></div></div></div>`;
      }
      const chat = N.chat.slice(-40).map((m) => m.name ? `<li><b style="color:${esc(m.color)}">${esc(m.name)}:</b> ${esc(m.text)}</li>` : `<li class="sys">${esc(m.text)}</li>`).join('');
      const players = N.players.map((p) => `<li><i class="dot" style="background:${esc(p.color)}"></i>${esc(p.name)} ${p.host ? '<span class="muted small">host</span>' : ''}
        ${N.role === 'host' && !p.host ? `<button class="btn ghost sm" data-act="mpKick" data-id="${esc(p.id)}">Remove</button>` : ''}</li>`).join('');
      return `<div class="cols-2"><div class="stack-col">
        ${N.role === 'host' ? `<div class="card center"><span class="muted small">Room code</span><div class="room-code">${esc(N.code || '…')}</div>
          <button class="btn ghost sm" data-act="mpCopy">Copy code</button><p class="small muted">Up to 3 friends can join.</p></div>` :
        `<div class="card"><h3>Playing in ${esc(s.meta.guildName)}</h3><p class="small muted">The host runs the game and keeps the save. Your actions are sent to them.</p></div>`}
        <div class="card"><h4>Players (${N.players.length}/4)</h4><ul class="plain players">${players}</ul></div>
        ${status}<button class="btn danger" data-act="mpLeave">${N.role === 'host' ? 'End session' : 'Leave session'}</button></div>
        <div class="stack-col"><div class="card chatbox"><h4>Guild chat</h4><ul class="chat" data-scroll="mpchat">${chat}</ul>
          <div class="row gap"><input id="mp-chat" maxlength="200" placeholder="Say something…" data-enter="mpSay" data-no-restore="1"><button class="btn" data-act="mpSay">Send</button></div></div></div></div>`;
    },
    after(s, ctx, host) { const c = host.querySelector('[data-scroll="mpchat"]'); if (c) c.scrollTop = c.scrollHeight; }
  };
  UI.handlers.mpHost = () => {
    const name = (document.getElementById('mp-name') || {}).value || GC.Game.state.meta.masterName;
    GC.Game.settings.playerName = name; GC.Game.saveSettings();
    GC.Net.host(name);
  };
  UI.handlers.mpLeave = () => {
    if (GC.Net.role === 'guest') UI.confirm('Leave session?', 'You’ll return to the main menu.', 'Leave', () => { GC.Net.leave(); GC.Game.toMenu(); });
    else UI.confirm('End session?', 'All guests will be disconnected.', 'End session', () => GC.Net.leave());
  };
  UI.handlers.mpKick = (el, d) => GC.Net.kick(d.id);
  UI.handlers.mpSay = () => { const i = document.getElementById('mp-chat'); if (i && i.value.trim()) { GC.Net.say(i.value); i.value = ''; i.focus(); } };
  UI.handlers.mpCopy = () => {
    try { navigator.clipboard.writeText(GC.Net.code).then(() => UI.toast('Code copied', 'good'), () => UI.toast('Copy blocked — the code is ' + GC.Net.code)); }
    catch (e) { UI.toast('The code is ' + GC.Net.code); }
  };

  // ================================================================= SETTINGS
  Win.settings = {
    title: 'Settings', icon: 'settings',
    render(s) {
      const guest = GC.Net.role === 'guest';
      return `<div class="cols-2"><div class="stack-col">
        <div class="card"><h4>Game</h4>
          ${guest ? '<p class="small muted">You’re a guest — the host controls game settings and saving.</p>' : `
          <label>Hero generation mode <select id="set-gen" data-input="setGen">
            ${[['weighted', 'Weighted Archetype'], ['pure', 'Pure Random'], ['flat', 'Flat Random']].map(([v, l]) => `<option value="${v}" ${s.settings.genMode === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
          <p class="small muted">Weighted rolls a role first and leans stats toward it. Pure spreads the budget randomly. Flat rolls each stat independently.</p>
          <div class="row gap wrap"><button class="btn" data-act="saveNow">Save now</button><button class="btn ghost" data-act="exportSave">Export save</button><button class="btn ghost" data-act="importSave">Import save</button></div>`}
          <label class="check"><input type="checkbox" id="set-hints" data-input="setHints" ${GC.Game.settings.hintsOff ? '' : 'checked'}> Show tutorial hints</label>
        </div>
        <div class="card"><h4>Debug</h4><p class="small muted">Logs go to the browser console, tagged [GC:UI], [GC:Net] or [GC:Sim].</p>
          ${['traceUI', 'traceNet', 'traceSim'].map((k) => `<label class="check"><input type="checkbox" id="dbg-${k}" data-input="setDebug" data-k="${k}" ${GC.debug[k] ? 'checked' : ''}> ${k}</label>`).join('')}</div>
        <button class="btn danger" data-act="toMenu">${guest ? 'Leave & return to menu' : 'Save & return to main menu'}</button>
        </div><div class="stack-col">
        ${guest ? '' : `<div class="card"><h4>Editor</h4><p class="small muted">Every tuning value lives in CONFIG. Edit the JSON and apply. Changes last until you reload the page.</p>
          <textarea id="cfg-json" rows="16" spellcheck="false">${esc(JSON.stringify(GC.CONFIG, null, 2))}</textarea>
          <div class="row gap"><button class="btn" data-act="applyConfig">Apply</button><button class="btn ghost" data-act="resetConfig">Reset to defaults</button></div></div>`}
        <div class="card"><h4>Keyboard</h4><p class="small">1–9 open hotbar windows · Esc closes the window or popup.</p></div></div></div>`;
    }
  };
  UI.handlers.setGen = (el) => UI.act('setGenMode', { mode: el.value }, true);
  UI.handlers.setHints = (el) => { GC.Game.settings.hintsOff = !el.checked; GC.Game.saveSettings(); };
  UI.handlers.setDebug = (el, d) => { GC.debug[d.k] = el.checked; GC.Game.settings.debug = Object.assign({}, GC.debug); GC.Game.saveSettings(); };
  UI.handlers.saveNow = () => { if (GC.Game.save()) UI.toast('Saved', 'good'); };
  UI.handlers.toMenu = () => {
    if (GC.Net.role === 'host') UI.confirm('Return to menu?', 'This ends your co-op session.', 'Return', () => { GC.Net.leave(); GC.Game.toMenu(); });
    else { if (GC.Net.role === 'guest') GC.Net.leave(); GC.Game.toMenu(); }
  };
  UI.handlers.applyConfig = () => {
    try {
      const v = JSON.parse(document.getElementById('cfg-json').value);
      Object.assign(GC.CONFIG, v);
      UI.toast('CONFIG applied', 'good');
    } catch (e) { UI.toast('Invalid JSON: ' + e.message, 'bad'); }
  };
  UI.handlers.resetConfig = () => { Object.assign(GC.CONFIG, GC.CONFIG_DEFAULT); UI.renderWindow(true); UI.toast('CONFIG reset', 'good'); };
  UI.handlers.exportSave = () => UI.showPopup('exportSave', {});
  UI.handlers.importSave = () => UI.showPopup('importSave', {});
  Pop.exportSave = {
    title: 'Export save',
    render(s) { return `<p class="small">Copy this text somewhere safe. You can import it into any slot later.</p><textarea id="exp-txt" rows="8" readonly>${esc(GC.Save.exportString(s))}</textarea><button class="btn" data-act="copyExport">Copy</button>`; }
  };
  UI.handlers.copyExport = () => { const t = document.getElementById('exp-txt'); t.select(); try { navigator.clipboard.writeText(t.value).then(() => UI.toast('Copied', 'good'), () => UI.toast('Select the text and copy it manually.')); } catch (e) { UI.toast('Select the text and copy it manually.'); } };
  Pop.importSave = {
    title: 'Import save',
    render() { return `<p class="small">Paste an exported save. It replaces the guild in this slot.</p><textarea id="imp-txt" rows="8"></textarea><button class="btn danger" data-act="doImport">Import & replace</button>`; }
  };
  UI.handlers.doImport = () => {
    try {
      const s = GC.Save.importString(document.getElementById('imp-txt').value, GC.Game.state.meta.slot);
      GC.Game.loadState(s);
      UI.closePopup('importSave');
      UI.toast('Save imported', 'good');
    } catch (e) { UI.toast('That doesn’t look like a valid save.', 'bad'); }
  };

  // ================================================================= generic popups
  Pop.confirm = {
    title: (s, c) => c.title || 'Are you sure?',
    render(s, c) {
      return `<p>${esc(c.text)}</p><div class="row gap end"><button class="btn ghost" data-act="closePopup" data-key="confirm">Cancel</button>
        <button class="btn ${c.danger !== false ? 'danger' : ''}" data-act="confirmYes" autofocus>${esc(c.label || 'Confirm')}</button></div>`;
    }
  };
  UI.handlers.confirmYes = () => {
    const p = UI.popups.find((x) => x.key === 'confirm');
    UI.closePopup('confirm');
    if (p && p.ctx.fn) p.ctx.fn();
  };
  Pop.offline = {
    title: 'Welcome back',
    render(s, c) {
      return `<p>You were away for <b>${U.fmtTime(c.seconds)}</b>${c.days ? ` (${c.days} day${c.days > 1 ? 's' : ''} passed)` : ''}.</p>
        <p>Your guild earned <b>${U.fmt(c.gold)}</b> gold while you were gone.</p><p class="small muted">Offline progress is capped at ${GC.CONFIG.offlineCapHours} hours.</p>
        <div class="row end"><button class="btn" data-act="closePopup" data-key="offline" autofocus>Onward</button></div>`;
    }
  };
})(window.GC);
