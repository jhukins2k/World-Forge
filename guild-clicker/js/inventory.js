// Guild Clicker — inventory, vault, item instances
(function (GC) {
  'use strict';
  const U = GC.U;
  const I = {};

  I.newItem = function (baseId, rarity) {
    const b = GC.ITEMS[baseId];
    const r = rarity === undefined ? b.rarity : rarity;
    const it = { uid: U.uid(), baseId, rarity: r, up: 0, xse: [], xpwr: [] };
    I.rollExtras(it);
    return it;
  };
  I.rollExtras = function (it) {
    const R = GC.RARITIES[it.rarity];
    const base = GC.ITEMS[it.baseId];
    const pool = Object.keys(GC.EFFECTS).filter((id) => !(base.se || []).includes(id) && !it.xse.includes(id));
    while (it.xse.length < R.extraSE && pool.length) {
      const i = Math.floor(Math.random() * pool.length);
      it.xse.push(pool.splice(i, 1)[0]);
    }
    if (R.extraPWR && it.xpwr.length < R.extraPWR) {
      const pp = Object.keys(GC.POWERS).filter((p) => GC.POWERS[p].ctx === 'quest' && !(base.pwr || []).includes(p));
      it.xpwr.push(U.pick(pp));
    }
  };

  // slot usage: each item instance and each non-empty stack takes one slot
  I.used = (box) => box.items.length + Object.keys(box.stacks).filter((k) => box.stacks[k] > 0).length;
  I.free = (s) => GC.calc.invSlots(s) - I.used(s.inventory);
  I.vaultFree = (s) => GC.calc.vaultSlots(s) - I.vaultUsed(s);
  // vault: equal items stack together, so count distinct groups
  I.vaultUsed = function (s) {
    const groups = new Set(s.vault.items.map(I.groupKey));
    return groups.size + Object.keys(s.vault.stacks).filter((k) => s.vault.stacks[k] > 0).length;
  };
  I.groupKey = (it) => it.baseId + ':' + it.rarity + ':' + (it.up || 0) + ':' + (it.xse || []).join(',') + ':' + (it.xpwr || []).join(',');
  I.vaultFits = (s, it) => s.vault.items.some((x) => I.groupKey(x) === I.groupKey(it)) || I.vaultFree(s) > 0;

  I.count = (s, id) => (s.inventory.stacks[id] || 0);
  I.countAll = (s, id) => (s.inventory.stacks[id] || 0) + (s.vault.stacks[id] || 0);

  // Add material to inventory respecting slots & stack limits. Returns amount actually added.
  I.addMat = function (s, id, qty) {
    const st = s.inventory.stacks;
    const limit = GC.calc.stackLimit(s);
    const have = st[id] || 0;
    if (have === 0 && I.free(s) <= 0) return 0;
    const add = Math.max(0, Math.min(qty, limit - have));
    if (add > 0) st[id] = have + add;
    return add;
  };
  I.addItem = function (s, it) {
    if (I.free(s) <= 0) return false;
    s.inventory.items.push(it);
    return true;
  };
  // spend materials, inventory first then vault
  I.hasMats = function (s, mats) {
    for (const id in mats) if (I.countAll(s, id) < mats[id]) return false;
    return true;
  };
  I.spendMats = function (s, mats) {
    if (!I.hasMats(s, mats)) return false;
    for (const id in mats) {
      let need = mats[id];
      const inv = s.inventory.stacks[id] || 0;
      const a = Math.min(inv, need);
      s.inventory.stacks[id] = inv - a; need -= a;
      if (s.inventory.stacks[id] <= 0) delete s.inventory.stacks[id];
      if (need > 0) {
        s.vault.stacks[id] -= need;
        if (s.vault.stacks[id] <= 0) delete s.vault.stacks[id];
      }
    }
    return true;
  };
  I.canAfford = function (s, cost) {
    return s.gold >= (cost.gold || 0) && I.hasMats(s, cost.mats || {});
  };
  I.pay = function (s, cost) {
    if (!I.canAfford(s, cost)) return false;
    s.gold -= (cost.gold || 0);
    I.spendMats(s, cost.mats || {});
    return true;
  };

  I.sellPrice = function (s, it) {
    const b = GC.ITEMS[it.baseId];
    return Math.round(b.value * GC.RARITIES[it.rarity].sell * (1 + 0.25 * (it.up || 0)) * GC.calc.sellMult(s));
  };
  I.matSellPrice = (s, id) => GC.MATERIALS[id].value * GC.calc.sellMult(s);

  I.upgradeCost = function (s, it) {
    const b = GC.ITEMS[it.baseId], R = GC.RARITIES[it.rarity];
    const lvl = it.up || 0;
    const gold = Math.round(b.value * R.up * 1.5 * Math.pow(1.8, lvl));
    const mats = {};
    if (lvl >= 0) mats['0000101'] = 4 + lvl * 3;
    if (lvl >= 1) mats['0000109'] = lvl;
    if (lvl >= 3) mats['0000108'] = lvl * 2;
    if (lvl >= 4) mats['0000111'] = 1;
    return { gold, mats };
  };
  I.breakthroughCost = function (s, it) {
    const b = GC.ITEMS[it.baseId], R = GC.RARITIES[it.rarity];
    return { gold: Math.round(b.value * R.up * 5), mats: { '0000108': 2 + it.rarity * 3 } };
  };
  // find a duplicate (same base & rarity) in inventory, excluding uid
  I.findDuplicate = function (s, it) {
    return s.inventory.items.find((x) => x.uid !== it.uid && x.baseId === it.baseId && x.rarity === it.rarity) || null;
  };

  // locate an item by uid anywhere: {where:'inv'|'vault'|'hero', it, hero, slot, index}
  I.locate = function (s, uid) {
    let i = s.inventory.items.findIndex((x) => x.uid === uid);
    if (i >= 0) return { where: 'inv', it: s.inventory.items[i], index: i };
    i = s.vault.items.findIndex((x) => x.uid === uid);
    if (i >= 0) return { where: 'vault', it: s.vault.items[i], index: i };
    for (const id in s.heroes) {
      const h = s.heroes[id];
      for (const k in h.equip) if (h.equip[k] && h.equip[k].uid === uid) return { where: 'hero', it: h.equip[k], hero: h, slot: k };
    }
    return null;
  };

  // Rolls a dungeon item. rw = rarity weights, rare = rare-find fraction bonus
  I.rollDrop = function (s, dungeon, rare) {
    const pool = Object.keys(GC.ITEMS).filter((id) => GC.ITEMS[id].tier <= Math.ceil(dungeon.tier * 1.0) + 1);
    const baseId = U.pick(pool);
    let r = U.weighted(dungeon.rw.map((w, i) => ({ i, w }))).i;
    r = Math.max(r, GC.ITEMS[baseId].rarity);
    // rare find: chance to step up rarity, can chain
    while (r < 4 && U.chance(rare)) r++;
    return I.newItem(baseId, Math.min(4, r));
  };

  I.itemSummary = function (it) {
    const b = GC.ITEMS[it.baseId];
    const parts = [];
    for (const k of ['mig', 'dex', 'int', 'vit', 'res']) {
      const v = GC.Heroes.itemStat(it, k);
      if (v) parts.push('+' + Math.round(v) + ' ' + k.toUpperCase());
    }
    return parts.join(', ');
  };
  I.displayName = (it) => GC.ITEMS[it.baseId].name + (it.up ? ' +' + it.up : '');

  GC.Inv = I;
})(window.GC);
