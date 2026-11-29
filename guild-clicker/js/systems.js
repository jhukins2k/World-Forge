// Guild Clicker — simulation systems (host-authoritative)
(function (GC) {
  'use strict';
  const U = GC.U, C = () => GC.CONFIG, H = () => GC.Heroes, I = () => GC.Inv;
  const Sim = {};

  // ------------------------------------------------------------ main tick
  Sim.tick = function (s, dt) {
    s.meta.playTime += dt;
    Sim.clock(s, dt);
    Sim.donation(s, dt);
    Sim.tavern(s, dt);
    Sim.training(s, dt);
    Sim.jobs(s, dt);
    Sim.heroTimers(s, dt);
    Sim.hall(s, dt);
    Sim.transmute(s, dt);
    Sim.expeditions(s, dt);
  };

  // Guests don't simulate; they just slide timers forward between host snapshots.
  Sim.predict = function (s, dt) {
    s.meta.playTime += dt;
    s.time = Math.min(C().dayLengthSec - 0.01, s.time + dt);
    if (s.training.running) s.training.progress = Math.min(GC.calc.trainingDur(s) - 0.01, s.training.progress + dt);
    for (const sl of s.jobs.slots) if (sl.state === 'active') sl.job.left = Math.max(0.01, sl.job.left - dt);
    for (const e of s.expeditions) e.left = Math.max(0.01, e.left - dt);
    for (const sl of s.hall.slots) if (sl.heroId) sl.left = Math.max(0.01, sl.left - dt);
    for (const sl of s.transmute.slots) if (sl.recipeId) sl.left = Math.max(0.01, sl.left - dt);
    const cap = GC.calc.donationCap(s);
    s.donation.stored = Math.min(cap, s.donation.stored + GC.calc.donationRate(s) * dt);
    s.gold += GC.calc.tavernIncome(s) * dt;
  };

  Sim.clock = function (s, dt) {
    s.time += dt;
    while (s.time >= C().dayLengthSec) {
      s.time -= C().dayLengthSec;
      Sim.newDay(s);
    }
  };
  Sim.isNight = (s) => { const f = s.time / C().dayLengthSec; return f < 0.22 || f > 0.8; };
  Sim.hourString = function (s) {
    const mins = Math.floor((s.time / C().dayLengthSec) * 24 * 60);
    const h = Math.floor(mins / 60), m = mins % 60;
    return String(h).padStart(2, '0') + ':' + String(Math.floor(m / 10) * 10).padStart(2, '0');
  };

  Sim.newDay = function (s) {
    s.day++;
    // salary
    const due = s.hired.map((id) => s.heroes[id]).filter((h) => h && H().salary(h) > 0);
    let paid = 0, unpaid = 0;
    for (const h of due) {
      const sal = H().salary(h);
      if (!h.inactive && s.gold >= sal) { s.gold -= sal; paid += sal; }
      else { h.owed = (h.owed || 0) + sal; if (!h.inactive) { h.inactive = true; unpaid++; } }
    }
    if (paid) GC.feed(s, `Day ${s.day}: paid ${U.fmt(paid)}g in salaries.`, 'salary');
    if (unpaid) GC.feed(s, `${unpaid} hero${unpaid > 1 ? 'es' : ''} went inactive — salary unpaid.`, 'warn', true);
    // prospects who aren't returning get a chance to come back
    for (const id of s.prospects) {
      const h = s.heroes[id];
      if (h && !h.pendingReturn && !h.busy && h.jobsDone < 3 && U.chance(C().jobBoard.dailyReturnChance)) h.pendingReturn = true;
    }
    GC.bump(s);
  };

  // ------------------------------------------------------------ donation & tavern
  Sim.donation = function (s, dt) {
    const rate = GC.calc.donationRate(s);
    if (!rate) return;
    const cap = GC.calc.donationCap(s);
    s.donation.stored = Math.min(cap, s.donation.stored + rate * dt);
    if (GC.up(s, 'autoCollect') && s.donation.stored >= cap * 0.999) Sim.collectDonation(s);
  };
  Sim.collectDonation = function (s) {
    const amt = Math.floor(s.donation.stored);
    if (amt <= 0) return 0;
    s.donation.stored -= amt;
    GC.addGold(s, amt);
    GC.addSkillXp(s, 'Commerce', amt * 0.05);
    return amt;
  };
  Sim.tavern = function (s, dt) {
    const inc = GC.calc.tavernIncome(s);
    if (!inc) return;
    GC.addGold(s, inc * dt);
    GC.addSkillXp(s, 'Hospitality', inc * dt * 0.02);
  };

  // ------------------------------------------------------------ training classes
  Sim.training = function (s, dt) {
    const t = s.training;
    if (!t.running) return;
    t.progress += dt;
    // chatter
    t.chatClock = (t.chatClock || 0) + dt;
    if (t.chatClock > 6) { t.chatClock = 0; Sim.trainingChat(s); }
    const dur = GC.calc.trainingDur(s);
    let loops = 0;
    while (t.progress >= dur && loops++ < 1000) {
      t.progress -= dur;
      Sim.completeClass(s);
      if (!GC.up(s, 'trainAuto')) { t.running = false; t.progress = 0; break; }
    }
  };
  Sim.trainingChat = function (s) {
    const cls = GC.calc.trainingClass(s);
    const who = 'Trainee ' + U.pick(GC.NAMES.npcFirst);
    s.training.chat.push(who + ' ' + U.pick(GC.TRAINING_CHATTER[cls.arch]));
    if (s.training.chat.length > 30) s.training.chat.shift();
  };
  Sim.completeClass = function (s) {
    const cls = GC.calc.trainingClass(s);
    const pay = GC.calc.trainingPay(s, cls);
    GC.addGold(s, pay);
    GC.addSkillXp(s, 'Instruction', cls.xp);
    GC.addRenown(s, 0.05 * (cls.tier + 1));
    s.training.completed++;
    s.training.chat.push(`— Class complete! +${U.fmt(pay)} gold —`);
    if (s.training.chat.length > 30) s.training.chat.shift();
  };

  // ------------------------------------------------------------ job board
  Sim.genOffer = function (s) {
    const tier = U.weighted(GC.JOB_TIERS);
    const npc = H().npcName();
    const txt = U.pick(GC.JOB_TEXT[tier.id]).replace('{npc}', npc.split(' ')[0]);
    const base = U.randRange(tier.gold[0], tier.gold[1]);
    const time = U.randRange(tier.time[0], tier.time[1]);
    return { id: U.uid(), tier: tier.id, npc, title: txt, baseGold: Math.round(base), baseTime: Math.round(time) };
  };
  Sim.offerGold = (s, o) => Math.round(o.baseGold * GC.calc.jobPayMult(s));
  Sim.offerTime = (s, o) => Math.round(o.baseTime * GC.calc.jobTimeMult(s));

  Sim.ensureSlots = function (s) {
    const n = GC.calc.jobSlots(s);
    while (s.jobs.slots.length < n) s.jobs.slots.push({ state: 'empty' });
  };
  Sim.openSlot = function (s, i) {
    const sl = s.jobs.slots[i];
    if (!sl || sl.state !== 'empty') return false;
    sl.state = 'choosing';
    sl.offers = [];
    for (let k = 0; k < C().jobBoard.offersPerSlot; k++) sl.offers.push(Sim.genOffer(s));
    return true;
  };

  // Picks the hero who takes a job: 2-quest / 1-quest returning prospects or a brand new hero
  Sim.pickJobHero = function (s) {
    const JB = C().jobBoard;
    const avail = s.prospects.map((id) => s.heroes[id]).filter((h) => h && h.pendingReturn && !h.busy && h.jobsDone < 3);
    const two = avail.filter((h) => h.jobsDone === 2), one = avail.filter((h) => h.jobsDone === 1);
    const rosterSize = s.hired.length + s.prospects.length;
    let newW = Math.max(JB.newHeroFloor, JB.newHeroBase - JB.newHeroShrinkPerHero * rosterSize);
    if (GC.buffActive(s, 'mixer')) newW *= 3;
    if (s.prospects.length >= JB.maxProspects) newW = two.length || one.length ? 0 : newW;
    const groups = [];
    if (two.length) groups.push({ g: 'two', w: JB.weightTwoQuest });
    if (one.length) groups.push({ g: 'one', w: JB.weightOneQuest });
    groups.push({ g: 'new', w: newW });
    const pick = U.weighted(groups).g;
    if (pick === 'two') return U.pick(two);
    if (pick === 'one') return U.pick(one);
    // brand new hero — pet-drop style special roll
    let chance = C().heroGen.specialChance * (GC.buffActive(s, 'mixer') ? 3 : 1);
    const remaining = GC.SPECIAL_HEROES.filter((d) => !s.specialsSeen.includes(d.id));
    let h;
    if (remaining.length && U.chance(chance)) {
      h = H().createSpecial(s, U.pick(remaining));
      GC.feed(s, `A legendary figure appears at the Job Board: ${h.name}!`, 'special', true);
    } else {
      h = H().create(s);
    }
    // trim oldest idle prospect if over cap
    if (s.prospects.length >= JB.maxProspects) {
      const idle = s.prospects.map((id) => s.heroes[id]).filter((x) => x && !x.busy && !x.special);
      const drop = idle.find((x) => x.jobsDone < 3) || idle[0];
      if (drop) { s.prospects = s.prospects.filter((id) => id !== drop.id); delete s.heroes[drop.id]; }
    }
    s.prospects.push(h.id);
    return h;
  };

  Sim.acceptOffer = function (s, i, offerId, actor) {
    const sl = s.jobs.slots[i];
    if (!sl || sl.state !== 'choosing') return { ok: false, msg: 'That slot has no offers.' };
    const o = sl.offers.find((x) => x.id === offerId);
    if (!o) return { ok: false, msg: 'Offer gone.' };
    const h = Sim.pickJobHero(s);
    const gold = Sim.offerGold(s, o), time = Sim.offerTime(s, o);
    GC.addGold(s, gold);
    GC.addSkillXp(s, 'Leadership', 4 + gold * 0.05);
    h.busy = 'job';
    h.pendingReturn = false;
    sl.state = 'active';
    sl.job = { title: o.title, npc: o.npc, tier: o.tier, gold, total: time, left: time, heroId: h.id };
    sl.offers = null;
    GC.feed(s, `${actor ? actor + ': ' : ''}${h.name} took “${o.title}” (+${U.fmt(gold)}g)`, 'job');
    return { ok: true, gold };
  };

  Sim.jobs = function (s, dt) {
    Sim.ensureSlots(s);
    s.jobs.slots.forEach((sl, i) => {
      if (sl.state === 'active') {
        sl.job.left -= dt;
        if (sl.job.left <= 0) Sim.completeJob(s, i);
      }
    });
    // auto-fill by assigned hero
    if (GC.assignedHero(s, 'jobBoard')) {
      s.jobs.slots.forEach((sl, i) => {
        if (sl.state === 'empty') Sim.openSlot(s, i);
        if (sl.state === 'choosing') {
          const best = sl.offers.reduce((a, b) => (b.baseGold / b.baseTime > a.baseGold / a.baseTime ? b : a));
          Sim.acceptOffer(s, i, best.id, 'Auto');
          GC.bump(s);
        }
      });
    }
  };
  Sim.completeJob = function (s, i) {
    const sl = s.jobs.slots[i];
    const h = s.heroes[sl.job.heroId];
    if (h) {
      h.busy = null;
      h.jobsDone = Math.min(3, h.jobsDone + 1);
      s.stats.jobsDone++;
      GC.addRenown(s, 1);
      if (h.jobsDone >= 3) {
        h.pendingReturn = false;
        GC.feed(s, `${h.name} completed 3 jobs — they can be hired!`, 'recruit', true);
      } else {
        h.pendingReturn = U.chance(C().jobBoard.pendingReturnChance);
        GC.feed(s, `${h.name} finished “${sl.job.title}” (${h.jobsDone}/3)`, 'job');
      }
    }
    sl.state = 'empty';
    sl.job = null;
    GC.bump(s);
  };

  // ------------------------------------------------------------ hero timers (injury, buffs, curses)
  Sim.heroTimers = function (s, dt) {
    for (const id of s.hired) {
      const h = s.heroes[id];
      if (!h) continue;
      if (h.injured > 0) {
        h.injured -= dt;
        if (h.injured <= 0) { h.injured = 0; GC.feed(s, `${h.name} has recovered.`, 'hero'); GC.bump(s); }
      }
      if (h.curse > 0) { h.curse = Math.max(0, h.curse - dt); if (!h.curse) GC.bump(s); }
      if (h.tempBuffs && h.tempBuffs.length) {
        for (const b of h.tempBuffs) b.left -= dt;
        const before = h.tempBuffs.length;
        h.tempBuffs = h.tempBuffs.filter((b) => b.left > 0);
        if (h.tempBuffs.length !== before) GC.bump(s);
      }
    }
  };

  // ------------------------------------------------------------ hero training hall
  Sim.hall = function (s, dt) {
    const n = GC.calc.hallSlots(s);
    while (s.hall.slots.length < n) s.hall.slots.push({ heroId: null });
    for (const sl of s.hall.slots) {
      if (!sl.heroId) continue;
      const h = s.heroes[sl.heroId];
      if (!h || h.inactive) { if (h) h.busy = null; sl.heroId = null; GC.bump(s); continue; }
      sl.left -= dt;
      if (sl.left <= 0) {
        const xp = GC.calc.hallXp(s);
        H().addXp(s, h, xp);
        if (sl.repeat && !H().atCap(h)) { sl.left += C().hallSessionSec; sl.total = C().hallSessionSec; }
        else {
          h.busy = null; sl.heroId = null;
          GC.feed(s, `${h.name} finished Hero Training.`, 'hero');
          GC.bump(s);
        }
      }
    }
  };

  // ------------------------------------------------------------ transmutation
  Sim.transmute = function (s, dt) {
    const n = GC.calc.transSlots(s);
    while (s.transmute.slots.length < n) s.transmute.slots.push({ recipeId: null });
    for (const sl of s.transmute.slots) {
      if (!sl.recipeId) continue;
      sl.left -= dt * GC.calc.transSpeed(s);
      if (sl.left <= 0) {
        const r = GC.RECIPES.find((x) => x.id === sl.recipeId);
        let lost = 0;
        const bonus = GC.assignedHero(s, 'transmutation') && U.chance(GC.assignBonus(s, 'transmutation') * 0.25) ? 2 : 1;
        for (const id in r.out) { const want = r.out[id] * bonus; const got = I().addMat(s, id, want); lost += want - got; }
        GC.addSkillXp(s, 'Craftsmanship', r.time * 0.8);
        if (lost) GC.feed(s, `Transmutation output lost — inventory full!`, 'warn', true);
        sl.queue = (sl.queue || 1) - 1;
        if (sl.queue > 0 && I().spendMats(s, r.in)) { sl.left += r.time; sl.total = r.time; }
        else { sl.recipeId = null; sl.queue = 0; GC.feed(s, `${r.name} finished.`, 'craft'); }
        GC.bump(s);
      }
    }
  };

  // ------------------------------------------------------------ expeditions
  // Gather every effect & power value for a party in a dungeon.
  Sim.partyMods = function (s, party, dg) {
    const mods = {};
    const add = (k, v) => { mods[k] = (mods[k] || 0) + v; };
    const roles = party.map((h) => h.arch);
    const distinct = new Set(roles).size;
    const allSE = [];
    party.forEach((h) => allSE.push(...H().allEffects(h)));
    const partyHas = (se) => allSE.includes(se);
    // effects, grouped per SE id with diminishing returns
    const bySe = {};
    for (const h of party) {
      for (const id of H().allEffects(h)) {
        const e = GC.EFFECTS[id];
        if (!e || e.type === 1) continue;
        if (e.type === 3) {
          if (e.cond === 'level') continue;              // handled in stats
          if (e.cond === 'boss' && !dg.boss) continue;
          if (e.cond === 'mixed' && distinct < 3) continue;
          if (e.cond === 'same' && (distinct !== 1 || party.length < 2)) continue;
          if (e.cond === 'weakness' && GC.ARCHETYPES[h.arch].weak !== dg.weak) continue;
          if (e.cond === 'underpowered') { (bySe[id] = bySe[id] || []).push(e.value); continue; }
        }
        (bySe[id] = bySe[id] || []).push(e.value);
      }
    }
    // synergy: an SE is amplified when a party member has a power that names it
    const partyPowers = [];
    party.forEach((h) => partyPowers.push(...H().allPowers(h)));
    for (const id in bySe) {
      const e = GC.EFFECTS[id];
      let v = U.stackDR(bySe[id], e.dr || C().effectDR);
      if (partyPowers.some((p) => GC.POWERS[p].syn === id)) v *= 1.25;
      add(e.cond === 'underpowered' ? 'underpowered' : e.key, v);
    }
    // powers (quest context)
    for (const h of party) {
      for (const pid of H().allPowers(h)) {
        const p = GC.POWERS[pid];
        if (!p || p.ctx !== 'quest') continue;
        let key = p.key;
        if (key === 'weakMagic') { if (dg.weak !== 'magic') continue; key = 'partyPower'; }
        if (key === 'weakRanged') { if (dg.weak !== 'ranged') continue; key = 'partyPower'; }
        if (key === 'bossPower') { if (!dg.boss) continue; key = 'partyPower'; }
        add(key, H().powerValue(s, h, pid, partyHas));
      }
    }
    // job skills on expeditions
    let gatherLv = 0, huntLv = 0, fishLv = 0;
    for (const h of party) { gatherLv += h.skills.Gathering || 0; huntLv += h.skills.Hunting || 0; fishLv += h.skills.Fishing || 0; }
    mods.skillGather = gatherLv * 5; mods.skillHunt = huntLv * 5; mods.skillFish = fishLv * 5;
    // guild skill & feasts
    add('gold', 0.5 * GC.sLvl(s, 'Expedition') + GC.buffPct(s, 'gold') * 100);
    add('success', 0.25 * GC.sLvl(s, 'Expedition'));
    add('rare', GC.buffPct(s, 'rare') * 100);
    return mods;
  };
  Sim.partyPower = function (s, party, dg, mods) {
    let p = 0;
    for (const h of party) p += H().power(s, h) * (GC.ARCHETYPES[h.arch].weak === dg.weak ? 1.25 : 1);
    return Math.round(p * (1 + (mods.partyPower || 0) / 100));
  };
  Sim.expeditionPreview = function (s, dungeonId, heroIds) {
    const dg = GC.DUNGEONS.find((d) => d.id === dungeonId);
    const party = heroIds.map((id) => s.heroes[id]).filter(Boolean);
    if (!dg || !party.length) return null;
    const mods = Sim.partyMods(s, party, dg);
    const power = Sim.partyPower(s, party, dg, mods);
    const ratio = power / dg.rec;
    let chance = 0.2 + 0.65 * ratio + (mods.success || 0) / 100;
    if (ratio < 1) chance += (mods.underpowered || 0) / 100;
    chance = U.clamp(chance, 0.05, 0.97);
    const time = dg.dur * Math.max(0.4, 1 - (mods.speed || 0) / 100) * GC.calc.warRoomMult(s);
    const supplies = Math.round(dg.gold[0] * 0.1 * GC.legacyMult(s));
    return { dg, party, mods, power, chance, time, supplies };
  };

  Sim.startExpedition = function (s, dungeonId, heroIds, actor) {
    if (s.expeditions.length >= GC.calc.expSlots(s)) return { ok: false, msg: 'All expedition slots are busy.' };
    if (!heroIds.length || heroIds.length > 4) return { ok: false, msg: 'Choose 1–4 heroes.' };
    for (const id of heroIds) {
      const h = s.heroes[id];
      if (!h || !h.hired) return { ok: false, msg: 'Unknown hero.' };
      const why = H().unavailableReason(s, h);
      if (why) return { ok: false, msg: `${h.name}: ${why}` };
    }
    const pv = Sim.expeditionPreview(s, dungeonId, heroIds);
    if (!pv) return { ok: false, msg: 'Bad expedition.' };
    if (pv.dg.tier > s.tier) return { ok: false, msg: 'Your guild tier is too low.' };
    if (!GC.spendGold(s, pv.supplies)) return { ok: false, msg: `Need ${U.fmt(pv.supplies)}g for supplies.` };
    for (const id of heroIds) s.heroes[id].busy = 'expedition';
    s.expeditions.push({ id: U.uid(), dungeonId, party: heroIds.slice(), total: pv.time, left: pv.time, supplies: pv.supplies, by: actor || null });
    GC.feed(s, `${actor ? actor + ': ' : ''}Party set out for ${pv.dg.name}.`, 'quest');
    return { ok: true };
  };

  Sim.expeditions = function (s, dt) {
    for (let i = s.expeditions.length - 1; i >= 0; i--) {
      const e = s.expeditions[i];
      e.left -= dt;
      if (e.left <= 0) {
        s.expeditions.splice(i, 1);
        Sim.resolveExpedition(s, e);
        GC.bump(s);
      }
    }
  };

  const EVENT_LINES = {
    M: ['{n} charges headlong into a pack of foes.', '{n} holds the line while the others regroup.', '{n} splits a shield clean in two.'],
    R: ['{n} picks off a lookout from the shadows.', '{n} spots a trap before anyone steps on it.', '{n} lands an impossible shot.'],
    I: ['{n} lights the darkness with a crackling orb.', '{n} deciphers runes on a sealed door.', '{n} turns an enemy into a very confused newt.'],
    N: ['{n} patches up a nasty scrape.', '{n} finds a hidden passage.', '{n} keeps everyone’s spirits up.']
  };

  Sim.resolveExpedition = function (s, e) {
    const party = e.party.map((id) => s.heroes[id]).filter(Boolean);
    party.forEach((h) => { h.busy = null; });
    const dg = GC.DUNGEONS.find((d) => d.id === e.dungeonId);
    if (!party.length || !dg) return;
    const pv = Sim.expeditionPreview(s, e.dungeonId, party.map((h) => h.id));
    const m = pv.mods;
    const log = [`The party enters ${dg.name}. ${dg.flavor}`];
    party.forEach((h) => log.push(U.pick(EVENT_LINES[h.arch]).replace('{n}', h.name)));
    if (dg.boss) log.push(`${dg.boss} rises to meet them!`);
    const success = U.chance(pv.chance);
    const report = { id: U.uid(), dungeon: dg.name, day: s.day, success, party: party.map((h) => h.name), log, gold: 0, items: [], mats: {}, xp: 0, lost: [] };
    if (success) {
      const crit = U.chance((m.crit || 0) / 100);
      const dbl = U.chance((m.double || 0) / 100) ? 2 : 1;
      let gold = U.randRange(dg.gold[0], dg.gold[1]) * (1 + (m.gold || 0) / 100) * GC.legacyMult(s) * (crit ? 1.5 : 1) * dbl;
      gold = Math.round(gold);
      GC.addGold(s, gold);
      report.gold = gold;
      const xp = Math.round(dg.xp * (1 + (m.xp || 0) / 100) * dbl);
      report.xp = xp;
      party.forEach((h) => H().addXp(s, h, xp));
      // materials
      for (const [id, mn, mx, ch] of dg.mats) {
        if (!U.chance(ch)) continue;
        const cat = GC.MATERIALS[id].cat;
        const sk = cat === 'gather' ? m.skillGather : cat === 'hunt' ? m.skillHunt : cat === 'fish' ? m.skillFish : 0;
        const qty = Math.round(U.randInt(mn, mx) * (1 + ((m.mats || 0) + sk) / 100) * dbl);
        const got = I().addMat(s, id, qty);
        report.mats[id] = got;
        if (got < qty) report.lost.push(`${qty - got} ${GC.MATERIALS[id].name}`);
      }
      // items
      const drops = (U.chance(dg.drop * (1 + (m.drop || 0) / 100)) ? 1 : 0) + (dg.boss ? 1 : 0);
      for (let k = 0; k < drops * dbl; k++) {
        const it = I().rollDrop(s, dg, (m.rare || 0) / 100 + 0.02);
        if (I().addItem(s, it)) report.items.push(it.uid + '|' + it.baseId + '|' + it.rarity);
        else report.lost.push(GC.ITEMS[it.baseId].name);
      }
      // power tome
      if (U.chance(dg.boss ? 0.12 : 0.04)) {
        const h = U.pick(party);
        const pw = H().rollPower(h);
        log.push(pw ? `${h.name} discovered an ancient technique: ${GC.POWERS[pw].name}!` : `${h.name} found a power tome but had no room to learn it.`);
      }
      GC.addRenown(s, dg.renown);
      GC.addSkillXp(s, 'Expedition', dg.xp * 1.5);
      s.stats.dungeonsCleared++;
      log.push(crit ? 'A critical triumph! The spoils are enormous.' : dbl > 1 ? 'Fortune doubles the haul!' : 'Victory! The party returns laden with spoils.');
      // post-quest triggers
      if (m.hymn) party.forEach((h) => h.tempBuffs.push({ key: 'hymn', value: m.hymn, left: 300 }));
    } else {
      const xp = Math.round(dg.xp * 0.3);
      report.xp = xp;
      party.forEach((h) => H().addXp(s, h, xp));
      log.push('The party is driven back and limps home.');
      const refund = Math.round(e.supplies * Math.min(1, (m.refund || 0) / 100));
      if (refund) { s.gold += refund; log.push(`Insurance refunds ${U.fmt(refund)}g of supplies.`); }
      const injChance = C().hero.injuryBaseChance * Math.max(0.1, 1 - (m.injury || 0) / 100);
      for (const h of party) {
        if (!U.chance(injChance)) continue;
        if (U.chance((m.revive || 0) / 100)) { log.push(`${h.name} shrugs off a grievous wound!`); continue; }
        const t = dg.dur * 2 * GC.calc.infirmaryMult(s) * Math.max(0.2, 1 - (m.heal || 0) / 100);
        h.injured = Math.max(h.injured, t);
        log.push(`${h.name} is injured (${U.fmtTime(t)}).`);
      }
      if (dg.curse && !m.cleanse) for (const h of party) if (U.chance(dg.curse)) { h.curse = 300; log.push(`${h.name} is cursed (-15% stats).`); }
      GC.addSkillXp(s, 'Expedition', dg.xp * 0.3);
    }
    if (m.cleanse) party.forEach((h) => { h.curse = 0; });
    report.chance = pv.chance;
    s.reports.unshift(report);
    if (s.reports.length > 12) s.reports.pop();
    GC.feed(s, `${dg.name}: ${success ? 'Success' : 'Failure'}${success ? ' (+' + U.fmt(report.gold) + 'g)' : ''}`, success ? 'quest' : 'warn', true);
    if (report.lost.length) GC.feed(s, `Inventory full — lost: ${report.lost.join(', ')}`, 'warn', true);
  };

  // ------------------------------------------------------------ offline progress
  Sim.offline = function (s) {
    const away = Math.min((Date.now() - (s.meta.lastSave || Date.now())) / 1000, C().offlineCapHours * 3600);
    if (away < 30) return null;
    const goldBefore = s.gold, daysBefore = s.day;
    const steps = Math.min(600, Math.ceil(away / 5));
    const dt = away / steps;
    for (let i = 0; i < steps; i++) Sim.tick(s, dt);
    return { seconds: away, gold: s.gold - goldBefore, days: s.day - daysBefore };
  };

  GC.Sim = Sim;
})(window.GC);
