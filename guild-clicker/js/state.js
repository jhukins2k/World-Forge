// Guild Clicker — state, derived formulas, save/load
(function (GC) {
  'use strict';
  const U = GC.U, C = () => GC.CONFIG;

  GC.SAVE_PREFIX = 'guildclicker.slot.';
  GC.SCHEMA = 2;

  GC.newState = function (slot, guildName, masterName, sign) {
    const s = {
      schema: GC.SCHEMA, version: 1,
      meta: { slot, guildName: guildName || 'The Nameless Guild', masterName: masterName || 'Guildmaster', created: Date.now(), lastSave: Date.now(), playTime: 0 },
      gold: 0, lifetimeGold: 0, renownPerm: 0, tier: 0, day: 1, time: 0.3 * C().dayLengthSec,
      legacy: 0, prestiges: 0,
      upgrades: {},
      skills: { Instruction: 0, Commerce: 0, Leadership: 0, Expedition: 0, Craftsmanship: 0, Hospitality: 0 },
      training: { classId: 'drills', progress: 0, running: false, chat: [], completed: 0 },
      donation: { stored: 0 },
      jobs: { slots: [] },
      heroes: {}, prospects: [], hired: [], dismissed: [],
      inventory: { items: [], stacks: {} },
      vault: { items: [], stacks: {} },
      hall: { slots: [] },
      transmute: { slots: [] },
      expeditions: [], reports: [],
      buffs: {},
      assignments: {},
      cosmetics: { owned: ['ban_parch', 'emb_shield', 'frm_rope'], equipped: { banner: 'ban_parch', emblem: 'emb_shield', frame: 'frm_rope' } },
      hints: {},
      feed: [], feedSeq: 0,
      stats: { clicks: 0, jobsDone: 0, dungeonsCleared: 0, heroesHired: 0, goldFromClicks: 0 },
      specialsSeen: [],
      coop: { contrib: {} },
      settings: { genMode: 'weighted' }
    };
    if (sign) Object.assign(s.cosmetics.equipped, sign);
    for (let i = 0; i < C().jobBoard.baseSlots; i++) s.jobs.slots.push({ state: 'empty' });
    return s;
  };

  // Fill in anything missing from older saves
  GC.migrate = function (s) {
    const fresh = GC.newState(s.meta ? s.meta.slot : 0);
    for (const k in fresh) if (s[k] === undefined) s[k] = fresh[k];
    for (const k in fresh.stats) if (s.stats[k] === undefined) s.stats[k] = 0;
    for (const k in fresh.skills) if (s.skills[k] === undefined) s.skills[k] = 0;
    s.schema = GC.SCHEMA;
    return s;
  };

  // ------------------------------------------------------------ helpers
  GC.up = (s, id) => s.upgrades[id] || 0;
  GC.bump = (s) => { s.version = (s.version || 0) + 1; };

  GC.feed = function (s, msg, kind, toast) {
    s.feedSeq = (s.feedSeq || 0) + 1;
    s.feed.push({ id: s.feedSeq, t: s.meta.playTime, day: s.day, msg, kind: kind || 'info', toast: !!toast });
    if (s.feed.length > 60) s.feed.splice(0, s.feed.length - 60);
  };

  GC.isUnlocked = function (s, key) {
    if (key === 'donation') return GC.up(s, 'donationUnlock') > 0;
    for (let t = 0; t <= s.tier; t++) if (GC.GUILD_TIERS[t].unlocks.includes(key)) return true;
    return false;
  };
  GC.unlockTier = function (key) {
    for (let t = 0; t < GC.GUILD_TIERS.length; t++) if (GC.GUILD_TIERS[t].unlocks.includes(key)) return t;
    return -1;
  };

  // OSRS-style XP curve, levels 1–99
  const XP_TABLE = [0, 0];
  (function () {
    let pts = 0;
    for (let lvl = 1; lvl < 99; lvl++) {
      pts += Math.floor(lvl + 300 * Math.pow(2, lvl / 7));
      XP_TABLE[lvl + 1] = Math.floor(pts / 4);
    }
  })();
  GC.XP_TABLE = XP_TABLE;
  GC.skillLevel = function (xp) {
    let l = 1;
    while (l < 99 && xp >= XP_TABLE[l + 1]) l++;
    return l;
  };
  GC.sLvl = (s, name) => GC.skillLevel(s.skills[name] || 0);
  GC.addSkillXp = function (s, name, xp) {
    const before = GC.sLvl(s, name);
    s.skills[name] = (s.skills[name] || 0) + xp;
    const after = GC.sLvl(s, name);
    if (after > before) { GC.feed(s, `${name} reached level ${after}!`, 'skill', true); GC.bump(s); }
  };

  // ------------------------------------------------------------ renown
  GC.renownDynamic = (s) => Math.floor(C().renownLogMult * Math.log10(1 + s.lifetimeGold)) + Math.floor(GC.tavernRenown(s));
  GC.renown = (s) => Math.floor(s.renownPerm) + GC.renownDynamic(s);
  GC.addRenown = function (s, amt) {
    if (GC.buffActive(s, 'bards')) amt *= 1.5;
    s.renownPerm += amt;
  };
  GC.legacyMult = (s) => 1 + 0.1 * (s.legacy || 0);

  GC.addGold = function (s, amt, src) {
    if (!(amt > 0)) return;
    s.gold += amt;
    s.lifetimeGold += amt;
  };
  GC.spendGold = function (s, amt) {
    if (s.gold < amt) return false;
    s.gold -= amt;
    return true;
  };

  // ------------------------------------------------------------ buffs (tavern feasts)
  GC.buffActive = (s, id) => (s.buffs[id] || 0) > s.meta.playTime;
  GC.buffLeft = (s, id) => Math.max(0, (s.buffs[id] || 0) - s.meta.playTime);
  GC.buffPct = function (s, key) {
    let t = 0;
    for (const f of GC.FEASTS) if (f.key === key && GC.buffActive(s, f.id)) t += f.value;
    return t / 100;
  };

  // ------------------------------------------------------------ assignments
  GC.assignedHero = function (s, sys) {
    const id = s.assignments[sys];
    const h = id && s.heroes[id];
    if (!h || h.inactive) return null;
    return h;
  };
  // Generic assignment bonus (fraction) from skill & stat + matching assign powers
  GC.assignBonus = function (s, sys) {
    const h = GC.assignedHero(s, sys);
    if (!h) return 0;
    const def = GC.ASSIGNMENTS[sys];
    const skill = (h.skills[def.skill] || 0);
    const stat = GC.Heroes.stat(s, h, def.stat);
    let b = skill * 4 + stat / 8;
    b = Math.min(150, b);
    return b / 100;
  };
  GC.assignPowerPct = function (s, sys, key) {
    const h = GC.assignedHero(s, sys);
    if (!h) return 0;
    let t = 0;
    for (const pid of GC.Heroes.allPowers(h)) {
      const p = GC.POWERS[pid];
      if (p && p.ctx === 'assign:' + sys && p.key === key) t += GC.Heroes.powerValue(s, h, pid);
    }
    return t / 100;
  };

  // ------------------------------------------------------------ derived economy
  GC.calc = {
    clickValue(s) {
      const base = C().clickBase + GC.up(s, 'clickPower');
      const gpsPart = GC.up(s, 'clickGps') * 0.01 * GC.calc.passiveGps(s);
      return (base + gpsPart) * GC.legacyMult(s) * (1 + 0.5 * s.tier);
    },
    donationRate(s) {
      if (!GC.up(s, 'donationUnlock')) return 0;
      return C().donation.baseRate * (1 + 0.6 * GC.up(s, 'donationRate')) * (1 + GC.assignBonus(s, 'donationBox') + GC.assignPowerPct(s, 'donationBox', 'donation')) * GC.legacyMult(s) * (1 + 0.4 * s.tier);
    },
    donationCap(s) {
      return C().donation.baseCap * Math.pow(1.7, GC.up(s, 'donationCap')) * (1 + 0.4 * s.tier);
    },
    trainingClass(s) { return GC.TRAINING_CLASSES.find((c) => c.id === s.training.classId) || GC.TRAINING_CLASSES[0]; },
    trainingDur(s, cls) {
      cls = cls || GC.calc.trainingClass(s);
      const speed = 1 + GC.assignBonus(s, 'trainingClasses') + GC.assignPowerPct(s, 'trainingClasses', 'trainSpeed');
      return cls.dur * Math.pow(0.94, GC.up(s, 'trainSpeed')) / speed;
    },
    trainingPay(s, cls) {
      cls = cls || GC.calc.trainingClass(s);
      return cls.gold * (1 + 0.3 * GC.up(s, 'trainStudents')) * (1 + 0.01 * GC.sLvl(s, 'Instruction')) * GC.legacyMult(s);
    },
    speedUpSec(s) { return C().training.speedUpBase * (1 + GC.up(s, 'trainSpeedUp')); },
    tavernIncome(s) {
      if (!GC.isUnlocked(s, 'tavern')) return 0;
      const patrons = GC.calc.tavernPatrons(s);
      return patrons * C().tavernBaseIncome * Math.pow(2.2, Math.max(0, s.tier - 2)) * (1 + 0.25 * GC.up(s, 'tavernAle')) *
        (1 + 0.01 * GC.sLvl(s, 'Hospitality')) * (1 + GC.assignBonus(s, 'tavern') + GC.assignPowerPct(s, 'tavern', 'tavern')) * GC.legacyMult(s);
    },
    tavernPatrons(s) { return 4 + 2 * GC.up(s, 'tavernTables'); },
    passiveGps(s) { return GC.calc.donationRate(s) + GC.calc.tavernIncome(s); },
    jobSlots(s) { return C().jobBoard.baseSlots + GC.up(s, 'jobSlots'); },
    jobTimeMult(s) { return Math.pow(0.92, GC.up(s, 'jobSpeed')); },
    jobPayMult(s) {
      return Math.pow(C().jobBoard.tierGoldMult, Math.max(0, s.tier - 1)) * (1 + 0.01 * GC.sLvl(s, 'Leadership')) *
        (1 + GC.assignBonus(s, 'jobBoard') + GC.assignPowerPct(s, 'jobBoard', 'jobPay')) * (1 + GC.buffPct(s, 'gold')) * GC.legacyMult(s);
    },
    rosterCap(s) { return C().hero.rosterBase + 2 * GC.up(s, 'rosterSize'); },
    hireCost(s) { const n = s.hired.length; return Math.round(C().hero.hireBase + C().hero.hireScale * Math.pow(n, C().hero.hirePow)); },
    invSlots(s) { return 20 + 6 * GC.up(s, 'invSlots'); },
    stackLimit(s) { return Math.round(500 * Math.pow(1.5, GC.up(s, 'stackSize'))); },
    vaultSlots(s) { return 30 + 10 * GC.up(s, 'vaultSlots'); },
    hallLevel(s) { return GC.isUnlocked(s, 'heroTraining') ? 1 + GC.up(s, 'hallLevel') : 0; },
    hallSlots(s) { return 2 + GC.up(s, 'hallSlots'); },
    hallXp(s) {
      return 12 * Math.pow(1.7, GC.calc.hallLevel(s) - 1) * (1 + GC.assignBonus(s, 'heroTraining') + GC.assignPowerPct(s, 'heroTraining', 'hallXp'));
    },
    expSlots(s) { return 1 + GC.up(s, 'expSlots'); },
    transSlots(s) { return 1 + GC.up(s, 'transSlots'); },
    transSpeed(s) {
      return (1 / Math.pow(0.9, GC.up(s, 'transSpeed'))) * (1 + 0.01 * GC.sLvl(s, 'Craftsmanship')) *
        (1 + GC.assignBonus(s, 'transmutation') + GC.assignPowerPct(s, 'transmutation', 'transSpeed'));
    },
    infirmaryMult(s) { return Math.max(0.25, 1 - GC.assignBonus(s, 'infirmary') - GC.assignPowerPct(s, 'infirmary', 'infirmary')); },
    warRoomMult(s) { return Math.max(0.5, 1 - GC.assignBonus(s, 'warRoom') * 0.5 - GC.assignPowerPct(s, 'warRoom', 'warRoom')); },
    storeDiscount(s) { return 1 - Math.min(0.2, 0.0025 * GC.sLvl(s, 'Commerce')); },
    sellMult(s) { return 1 + 0.005 * GC.sLvl(s, 'Commerce'); },
    upgradeCost(s, def, lvl) {
      lvl = lvl === undefined ? GC.up(s, def.id) : lvl;
      const gold = Math.round(def.gold * Math.pow(def.scale, lvl) * GC.calc.storeDiscount(s));
      const mats = {};
      if (def.mats) for (const id in def.mats) mats[id] = def.mats[id] * (lvl + 1);
      return { gold, mats };
    },
    salaryTotal(s) {
      let t = 0;
      for (const id of s.hired) { const h = s.heroes[id]; if (h) t += GC.Heroes.salary(h); }
      return t;
    },
    tierReq(s) { return GC.GUILD_TIERS[s.tier + 1] || null; },
    prestigeLegacy(s) { return Math.floor(Math.sqrt(s.lifetimeGold / 1e7)); }
  };

  GC.tavernRenown = (s) => (GC.isUnlocked(s, 'tavern') ? 6 * Math.log2(1 + GC.calc.tavernPatrons(s)) * (1 + 0.01 * GC.sLvl(s, 'Hospitality')) : 0);

  // ------------------------------------------------------------ save / load
  GC.Save = {
    key: (slot) => GC.SAVE_PREFIX + slot,
    write(s) {
      try {
        s.meta.lastSave = Date.now();
        localStorage.setItem(GC.Save.key(s.meta.slot), JSON.stringify(s));
        return true;
      } catch (e) { console.warn('save failed', e); return false; }
    },
    read(slot) {
      try {
        const raw = localStorage.getItem(GC.Save.key(slot));
        if (!raw) return null;
        return GC.migrate(JSON.parse(raw));
      } catch (e) { console.warn('load failed', e); return null; }
    },
    summary(slot) {
      const s = GC.Save.read(slot);
      if (!s) return null;
      return { guildName: s.meta.guildName, master: s.meta.masterName, tier: GC.GUILD_TIERS[s.tier].short, day: s.day, gold: s.gold, heroes: s.hired.length, lastSave: s.meta.lastSave, cosmetics: s.cosmetics };
    },
    remove(slot) { try { localStorage.removeItem(GC.Save.key(slot)); } catch (e) { /* ignore */ } },
    exportString(s) { return btoa(unescape(encodeURIComponent(JSON.stringify(s)))); },
    importString(str, slot) {
      const s = GC.migrate(JSON.parse(decodeURIComponent(escape(atob(str.trim())))));
      s.meta.slot = slot;
      return s;
    }
  };
})(window.GC);
