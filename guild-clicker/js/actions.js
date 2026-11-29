// Guild Clicker — action dispatcher. Every state mutation is an action so co-op guests
// can send them to the host, which runs them against the real state.
(function (GC) {
  'use strict';
  const U = GC.U, H = () => GC.Heroes, I = () => GC.Inv, Sim = () => GC.Sim, C = () => GC.CONFIG;
  const ok = (msg, extra) => Object.assign({ ok: true, msg }, extra || {});
  const no = (msg) => ({ ok: false, msg });

  const A = {};

  A.click = function (s, p, actor) {
    const n = U.clamp(p.n | 0, 1, 60);
    const v = GC.calc.clickValue(s) * n;
    GC.addGold(s, v);
    s.stats.clicks += n;
    s.stats.goldFromClicks += v;
    if (actor) s.coop.contrib[actor] = (s.coop.contrib[actor] || 0) + v;
    return { ok: true, silent: true, gold: v };
  };

  A.collectDonation = function (s) {
    const amt = Sim().collectDonation(s);
    return amt ? ok(`Collected ${U.fmt(amt)} gold`) : no('The chest is empty.');
  };

  // ---------------- training classes
  A.startTraining = function (s, p) {
    const cls = GC.TRAINING_CLASSES.find((c) => c.id === p.classId);
    if (!cls) return no('Unknown class.');
    if (cls.tier > s.tier) return no(`Requires ${GC.GUILD_TIERS[cls.tier].short} guild.`);
    if (GC.sLvl(s, 'Instruction') < cls.skillReq) return no(`Requires Instruction ${cls.skillReq}.`);
    if (s.training.classId !== cls.id) s.training.progress = 0;
    s.training.classId = cls.id;
    s.training.running = true;
    s.training.chat.push(`— ${cls.name} begins —`);
    return ok();
  };
  A.stopTraining = function (s) { s.training.running = false; s.training.progress = 0; return ok(); };
  A.speedUp = function (s, p) {
    if (!s.training.running) return no('Start a class first.');
    const n = U.clamp(p.n | 0, 1, 30);
    s.training.progress += GC.calc.speedUpSec(s) * n;
    return { ok: true, silent: true };
  };

  // ---------------- store
  A.buyUpgrade = function (s, p) {
    const def = GC.UPGRADES.find((u) => u.id === p.id);
    if (!def) return no('Unknown upgrade.');
    const lvl = GC.up(s, def.id);
    if (lvl >= def.max) return no('Already maxed.');
    const r = def.req || {};
    if (r.tier && s.tier < r.tier) return no(`Requires ${GC.GUILD_TIERS[r.tier].short} guild.`);
    if (r.up && !GC.up(s, r.up)) return no('Requires ' + GC.UPGRADES.find((u) => u.id === r.up).name + '.');
    const cost = GC.calc.upgradeCost(s, def, lvl);
    if (!I().pay(s, cost)) return no('Not enough gold or materials.');
    s.upgrades[def.id] = lvl + 1;
    GC.addSkillXp(s, 'Commerce', cost.gold * 0.02);
    if (def.id === 'jobSlots') Sim().ensureSlots(s);
    return ok(`${def.name} → level ${lvl + 1}`);
  };
  A.buyItem = function (s, p) {
    const b = GC.ITEMS[p.baseId];
    if (!b || !b.shop) return no('Not sold here.');
    if (b.tier > Math.max(1, s.tier)) return no('Requires a higher guild tier.');
    const price = Math.round(b.value * 4 * GC.calc.storeDiscount(s));
    if (I().free(s) <= 0) return no('Inventory full.');
    if (!GC.spendGold(s, price)) return no('Not enough gold.');
    I().addItem(s, I().newItem(p.baseId));
    GC.addSkillXp(s, 'Commerce', price * 0.02);
    return ok(`Bought ${b.name}`);
  };
  A.sell = function (s, p) {
    const box = p.from === 'vault' ? s.vault : s.inventory;
    if (p.uid) {
      const i = box.items.findIndex((x) => x.uid === p.uid);
      if (i < 0) return no('Item not found.');
      const price = I().sellPrice(s, box.items[i]);
      const name = GC.ITEMS[box.items[i].baseId].name;
      box.items.splice(i, 1);
      GC.addGold(s, price);
      GC.addSkillXp(s, 'Commerce', price * 0.05);
      return ok(`Sold ${name} for ${U.fmt(price)}g`);
    }
    if (p.groupKey) { // vault stacks of equipment
      const items = box.items.filter((x) => I().groupKey(x) === p.groupKey);
      const n = Math.min(items.length, Math.max(1, p.qty | 0));
      let total = 0;
      for (let k = 0; k < n; k++) { const it = items[k]; total += I().sellPrice(s, it); box.items.splice(box.items.indexOf(it), 1); }
      GC.addGold(s, total);
      GC.addSkillXp(s, 'Commerce', total * 0.05);
      return ok(`Sold ${n} for ${U.fmt(total)}g`);
    }
    const have = box.stacks[p.matId] || 0;
    const qty = Math.min(have, Math.max(1, Math.floor(p.qty)));
    if (qty <= 0) return no('Nothing to sell.');
    const price = Math.round(I().matSellPrice(s, p.matId) * qty);
    box.stacks[p.matId] = have - qty;
    if (box.stacks[p.matId] <= 0) delete box.stacks[p.matId];
    GC.addGold(s, price);
    GC.addSkillXp(s, 'Commerce', price * 0.05);
    return ok(`Sold ${qty} ${GC.MATERIALS[p.matId].name} for ${U.fmt(price)}g`);
  };

  // ---------------- cosmetics
  A.buyCosmetic = function (s, p) {
    const c = GC.SIGN_COSMETICS.find((x) => x.id === p.id);
    if (!c) return no('Unknown cosmetic.');
    if (s.cosmetics.owned.includes(c.id)) return no('Already owned.');
    if (c.tier && s.tier < c.tier) return no(`Requires ${GC.GUILD_TIERS[c.tier].short} guild.`);
    if (!GC.spendGold(s, c.cost)) return no('Not enough gold.');
    s.cosmetics.owned.push(c.id);
    s.cosmetics.equipped[c.kind] = c.id;
    return ok(`${c.name} ${c.kind} unlocked`);
  };
  A.equipCosmetic = function (s, p) {
    const c = GC.SIGN_COSMETICS.find((x) => x.id === p.id);
    if (!c || !s.cosmetics.owned.includes(c.id)) return no('Not owned.');
    s.cosmetics.equipped[c.kind] = c.id;
    return ok();
  };

  // ---------------- guild tier
  A.tierUp = function (s) {
    const next = GC.calc.tierReq(s);
    if (!next) return no('Already at the highest tier.');
    if (GC.renown(s) < next.renown) return no(`Need ${next.renown} renown.`);
    if (!GC.spendGold(s, next.gold)) return no(`Need ${U.fmt(next.gold)} gold.`);
    s.tier++;
    GC.addRenown(s, 10 * s.tier);
    Sim().ensureSlots(s);
    GC.feed(s, `The guild is now a ${next.name}!`, 'tier', true);
    if (s.tier === 1) s.hintQueue = 'bronze';
    if (s.tier === 2) s.hintQueue = 'vault';
    return ok(`Welcome to ${next.name}!`, { tierUp: true });
  };

  // ---------------- job board
  A.openJobSlot = function (s, p) {
    if (!GC.isUnlocked(s, 'jobBoard')) return no('Locked.');
    return Sim().openSlot(s, p.i) ? ok() : no('Slot is busy.');
  };
  A.acceptJob = function (s, p, actor) {
    const r = Sim().acceptOffer(s, p.i, p.offerId, actor);
    return r.ok ? ok(`+${U.fmt(r.gold)} gold`) : r;
  };
  A.rerollJobs = function (s, p) {
    const sl = s.jobs.slots[p.i];
    if (!sl || sl.state !== 'choosing') return no('Nothing to reroll.');
    const cost = Math.round(25 * Math.pow(C().jobBoard.tierGoldMult, Math.max(0, s.tier - 1)));
    if (!GC.spendGold(s, cost)) return no(`Rerolling costs ${U.fmt(cost)}g.`);
    sl.state = 'empty';
    Sim().openSlot(s, p.i);
    return ok();
  };

  // ---------------- heroes
  A.hire = function (s, p, actor) {
    const h = s.heroes[p.heroId];
    if (!h || h.hired) return no('Unknown recruit.');
    if (h.jobsDone < 3) return no('They need 3 completed jobs first.');
    if (h.busy) return no('They are still on a job.');
    if (s.hired.length >= GC.calc.rosterCap(s)) return no('Barracks full — buy Barracks Bunks in the Store.');
    const cost = GC.calc.hireCost(s);
    if (!GC.spendGold(s, cost)) return no(`Hiring costs ${U.fmt(cost)}g.`);
    h.hired = true;
    if (h.grade === 'Normal') {
      h.grade = 'Bronze'; h.level = 1; h.xp = 0;
      if (U.chance(C().heroGen.powerFillChance)) H().rollPower(h);
    }
    h.hiredDay = s.day;
    s.prospects = s.prospects.filter((id) => id !== h.id);
    s.hired.push(h.id);
    s.stats.heroesHired++;
    GC.addRenown(s, 3);
    GC.addSkillXp(s, 'Leadership', 60);
    GC.feed(s, `${actor ? actor + ': ' : ''}${h.name} joined the guild!`, 'recruit', true);
    if (s.hired.length === 1) s.hintQueue = 'firstHire';
    return ok(`${h.name} hired!`);
  };
  A.dismiss = function (s, p) {
    const h = s.heroes[p.heroId];
    if (!h || !h.hired) return no('Only hired heroes can be dismissed.');
    if (h.busy) return no('Wait until they return.');
    const gear = Object.values(h.equip).filter(Boolean);
    if (gear.length > I().free(s) + (GC.isUnlocked(s, 'vault') ? I().vaultFree(s) : 0)) return no('No room to store their equipment.');
    for (const k in h.equip) { const it = h.equip[k]; if (!it) continue; if (!I().addItem(s, it)) s.vault.items.push(it); h.equip[k] = null; }
    for (const k in s.assignments) if (s.assignments[k] === h.id) delete s.assignments[k];
    for (const sl of s.hall.slots) if (sl.heroId === h.id) sl.heroId = null;
    s.dismissed.unshift({ id: h.id, name: h.name, grade: h.grade, level: h.level, arch: h.arch, stats: H().stats(s, h), skills: h.skills, powers: h.powers.slice(), day: s.day });
    s.hired = s.hired.filter((id) => id !== h.id);
    delete s.heroes[h.id];
    GC.feed(s, `${h.name} was dismissed from the guild.`, 'warn');
    return ok(`${h.name} dismissed.`);
  };
  A.assign = function (s, p) {
    const def = GC.ASSIGNMENTS[p.sys];
    const h = s.heroes[p.heroId];
    if (!def || !h || !h.hired) return no('Invalid assignment.');
    if (!GC.isUnlocked(s, def.unlock)) return no(def.name + ' is locked.');
    if (h.busy) return no(`${h.name} is busy.`);
    if (h.inactive) return no(`${h.name} is inactive.`);
    for (const k in s.assignments) if (s.assignments[k] === h.id) delete s.assignments[k];
    s.assignments[p.sys] = h.id;
    return ok(`${h.name} assigned to ${def.name}`);
  };
  A.unassign = function (s, p) { delete s.assignments[p.sys]; return ok(); };
  A.promote = function (s, p) {
    const ids = p.heroIds || [];
    let done = 0;
    for (const id of ids) {
      const h = s.heroes[id];
      if (!h) continue;
      const c = H().promoCheck(s, h);
      if (!c.ok) continue;
      if (!I().pay(s, { gold: c.cost.gold, mats: c.cost.mats })) break;
      H().promote(s, h);
      done++;
    }
    return done ? ok(`Promoted ${done} hero${done > 1 ? 'es' : ''}`) : no('Could not promote (requirements or cost).');
  };
  A.paySalary = function (s, p) {
    const ids = p.heroIds || [];
    let paid = 0, n = 0;
    for (const id of ids) {
      const h = s.heroes[id];
      if (!h) continue;
      const due = h.owed || 0;
      if (due <= 0 && !h.inactive) continue;
      if (s.gold < due) break;
      s.gold -= due; paid += due; h.owed = 0; h.inactive = false; n++;
    }
    return n ? ok(`Paid ${U.fmt(paid)}g — ${n} hero${n > 1 ? 'es' : ''} active again`) : no('Nothing owed, or not enough gold.');
  };
  A.useTonic = function (s, p) {
    const h = s.heroes[p.heroId];
    if (!h || h.injured <= 0) return no('Not injured.');
    if (!I().spendMats(s, { '0000110': 1 })) return no('You need a Healing Tonic.');
    h.injured = 0;
    return ok(`${h.name} is healed.`);
  };
  A.protectHero = function (s, p) {
    const h = s.heroes[p.heroId];
    if (!GC.isUnlocked(s, 'prestige')) return no('Requires Diamond guild.');
    if (!h || !h.hired || h.level < 30) return no('Only max-level heroes can be protected.');
    if (h.protected) return no('Already protected.');
    if (!GC.spendGold(s, C().prestigeHeroCost)) return no(`Costs ${U.fmt(C().prestigeHeroCost)}g.`);
    h.protected = true;
    return ok(`${h.name} will carry over through re-founding.`);
  };

  // ---------------- equipment
  A.equip = function (s, p) {
    const h = s.heroes[p.heroId];
    if (!h || !h.hired) return no('Pick a hired hero.');
    const i = s.inventory.items.findIndex((x) => x.uid === p.uid);
    if (i < 0) return no('Item must be in your inventory.');
    const it = s.inventory.items[i];
    const slot = GC.ITEMS[it.baseId].slot;
    s.inventory.items.splice(i, 1);
    const old = h.equip[slot];
    if (old) s.inventory.items.push(old);
    h.equip[slot] = it;
    return ok(`${h.name} equipped ${GC.ITEMS[it.baseId].name}`);
  };
  A.unequip = function (s, p) {
    const h = s.heroes[p.heroId];
    if (!h || !h.equip[p.slot]) return no('Nothing equipped.');
    const it = h.equip[p.slot];
    if (I().free(s) > 0) s.inventory.items.push(it);
    else if (GC.isUnlocked(s, 'vault') && I().vaultFits(s, it)) s.vault.items.push(it);
    else return no('Inventory full' + (GC.isUnlocked(s, 'vault') ? ' and vault full.' : ' — the vault unlocks at Iron.'));
    h.equip[p.slot] = null;
    return ok('Unequipped.');
  };
  A.upgradeItem = function (s, p) {
    const loc = I().locate(s, p.uid);
    if (!loc || loc.where === 'vault') return no('Item must be equipped or in your inventory.');
    if ((loc.it.up || 0) >= 5) return no('Already +5.');
    const cost = I().upgradeCost(s, loc.it);
    if (!I().pay(s, cost)) return no('Not enough gold or materials.');
    loc.it.up = (loc.it.up || 0) + 1;
    GC.addSkillXp(s, 'Craftsmanship', cost.gold * 0.05);
    return ok(`${GC.ITEMS[loc.it.baseId].name} upgraded to +${loc.it.up}`);
  };
  A.breakthrough = function (s, p) {
    const loc = I().locate(s, p.uid);
    if (!loc || loc.where === 'vault') return no('Item must be equipped or in your inventory.');
    if (loc.it.rarity >= 4) return no('Already Legendary.');
    const dup = I().findDuplicate(s, loc.it);
    if (!dup) return no('Need a duplicate of the same item and rarity in your inventory.');
    const cost = I().breakthroughCost(s, loc.it);
    if (!I().pay(s, cost)) return no('Not enough gold or materials.');
    s.inventory.items = s.inventory.items.filter((x) => x.uid !== dup.uid);
    loc.it.rarity++;
    loc.it.up = 0;
    I().rollExtras(loc.it);
    GC.addSkillXp(s, 'Craftsmanship', cost.gold * 0.08);
    return ok(`Breakthrough! Now ${GC.RARITIES[loc.it.rarity].id}.`);
  };

  // ---------------- inventory / vault
  A.deposit = function (s, p) {
    if (!GC.isUnlocked(s, 'vault')) return no('The vault unlocks at Iron.');
    if (p.uid) {
      const i = s.inventory.items.findIndex((x) => x.uid === p.uid);
      if (i < 0) return no('Not found.');
      if (!I().vaultFits(s, s.inventory.items[i])) return no('Vault full.');
      s.vault.items.push(s.inventory.items.splice(i, 1)[0]);
      return ok();
    }
    const have = s.inventory.stacks[p.matId] || 0;
    if (!have) return no('Nothing to deposit.');
    if (!s.vault.stacks[p.matId] && I().vaultFree(s) <= 0) return no('Vault full.');
    s.vault.stacks[p.matId] = (s.vault.stacks[p.matId] || 0) + have;
    delete s.inventory.stacks[p.matId];
    return ok();
  };
  A.withdraw = function (s, p) {
    if (p.uid || p.groupKey) {
      const i = p.uid ? s.vault.items.findIndex((x) => x.uid === p.uid) : s.vault.items.findIndex((x) => I().groupKey(x) === p.groupKey);
      if (i < 0) return no('Not found.');
      if (I().free(s) <= 0) return no('Inventory full.');
      s.inventory.items.push(s.vault.items.splice(i, 1)[0]);
      return ok();
    }
    const have = s.vault.stacks[p.matId] || 0;
    const want = Math.min(have, p.qty ? Math.floor(p.qty) : have);
    const got = I().addMat(s, p.matId, want);
    if (!got) return no('Inventory full or stack at its limit.');
    s.vault.stacks[p.matId] = have - got;
    if (s.vault.stacks[p.matId] <= 0) delete s.vault.stacks[p.matId];
    return ok(got < want ? `Withdrew ${got} (stack limit)` : undefined);
  };
  A.depositAll = function (s) { // all stackable resources
    if (!GC.isUnlocked(s, 'vault')) return no('The vault unlocks at Iron.');
    let n = 0;
    for (const id of Object.keys(s.inventory.stacks)) { const r = A.deposit(s, { matId: id }); if (r.ok) n++; }
    return n ? ok(`Deposited ${n} stack${n > 1 ? 's' : ''}`) : no('Nothing deposited.');
  };
  A.depositInventory = function (s) { // everything (equipped gear is never touched)
    if (!GC.isUnlocked(s, 'vault')) return no('The vault unlocks at Iron.');
    let n = 0;
    for (const id of Object.keys(s.inventory.stacks)) if (A.deposit(s, { matId: id }).ok) n++;
    for (const it of s.inventory.items.slice()) if (A.deposit(s, { uid: it.uid }).ok) n++;
    return n ? ok(`Deposited ${n} entr${n > 1 ? 'ies' : 'y'}`) : no('Nothing deposited.');
  };

  // ---------------- hero training hall
  A.hallStart = function (s, p) {
    const sl = s.hall.slots[p.slot];
    const h = s.heroes[p.heroId];
    if (!sl || sl.heroId) return no('Slot busy.');
    if (!h || !h.hired) return no('Pick a hired hero.');
    const why = H().unavailableReason(s, h);
    if (why) return no(`${h.name}: ${why}`);
    if (H().atCap(h)) return no(`${h.name} is at their level cap — promote them first.`);
    h.busy = 'training';
    sl.heroId = h.id; sl.left = C().hallSessionSec; sl.total = C().hallSessionSec; sl.repeat = true;
    return ok(`${h.name} started training.`);
  };
  A.hallStop = function (s, p) {
    const sl = s.hall.slots[p.slot];
    if (!sl || !sl.heroId) return no('Empty slot.');
    const h = s.heroes[sl.heroId];
    if (h) h.busy = null;
    sl.heroId = null;
    return ok();
  };
  A.hallRepeat = function (s, p) { const sl = s.hall.slots[p.slot]; if (sl) sl.repeat = !sl.repeat; return ok(); };

  // ---------------- transmutation
  A.transStart = function (s, p) {
    if (!GC.isUnlocked(s, 'transmutation')) return no('Locked.');
    const sl = s.transmute.slots[p.slot];
    const r = GC.RECIPES.find((x) => x.id === p.recipeId);
    if (!sl || sl.recipeId) return no('Crucible busy.');
    if (!r) return no('Unknown recipe.');
    if (!I().spendMats(s, r.in)) return no('Missing ingredients.');
    sl.recipeId = r.id; sl.left = r.time; sl.total = r.time; sl.queue = U.clamp(p.qty | 0, 1, 999);
    return ok(`${r.name} started.`);
  };
  A.transCancel = function (s, p) {
    const sl = s.transmute.slots[p.slot];
    if (!sl || !sl.recipeId) return no('Nothing brewing.');
    const r = GC.RECIPES.find((x) => x.id === sl.recipeId);
    for (const id in r.in) I().addMat(s, id, r.in[id]); // refund current batch
    sl.recipeId = null; sl.queue = 0;
    return ok('Cancelled — current batch refunded.');
  };

  // ---------------- expeditions
  A.startExpedition = function (s, p, actor) { const r = Sim().startExpedition(s, p.dungeonId, p.heroIds || [], actor); return r.ok ? ok('The party sets out!') : r; };

  // ---------------- tavern
  A.buyFeast = function (s, p) {
    if (!GC.isUnlocked(s, 'tavern')) return no('Locked.');
    const f = GC.FEASTS.find((x) => x.id === p.id);
    if (!f) return no('Unknown feast.');
    const cost = A.feastCost(s, f);
    if (!GC.spendGold(s, cost)) return no(`${f.name} costs ${U.fmt(cost)}g.`);
    s.buffs[f.id] = Math.max(s.buffs[f.id] || 0, s.meta.playTime) + f.dur;
    GC.addSkillXp(s, 'Hospitality', cost * 0.05);
    GC.feed(s, `The tavern hosts a ${f.name}! ${f.desc}.`, 'tavern', true);
    return ok();
  };
  A.feastCost = (s, f) => Math.round(f.costMult * Math.max(1, GC.calc.tavernIncome(s)) * 10);

  // ---------------- prestige
  A.prestige = function (s) {
    if (!GC.isUnlocked(s, 'prestige')) return no('Requires Diamond guild.');
    const gain = GC.calc.prestigeLegacy(s);
    if (gain < 1) return no('Not enough lifetime gold to earn legacy.');
    const keep = {
      meta: s.meta, legacy: (s.legacy || 0) + gain, prestiges: (s.prestiges || 0) + 1,
      cosmetics: s.cosmetics, hints: s.hints, settings: s.settings, specialsSeen: s.specialsSeen,
      renownPerm: s.renownPerm * 0.1, dismissed: s.dismissed, coop: s.coop
    };
    const carried = s.hired.map((id) => s.heroes[id]).filter((h) => h && h.protected);
    const fresh = GC.newState(s.meta.slot, s.meta.guildName, s.meta.masterName);
    for (const k of Object.keys(s)) delete s[k];
    Object.assign(s, fresh, keep);
    for (const h of carried) {
      for (const k of Object.keys(h.base)) h.base[k] = Math.round(h.base[k] * 1.5);
      h.grade = h.special ? 'Special' : 'Bronze'; h.level = 1; h.xp = 0; h.gradeMult = 1;
      h.protected = false; h.busy = null; h.injured = 0; h.inactive = false; h.owed = 0;
      h.equip = { weapon: null, ring: null, trinket: null, rune: null };
      s.heroes[h.id] = h; s.hired.push(h.id);
    }
    GC.feed(s, `The guild is re-founded! +${gain} legacy (${carried.length} hero${carried.length === 1 ? '' : 'es'} carried over).`, 'tier', true);
    return ok('Re-founded!', { reload: true });
  };

  // ---------------- misc
  A.setGenMode = function (s, p) { if (['weighted', 'pure', 'flat'].includes(p.mode)) s.settings.genMode = p.mode; return ok(); };
  A.seeHint = function (s, p) { s.hints[p.id] = true; return { ok: true, silent: true }; };

  // Host-side execution. Returns result; bumps version on success.
  GC.Actions = A;
  GC.runAction = function (s, type, payload, actor) {
    const fn = A[type];
    if (!fn || typeof fn !== 'function' || type === 'feastCost') return no('Unknown action.');
    let r;
    try { r = fn(s, payload || {}, actor) || no('No result'); } catch (e) { console.error(e); r = no('Something went wrong.'); }
    if (r.ok && type !== 'click' && type !== 'speedUp') GC.bump(s);
    GC.log('Sim', type, payload, r);
    return r;
  };
})(window.GC);
