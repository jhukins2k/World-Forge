// Guild Clicker — windows part B (heroes, items, quests)
(function (GC) {
  'use strict';
  const U = GC.U, esc = U.esc, UI = GC.UI, F = GC.UI.F, H = GC.Heroes, I = GC.Inv;
  const Win = GC.Win, Pop = GC.Popups;
  const ART = () => GC.Art;
  const S = () => GC.Game.state;

  // ================================================================= GUILD ROSTER
  const SORTS = [
    { k: 'mig', l: 'MIG', t: 'Might' }, { k: 'dex', l: 'DEX', t: 'Dexterity' }, { k: 'int', l: 'INT', t: 'Intelligence' }, { k: 'vit', l: 'VIT', t: 'Vitality' },
    { k: 'res', l: 'RES', t: 'Resolve' }, { k: 'salary', l: 'Pay', t: 'Salary' }, { k: 'needs', l: 'Idle', t: 'Needs Assignment' }, { k: 'total', l: 'Total', t: 'Total Stats' }, { k: 'level', l: 'Lv', t: 'Level' }
  ];
  const FILTERS = ['Special', 'Normal', 'Bronze', 'Iron', 'Steel', 'Mithril', 'Gold', 'Diamond'];

  function sortVal(s, h, k) {
    switch (k) {
      case 'salary': return H.salary(h);
      case 'needs': return H.assignmentOf(s, h) || h.busy ? 0 : 1;
      case 'total': return H.totalStats(s, h);
      case 'level': return GC.gradeIndex(h.grade) * 100 + h.level;
      default: return H.stat(s, h, k);
    }
  }

  Win.roster = {
    title: 'Guild Roster', icon: 'roster', wide: true,
    defaults: () => ({}),
    render(s, ctx) {
      ctx.tab = ctx.tab || 'roster';
      ctx.multi = ctx.multi || [];
      const recruit = ctx.tab === 'recruit';
      let list = (recruit ? s.prospects : s.hired).map((id) => s.heroes[id]).filter(Boolean);
      if (ctx.filter) list = list.filter((h) => h.grade === ctx.filter);
      if (ctx.tab === 'salary') list = list.filter((h) => H.salary(h) > 0 || h.owed > 0);
      if (ctx.tab === 'upgrades') list = list.filter((h) => H.nextGrade(h));
      if (ctx.sort && ctx.sort.k) list.sort((a, b) => (sortVal(s, b, ctx.sort.k) - sortVal(s, a, ctx.sort.k)) * (ctx.sort.dir === 'asc' ? -1 : 1));
      else if (recruit) list.sort((a, b) => b.jobsDone - a.jobsDone);

      const sidebar = `<nav class="gfilters">${FILTERS.map((g) => `<button class="gf ${ctx.filter === g ? 'on' : ''}" style="--gc:${GC.grade(g).color}" data-act="rosterFilter" data-g="${g}">${g}</button>`).join('')}</nav>`;
      const tabs = `<nav class="tabs">${[['roster', 'Roster'], ['recruit', 'Recruitment'], ['salary', 'Salary'], ['upgrades', 'Upgrades'], ['assign', 'Job Assignments']].map(([id, l]) =>
        `<button class="tab ${ctx.tab === id ? 'on' : ''}" data-act="rosterTab" data-tab="${id}">${l}${id === 'recruit' && s.prospects.some((x) => s.heroes[x] && s.heroes[x].jobsDone >= 3) ? ' •' : ''}</button>`).join('')}
        <button class="tab" data-act="closeWindow">Close</button></nav>`;
      const sortRow = ctx.tab === 'assign' ? '' : `<div class="sortrow">${SORTS.map((x) => {
        const on = ctx.sort && ctx.sort.k === x.k;
        return `<button class="sortb ${on ? 'on' : ''}" data-act="rosterSort" data-k="${x.k}" data-tip="${x.t}::${on ? (ctx.sort.dir === 'desc' ? 'Highest first (click: lowest)' : 'Lowest first (click: off)') : 'Click to sort highest first'}">${x.l}${on ? (ctx.sort.dir === 'desc' ? ' ▼' : ' ▲') : ''}</button>`;
      }).join('')}</div>`;

      let banner = '';
      if (ctx.equipUid) {
        const loc = I.locate(s, ctx.equipUid);
        banner = loc ? `<div class="mode-banner">Choose a hero to equip <b>${esc(I.displayName(loc.it))}</b>. <button class="btn ghost sm" data-act="cancelEquipMode">Cancel</button></div>` : '';
        if (!loc) ctx.equipUid = null;
      }
      if (ctx.assignSys) banner = `<div class="mode-banner">Choose a hero for <b>${esc(GC.ASSIGNMENTS[ctx.assignSys].name)}</b>. <button class="btn ghost sm" data-act="ctx" data-k="assignSys" data-v="null">Cancel</button></div>`;

      let topPanel, footer = '';
      if (ctx.tab === 'assign' && !ctx.assignSys) {
        return `<div class="roster">${sidebar}<div class="roster-main">${tabs}${Win.assignTable(s)}</div></div>`;
      }
      if (ctx.tab === 'salary' || ctx.tab === 'upgrades') {
        const { rows, total, over } = Win.multiCost(s, ctx, list);
        topPanel = `<div class="top-panel multi"><div><h3>${ctx.tab === 'salary' ? 'Salaries' : 'Promotions'}</h3>
          <p class="small muted">${ctx.tab === 'salary' ? `Steel grade and above draw a salary each day (total ${U.fmt(GC.calc.salaryTotal(s))}g/day). Unpaid heroes go inactive and refuse work until paid — they’re never lost.` : 'Heroes at their level cap can be promoted if the Hero Training Hall is high enough. Promotion raises stats 30%, may roll a new power, and raises salary.'}</p>
          <p>Selected: <b>${ctx.multi.length}</b> · Cost <b class="${over ? 'bad' : ''}">${U.fmt(total)}g</b> / you have ${U.fmt(s.gold)}g</p></div>
          <div class="col gap">${ctx.tab === 'salary' ? `<button class="btn" data-act="payMulti" ${ctx.multi.length ? '' : 'disabled'}>Pay selected</button><button class="btn gold" data-act="payAll">Pay guild members</button>` :
            `<button class="btn gold" data-act="promoteMulti" ${ctx.multi.length ? '' : 'disabled'}>Promote selected</button>`}
          <button class="btn ghost sm" data-act="clearMulti">Clear selection</button></div></div>`;
        footer = rows;
      } else {
        topPanel = Win.topPanel(s, ctx);
      }
      const cards = list.length ? list.map((h) => Win.heroCard(s, h, ctx)).join('') : `<p class="muted pad">${recruit ? 'No recruits yet. Heroes who take Job Board jobs show up here.' : ctx.tab === 'salary' ? 'No one draws a salary yet. Salaries start at Steel grade.' : ctx.tab === 'upgrades' ? 'No heroes can be promoted further.' : 'No hired heroes yet. Recruit heroes who complete 3 jobs.'}</p>`;
      return `<div class="roster">${sidebar}<div class="roster-main">${tabs}${banner}${topPanel}${sortRow}<div class="cards" data-scroll="cards">${cards}</div>${footer}
        <p class="small muted">${recruit ? `${s.prospects.length} prospects` : `${s.hired.length} / ${GC.calc.rosterCap(s)} hired · next hire ${U.fmt(GC.calc.hireCost(s))}g`}</p></div></div>`;
    }
  };

  Win.multiCost = function (s, ctx, list) {
    let total = 0, over = false;
    const costs = {};
    for (const id of ctx.multi) {
      const h = s.heroes[id];
      if (!h) continue;
      let c = 0;
      if (ctx.tab === 'salary') c = h.owed || 0;
      else { const ch = H.promoCheck(s, h); c = ch.ok ? ch.cost.gold : 0; }
      total += c;
      costs[id] = { c, over: total > s.gold };
      if (total > s.gold) over = true;
    }
    ctx._costs = costs;
    return { rows: '', total, over };
  };

  Win.heroCard = function (s, h, ctx) {
    const recruit = !h.hired;
    const why = h.hired ? H.unavailableReason(s, h) : h.busy ? 'On a job' : null;
    const multiMode = ctx.tab === 'salary' || ctx.tab === 'upgrades';
    const selected = multiMode ? ctx.multi.includes(h.id) : ctx.sel === h.id;
    const overBudget = multiMode && ctx._costs && ctx._costs[h.id] && ctx._costs[h.id].over;
    const q = recruit ? Math.min(3, h.jobsDone) : 3;
    let blocked = false;
    if (ctx.equipUid) blocked = !h.hired;
    if (ctx.assignSys) blocked = !!(h.busy || h.inactive);
    let extra = '';
    if (ctx.equipUid) {
      const loc = I.locate(s, ctx.equipUid);
      const slot = loc && GC.ITEMS[loc.it.baseId].slot;
      const cur = slot && h.equip[slot];
      extra = `<div class="eqsprite">${cur ? ART().itemIcon(cur) + `<span class="small">${esc(I.displayName(cur))}</span>` : '<span class="small muted">Empty ' + esc(slot || '') + '</span>'}</div>`;
    } else if (ctx.tab === 'upgrades') {
      const c = H.promoCheck(s, h);
      extra = `<div class="small ${c.ok ? '' : 'muted'}">${c.ok ? '→ ' + c.next.id + ': ' + U.fmt(c.cost.gold) + 'g' : esc(c.why)}</div>`;
    } else if (ctx.tab === 'salary') {
      extra = `<div class="small">${U.fmt(H.salary(h))}g/day${h.owed ? ` · <b class="bad">owes ${U.fmt(h.owed)}g</b>` : ''}</div>`;
    }
    const isSpecialFrame = h.special ? 'special' : '';
    return `<div class="hcard q${q} ${isSpecialFrame} ${selected ? 'sel' : ''} ${why && h.hired ? 'unavail' : ''} ${h.inactive ? 'inactive' : ''} ${overBudget ? 'over' : ''} ${blocked ? 'blocked' : ''}"
        style="--gc:${GC.grade(h.grade).color}" data-act="selHero" data-id="${h.id}" tabindex="0">
      <div class="hframe">${ART().portrait(h)}${h.protected ? '<span class="prot" data-tip="Protected::Carries over through re-founding">◆</span>' : ''}</div>
      <div class="hinfo"><b class="hname">${esc(h.name)}</b>
        <div>${F.gradeTag(h)} <span class="small muted">${esc(H.archName(h))}</span></div>
        ${recruit ? `${F.stars(h.jobsDone, h.special)}<div class="small muted">${h.jobsDone >= 3 ? (h.busy ? 'Finishing a job…' : 'Ready to hire!') : h.jobsDone + '/3 jobs' + (h.busy ? ' · on a job' : h.pendingReturn ? ' · returning' : '')}</div>`
          : `<div class="small">Power <b>${H.power(s, h)}</b></div>`}
        ${extra}</div>
      ${h.hired && !multiMode && !ctx.equipUid && !ctx.assignSys ? `<div class="cbtns">
        <button class="cb" data-act="heroMode" data-id="${h.id}" data-mode="equipment" data-tip="Equipment">${ART().icon('weapon')}</button>
        <button class="cb" data-act="heroMode" data-id="${h.id}" data-mode="salary" data-tip="Salary">${ART().icon('gold')}</button>
        <button class="cb" data-act="heroMode" data-id="${h.id}" data-mode="assign" data-tip="Assignment">${ART().icon('jobBoard')}</button>
        <button class="cb" data-act="heroMode" data-id="${h.id}" data-mode="stats" data-tip="Stats">${ART().icon('skills')}</button></div>` : ''}
      ${why && h.hired ? `<div class="redlay"><span>${esc(why)}</span></div>` : ''}
      <div class="glow"></div></div>`;
  };

  Win.topPanel = function (s, ctx) {
    const h = s.heroes[ctx.sel];
    if (!h || (ctx.tab === 'recruit') === h.hired) return `<div class="top-panel empty"><p class="muted">Select a hero card to continue</p></div>`;
    const set = H.setInfo(h);
    const head = `<div class="tp-left"><div class="tp-portrait" style="--gc:${GC.grade(h.grade).color}">${ART().portrait(h)}</div>
      <h3>${esc(h.name)}</h3><div>${F.gradeTag(h)} <span class="small">${esc(H.archName(h))}</span></div>
      ${set ? `<div class="setname">${esc(set.name)} set</div>` : ''}${h.special ? `<p class="small special-blurb">${esc(h.blurb || '')}</p>` : ''}
      <div class="small muted">ID ${h.id}</div></div>`;
    if (!h.hired) {
      const can = h.jobsDone >= 3 && !h.busy;
      const cost = GC.calc.hireCost(s);
      return `<div class="top-panel">${head}<div class="tp-right">
        ${F.stars(h.jobsDone, h.special)} <span class="small">${h.jobsDone}/3 guild jobs completed</span>
        <div class="statline">${F.statRow(s, h)}</div>
        <h4>Job skills</h4>${Win.skillGrid(h)}
        <h4>Powers (${h.powers.length}/${H.powerSlots(h)})</h4>${Win.powerList(s, h)}
        <div class="row gap">${F.doBtn(`Hire for ${U.fmt(cost)}g`, 'hire', { heroId: h.id }, { cls: 'big gold', cost: { gold: cost }, disabled: !can })}
        ${!can ? `<span class="small muted">${h.jobsDone < 3 ? 'Needs ' + (3 - h.jobsDone) + ' more job' + (3 - h.jobsDone > 1 ? 's' : '') : 'Finishing a job…'}</span>` : ''}</div></div></div>`;
    }
    const mode = h.inactive ? (ctx.mode && ctx.mode !== 'stats' ? ctx.mode : 'salary') : (ctx.mode || 'stats');
    let sub = '';
    if (mode === 'stats') {
      const st = H.stats(s, h);
      sub = `<table class="tbl stats"><thead><tr><th>Stat</th><th>Base</th><th>Total</th></tr></thead><tbody>${GC.STATS.map((x) => `<tr><td data-tip="${x.name}::${x.desc}">${x.name}</td><td>${Math.round(H.baseStat(h, x.key))}</td><td><b>${st[x.key]}</b></td></tr>`).join('')}</tbody></table>
        <p class="small">Power <b>${H.power(s, h)}</b> · Level ${h.level} · XP ${Math.floor(h.xp)} / ${H.atCap(h) ? 'cap' : H.xpToNext(h)}</p>
        ${F.staticBar(H.atCap(h) ? 1 : h.xp / H.xpToNext(h), 'xp')}
        <h4>Powers (${h.powers.length}/${H.powerSlots(h) > 50 ? '∞' : H.powerSlots(h)})</h4>${Win.powerList(s, h)}
        <h4>Job skills</h4>${Win.skillGrid(h)}
        ${h.tempBuffs.length ? `<p class="small good">Battle Hymn: +${h.tempBuffs[0].value}% stats</p>` : ''}${h.curse ? '<p class="small bad">Cursed: -15% stats</p>' : ''}
        ${GC.isUnlocked(s, 'prestige') && h.level >= 30 && !h.protected ? F.doBtn('Protect through re-founding (' + U.fmt(GC.CONFIG.prestigeHeroCost) + 'g)', 'protectHero', { heroId: h.id }, { cls: 'sm', cost: { gold: GC.CONFIG.prestigeHeroCost } }) : ''}`;
    } else if (mode === 'equipment') {
      sub = `<div class="eqslots">${GC.EQUIP_SLOTS.map((sl) => {
        const it = h.equip[sl.key];
        return `<div class="eqslot"><span class="small muted">${sl.name}</span>
          <button class="slot ${it ? 'item' : 'emptyslot'}" ${it ? `style="--rc:${GC.RARITIES[it.rarity].color}"` : ''} data-act="equipSlot" data-id="${h.id}" data-slot="${sl.key}" data-tip="${it ? esc(I.displayName(it)) + '::' + esc(I.itemSummary(it)) : 'Empty::Click to choose from your inventory'}">${ART().icon(sl.key)}${it && it.up ? `<span class="up">+${it.up}</span>` : ''}</button>
          ${it ? `<div class="small" style="color:${GC.RARITIES[it.rarity].color}">${esc(I.displayName(it))}</div><div class="small muted">${esc(I.itemSummary(it))}</div>
            <div class="row gap wrap">${F.doBtn('Unequip', 'unequip', { heroId: h.id, slot: sl.key }, { cls: 'sm ghost' })}
            ${(it.up || 0) < 5 ? F.doBtn('Upgrade', 'upgradeItem', { uid: it.uid }, { cls: 'sm ghost', cost: I.upgradeCost(s, it), tip: 'Upgrade::' + Win.costText(I.upgradeCost(s, it)) }) : ''}
            ${it.rarity < 4 && I.findDuplicate(s, it) ? F.doBtn('Breakthrough', 'breakthrough', { uid: it.uid }, { cls: 'sm', tip: 'Breakthrough::Merge a duplicate to raise rarity. ' + Win.costText(I.breakthroughCost(s, it)) }) : ''}</div>` : '<div class="small muted">Empty</div>'}</div>`;
      }).join('')}</div><p class="small muted">Click a slot to equip from your inventory.</p>`;
    } else if (mode === 'salary') {
      const sal = H.salary(h);
      sub = `<p>${sal ? `Salary: <b>${U.fmt(sal)}g per day</b>` : 'This hero doesn’t draw a salary yet (salaries begin at Steel).'}</p>
        ${h.owed ? `<p class="bad">Owed: ${U.fmt(h.owed)}g</p>` : ''}${h.inactive ? '<p class="bad">Inactive — refuses work until paid. Inactive heroes are never lost.</p>' : '<p class="good small">Active</p>'}
        ${h.inactive || h.owed ? F.doBtn('Pay ' + U.fmt(h.owed) + 'g', 'paySalary', { heroIds: [h.id] }, { cls: 'gold', cost: { gold: h.owed } }) : ''}`;
    } else if (mode === 'assign') {
      const cur = H.assignmentOf(s, h);
      sub = `<p>${cur ? `Assigned to <b>${esc(GC.ASSIGNMENTS[cur].name)}</b>.` : 'Not assigned.'} The bonus is always on while their salary is paid.</p>
        <div class="assign-list">${Object.keys(GC.ASSIGNMENTS).map((k) => {
          const d = GC.ASSIGNMENTS[k], un = GC.isUnlocked(s, d.unlock);
          const b = Math.min(150, (h.skills[d.skill] || 0) * 4 + H.stat(s, h, d.stat) / 8);
          const holder = s.assignments[k] && s.heroes[s.assignments[k]];
          return `<div class="arow ${un ? '' : 'locked'}"><div><b>${esc(d.name)}</b> <span class="small muted">${esc(d.skill)} ${h.skills[d.skill] || 0} · ${d.stat.toUpperCase()}</span>
            <div class="small">${esc(d.effect.replace('{b}', Math.round(b)))}</div>${holder && holder.id !== h.id ? `<div class="small muted">Currently: ${esc(holder.name)}</div>` : ''}</div>
            ${!un ? '<span class="small muted">Locked</span>' : cur === k ? F.doBtn('Unassign', 'unassign', { sys: k }, { cls: 'sm ghost' }) : F.doBtn('Assign', 'assign', { sys: k, heroId: h.id }, { cls: 'sm', disabled: !!h.busy })}</div>`;
        }).join('')}</div>`;
    }
    const subtabs = `<nav class="subtabs">${[['stats', 'Stats'], ['equipment', 'Equipment'], ['salary', 'Salary'], ['assign', 'Assignment']].map(([m, l]) => `<button class="${mode === m ? 'on' : ''}" data-act="heroMode" data-id="${h.id}" data-mode="${m}">${l}</button>`).join('')}</nav>`;
    const actions = `<div class="row gap wrap tp-actions">${h.injured > 0 ? F.doBtn('Use Healing Tonic', 'useTonic', { heroId: h.id }, { cls: 'sm' }) + ` <span class="small bad" data-live="injury" data-arg="${h.id}"></span>` : ''}
      <button class="btn danger sm" data-act="askDismiss" data-id="${h.id}">Dismiss</button></div>`;
    return `<div class="top-panel">${head}<div class="tp-right">${subtabs}<div class="tp-sub" data-scroll="tpsub">${sub}</div>${actions}</div></div>`;
  };
  Win.costText = (c) => [c.gold ? U.fmt(c.gold) + 'g' : '', ...Object.keys(c.mats || {}).map((id) => c.mats[id] + ' ' + GC.MATERIALS[id].name)].filter(Boolean).join(', ');
  Win.skillGrid = (h) => `<div class="jskills">${GC.JOB_SKILLS.map((k) => `<span class="${h.skills[k] >= 6 ? 'hi' : h.skills[k] ? '' : 'muted'}">${k} <b>${h.skills[k] || 0}</b></span>`).join('')}</div>`;
  Win.powerList = function (s, h) {
    const own = h.powers, gear = H.allPowers(h).filter((p) => !own.includes(p));
    if (!own.length && !gear.length) return '<p class="small muted">No powers yet. They roll on promotion and from expedition tomes.</p>';
    const li = (p, src) => `<li data-tip="${esc(GC.POWERS[p].name)}::${esc(GC.POWERS[p].formula)} scaling on ${GC.POWERS[p].stat.toUpperCase()}${GC.POWERS[p].syn ? '. Synergy with ' + GC.EFFECTS[GC.POWERS[p].syn].name + ' (+25%)' : ''}"><b>${esc(GC.POWERS[p].name)}</b> <span class="small">${esc(H.powerDesc(s, h, p))}</span>${src ? ' <span class="small muted">(gear)</span>' : ''}</li>`;
    return `<ul class="powers">${own.map((p) => li(p)).join('')}${gear.map((p) => li(p, 1)).join('')}</ul>`;
  };

  Win.assignTable = function (s) {
    return `<p class="muted small">Bind a hired hero to a guild system for an always-on bonus. Bonus = job skill × 4% + stat ÷ 8 (max 150%), plus any matching powers. Assigned heroes can’t go on expeditions or train.</p>
      <div class="assign-list big">${Object.keys(GC.ASSIGNMENTS).map((k) => {
        const d = GC.ASSIGNMENTS[k], un = GC.isUnlocked(s, d.unlock);
        const h = s.assignments[k] && s.heroes[s.assignments[k]];
        const b = Math.round(GC.assignBonus(s, k) * 100);
        return `<div class="arow ${un ? '' : 'locked'}"><div><b>${esc(d.name)}</b> <span class="small muted">uses ${esc(d.skill)} & ${d.stat.toUpperCase()}</span>
          <div class="small">${h ? esc(d.effect.replace('{b}', b)) + (h.inactive ? ' <b class="bad">(inactive — no bonus)</b>' : '') : 'No one assigned.'}</div></div>
          <div class="row gap">${h ? F.heroMini(s, h) : ''}${!un ? `<span class="small muted">${UI.lockReason({ unlock: d.unlock })}</span>` :
          `<button class="btn sm" data-act="ctx" data-k="assignSys" data-v='${JSON.stringify(k)}'>${h ? 'Change' : 'Choose hero'}</button>${h ? F.doBtn('Unassign', 'unassign', { sys: k }, { cls: 'sm ghost' }) : ''}`}</div></div>`;
      }).join('')}</div>`;
  };

  UI.handlers.rosterTab = (el, d) => { const c = UI.ctxOf('roster'); c.tab = d.tab; c.sel = null; c.multi = []; c.assignSys = null; c.equipUid = null; UI.renderWindow(false); };
  UI.handlers.rosterFilter = (el, d) => { const c = UI.ctxOf('roster'); c.filter = c.filter === d.g ? null : d.g; UI.renderWindow(false); };
  UI.handlers.rosterSort = (el, d) => {
    const c = UI.ctxOf('roster');
    if (!c.sort || c.sort.k !== d.k) c.sort = { k: d.k, dir: 'desc' };
    else if (c.sort.dir === 'desc') c.sort.dir = 'asc';
    else c.sort = null;
    UI.renderWindow(false);
  };
  UI.handlers.clearMulti = () => { UI.ctxOf('roster').multi = []; UI.renderWindow(false); };
  UI.handlers.payMulti = () => UI.act('paySalary', { heroIds: UI.ctxOf('roster').multi }).then((r) => { if (r.ok) UI.ctxOf('roster').multi = []; });
  UI.handlers.payAll = () => { const s = S(); UI.act('paySalary', { heroIds: s.hired.filter((id) => s.heroes[id] && (s.heroes[id].owed > 0 || s.heroes[id].inactive)) }); };
  UI.handlers.promoteMulti = () => UI.act('promote', { heroIds: UI.ctxOf('roster').multi }).then((r) => { if (r.ok) UI.ctxOf('roster').multi = []; });
  UI.handlers.cancelEquipMode = () => {
    const c = UI.ctxOf('roster');
    const back = c.returnInv;
    c.equipUid = null; c.returnInv = null;
    if (back) UI.open('inventory', back); else UI.renderWindow(false);
  };
  UI.handlers.selHero = (el, d, e) => {
    if (e.target.closest('.cb')) return;
    const s = S(), c = UI.ctxOf('roster'), h = s.heroes[d.id];
    if (!h) return;
    if (c.equipUid) {
      if (!h.hired) return;
      const loc = I.locate(s, c.equipUid);
      if (!loc) return;
      UI.showPopup('compare', { heroId: h.id, uid: c.equipUid, after: 'inventory', invCtx: c.returnInv });
      return;
    }
    if (c.assignSys) {
      if (h.busy || h.inactive) { UI.toast(`${h.name} is ${h.inactive ? 'inactive' : 'busy'}.`, 'bad'); return; }
      UI.act('assign', { sys: c.assignSys, heroId: h.id }).then((r) => { if (r.ok) { c.assignSys = null; UI.renderWindow(false); } });
      return;
    }
    if (c.tab === 'salary' || c.tab === 'upgrades') {
      if (c.tab === 'upgrades' && !H.promoCheck(s, h).ok) { UI.toast(H.promoCheck(s, h).why, 'bad'); return; }
      const i = c.multi.indexOf(h.id);
      if (i >= 0) c.multi.splice(i, 1); else c.multi.push(h.id);
      UI.renderWindow(false);
      return;
    }
    c.sel = c.sel === h.id ? null : h.id;
    if (h.inactive) c.mode = 'salary';
    UI.renderWindow(false);
  };
  UI.handlers.heroMode = (el, d) => { const c = UI.ctxOf('roster'); c.sel = d.id; c.mode = d.mode; UI.renderWindow(false); };
  UI.handlers.equipSlot = (el, d) => {
    UI.open('inventory', { tab: 'inv', filterSlot: d.slot, forHero: d.id, sel: null });
  };
  UI.handlers.askDismiss = (el, d) => UI.showPopup('dismiss', { heroId: d.id });

  Pop.dismiss = {
    title: 'Dismiss hero',
    render(s, c) {
      const h = s.heroes[c.heroId];
      if (!h) return '<p>Hero not found.</p>';
      return `<p>Dismissing <b>${esc(h.name)}</b> is <b>permanent</b>. Their equipment returns to your inventory, and their record is kept in the Dismissed log.</p>
        <label>Type <b>DISMISS</b> to confirm <input id="dismiss-in" autocomplete="off" data-input="dismissTyped" autofocus></label>
        <div class="row gap end"><button class="btn ghost" data-act="closePopup" data-key="dismiss">Cancel</button><button class="btn danger" id="dismiss-go" data-act="doDismiss" data-id="${h.id}" disabled>Dismiss forever</button></div>`;
    },
    after(s, c, host) { const i = host.querySelector('#dismiss-in'); if (i) UI.handlers.dismissTyped(i); }
  };
  UI.handlers.dismissTyped = (el) => { const b = document.getElementById('dismiss-go'); if (b) b.disabled = el.value.trim() !== 'DISMISS'; };
  UI.handlers.doDismiss = (el, d) => {
    const v = (document.getElementById('dismiss-in') || {}).value || '';
    if (v.trim() !== 'DISMISS') return;
    UI.act('dismiss', { heroId: d.id }).then((r) => { if (r.ok) { UI.closePopup('dismiss'); UI.ctxOf('roster').sel = null; UI.renderWindow(false); } });
  };

  // comparison popup: green for higher, orange/red for lower
  Pop.compare = {
    title: 'Compare equipment', cls: 'wide',
    render(s, c) {
      const h = s.heroes[c.heroId], loc = I.locate(s, c.uid);
      if (!h || !loc) return '<p>That item or hero is no longer available.</p>';
      const it = loc.it, slot = GC.ITEMS[it.baseId].slot, cur = h.equip[slot];
      const after = Object.assign({}, h, { equip: Object.assign({}, h.equip, { [slot]: it }) });
      const rows = GC.STATS.map((x) => {
        const a = H.stat(s, h, x.key), b = H.stat(s, after, x.key), dlt = b - a;
        return `<tr><td>${x.name}</td><td>${a}</td><td>${b}</td><td class="${dlt > 0 ? 'good' : dlt < 0 ? 'worse' : 'muted'}">${dlt > 0 ? '+' : ''}${dlt}</td></tr>`;
      }).join('');
      const pa = H.power(s, h), pb = H.power(s, after);
      return `<div class="cols-2"><div><h4>Equipped${cur ? '' : ' (empty)'}</h4>${cur ? F.itemDetail(s, cur) : '<p class="muted">Nothing in this slot.</p>'}</div><div><h4>New</h4>${F.itemDetail(s, it)}</div></div>
        <table class="tbl"><thead><tr><th>${esc(h.name)}</th><th>Now</th><th>After</th><th>Change</th></tr></thead><tbody>${rows}
        <tr><td><b>Power</b></td><td>${pa}</td><td>${pb}</td><td class="${pb > pa ? 'good' : pb < pa ? 'worse' : 'muted'}">${pb - pa > 0 ? '+' : ''}${pb - pa}</td></tr></tbody></table>
        <div class="row gap end"><button class="btn ghost" data-act="compareCancel">Cancel</button><button class="btn" data-act="compareConfirm">Equip</button></div>`;
    }
  };
  UI.handlers.compareCancel = () => UI.closePopup('compare');
  UI.handlers.compareConfirm = () => {
    const p = UI.popups.find((x) => x.key === 'compare');
    if (!p) return;
    const c = p.ctx;
    UI.act('equip', { heroId: c.heroId, uid: c.uid }).then((r) => {
      if (!r.ok) return;
      UI.closePopup('compare');
      if (c.after === 'inventory') {
        const rc = UI.ctxOf('roster'); rc.equipUid = null; rc.returnInv = null;
        UI.open('inventory', Object.assign({}, c.invCtx || {}, { sel: null }));
      } else {
        UI.open('roster', { tab: 'roster', sel: c.heroId, mode: 'equipment', equipUid: null, assignSys: null });
      }
    });
  };

  // ================================================================= INVENTORY / VAULT
  Win.inventory = {
    title: (s, c) => c && c.forHero && s.heroes[c.forHero] ? 'Inventory — equip ' + s.heroes[c.forHero].name : 'Inventory', icon: 'inventory', wide: true,
    render(s, ctx) {
      ctx.tab = ctx.tab || 'inv';
      const vaultOk = GC.isUnlocked(s, 'vault');
      if (ctx.tab === 'vault' && !vaultOk) ctx.tab = 'inv';
      const tabs = F.tabs('inventory', 'tab', ctx.tab, [{ id: 'inv', label: 'Inventory', reset: 'sel' }, { id: 'vault', label: 'Vault', reset: 'sel', disabled: !vaultOk, tip: 'Unlocks at Iron Guild' }]);
      const forHero = ctx.forHero && s.heroes[ctx.forHero];
      let banner = forHero ? `<div class="mode-banner">Showing <b>${esc(GC.EQUIP_SLOTS.find((x) => x.key === ctx.filterSlot).name)}</b> items for ${esc(forHero.name)}. <button class="btn ghost sm" data-act="backToHero">Back to hero</button></div>` : '';
      let grid = '', head = '';
      if (ctx.tab === 'inv') {
        const cap = GC.calc.invSlots(s), used = I.used(s.inventory);
        head = `<div class="row between small"><span>${used} / ${cap} slots · stack limit ${U.fmtInt(GC.calc.stackLimit(s))}</span>${vaultOk ? `<span class="row gap">
          <button class="btn ghost sm" data-act="do" data-type="depositAll" data-p="{}" data-tip="Deposit All::Move every resource stack to the vault">Deposit All</button>
          <button class="btn ghost sm" data-act="do" data-type="depositInventory" data-p="{}" data-tip="Deposit Inventory::Move everything (resources and gear) to the vault. Equipped items are never moved.">Deposit Inventory</button></span>` : ''}</div>`;
        const tiles = [];
        let items = s.inventory.items;
        if (ctx.filterSlot) items = items.filter((it) => GC.ITEMS[it.baseId].slot === ctx.filterSlot);
        for (const it of items) tiles.push(F.itemTile(s, it, { sel: ctx.sel === it.uid, act: `data-act="ctx" data-k="sel" data-v='${JSON.stringify(it.uid)}'` }));
        if (!ctx.filterSlot) for (const id of Object.keys(s.inventory.stacks).sort()) if (s.inventory.stacks[id] > 0) tiles.push(F.matTile(s, id, s.inventory.stacks[id], { sel: ctx.sel === 'm:' + id, act: `data-act="ctx" data-k="sel" data-v='${JSON.stringify('m:' + id)}'` }));
        const empties = ctx.filterSlot ? 0 : Math.max(0, cap - used);
        for (let i = 0; i < empties; i++) tiles.push('<span class="slot emptyslot"></span>');
        grid = tiles.length ? `<div class="igrid">${tiles.join('')}</div>` : `<p class="muted">No ${ctx.filterSlot ? esc(ctx.filterSlot) + ' items' : 'items'} in your inventory.${ctx.filterSlot ? ' Buy some in the Store or find them on expeditions.' : ''}</p>`;
      } else {
        const cap = GC.calc.vaultSlots(s), used = I.vaultUsed(s);
        head = `<div class="small">${used} / ${cap} vault slots · everything stacks here, with no stack limit</div>`;
        const tiles = [];
        const groups = {};
        for (const it of s.vault.items) (groups[I.groupKey(it)] = groups[I.groupKey(it)] || []).push(it);
        for (const k in groups) tiles.push(F.itemTile(s, groups[k][0], { count: groups[k].length, sel: ctx.sel === 'g:' + k, act: `data-act="ctx" data-k="sel" data-v='${esc(JSON.stringify('g:' + k))}'` }));
        for (const id of Object.keys(s.vault.stacks).sort()) if (s.vault.stacks[id] > 0) tiles.push(F.matTile(s, id, s.vault.stacks[id], { sel: ctx.sel === 'm:' + id, act: `data-act="ctx" data-k="sel" data-v='${JSON.stringify('m:' + id)}'` }));
        for (let i = 0; i < Math.max(0, cap - used); i++) tiles.push('<span class="slot emptyslot"></span>');
        grid = `<div class="igrid">${tiles.join('')}</div>`;
      }
      return `${tabs}${banner}<div class="split"><div class="split-main" data-scroll="inv">${head}${grid}</div><aside class="split-side">${Win.invPanel(s, ctx) || '<p class="muted">Click an item to inspect it.</p>'}</aside></div>`;
    }
  };
  Win.invPanel = function (s, ctx) {
    if (!ctx.sel) return '';
    const vault = ctx.tab === 'vault';
    if (ctx.sel.startsWith('m:')) {
      const id = ctx.sel.slice(2), box = vault ? s.vault : s.inventory, q = box.stacks[id] || 0;
      if (!q) return '';
      return `<div class="ihead">${ART().matIcon(id)}<div><h3>${esc(GC.MATERIALS[id].name)}</h3><div class="muted small">${U.fmtInt(q)}${vault ? '' : ' / ' + U.fmtInt(GC.calc.stackLimit(s))}</div></div></div>
        <p class="small">${esc(GC.MATERIALS[id].desc)}</p><p class="small muted">Worth ${U.fmt(I.matSellPrice(s, id), 1)}g each. Sell in the Store.</p>
        ${vault ? F.doBtn('Withdraw', 'withdraw', { matId: id }) : GC.isUnlocked(s, 'vault') ? F.doBtn('Deposit to vault', 'deposit', { matId: id }, { cls: 'ghost' }) : ''}`;
    }
    if (ctx.sel.startsWith('g:')) {
      const items = s.vault.items.filter((x) => I.groupKey(x) === ctx.sel.slice(2));
      if (!items.length) return '';
      return F.itemDetail(s, items[0]) + `<p class="small">${items.length} in vault</p>` + F.doBtn('Withdraw one', 'withdraw', { groupKey: ctx.sel.slice(2) });
    }
    const it = s.inventory.items.find((x) => x.uid === ctx.sel);
    if (!it) return '';
    const forHero = ctx.forHero && s.heroes[ctx.forHero];
    const dup = I.findDuplicate(s, it);
    return F.itemDetail(s, it) + `<div class="col gap">
      ${forHero ? `<button class="btn big" data-act="equipToHero" data-uid="${it.uid}" data-id="${forHero.id}">Equip to ${esc(forHero.name)}</button>` : `<button class="btn" data-act="equipFromInv" data-uid="${it.uid}" ${s.hired.length ? '' : 'disabled data-tip="Hire a hero first"'}>Equip…</button>`}
      ${(it.up || 0) < 5 ? `<div class="small">Upgrade to +${(it.up || 0) + 1}: ${F.cost(s, I.upgradeCost(s, it))}</div>${F.doBtn('Upgrade', 'upgradeItem', { uid: it.uid }, { cls: 'ghost', cost: I.upgradeCost(s, it) })}` : '<p class="small muted">Fully upgraded (+5).</p>'}
      ${it.rarity < 4 ? (dup ? `<div class="small">Breakthrough (uses the duplicate): ${F.cost(s, I.breakthroughCost(s, it))}</div>${F.doBtn('Breakthrough → ' + GC.RARITIES[it.rarity + 1].id, 'breakthrough', { uid: it.uid }, { cls: 'ghost', cost: I.breakthroughCost(s, it) })}` : '<p class="small muted">Breakthrough needs a duplicate (same item and rarity) in your inventory.</p>') : ''}
      ${GC.isUnlocked(s, 'vault') ? F.doBtn('Deposit to vault', 'deposit', { uid: it.uid }, { cls: 'ghost' }) : ''}</div>`;
  };
  UI.handlers.backToHero = () => { const c = UI.ctxOf('inventory'); const id = c.forHero; c.forHero = null; c.filterSlot = null; UI.open('roster', { tab: 'roster', sel: id, mode: 'equipment' }); };
  UI.handlers.equipToHero = (el, d) => {
    const s = S(), h = s.heroes[d.id];
    const loc = I.locate(s, d.uid);
    if (!h || !loc) return;
    const slot = GC.ITEMS[loc.it.baseId].slot;
    const c = UI.ctxOf('inventory');
    if (h.equip[slot]) { UI.showPopup('compare', { heroId: h.id, uid: d.uid, after: 'roster' }); }
    else UI.act('equip', { heroId: h.id, uid: d.uid }).then((r) => { if (r.ok) { c.forHero = null; c.filterSlot = null; UI.open('roster', { tab: 'roster', sel: h.id, mode: 'equipment' }); } });
    c.forHero = c.forHero; // keep context in case they cancel
  };
  UI.handlers.equipFromInv = (el, d) => {
    const c = UI.ctxOf('inventory');
    const back = { tab: c.tab, sel: c.sel, filterSlot: null, forHero: null };
    UI.open('roster', { tab: 'roster', equipUid: d.uid, returnInv: back, sel: null, assignSys: null, multi: [] });
  };
  // compare popup closes into inventory/roster; reset inventory filter when going back to roster
  const origOpen = UI.open;
  UI.open = function (key, ctx) {
    if (key === 'roster' && ctx && !ctx.equipUid) { const ic = UI.ctxOf('inventory'); if (ctx.mode === 'equipment') { ic.forHero = null; ic.filterSlot = null; } }
    if (key === 'inventory' && ctx && ctx.forHero === undefined) { ctx.forHero = null; ctx.filterSlot = ctx.filterSlot || null; }
    return origOpen(key, ctx);
  };

  // ================================================================= EXPEDITIONS
  Win.expeditions = {
    title: 'Expeditions', icon: 'expeditions', wide: true,
    render(s, ctx) {
      ctx.party = (ctx.party || []).filter((id) => s.heroes[id] && !H.unavailableReason(s, s.heroes[id]));
      ctx.dungeonId = ctx.dungeonId || GC.DUNGEONS[0].id;
      const dgList = GC.DUNGEONS.map((d) => {
        const locked = d.tier > s.tier;
        return `<button class="dg ${ctx.dungeonId === d.id ? 'on' : ''} ${locked ? 'locked' : ''}" ${locked ? 'disabled' : `data-act="ctx" data-k="dungeonId" data-v='${JSON.stringify(d.id)}'`}>
          <b>${esc(d.name)}</b>${d.boss ? '<span class="boss">Boss</span>' : ''}<span class="small muted">${locked ? GC.GUILD_TIERS[d.tier].short + ' guild' : 'Power ' + d.rec + ' · weak to ' + d.weak + ' · ' + U.fmtTime(d.dur)}</span></button>`;
      }).join('');
      const dg = GC.DUNGEONS.find((d) => d.id === ctx.dungeonId);
      const pv = ctx.party.length ? GC.Sim.expeditionPreview(s, dg.id, ctx.party) : null;
      const slots = [0, 1, 2, 3].map((i) => { const h = s.heroes[ctx.party[i]]; return h ? `<button class="pslot full" data-act="partyToggle" data-id="${h.id}" data-tip="Remove ${esc(h.name)}">${ART().portrait(h)}<span class="small">${esc(h.name)}</span></button>` : '<span class="pslot">Empty</span>'; }).join('');
      const avail = s.hired.map((id) => s.heroes[id]).filter(Boolean).sort((a, b) => H.power(s, b) - H.power(s, a));
      const pool = avail.length ? avail.map((h) => {
        const why = H.unavailableReason(s, h), inP = ctx.party.includes(h.id);
        const match = GC.ARCHETYPES[h.arch].weak === dg.weak;
        return `<button class="pick ${inP ? 'on' : ''} ${why ? 'off' : ''}" ${why ? `disabled data-tip="${esc(why)}"` : `data-act="partyToggle" data-id="${h.id}"`}>
          ${ART().portrait(h)}<span><b>${esc(h.name)}</b><br><span class="small">${esc(h.grade)} ${h.level} · ${H.power(s, h)} pwr${match ? ' · <span class="good">weakness ✓</span>' : ''}</span>${why ? `<br><span class="small bad">${esc(why)}</span>` : ''}</span></button>`;
      }).join('') : '<p class="muted">Hire heroes from the Roster first.</p>';
      const modNames = { partyPower: 'Party power', success: 'Success', gold: 'Gold', drop: 'Item drops', rare: 'Rare find', xp: 'XP', speed: 'Time reduction', double: 'Double rewards', heal: 'Injury time cut', revive: 'Shrug off injury', refund: 'Supply refund', crit: 'Critical chance', mats: 'Materials', injury: 'Injury chance cut', underpowered: 'Underdog success', cleanse: 'Cleanse curses', hymn: 'Battle Hymn' };
      const mods = pv ? Object.keys(pv.mods).filter((k) => pv.mods[k] && modNames[k]).map((k) => `<span class="mod">${modNames[k]} +${Math.round(pv.mods[k])}%</span>`).join('') : '';
      const active = s.expeditions.map((e) => { const d = GC.DUNGEONS.find((x) => x.id === e.dungeonId); return `<div class="exp-row"><b>${esc(d.name)}</b><span class="small">${e.party.map((id) => esc((s.heroes[id] || {}).name || '?')).join(', ')}</span>${F.bar('exp', e.id, 'quest')}<span class="small muted" data-live="expLeft" data-arg="${e.id}"></span></div>`; }).join('');
      const reports = s.reports.map((r) => `<button class="rep ${r.success ? 'win' : 'loss'}" data-act="showReport" data-id="${r.id}"><b>${esc(r.dungeon)}</b><span class="small">${r.success ? 'Success · +' + U.fmt(r.gold) + 'g' : 'Failure'} · Day ${r.day}</span></button>`).join('');
      return `<div class="exp">
        <div class="exp-list" data-scroll="dglist"><h3>Dungeons</h3>${dgList}</div>
        <div class="exp-main">
          <div class="card"><h3>${esc(dg.name)}${dg.boss ? ` <span class="boss">${esc(dg.boss)}</span>` : ''}</h3><p class="small muted">${esc(dg.flavor)}</p>
            <p class="small">Recommended power <b>${dg.rec}</b> · weak to <b>${dg.weak}</b> (matching heroes count ×1.25) · ${U.fmt(dg.gold[0])}–${U.fmt(dg.gold[1])}g · ${dg.xp} XP${dg.curse ? ' · <span class="bad">may curse on failure</span>' : ''}</p>
            <div class="small">Possible materials: ${dg.mats.map(([id]) => ART().matIcon(id) + esc(GC.MATERIALS[id].name)).join(', ')}</div></div>
          <div class="card"><h4>Party (${ctx.party.length}/4)</h4><div class="pslots">${slots}</div>
            ${pv ? `<div class="preview"><div><span class="muted small">Party power</span><b class="${pv.power >= dg.rec ? 'good' : 'worse'}">${pv.power} <small>/ ${dg.rec}</small></b></div>
              <div><span class="muted small">Success</span><b>${Math.round(pv.chance * 100)}%</b></div><div><span class="muted small">Time</span><b>${U.fmtTime(pv.time)}</b></div><div><span class="muted small">Supplies</span><b>${U.fmt(pv.supplies)}g</b></div></div>
              <div class="mods">${mods}</div>` : '<p class="small muted">Pick up to 4 heroes below.</p>'}
            <div class="row between"><span class="small muted">Expeditions: ${s.expeditions.length} / ${GC.calc.expSlots(s)}</span>
            <button class="btn big" data-act="sendParty" ${pv && s.expeditions.length < GC.calc.expSlots(s) ? '' : 'disabled'} ${pv ? F.affordAttr({ gold: pv.supplies }) : ''}>Send party</button></div></div>
          <div class="card"><h4>Available heroes</h4><div class="picks" data-scroll="picks">${pool}</div></div>
        </div>
        <div class="exp-side"><h3>Underway</h3>${active || '<p class="small muted">No parties out.</p>'}<h3>Reports</h3><div class="reps" data-scroll="reps">${reports || '<p class="small muted">No reports yet.</p>'}</div></div>
      </div>`;
    }
  };
  UI.handlers.partyToggle = (el, d) => {
    const c = UI.ctxOf('expeditions');
    c.party = c.party || [];
    const i = c.party.indexOf(d.id);
    if (i >= 0) c.party.splice(i, 1); else if (c.party.length < 4) c.party.push(d.id); else UI.toast('A party holds 4 heroes.', 'bad');
    UI.renderWindow(false);
  };
  UI.handlers.sendParty = () => {
    const c = UI.ctxOf('expeditions');
    UI.act('startExpedition', { dungeonId: c.dungeonId, heroIds: c.party }).then((r) => { if (r.ok) { c.party = []; UI.renderWindow(false); } });
  };
  UI.handlers.showReport = (el, d) => UI.showPopup('report', { id: d.id });
  Pop.report = {
    title: 'Expedition report', cls: 'wide',
    render(s, c) {
      const r = s.reports.find((x) => x.id === c.id);
      if (!r) return '<p>Report not found.</p>';
      const mats = Object.keys(r.mats).filter((id) => r.mats[id] > 0).map((id) => `${ART().matIcon(id)}${r.mats[id]} ${esc(GC.MATERIALS[id].name)}`).join(', ');
      const items = r.items.map((x) => { const [, baseId, rar] = x.split('|'); return `<span style="color:${GC.RARITIES[rar].color}">${esc(GC.ITEMS[baseId].name)}</span>`; }).join(', ');
      return `<h3 class="${r.success ? 'good' : 'bad'}">${esc(r.dungeon)} — ${r.success ? 'Success' : 'Failure'}</h3>
        <p class="small muted">Day ${r.day} · ${Math.round(r.chance * 100)}% chance · party: ${r.party.map(esc).join(', ')}</p>
        <ol class="story">${r.log.map((l) => `<li>${esc(l)}</li>`).join('')}</ol>
        <p>${r.gold ? `<b>+${U.fmt(r.gold)} gold</b> · ` : ''}+${r.xp} XP each</p>${mats ? `<p class="small">Materials: ${mats}</p>` : ''}${items ? `<p class="small">Items: ${items}</p>` : ''}
        ${r.lost.length ? `<p class="small bad">Lost (no room): ${r.lost.map(esc).join(', ')}</p>` : ''}`;
    }
  };

  // ================================================================= HERO TRAINING
  Win.heroTraining = {
    title: 'Hero Training', icon: 'heroTraining',
    render(s, ctx) {
      GC.Sim.hall(s, 0);
      const lvl = GC.calc.hallLevel(s);
      const slots = s.hall.slots.map((sl, i) => {
        const h = sl.heroId && s.heroes[sl.heroId];
        if (h) return `<div class="card hslot">${F.heroMini(s, h)}<div class="small">Lv ${h.level} · XP ${Math.floor(h.xp)} / ${H.xpToNext(h)}</div>${F.staticBar(h.xp / H.xpToNext(h), 'xp')}
          ${F.bar('hall', i)}<div class="row between"><span class="small muted" data-live="hallLeft" data-arg="${i}"></span>
          <span class="row gap"><label class="check small"><input type="checkbox" id="rep-${i}" ${sl.repeat ? 'checked' : ''} data-act="do" data-type="hallRepeat" data-p='{"slot":${i}}'> Repeat</label>${F.doBtn('Stop', 'hallStop', { slot: i }, { cls: 'sm ghost' })}</span></div></div>`;
        return `<div class="card hslot empty"><p class="muted">Empty dummy</p><button class="btn sm" data-act="ctx" data-k="pick" data-v="${i}">Choose hero</button></div>`;
      }).join('');
      let picker = '';
      if (ctx.pick !== undefined && ctx.pick !== null && s.hall.slots[ctx.pick] && !s.hall.slots[ctx.pick].heroId) {
        const cands = s.hired.map((id) => s.heroes[id]).filter((h) => h);
        picker = `<div class="card"><div class="row between"><h4>Choose a hero for dummy ${ctx.pick + 1}</h4><button class="btn ghost sm" data-act="ctx" data-k="pick" data-v="null">Cancel</button></div>
          <div class="picks">${cands.map((h) => { const why = H.unavailableReason(s, h) || (H.atCap(h) ? 'At level cap — promote first' : null); return `<button class="pick ${why ? 'off' : ''}" ${why ? `disabled data-tip="${esc(why)}"` : `data-act="hallPick" data-id="${h.id}" data-slot="${ctx.pick}"`}>${ART().portrait(h)}<span><b>${esc(h.name)}</b><br><span class="small">${esc(h.grade)} ${h.level}</span>${why ? `<br><span class="small bad">${esc(why)}</span>` : ''}</span></button>`; }).join('') || '<p class="muted">No hired heroes.</p>'}</div></div>`;
      }
      const promoNeeds = GC.GRADES.filter((g) => g.promo).map((g) => `<li class="${lvl >= g.promo.hall ? 'met' : ''}">${g.id}: Hall level ${g.promo.hall}</li>`).join('');
      return `<div class="cols-2"><div class="stack-col">
        <div class="card"><h3>Training Hall — level ${lvl}</h3><p>Each ${GC.CONFIG.hallSessionSec}s session grants <b>${Math.round(GC.calc.hallXp(s))} XP</b>.</p>
          ${GC.assignedHero(s, 'heroTraining') ? `<p class="small">Drill master: ${esc(GC.assignedHero(s, 'heroTraining').name)}</p>` : '<p class="small muted">Assign a Drill Master (Roster → Job Assignments) for bonus XP.</p>'}
          <h4>Promotion requirements</h4><ul class="reqs">${promoNeeds}</ul></div>
        <div class="card"><h4>Upgrades</h4>${['hallLevel', 'hallSlots'].map((id) => Win.upgradeRow(s, id)).join('')}</div>
        <div class="card"><h4>Infirmary</h4><p class="small">Injury recovery time ×${GC.calc.infirmaryMult(s).toFixed(2)}${GC.assignedHero(s, 'infirmary') ? ' — ' + esc(GC.assignedHero(s, 'infirmary').name) + ' is tending the wounded.' : '. Assign a hero with Physician skill to speed recovery.'}</p>
          ${s.hired.map((id) => s.heroes[id]).filter((h) => h && h.injured > 0).map((h) => `<div class="row between small">${esc(h.name)} <span class="bad" data-live="injury" data-arg="${h.id}"></span>${F.doBtn('Tonic', 'useTonic', { heroId: h.id }, { cls: 'sm ghost' })}</div>`).join('') || '<p class="small muted">No one is injured.</p>'}</div>
        </div><div class="stack-col"><div class="hslots">${slots}</div>${picker}</div></div>`;
    }
  };
  UI.handlers.hallPick = (el, d) => UI.act('hallStart', { slot: Number(d.slot), heroId: d.id }).then((r) => { if (r.ok) { UI.ctxOf('heroTraining').pick = null; UI.renderWindow(false); } });

  // ================================================================= TAVERN
  Win.tavern = {
    title: 'The Tavern', icon: 'tavern',
    render(s) {
      const chef = GC.assignedHero(s, 'tavern');
      return `<div class="cols-2"><div class="stack-col">
        <div class="card tavern-card"><h3>The ${esc(s.meta.guildName.replace(/^The /, ''))} Arms</h3>
          <div class="statgrid"><div><span class="muted small">Patrons</span><b>${GC.calc.tavernPatrons(s)}</b></div><div><span class="muted small">Income</span><b>${U.fmt(GC.calc.tavernIncome(s), 1)}/s</b></div>
          <div><span class="muted small">Renown</span><b>+${Math.floor(GC.tavernRenown(s))}</b></div><div><span class="muted small">Hospitality</span><b>${GC.sLvl(s, 'Hospitality')}</b></div></div>
          <p class="small">${chef ? esc(chef.name) + ' runs the kitchen (Chef ' + chef.skills.Chef + '): +' + Math.round((GC.assignBonus(s, 'tavern') + GC.assignPowerPct(s, 'tavern', 'tavern')) * 100) + '% income.' : 'No one in the kitchen. Assign a hero with the Chef skill for bonus income.'}</p></div>
        <div class="card"><h4>Upgrades</h4>${['tavernTables', 'tavernAle'].map((id) => Win.upgradeRow(s, id)).join('')}</div></div>
        <div class="stack-col"><div class="card"><h4>Feasts & events</h4><p class="small muted">Temporary guild-wide boosts. Price scales with tavern income.</p>
          ${GC.FEASTS.map((f) => { const cost = GC.Actions.feastCost(s, f); const on = GC.buffActive(s, f.id); return `<div class="urow"><div><b>${esc(f.name)}</b> ${on ? `<span class="good small">active · <span data-live="buffLeft" data-arg="${f.id}"></span></span>` : ''}<div class="small muted">${esc(f.desc)} for ${U.fmtTime(f.dur)}</div></div>
            <div class="ucost">${F.cost(s, { gold: cost })}</div><div>${F.doBtn(on ? 'Extend' : 'Host', 'buyFeast', { id: f.id }, { cls: 'sm', cost: { gold: cost } })}</div></div>`; }).join('')}</div></div></div>`;
    }
  };

  // ================================================================= TRANSMUTATION
  Win.transmutation = {
    title: 'Transmutation Room', icon: 'transmutation',
    render(s, ctx) {
      GC.Sim.transmute(s, 0);
      ctx.qty = ctx.qty || 1;
      const slots = s.transmute.slots.map((sl, i) => {
        if (!sl.recipeId) return `<div class="card tslot empty"><b>Crucible ${i + 1}</b><span class="muted small">Idle</span></div>`;
        const r = GC.RECIPES.find((x) => x.id === sl.recipeId);
        return `<div class="card tslot"><b>${esc(r.name)}</b><span class="small muted">${sl.queue} batch${sl.queue > 1 ? 'es' : ''} left</span>${F.bar('trans', i)}<div class="row between"><span class="small muted" data-live="transLeft" data-arg="${i}"></span>${F.doBtn('Cancel', 'transCancel', { slot: i }, { cls: 'sm ghost' })}</div></div>`;
      }).join('');
      const free = s.transmute.slots.findIndex((x) => !x.recipeId);
      const recipes = GC.RECIPES.map((r) => {
        const can = I.hasMats(s, r.in);
        const io = (o) => Object.keys(o).map((id) => `<span class="cost ${o === r.in && I.countAll(s, id) < o[id] ? 'short' : ''}">${ART().matIcon(id)}${o[id]} ${esc(GC.MATERIALS[id].name)}</span>`).join(' ');
        return `<div class="recipe"><div class="grow"><b>${esc(r.name)}</b><div class="small">${io(r.in)} → ${io(r.out)}</div><div class="small muted">${U.fmtTime(r.time / GC.calc.transSpeed(s))} per batch</div></div>
          ${F.doBtn('Start', 'transStart', { slot: free, recipeId: r.id, qty: ctx.qty }, { cls: 'sm', disabled: !can || free < 0 })}</div>`;
      }).join('');
      return `<div class="cols-2"><div class="stack-col"><div class="hslots">${slots}</div>
        <div class="card"><p class="small">Speed ×${GC.calc.transSpeed(s).toFixed(2)}${GC.assignedHero(s, 'transmutation') ? ' · ' + esc(GC.assignedHero(s, 'transmutation').name) + ' may produce bonus output' : ''}. Output goes to your inventory — make room first!</p></div>
        <div class="card"><h4>Upgrades</h4>${['transSlots', 'transSpeed'].map((id) => Win.upgradeRow(s, id)).join('')}</div></div>
        <div class="stack-col"><div class="card"><div class="row between"><h4>Recipes</h4><span class="row gap small">Batches ${[1, 5, 10, 25].map((n) => `<button class="btn sm ${ctx.qty === n ? '' : 'ghost'}" data-act="ctx" data-k="qty" data-v="${n}">${n}</button>`).join('')}</span></div>
          <p class="small muted">Ingredients for the first batch are taken now; later batches draw ingredients as they start.</p>${recipes}</div></div></div>`;
    }
  };
})(window.GC);
