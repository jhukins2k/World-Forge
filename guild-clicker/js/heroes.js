// Guild Clicker — hero generation, stats, powers, effects, promotion
(function (GC) {
  'use strict';
  const U = GC.U, C = () => GC.CONFIG;
  const STAT_KEYS = ['mig', 'dex', 'int', 'vit', 'res'];

  const H = {};

  // ------------------------------------------------------------ names
  H.genName = function () {
    const N = GC.NAMES, w = C().heroGen.nameWords;
    const r = U.weighted([{ n: 1, w: w[0] }, { n: 2, w: w[1] }, { n: 3, w: w[2] }]).n;
    if (r === 1) return U.pick(N.code);
    if (r === 2) return U.chance(0.15) ? U.pick(N.first) + ' ' + U.pick(N.code) : U.pick(N.first) + ' ' + U.pick(N.last);
    return U.pick(N.first) + ' ' + U.pick(N.middle) + ' ' + U.pick(N.last);
  };
  H.npcName = () => U.pick(GC.NAMES.npcFirst) + ' ' + U.pick(GC.NAMES.npcLast);

  // ------------------------------------------------------------ stats
  H.genStats = function (gradeId, mode) {
    const g = GC.grade(gradeId);
    const budget = g.budget || 30, minS = g.minStat || 2, soft = g.softCap || 11;
    const st = { mig: minS, dex: minS, int: minS, vit: minS, res: minS };
    let arch = 'N';
    if (mode === 'flat') {
      for (const k of STAT_KEYS) st[k] = U.randInt(minS, soft + 2);
    } else {
      let weights = { mig: 1, dex: 1, int: 1, vit: 1, res: 1 };
      if (mode !== 'pure') {
        const a = U.weighted(GC.ARCH_WEIGHTS);
        weights = a.weights;
      }
      let pts = budget - minS * 5;
      let guard = 0;
      while (pts > 0 && guard++ < 1000) {
        const k = U.weighted(STAT_KEYS.map((x) => ({ k: x, w: weights[x] }))).k;
        const cost = st[k] >= soft ? 2 : 1;           // above soft cap costs double
        if (cost > pts) { if (pts === 1 && st[k] >= soft) continue; }
        st[k] += 1; pts -= cost;
      }
    }
    arch = H.archOf(st);
    return { stats: st, arch };
  };
  H.archOf = function (st) {
    const best = Math.max(st.mig, st.dex, st.int);
    const total = st.mig + st.dex + st.int;
    if (best < total * 0.38) return 'N';
    if (best === st.mig) return 'M';
    if (best === st.dex) return 'R';
    return 'I';
  };

  H.genJobSkills = function () {
    const out = {};
    const t = C().jobSkillWeights;
    for (const sk of GC.JOB_SKILLS) {
      out[sk] = U.weighted(t.map((w, i) => ({ i, w }))).i;
    }
    return out;
  };

  // ------------------------------------------------------------ costume (layered portrait)
  H.genCostume = function (arch) {
    const costume = {};
    let chosenSet = null;
    const order = U.shuffle(GC.COSTUME_SLOTS.filter((x) => x !== 'head'));
    costume.head = U.weighted(GC.COSTUMES.head, (c) => c.w || 1).id;
    for (const slot of order) {
      const list = GC.COSTUMES[slot];
      const pick = U.weighted(list, (c) => {
        let w = c.w || 1;
        const a = GC.costumeArch(c.id);
        if (a === arch) w *= 3;
        else if (a !== 'N' && arch !== 'N') w *= 0.5;
        if (c.set) {
          w *= 0.35;
          if (chosenSet && c.set === chosenSet) w *= 25; // set pieces pull each other
        }
        return w;
      });
      costume[slot] = pick.id;
      if (pick.set && !chosenSet) chosenSet = pick.set;
    }
    return costume;
  };
  H.genColors = function () {
    const hair = U.weighted(GC.HAIR_COLORS);
    const shirtH = U.randInt(0, 359);
    const shirt = [shirtH, U.randRange(0.35, 0.7), U.randRange(0.5, 0.85)];
    const pants = [shirtH + U.randInt(-15, 15), shirt[1] * 0.8, shirt[2] * 0.6];
    const shoeMode = U.pick(['match', 'dark', 'comp']);
    let shoes;
    if (shoeMode === 'match') shoes = [shirtH, shirt[1], shirt[2] * 0.7];
    else if (shoeMode === 'dark') shoes = [U.randInt(15, 35), 0.4, 0.25];
    else shoes = [shirtH + 180, U.randRange(0.35, 0.6), U.randRange(0.35, 0.6)];
    return {
      skin: U.randInt(0, GC.SKIN_TONES.length - 1),
      hair: [hair.h, hair.s, hair.v],
      shirt, pants, shoes,
      accent: [U.randInt(0, 359), 0.55, 0.7]
    };
  };
  H.setInfo = function (h) {
    const counts = {};
    for (const slot of GC.COSTUME_SLOTS) {
      const c = GC.COSTUMES[slot].find((x) => x.id === h.costume[slot]);
      if (c && c.set) counts[c.set] = (counts[c.set] || 0) + 1;
    }
    for (const id in counts) if (counts[id] >= GC.SETS[id].pieces) return { id, name: GC.SETS[id].name, complete: true };
    return null;
  };

  // ------------------------------------------------------------ create
  H.create = function (s, opts) {
    opts = opts || {};
    const gradeId = opts.grade || 'Normal';
    const mode = s.settings.genMode || C().heroGen.mode;
    const { stats, arch } = H.genStats(gradeId, mode);
    const h = {
      id: U.heroId((id) => !!s.heroes[id]),
      name: H.genName(),
      grade: gradeId, level: 0, xp: 0,
      base: stats, gradeMult: 1, arch,
      skills: H.genJobSkills(),
      powers: [],
      costume: H.genCostume(arch),
      colors: H.genColors(),
      jobsDone: 0, pendingReturn: false, hired: false,
      busy: null, injured: 0, inactive: false, owed: 0,
      equip: { weapon: null, ring: null, trinket: null, rune: null },
      tempBuffs: [], curse: 0, protected: false, special: false, created: s.day
    };
    // starting powers (don't always fill)
    const slots = GC.grade(gradeId).powerSlots;
    for (let i = 0; i < slots; i++) if (U.chance(C().heroGen.powerFillChance)) H.rollPower(h);
    s.heroes[h.id] = h;
    return h;
  };

  H.createSpecial = function (s, def) {
    const h = {
      id: def.id, name: def.name, grade: 'Special', level: 1, xp: 0,
      base: Object.assign({}, def.base), gradeMult: 1, arch: def.arch,
      skills: Object.assign(H.genJobSkills(), def.skills),
      powers: def.powers.slice(),
      costume: Object.assign({}, def.costume),
      colors: Object.assign(H.genColors(), { skin: def.colors.skin, hair: def.colors.hair }),
      jobsDone: 3, pendingReturn: false, hired: false,
      busy: null, injured: 0, inactive: false, owed: 0,
      equip: { weapon: null, ring: null, trinket: null, rune: null },
      tempBuffs: [], curse: 0, protected: false, special: true, blurb: def.blurb, created: s.day
    };
    s.heroes[h.id] = h;
    s.specialsSeen.push(def.id);
    return h;
  };

  // ------------------------------------------------------------ powers
  H.powerSlots = (h) => GC.grade(h.grade).powerSlots;
  H.rollPower = function (h) {
    if (h.powers.length >= H.powerSlots(h)) return null;
    const pool = Object.keys(GC.POWERS).filter((id) => !h.powers.includes(id));
    if (!pool.length) return null;
    const id = U.weighted(pool.map((id) => ({ id, w: GC.POWERS[id].w }))).id;
    h.powers.push(id);
    return id;
  };
  H.allPowers = function (h) {
    const out = h.powers.slice();
    for (const k in h.equip) {
      const it = h.equip[k];
      if (!it) continue;
      const base = GC.ITEMS[it.baseId];
      for (const p of (base.pwr || [])) if (!out.includes(p)) out.push(p);
      for (const p of (it.xpwr || [])) if (!out.includes(p)) out.push(p);
    }
    return out;
  };
  H.formula = function (p, x) {
    switch (p.formula) {
      case 'linear': return p.base + p.k * x;
      case 'exponential': return p.base * Math.pow(1 + p.k, x / 10);
      case 'logarithmic': return p.base + p.k * Math.log(1 + x);
      case 'threshold': return x >= p.t ? p.hi : p.base;
      case 'percentage': return p.base * x / 100;
      default: return p.base;
    }
  };
  // synergyHas: optional fn(seId) → bool (e.g. the party has the SE)
  H.powerValue = function (s, h, pid, synergyHas) {
    const p = GC.POWERS[pid];
    if (!p) return 0;
    let v = H.formula(p, H.stat(s, h, p.stat));
    v = Math.min(p.cap, v);
    const has = synergyHas || ((se) => H.allEffects(h).includes(se));
    if (p.syn && has(p.syn)) v *= 1.25;
    return Math.round(v * 10) / 10;
  };
  H.powerDesc = (s, h, pid) => GC.POWERS[pid].desc.replace('{v}', H.powerValue(s, h, pid));

  // ------------------------------------------------------------ effects
  H.allEffects = function (h) {
    const out = [];
    for (const k in h.equip) {
      const it = h.equip[k];
      if (!it) continue;
      out.push(...(GC.ITEMS[it.baseId].se || []), ...(it.xse || []));
    }
    return out;
  };

  // ------------------------------------------------------------ stats
  H.levelMult = (h) => 1 + C().hero.levelStatGrowth * Math.max(0, h.level - 1);
  H.baseStat = (h, k) => h.base[k] * h.gradeMult * H.levelMult(h);
  H.itemStat = function (it, k) {
    const b = GC.ITEMS[it.baseId];
    const v = (b.stats[k] || 0) * GC.RARITIES[it.rarity].stat * (1 + 0.12 * (it.up || 0));
    return v;
  };
  H.stat = function (s, h, k) {
    if (!h) return 0;
    let flat = 0;
    const pctBySe = {};
    const effs = H.allEffects(h);
    for (const slot in h.equip) { const it = h.equip[slot]; if (it) flat += H.itemStat(it, k); }
    const flatBySe = {};
    for (const id of effs) {
      const e = GC.EFFECTS[id];
      if (!e) continue;
      if (e.type === 1 && (e.stat === k || e.stat === 'all')) {
        if (e.mode === 'flat') (flatBySe[id] = flatBySe[id] || []).push(e.value);
        else (pctBySe[id] = pctBySe[id] || []).push(e.value);
      }
      if (e.type === 3 && e.cond === 'level' && h.level >= e.arg) (pctBySe[id] = pctBySe[id] || []).push(e.value);
    }
    for (const id in flatBySe) flat += U.stackDR(flatBySe[id], GC.EFFECTS[id].dr || C().effectDR);
    let pct = 0;
    for (const id in pctBySe) pct += U.stackDR(pctBySe[id], GC.EFFECTS[id].dr || C().effectDR);
    for (const b of (h.tempBuffs || [])) pct += b.value;
    if (h.curse > 0) pct -= 15;
    return Math.max(1, Math.round((H.baseStat(h, k) + flat) * (1 + pct / 100)));
  };
  H.stats = function (s, h) { const o = {}; for (const k of STAT_KEYS) o[k] = H.stat(s, h, k); return o; };
  H.power = function (s, h) {
    const st = H.stats(s, h);
    return Math.round(st.mig + st.dex + st.int + 0.75 * (st.vit + st.res));
  };
  H.totalStats = function (s, h) { const st = H.stats(s, h); return st.mig + st.dex + st.int + st.vit + st.res; };
  H.archName = (h) => GC.ARCHETYPES[h.arch].name;

  // ------------------------------------------------------------ xp & leveling
  H.xpToNext = (h) => Math.round(C().hero.xpBase * Math.pow(C().hero.xpGrowth, Math.max(0, h.level - 1)));
  H.atCap = (h) => h.level >= GC.grade(h.grade).maxLv;
  H.addXp = function (s, h, xp) {
    if (!h.hired) return 0;
    let gained = 0;
    h.xp += xp;
    while (!H.atCap(h) && h.xp >= H.xpToNext(h)) {
      h.xp -= H.xpToNext(h);
      h.level++;
      gained++;
    }
    if (H.atCap(h)) h.xp = Math.min(h.xp, H.xpToNext(h));
    if (gained) {
      GC.feed(s, `${h.name} reached level ${h.level}${H.atCap(h) && h.grade !== 'Special' && h.grade !== 'Diamond' ? ' — ready for promotion!' : ''}`, 'hero', H.atCap(h));
      GC.bump(s);
    }
    return gained;
  };

  // ------------------------------------------------------------ promotion
  H.nextGrade = function (h) {
    if (h.grade === 'Special' || h.grade === 'Normal') return null;
    const i = GC.gradeIndex(h.grade);
    const n = GC.GRADES[i + 1];
    return n && n.id !== 'Special' ? n : null;
  };
  H.promoCheck = function (s, h) {
    const n = H.nextGrade(h);
    if (!n) return { ok: false, why: 'Max grade' };
    if (!H.atCap(h)) return { ok: false, why: `Reach level ${GC.grade(h.grade).maxLv}` };
    if (GC.calc.hallLevel(s) < n.promo.hall) return { ok: false, why: `Hero Training Hall level ${n.promo.hall} required` };
    return { ok: true, cost: n.promo, next: n };
  };
  H.promote = function (s, h) {
    const n = H.nextGrade(h);
    h.grade = n.id;
    h.gradeMult *= C().hero.promoteStatMult;
    h.level += 1;
    h.xp = 0;
    let pw = null;
    if (U.chance(C().hero.promotePowerChance)) pw = H.rollPower(h);
    GC.addRenown(s, 5 * GC.gradeIndex(n.id));
    GC.feed(s, `${h.name} was promoted to ${n.id}!${pw ? ' New power: ' + GC.POWERS[pw].name : ''}`, 'hero', true);
    if (n.id === 'Steel') s.hintQueue = 'salary';
    return pw;
  };

  // ------------------------------------------------------------ salary
  H.salary = function (h) {
    const g = GC.grade(h.grade);
    if (h.grade === 'Special') return h.level >= 11 ? g.salary : 0;
    return g.salary;
  };

  // ------------------------------------------------------------ availability
  H.unavailableReason = function (s, h) {
    if (h.inactive) return 'Inactive (unpaid)';
    if (h.injured > 0) return 'Injured ' + U.fmtTime(h.injured);
    if (h.busy === 'expedition') return 'On expedition';
    if (h.busy === 'training') return 'In Hero Training';
    if (h.busy === 'job') return 'On a job';
    for (const k in s.assignments) if (s.assignments[k] === h.id) return 'Assigned: ' + GC.ASSIGNMENTS[k].name;
    return null;
  };
  H.assignmentOf = function (s, h) {
    for (const k in s.assignments) if (s.assignments[k] === h.id) return k;
    return null;
  };

  GC.Heroes = H;
})(window.GC);
