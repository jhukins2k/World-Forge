// Guild Clicker — databases & config. Everything here is meant to be editable
// (Settings → Editor exposes CONFIG at runtime).
(function (GC) {
  'use strict';

  // ---------------------------------------------------------------- CONFIG
  GC.CONFIG = {
    dayLengthSec: 300,          // one in-game day = 5 real minutes
    autosaveSec: 15,
    offlineCapHours: 12,
    clickBase: 1,
    donation: { baseRate: 0.4, baseCap: 60 },
    training: { speedUpBase: 0.5 },
    jobBoard: {
      baseSlots: 3, offersPerSlot: 5,
      pendingReturnChance: 0.5,     // chance a hero who just finished is flagged "pending return"
      dailyReturnChance: 0.3,       // daily chance a non-returning prospect becomes available again
      weightTwoQuest: 30, weightOneQuest: 25,
      newHeroBase: 70, newHeroShrinkPerHero: 4, newHeroFloor: 12,
      maxProspects: 30,
      tierGoldMult: 2.4             // job gold × tierGoldMult^(guildTier-1)
    },
    heroGen: {
      mode: 'weighted',             // weighted | pure | flat
      nameWords: [5, 68, 27],       // 1 / 2 / 3 word name weights
      powerFillChance: 0.55,        // chance each starting power slot fills
      specialChance: 1 / 1200       // pet-drop style roll when a brand new hero appears
    },
    // independent roll table for each job skill (index = level)
    jobSkillWeights: [30, 25, 18, 11, 7, 4, 2.5, 1.3, 0.7, 0.35, 0.15],
    hero: {
      xpBase: 30, xpGrowth: 1.25,   // xp to next = base × growth^(level-1)
      levelStatGrowth: 0.07,        // +7% base stats per level
      promoteStatMult: 1.3,
      promotePowerChance: 0.7,
      hireBase: 100, hireScale: 75, hirePow: 1.6,
      rosterBase: 4,
      injuryBaseChance: 0.55
    },
    salaryStartsAt: 'Steel',
    effectDR: 0.7,                  // default diminishing-returns factor
    renownLogMult: 10,              // dynamic renown = mult × log10(1 + lifetime gold)
    hallSessionSec: 45,
    tavernBaseIncome: 0.5,
    prestigeHeroCost: 1e8
  };

  // ---------------------------------------------------------------- GRADES
  // Normal = prospects who haven't been hired. Special = hand-authored heroes.
  GC.GRADES = [
    { id: 'Normal',  minLv: 0,  maxLv: 0,  budget: 24, softCap: 9,  minStat: 2, powerSlots: 1, salary: 0,    color: '#8a7f6e' },
    { id: 'Bronze',  minLv: 1,  maxLv: 5,  budget: 30, softCap: 11, minStat: 2, powerSlots: 2, salary: 0,    color: '#a8693a' },
    { id: 'Iron',    minLv: 6,  maxLv: 10, budget: 0,  powerSlots: 4, salary: 0,    color: '#6e7277', promo: { gold: 2500,   mats: { '0000103': 8, '0000101': 25 }, hall: 1 } },
    { id: 'Steel',   minLv: 11, maxLv: 15, budget: 0,  powerSlots: 5, salary: 60,   color: '#5b7a93', promo: { gold: 30000,  mats: { '0000109': 15, '0000102': 40 }, hall: 2 } },
    { id: 'Mithril', minLv: 16, maxLv: 20, budget: 0,  powerSlots: 6, salary: 250,  color: '#4f9a9a', promo: { gold: 300000, mats: { '0000109': 40, '0000107': 15 }, hall: 3 } },
    { id: 'Gold',    minLv: 21, maxLv: 25, budget: 0,  powerSlots: 7, salary: 900,  color: '#c49a2c', promo: { gold: 3e6,    mats: { '0000111': 10, '0000108': 60 }, hall: 4 } },
    { id: 'Diamond', minLv: 26, maxLv: 30, budget: 0,  powerSlots: 9, salary: 3500, color: '#6fb7d6', promo: { gold: 3e7,    mats: { '0000111': 40, '0000112': 5 },  hall: 5 } },
    { id: 'Special', minLv: 1,  maxLv: 30, budget: 0,  powerSlots: 99, salary: 400, color: '#b04a7a' }
  ];
  GC.gradeIndex = (id) => GC.GRADES.findIndex((g) => g.id === id);
  GC.grade = (id) => GC.GRADES[GC.gradeIndex(id)];

  GC.STATS = [
    { key: 'mig', name: 'Might',        short: 'MIG', desc: 'Melee power' },
    { key: 'dex', name: 'Dexterity',    short: 'DEX', desc: 'Ranged power' },
    { key: 'int', name: 'Intelligence', short: 'INT', desc: 'Magic power' },
    { key: 'vit', name: 'Vitality',     short: 'VIT', desc: 'Health' },
    { key: 'res', name: 'Resolve',      short: 'RES', desc: 'Defense' }
  ];

  GC.ARCHETYPES = {
    M: { name: 'Melee',   stat: 'mig', weak: 'melee' },
    R: { name: 'Ranged',  stat: 'dex', weak: 'ranged' },
    I: { name: 'Magic',   stat: 'int', weak: 'magic' },
    N: { name: 'Neutral', stat: null,  weak: null }
  };

  // Weighted-archetype stat weights
  GC.ARCH_WEIGHTS = [
    { id: 'M', w: 30, weights: { mig: 5, dex: 1.5, int: 0.8, vit: 2.5, res: 2.5 } },
    { id: 'R', w: 30, weights: { mig: 1.5, dex: 5, int: 1.2, vit: 2, res: 1.5 } },
    { id: 'I', w: 30, weights: { mig: 0.8, dex: 1.2, int: 5, vit: 1.5, res: 2 } },
    { id: 'N', w: 10, weights: { mig: 2, dex: 2, int: 2, vit: 2, res: 2 } }
  ];

  GC.JOB_SKILLS = ['Chef', 'Artisan', 'Physician', 'Alchemy', 'Tactics', 'Scouting', 'Hunting', 'Fishing', 'Gathering'];

  // ---------------------------------------------------------------- NAMES
  GC.NAMES = {
    first: ('Kaito Mirai Rook Juno Sora Ren Hana Izzy Tomo Kira Nova Dex Aiko Brecken Cass Ezra Fen Haru Iris Jax Koa Lumi Maddox Nami ' +
      'Ozzy Pax Quill Rhea Saki Taro Uma Vale Wren Yuki Zane Asher Blythe Cyra Daku Emi Finch Gale Hikari Ivo Jin Kenji Lark Mako Noor ' +
      'Oren Piper Remy Shou Tess Vivi Yori Zia Arlo Bex Colt Delia Enzo Fumi Gin Hollis Isla Juniper Kai Lio Mei Nico Odette Riku Sable ' +
      'Tadashi Ume Wynn Aya Bodhi Calla Dario Elio Faye Greer Hiro Imani Jett Keiko Leif Mina Niko Orla Perrin Rio Suki Tobias Viggo Yara').split(' '),
    middle: 'Ray Lee Mae Jun Rose Kai Sol Bree Ash Fox Jay Lux Max Sky Bo Cai Elle Hope Kit Wren Blaze Storm Dawn Echo'.split(' '),
    last: ('Ashgrove Blackwood Cinderfall Dawnshield Embervale Frostwick Greymantle Hollowell Ironside Kurogane Midorikawa Nightingale ' +
      'Oakhart Quickwater Ravensworth Stormcrow Thornbury Umbrafield Vantablade Whitlock Yamabuki Zephyrine Akagawa Brightforge Coldharbor ' +
      'Duskmere Fairwind Goldleaf Hayashi Ishikawa Kestrel Lockridge Moonfall Northcott Okonkwo Redfern Sakamoto Silverbrook Takahashi ' +
      'Underhill Valdez Wolfsbane Yoshida Brennan Castellan Drake Everhart Halloway Marlowe Novak Sterling Vance Hoshino Fujimori Calloway').split(' '),
    code: ('Gearhead Nightjar Vexa Overclock Brimstone Ricochet Lodestar Kinetic Hailstorm Sparrowhawk Quicksilver Bulwark Afterglow ' +
      'Riptide Cinder Wraith Tempest Pinwheel Stonewall Vesper Echo Mirage Halcyon Rampart Flint Glitch Torque Paradox Undertow Static ' +
      'Zenith Thistle Blackjack Comet Dynamo Fathom Gambit Lantern Monsoon Ironclad Shrapnel Voltaic Marrow Sundial').split(' '),
    npcFirst: ('Agatha Bertram Clementine Dorian Edwina Fergus Gertrude Horace Imelda Jasper Lavinia Mortimer Nell Osric Prudence Quentin ' +
      'Rosalind Silas Tabitha Ulric Wilhelmina Yorick Ambrose Beatrix Cuthbert Delphine Ebenezer Florence Godfrey Hester Mabel Percival').split(' '),
    npcLast: ('Applebottom Brindlewick Copperpot Dimblethorn Elderberry Fiddlesworth Gristlemoor Hobbleton Inkwell Juniperbush Kettleby ' +
      'Larkspur Mudwhistle Nettlebed Oddsock Puddingstone Quibble Rumbleshanks Snodgrass Tumbleweed Underfoot Vinegar Wobblesworth Yarrow ' +
      'Bramblecote Cobbleworth Dunderhead Featherstone Greenhill Hopscotch').split(' ')
  };

  // ---------------------------------------------------------------- SPECIAL HEROES (hand-authored)
  GC.SPECIAL_HEROES = [
    { id: 'SPCAELA', name: 'Aela of the Thousand Arrows', arch: 'R', base: { mig: 14, dex: 34, int: 10, vit: 16, res: 14 },
      skills: { Scouting: 9, Hunting: 8 }, powers: ['PWR000020', 'PWR000002', 'PWR000007'],
      costume: { head: 'N0002', hair: 'SR0001', face: 'N0201', facc: 'N0300', beard: 'N0400', shirt: 'SR0002', pants: 'SR0003', shoes: 'SR0004' },
      colors: { skin: 2, hair: [28, 0.65, 0.45] }, blurb: 'A ranger whose arrows are said to never touch the ground.' },
    { id: 'SPBRAMM', name: 'Old Bramm Ironbelly', arch: 'M', base: { mig: 36, dex: 8, int: 6, vit: 30, res: 26 },
      skills: { Chef: 10, Tactics: 6 }, powers: ['PWR000009', 'PWR000021', 'PWR000014'],
      costume: { head: 'N0003', hair: 'N0105', face: 'N0205', facc: 'M0301', beard: 'M0401', shirt: 'SM0002', pants: 'SM0003', shoes: 'SM0004' },
      colors: { skin: 4, hair: [10, 0.1, 0.92] }, blurb: 'Retired champion. Still cooks better than he fights, and he fights like a landslide.' },
    { id: 'SPSELIN', name: 'Selindra Starweaver', arch: 'I', base: { mig: 6, dex: 12, int: 40, vit: 14, res: 22 },
      skills: { Alchemy: 10, Physician: 6 }, powers: ['PWR000019', 'PWR000003', 'PWR000015'],
      costume: { head: 'N0002', hair: 'SI0001', face: 'N0204', facc: 'I0301', beard: 'N0400', shirt: 'SI0002', pants: 'SI0003', shoes: 'SI0004' },
      colors: { skin: 1, hair: [210, 0.25, 0.95] }, blurb: 'Wove a constellation once, just to win an argument.' },
    { id: 'SPDUSTY', name: 'Dusty', arch: 'N', base: { mig: 22, dex: 22, int: 22, vit: 22, res: 22 },
      skills: { Gathering: 10, Fishing: 10, Hunting: 6 }, powers: ['PWR000008', 'PWR000022', 'PWR000017'],
      costume: { head: 'N0001', hair: 'SN0001', face: 'N0202', facc: 'N0300', beard: 'N0401', shirt: 'SN0002', pants: 'SN0003', shoes: 'SN0004' },
      colors: { skin: 3, hair: [30, 0.5, 0.35] }, blurb: 'Nobody knows where Dusty came from. Dusty does not say.' },
    { id: 'SPMAVRK', name: 'Captain Maverick Vale', arch: 'M', base: { mig: 30, dex: 20, int: 12, vit: 20, res: 24 },
      skills: { Tactics: 10, Scouting: 5 }, powers: ['PWR000001', 'PWR000012', 'PWR000005'],
      costume: { head: 'N0003', hair: 'M0101', face: 'N0203', facc: 'N0300', beard: 'N0403', shirt: 'M0502', pants: 'M0601', shoes: 'M0701' },
      colors: { skin: 2, hair: [25, 0.6, 0.25] }, blurb: 'Has a plan for everything, including the plan failing.' }
  ];

  // ---------------------------------------------------------------- COSMETICS (hero costume pieces)
  // ID prefix: M/R/I/N archetype; S + archetype = set piece (shares setId).
  GC.SETS = {
    emberguard: { name: 'Emberguard', hue: 14, pieces: 4 },
    greenwood:  { name: 'Greenwood Stalker', hue: 112, pieces: 4 },
    starweaver: { name: 'Starweaver', hue: 252, pieces: 4 },
    wanderer:   { name: 'Wanderer', hue: 34, pieces: 4 }
  };
  GC.COSTUME_SLOTS = ['head', 'hair', 'face', 'facc', 'beard', 'shirt', 'pants', 'shoes'];
  GC.COSTUMES = {
    head: [
      { id: 'N0001', name: 'Round' }, { id: 'N0002', name: 'Oval' }, { id: 'N0003', name: 'Square' }, { id: 'N0004', name: 'Heart' }
    ],
    hair: [
      { id: 'N0101', name: 'Short Crop' }, { id: 'N0102', name: 'Long Locks' }, { id: 'N0103', name: 'Spiky' }, { id: 'N0104', name: 'Top Bun' },
      { id: 'N0105', name: 'Bald', w: 0.4 }, { id: 'N0106', name: 'Side-swept Bob' },
      { id: 'M0101', name: 'Iron Helm' }, { id: 'M0102', name: 'Horned Helm' },
      { id: 'R0101', name: 'Hood' }, { id: 'R0102', name: 'Feathered Cap' },
      { id: 'I0101', name: 'Wizard Hat' }, { id: 'I0102', name: 'Silver Circlet' },
      { id: 'SM0001', name: 'Emberguard Helm', set: 'emberguard' }, { id: 'SR0001', name: 'Greenwood Hood', set: 'greenwood' },
      { id: 'SI0001', name: 'Starweaver Hat', set: 'starweaver' }, { id: 'SN0001', name: "Wanderer's Hat", set: 'wanderer' }
    ],
    face: [
      { id: 'N0201', name: 'Determined' }, { id: 'N0202', name: 'Cheerful' }, { id: 'N0203', name: 'Stern' },
      { id: 'N0204', name: 'Sleepy' }, { id: 'N0205', name: 'Scarred Grin' }, { id: 'N0206', name: 'Surprised' }
    ],
    facc: [
      { id: 'N0300', name: 'None', w: 6 }, { id: 'N0301', name: 'Round Glasses' }, { id: 'N0302', name: 'Monocle', w: 0.5 },
      { id: 'R0301', name: 'Eyepatch' }, { id: 'R0302', name: 'Bandana Mask' }, { id: 'M0301', name: 'War Paint' }, { id: 'I0301', name: 'Rune Mark' }
    ],
    beard: [
      { id: 'N0400', name: 'None', w: 7 }, { id: 'N0401', name: 'Stubble', w: 1.5 }, { id: 'N0402', name: 'Full Beard' },
      { id: 'N0403', name: 'Mustache' }, { id: 'N0404', name: 'Goatee' }, { id: 'M0401', name: 'Braided Beard' }
    ],
    shirt: [
      { id: 'N0501', name: 'Tunic' }, { id: 'N0502', name: 'Shirt & Vest' }, { id: 'M0501', name: 'Chainmail' }, { id: 'M0502', name: 'Plate Cuirass' },
      { id: 'R0501', name: 'Leather Jerkin' }, { id: 'R0502', name: 'Traveling Cloak' }, { id: 'I0501', name: 'Robe' }, { id: 'I0502', name: 'Mage Coat' },
      { id: 'SM0002', name: 'Emberguard Plate', set: 'emberguard' }, { id: 'SR0002', name: 'Greenwood Cloak', set: 'greenwood' },
      { id: 'SI0002', name: 'Starweaver Robe', set: 'starweaver' }, { id: 'SN0002', name: "Wanderer's Poncho", set: 'wanderer' }
    ],
    pants: [
      { id: 'N0601', name: 'Trousers' }, { id: 'N0602', name: 'Shorts' }, { id: 'M0601', name: 'Greaves' }, { id: 'R0601', name: 'Leggings' },
      { id: 'I0601', name: 'Robe Skirt' },
      { id: 'SM0003', name: 'Emberguard Greaves', set: 'emberguard' }, { id: 'SR0003', name: 'Greenwood Leggings', set: 'greenwood' },
      { id: 'SI0003', name: 'Starweaver Skirt', set: 'starweaver' }, { id: 'SN0003', name: 'Patched Trousers', set: 'wanderer' }
    ],
    shoes: [
      { id: 'N0701', name: 'Boots' }, { id: 'N0702', name: 'Sandals' }, { id: 'M0701', name: 'Sabatons' }, { id: 'R0701', name: 'Soft Boots' },
      { id: 'I0701', name: 'Curled Slippers' },
      { id: 'SM0004', name: 'Emberguard Sabatons', set: 'emberguard' }, { id: 'SR0004', name: 'Greenwood Boots', set: 'greenwood' },
      { id: 'SI0004', name: 'Starweaver Slippers', set: 'starweaver' }, { id: 'SN0004', name: 'Travel Boots', set: 'wanderer' }
    ]
  };
  GC.costumeArch = (id) => (id[0] === 'S' ? id[1] : id[0]);
  GC.SKIN_TONES = [[28, 0.18, 0.98], [26, 0.28, 0.93], [24, 0.38, 0.82], [22, 0.48, 0.66], [20, 0.55, 0.48], [18, 0.6, 0.36]];
  GC.HAIR_COLORS = [
    { h: 25, s: 0.55, v: 0.18, w: 20 }, { h: 26, s: 0.65, v: 0.35, w: 22 }, { h: 38, s: 0.6, v: 0.85, w: 12 }, { h: 15, s: 0.75, v: 0.6, w: 8 },
    { h: 0, s: 0, v: 0.85, w: 5 }, { h: 0, s: 0, v: 0.12, w: 14 }, { h: 210, s: 0.55, v: 0.65, w: 3 }, { h: 330, s: 0.45, v: 0.85, w: 3 },
    { h: 140, s: 0.45, v: 0.5, w: 2 }, { h: 275, s: 0.4, v: 0.55, w: 2 }
  ];

  // ---------------------------------------------------------------- RARITY
  GC.RARITIES = [
    { id: 'Common',    color: '#6f6150', stat: 1.0,  sell: 1,  up: 1,  extraSE: 0 },
    { id: 'Uncommon',  color: '#3f7d3a', stat: 1.35, sell: 2.5, up: 1.6, extraSE: 0 },
    { id: 'Rare',      color: '#2f5f9e', stat: 1.8,  sell: 6,  up: 2.5, extraSE: 1 },
    { id: 'Epic',      color: '#7b3fa0', stat: 2.4,  sell: 15, up: 4,  extraSE: 2 },
    { id: 'Legendary', color: '#c27a12', stat: 3.2,  sell: 40, up: 6,  extraSE: 2, extraPWR: 1 }
  ];

  // ---------------------------------------------------------------- ITEM DATABASE
  // Gold is 0000001. Materials 00001xx. Equipment 0001xxx.
  GC.MATERIALS = {
    '0000101': { name: 'Timber',        cat: 'gather', value: 2,   color: '#8b5a2b', desc: 'Sturdy planks of oak and ash.' },
    '0000102': { name: 'Fieldstone',    cat: 'gather', value: 2,   color: '#8d8a83', desc: 'Good for walls and grudges.' },
    '0000103': { name: 'Iron Ore',      cat: 'gather', value: 4,   color: '#7a5a4a', desc: 'Raw ore. Smelt it in the Transmutation Room.' },
    '0000104': { name: 'Wild Herbs',    cat: 'gather', value: 3,   color: '#5f8a3a', desc: 'Fragrant and mostly not poisonous.' },
    '0000105': { name: 'Beast Hide',    cat: 'hunt',   value: 5,   color: '#a0703c', desc: 'Tough leather from the wilds.' },
    '0000106': { name: 'River Fish',    cat: 'fish',   value: 3,   color: '#4f8aa8', desc: 'Fresh catch. The tavern loves these.' },
    '0000107': { name: 'Moonstone',     cat: 'gather', value: 25,  color: '#9fb6d8', desc: 'Glows faintly at night.' },
    '0000108': { name: 'Arcane Dust',   cat: 'craft',  value: 12,  color: '#a682c9', desc: 'Ground moonstone. Hums when shaken.' },
    '0000109': { name: 'Iron Ingot',    cat: 'craft',  value: 25,  color: '#5d6670', desc: 'Smelted iron, ready for the forge.' },
    '0000110': { name: 'Healing Tonic', cat: 'craft',  value: 30,  color: '#c0504d', desc: 'Use on an injured hero to heal them instantly.' },
    '0000111': { name: 'Ember Essence', cat: 'craft',  value: 150, color: '#e07a2e', desc: 'Captured fire. Needed for high promotions.' },
    '0000112': { name: 'Dragonscale',   cat: 'hunt',   value: 900, color: '#3f8a6a', desc: 'Legendary hide from the Dragon’s Maw.' }
  };

  // Equipment base items. stats are flat bonuses (before rarity/upgrade multipliers)
  GC.ITEMS = {
    // Weapons
    '0001001': { name: 'Rusty Shortsword',   slot: 'weapon', arch: 'M', rarity: 0, value: 20,   stats: { mig: 3 },          se: [], shop: true, tier: 1 },
    '0001002': { name: 'Hunting Bow',        slot: 'weapon', arch: 'R', rarity: 0, value: 20,   stats: { dex: 3 },          se: [], shop: true, tier: 1 },
    '0001003': { name: 'Apprentice Wand',    slot: 'weapon', arch: 'I', rarity: 0, value: 20,   stats: { int: 3 },          se: [], shop: true, tier: 1 },
    '0001004': { name: 'Oak Cudgel',         slot: 'weapon', arch: 'M', rarity: 0, value: 28,   stats: { mig: 2, vit: 2 },  se: [], shop: true, tier: 1 },
    '0001005': { name: 'Iron Longsword',     slot: 'weapon', arch: 'M', rarity: 1, value: 140,  stats: { mig: 7 },          se: ['SE000007'], shop: true, tier: 2 },
    '0001006': { name: 'Recurve Bow',        slot: 'weapon', arch: 'R', rarity: 1, value: 140,  stats: { dex: 7 },          se: ['SE000008'], shop: true, tier: 2 },
    '0001007': { name: 'Runed Staff',        slot: 'weapon', arch: 'I', rarity: 1, value: 140,  stats: { int: 7 },          se: ['SE000009'], shop: true, tier: 2 },
    '0001008': { name: 'Ember Glaive',       slot: 'weapon', arch: 'M', rarity: 2, value: 900,  stats: { mig: 14, vit: 4 }, se: ['SE000011'], tier: 3 },
    '0001009': { name: 'Moonlit Longbow',    slot: 'weapon', arch: 'R', rarity: 2, value: 900,  stats: { dex: 14, res: 4 }, se: ['SE000015'], tier: 3 },
    '0001010': { name: 'Stormcaller Staff',  slot: 'weapon', arch: 'I', rarity: 2, value: 900,  stats: { int: 14, res: 4 }, se: ['SE000015'], tier: 3 },
    '0001011': { name: 'Dragonbone Greatsword', slot: 'weapon', arch: 'M', rarity: 3, value: 6000, stats: { mig: 30, vit: 10 }, se: ['SE000011', 'SE000010'], pwr: ['PWR000010'], tier: 5 },
    '0001012': { name: 'Whisperwind Bow',    slot: 'weapon', arch: 'R', rarity: 3, value: 6000, stats: { dex: 30, vit: 8 },  se: ['SE000020', 'SE000010'], pwr: ['PWR000020'], tier: 5 },
    '0001013': { name: 'Staff of the Last Star', slot: 'weapon', arch: 'I', rarity: 3, value: 6000, stats: { int: 30, res: 10 }, se: ['SE000006', 'SE000010'], pwr: ['PWR000019'], tier: 5 },
    // Rings
    '0001101': { name: 'Copper Band',        slot: 'ring', arch: 'N', rarity: 0, value: 18,  stats: { res: 2 },         se: [], shop: true, tier: 1 },
    '0001102': { name: 'Ring of Vigor',      slot: 'ring', arch: 'N', rarity: 0, value: 24,  stats: { vit: 3 },         se: [], shop: true, tier: 1 },
    '0001103': { name: 'Sapphire Loop',      slot: 'ring', arch: 'I', rarity: 1, value: 120, stats: { int: 4 },         se: ['SE000003'], shop: true, tier: 2 },
    '0001104': { name: 'Hawkeye Signet',     slot: 'ring', arch: 'R', rarity: 1, value: 120, stats: { dex: 4 },         se: ['SE000002'], shop: true, tier: 2 },
    '0001105': { name: 'Bloodstone Ring',    slot: 'ring', arch: 'M', rarity: 1, value: 120, stats: { mig: 4 },         se: ['SE000001'], shop: true, tier: 2 },
    '0001106': { name: 'Ring of Fortune',    slot: 'ring', arch: 'N', rarity: 2, value: 700, stats: { res: 3 },         se: ['SE000016', 'SE000021'], tier: 3 },
    '0001107': { name: 'Band of the Phoenix', slot: 'ring', arch: 'N', rarity: 3, value: 5000, stats: { vit: 10, res: 6 }, se: ['SE000023', 'SE000022'], tier: 4 },
    // Trinkets
    '0001201': { name: 'Lucky Rabbit Foot',  slot: 'trinket', arch: 'N', rarity: 0, value: 30,  stats: {},                se: ['SE000018'], shop: true, tier: 1 },
    '0001202': { name: "Traveler's Compass", slot: 'trinket', arch: 'N', rarity: 1, value: 150, stats: { dex: 2 },        se: ['SE000020'], shop: true, tier: 2 },
    '0001203': { name: "Healer's Charm",     slot: 'trinket', arch: 'N', rarity: 1, value: 150, stats: { vit: 2 },        se: ['SE000022'], shop: true, tier: 2 },
    '0001204': { name: "Merchant's Abacus",  slot: 'trinket', arch: 'N', rarity: 2, value: 650, stats: { int: 3 },        se: ['SE000016', 'SE000017'], tier: 3 },
    '0001205': { name: 'Wolf Fang Necklace', slot: 'trinket', arch: 'M', rarity: 1, value: 160, stats: { mig: 3, dex: 3 }, se: ['SE000013'], tier: 2 },
    '0001206': { name: 'Owl Feather',        slot: 'trinket', arch: 'I', rarity: 2, value: 650, stats: { int: 4 },        se: ['SE000019', 'SE000012'], tier: 3 },
    '0001207': { name: 'Heart of the Mountain', slot: 'trinket', arch: 'N', rarity: 3, value: 5500, stats: { vit: 12, res: 12 }, se: ['SE000014', 'SE000027'], tier: 4 },
    // Rune / Tech
    '0001301': { name: 'Rune of Iron',       slot: 'rune', arch: 'N', rarity: 0, value: 30,  stats: { res: 3 },         se: ['SE000005'], shop: true, tier: 1 },
    '0001302': { name: 'Rune of Haste',      slot: 'rune', arch: 'R', rarity: 1, value: 160, stats: { dex: 2 },         se: ['SE000020'], shop: true, tier: 2 },
    '0001303': { name: 'Clockwork Gauntlet', slot: 'rune', arch: 'M', rarity: 2, value: 800, stats: { mig: 8 },         se: ['SE000025'], tier: 3 },
    '0001304': { name: 'Arcane Battery',     slot: 'rune', arch: 'I', rarity: 2, value: 800, stats: { int: 8 },         se: ['SE000009', 'SE000026'], tier: 3 },
    '0001305': { name: 'Brass Spyglass',     slot: 'rune', arch: 'R', rarity: 1, value: 170, stats: { dex: 5 },         se: ['SE000017'], tier: 2 },
    '0001306': { name: 'Rune of Warding',    slot: 'rune', arch: 'N', rarity: 2, value: 750, stats: { res: 6, vit: 4 },  se: ['SE000024', 'SE000023'], tier: 3 },
    '0001307': { name: "Philosopher's Gear", slot: 'rune', arch: 'N', rarity: 3, value: 6000, stats: { int: 8, res: 8 }, se: ['SE000021', 'SE000028'], pwr: ['PWR000017'], tier: 5 }
  };
  GC.EQUIP_SLOTS = [
    { key: 'weapon', name: 'Weapon' }, { key: 'ring', name: 'Ring' }, { key: 'trinket', name: 'Trinket' }, { key: 'rune', name: 'Rune / Tech' }
  ];
  GC.itemName = (id) => (id === '0000001' ? 'Gold' : (GC.MATERIALS[id] || GC.ITEMS[id] || { name: id }).name);

  // ---------------------------------------------------------------- SPECIAL EFFECTS (SE)
  // type 1 = passive stat, type 2 = quest event / reward modifier, type 3 = conditional
  GC.EFFECTS = {
    SE000001: { name: 'Mighty',          type: 1, stat: 'mig', mode: 'flat', value: 3,   desc: '+3 Might' },
    SE000002: { name: 'Nimble',          type: 1, stat: 'dex', mode: 'flat', value: 3,   desc: '+3 Dexterity' },
    SE000003: { name: 'Studious',        type: 1, stat: 'int', mode: 'flat', value: 3,   desc: '+3 Intelligence' },
    SE000004: { name: 'Hardy',           type: 1, stat: 'vit', mode: 'flat', value: 3,   desc: '+3 Vitality' },
    SE000005: { name: 'Steadfast',       type: 1, stat: 'res', mode: 'flat', value: 3,   desc: '+3 Resolve' },
    SE000006: { name: 'Empowered',       type: 1, stat: 'all', mode: 'pct',  value: 8,   desc: '+8% all stats' },
    SE000007: { name: 'Brutal',          type: 1, stat: 'mig', mode: 'pct',  value: 12,  desc: '+12% Might' },
    SE000008: { name: 'Keen Eye',        type: 1, stat: 'dex', mode: 'pct',  value: 12,  desc: '+12% Dexterity' },
    SE000009: { name: 'Arcane Focus',    type: 1, stat: 'int', mode: 'pct',  value: 12,  desc: '+12% Intelligence' },
    SE000010: { name: "Veteran's Edge",  type: 3, cond: 'level', arg: 15, key: 'allStatsPct', mode: 'pct', value: 15, desc: '+15% all stats while the hero is level 15+' },
    SE000011: { name: 'Giantslayer',     type: 3, cond: 'boss', key: 'partyPower', mode: 'pct', value: 20, desc: '+20% party power against bosses' },
    SE000012: { name: 'Pack Tactics',    type: 3, cond: 'mixed', key: 'partyPower', mode: 'pct', value: 10, desc: '+10% party power if the party has 3+ different roles' },
    SE000013: { name: 'Brotherhood',     type: 3, cond: 'same', key: 'partyPower', mode: 'pct', value: 12, desc: '+12% party power if every member shares a role' },
    SE000014: { name: 'Underdog',        type: 3, cond: 'underpowered', key: 'success', mode: 'pct', value: 15, desc: '+15% success when under the recommended power' },
    SE000015: { name: 'Weakness Hunter', type: 3, cond: 'weakness', key: 'partyPower', mode: 'pct', value: 15, desc: '+15% party power when the wearer’s role matches the dungeon weakness' },
    SE000016: { name: "Fortune's Favor", type: 2, key: 'gold',     mode: 'pct', value: 10, desc: '+10% quest gold' },
    SE000017: { name: 'Treasure Sense',  type: 2, key: 'drop',     mode: 'pct', value: 12, desc: '+12% item drop chance' },
    SE000018: { name: 'Rare Find',       type: 2, key: 'rare',     mode: 'pct', value: 8,  desc: '+8% chance to find higher rarity' },
    SE000019: { name: 'Quick Study',     type: 2, key: 'xp',       mode: 'pct', value: 12, desc: '+12% hero XP' },
    SE000020: { name: 'Swiftboots',      type: 2, key: 'speed',    mode: 'pct', value: 8,  desc: '-8% expedition time' },
    SE000021: { name: 'Double Down',     type: 2, key: 'double',   mode: 'pct', value: 6,  desc: '6% chance to double all rewards' },
    SE000022: { name: 'Mender',          type: 2, key: 'heal',     mode: 'pct', value: 30, desc: 'After a quest, injury time is cut by 30%' },
    SE000023: { name: 'Second Wind',     type: 2, key: 'revive',   mode: 'pct', value: 15, desc: '15% chance a hero shrugs off an injury' },
    SE000024: { name: 'Insurance',       type: 2, key: 'refund',   mode: 'pct', value: 50, desc: 'Refund 50% of supplies on a failed quest' },
    SE000025: { name: 'Critical Strike', type: 2, key: 'crit',     mode: 'pct', value: 6,  desc: '+6% chance for a critical success (+50% gold)' },
    SE000026: { name: 'Cleansing Light', type: 2, key: 'cleanse',  mode: 'pct', value: 100, desc: 'Prevents and removes curses after a quest' },
    SE000027: { name: 'Battle Hymn',     type: 2, key: 'hymn',     mode: 'pct', value: 10, desc: 'After a quest, the party gains +10% stats for 5 minutes' },
    SE000028: { name: 'Salvager',        type: 2, key: 'mats',     mode: 'pct', value: 15, desc: '+15% materials from quests' }
  };

  // ---------------------------------------------------------------- POWERS (PWR)
  // value(stat) in percent; formula: linear | exponential | logarithmic | threshold | percentage
  // ctx: quest (applies on expeditions) or assign:<system> (applies while assigned)
  GC.POWERS = {
    PWR000001: { name: 'Battle Cry',       key: 'partyPower', ctx: 'quest', stat: 'mig', formula: 'linear', base: 2, k: 0.08, cap: 25, w: 10, syn: 'SE000011', desc: 'Party power +{v}%' },
    PWR000002: { name: 'Eagle Eye',        key: 'drop',       ctx: 'quest', stat: 'dex', formula: 'logarithmic', base: 2, k: 3, cap: 30, w: 10, syn: 'SE000017', desc: 'Item drop chance +{v}%' },
    PWR000003: { name: 'Arcane Insight',   key: 'xp',         ctx: 'quest', stat: 'int', formula: 'linear', base: 4, k: 0.12, cap: 40, w: 10, syn: 'SE000019', desc: 'Party XP +{v}%' },
    PWR000004: { name: 'Iron Skin',        key: 'injury',     ctx: 'quest', stat: 'vit', formula: 'percentage', base: 60, cap: 40, w: 9, desc: 'Injury chance -{v}%' },
    PWR000005: { name: 'Unbreakable',      key: 'success',    ctx: 'quest', stat: 'res', formula: 'threshold', base: 3, t: 40, hi: 10, cap: 10, w: 7, desc: 'Success +{v}% (10% at 40+ Resolve)' },
    PWR000006: { name: 'Gilded Touch',     key: 'gold',       ctx: 'quest', stat: 'int', formula: 'exponential', base: 5, k: 0.08, cap: 50, w: 8, syn: 'SE000016', desc: 'Quest gold +{v}%' },
    PWR000007: { name: 'Fleetfoot',        key: 'speed',      ctx: 'quest', stat: 'dex', formula: 'logarithmic', base: 2, k: 2.5, cap: 25, w: 9, syn: 'SE000020', desc: 'Expedition time -{v}%' },
    PWR000008: { name: 'Lucky Star',       key: 'rare',       ctx: 'quest', stat: 'res', formula: 'logarithmic', base: 1, k: 2, cap: 20, w: 6, syn: 'SE000018', desc: 'Rare find +{v}%' },
    PWR000009: { name: 'Berserker',        key: 'partyPower', ctx: 'quest', stat: 'mig', formula: 'exponential', base: 3, k: 0.1, cap: 35, w: 6, desc: 'Party power +{v}%' },
    PWR000010: { name: "Dragon's Bane",    key: 'bossPower',  ctx: 'quest', stat: 'mig', formula: 'threshold', base: 8, t: 60, hi: 30, cap: 30, w: 4, syn: 'SE000011', desc: 'Power vs bosses +{v}% (30% at 60+ Might)' },
    PWR000011: { name: 'Field Medic',      key: 'heal',       ctx: 'quest', stat: 'int', formula: 'percentage', base: 70, cap: 60, w: 8, syn: 'SE000022', desc: 'Party injury time -{v}% after quests' },
    PWR000012: { name: 'Silver Tongue',    key: 'jobPay',     ctx: 'assign:jobBoard', stat: 'res', formula: 'linear', base: 5, k: 0.3, cap: 60, w: 7, desc: 'Job Board payouts +{v}% while assigned' },
    PWR000013: { name: 'Taskmaster',       key: 'trainSpeed', ctx: 'assign:trainingClasses', stat: 'mig', formula: 'linear', base: 5, k: 0.25, cap: 50, w: 7, desc: 'Training Classes speed +{v}% while assigned' },
    PWR000014: { name: 'Master Brewer',    key: 'tavern',     ctx: 'assign:tavern', stat: 'vit', formula: 'logarithmic', base: 5, k: 6, cap: 60, w: 6, desc: 'Tavern income +{v}% while assigned' },
    PWR000015: { name: "Transmuter's Gift", key: 'transSpeed', ctx: 'assign:transmutation', stat: 'int', formula: 'linear', base: 5, k: 0.3, cap: 60, w: 6, desc: 'Transmutation speed +{v}% while assigned' },
    PWR000016: { name: 'Drillmaster',      key: 'hallXp',     ctx: 'assign:heroTraining', stat: 'mig', formula: 'linear', base: 5, k: 0.3, cap: 60, w: 6, desc: 'Hero Training XP +{v}% while assigned' },
    PWR000017: { name: "Fortune's Child",  key: 'double',     ctx: 'quest', stat: 'dex', formula: 'percentage', base: 15, cap: 15, w: 5, syn: 'SE000021', desc: 'Double reward chance +{v}%' },
    PWR000018: { name: 'Shadowstep',       key: 'success',    ctx: 'quest', stat: 'dex', formula: 'linear', base: 2, k: 0.06, cap: 12, w: 8, desc: 'Success +{v}%' },
    PWR000019: { name: 'Mana Surge',       key: 'weakMagic',  ctx: 'quest', stat: 'int', formula: 'linear', base: 6, k: 0.15, cap: 40, w: 6, desc: 'Party power +{v}% in magic-weak dungeons' },
    PWR000020: { name: 'Volley',           key: 'weakRanged', ctx: 'quest', stat: 'dex', formula: 'linear', base: 6, k: 0.15, cap: 40, w: 6, desc: 'Party power +{v}% in ranged-weak dungeons' },
    PWR000021: { name: 'Shield Wall',      key: 'injury',     ctx: 'quest', stat: 'res', formula: 'linear', base: 5, k: 0.25, cap: 40, w: 8, desc: 'Party injury chance -{v}%' },
    PWR000022: { name: 'Scavenger',        key: 'mats',       ctx: 'quest', stat: 'dex', formula: 'logarithmic', base: 4, k: 4, cap: 40, w: 9, syn: 'SE000028', desc: 'Materials +{v}%' },
    PWR000023: { name: 'Inspiring Presence', key: 'xp',       ctx: 'quest', stat: 'res', formula: 'logarithmic', base: 3, k: 3, cap: 30, w: 7, desc: 'Party XP +{v}%' },
    PWR000024: { name: 'Second Chance',    key: 'refund',     ctx: 'quest', stat: 'vit', formula: 'percentage', base: 100, cap: 60, w: 6, desc: 'Refund {v}% of supplies on failure' },
    PWR000025: { name: 'Generous Patron',  key: 'donation',   ctx: 'assign:donationBox', stat: 'res', formula: 'linear', base: 10, k: 0.4, cap: 80, w: 6, desc: 'Donation Box rate +{v}% while assigned' },
    PWR000026: { name: 'Bonesetter',       key: 'infirmary',  ctx: 'assign:infirmary', stat: 'int', formula: 'linear', base: 5, k: 0.3, cap: 50, w: 6, desc: 'Guild-wide injury time -{v}% while assigned' },
    PWR000027: { name: 'Pathfinder',       key: 'warRoom',    ctx: 'assign:warRoom', stat: 'dex', formula: 'linear', base: 4, k: 0.2, cap: 40, w: 6, desc: 'All expeditions -{v}% time while assigned' }
  };

  // ---------------------------------------------------------------- ASSIGNMENTS
  GC.ASSIGNMENTS = {
    jobBoard:        { name: 'Job Board',         skill: 'Tactics',   stat: 'res', unlock: 'jobBoard',      effect: 'Auto-fills empty job slots; +{b}% job payouts' },
    trainingClasses: { name: 'Training Classes',  skill: 'Tactics',   stat: 'mig', unlock: 'training',      effect: '+{b}% training speed' },
    donationBox:     { name: 'Donation Box',      skill: 'Artisan',   stat: 'res', unlock: 'donation',      effect: '+{b}% donation rate' },
    heroTraining:    { name: 'Hero Training',     skill: 'Tactics',   stat: 'vit', unlock: 'heroTraining',  effect: '+{b}% Hero Training XP' },
    infirmary:       { name: 'Infirmary',         skill: 'Physician', stat: 'int', unlock: 'heroTraining',  effect: '-{b}% injury recovery time (max 75%)' },
    warRoom:         { name: 'War Room',          skill: 'Scouting',  stat: 'dex', unlock: 'expeditions',   effect: '-{b}% expedition time (max 50%)' },
    tavern:          { name: 'Tavern',            skill: 'Chef',      stat: 'vit', unlock: 'tavern',        effect: '+{b}% tavern income' },
    transmutation:   { name: 'Transmutation Room', skill: 'Alchemy',  stat: 'int', unlock: 'transmutation', effect: '+{b}% transmutation speed, chance of bonus output' }
  };

  // ---------------------------------------------------------------- GUILD TIERS
  GC.GUILD_TIERS = [
    { name: 'Crumbling Plot', short: 'Unranked', renown: 0,    gold: 0,     unlocks: ['training', 'store', 'skills', 'cosmetics', 'guild', 'settings', 'multiplayer'] },
    { name: 'Bronze Guild',   short: 'Bronze',   renown: 15,   gold: 500,   unlocks: ['jobBoard', 'roster', 'inventory', 'heroTraining', 'expeditions'] },
    { name: 'Iron Guild',     short: 'Iron',     renown: 120,  gold: 8000,  unlocks: ['vault', 'tavern'] },
    { name: 'Steel Guild',    short: 'Steel',    renown: 700,  gold: 80000, unlocks: ['transmutation'] },
    { name: 'Mithril Guild',  short: 'Mithril',  renown: 2500, gold: 9e5,   unlocks: [] },
    { name: 'Gold Guild',     short: 'Gold',     renown: 7000, gold: 8e6,   unlocks: [] },
    { name: 'Diamond Guild',  short: 'Diamond',  renown: 18000, gold: 8e7, unlocks: ['prestige'] }
  ];

  // ---------------------------------------------------------------- GUILD SKILLS
  GC.GUILD_SKILLS = {
    Instruction:   { desc: 'Earned from Training Classes.', bonus: '+1% training payout per level' },
    Commerce:      { desc: 'Earned by buying and selling.', bonus: '+0.5% sell price, -0.25% store prices per level (max -20%)' },
    Leadership:    { desc: 'Earned from jobs and hiring.', bonus: '+1% job payout per level' },
    Expedition:    { desc: 'Earned from expeditions.', bonus: '+0.5% quest gold & +0.25% success per level' },
    Craftsmanship: { desc: 'Earned from transmuting and upgrading items.', bonus: '+1% transmutation speed per level' },
    Hospitality:   { desc: 'Earned from the tavern.', bonus: '+1% tavern income per level' }
  };

  // ---------------------------------------------------------------- TRAINING CLASSES
  GC.TRAINING_CLASSES = [
    { id: 'drills',   name: 'Basic Drills',           tier: 0, skillReq: 0,  dur: 20,  gold: 6,     xp: 12,   arch: 'M' },
    { id: 'archery',  name: 'Archery Range',          tier: 0, skillReq: 5,  dur: 35,  gold: 15,    xp: 22,   arch: 'R' },
    { id: 'arcana',   name: 'Intro to Arcana',        tier: 1, skillReq: 10, dur: 60,  gold: 45,    xp: 45,   arch: 'I' },
    { id: 'fieldmed', name: 'Field Medicine',         tier: 1, skillReq: 18, dur: 90,  gold: 95,    xp: 80,   arch: 'N' },
    { id: 'siege',    name: 'Siegecraft & Tactics',   tier: 2, skillReq: 28, dur: 150, gold: 320,   xp: 170,  arch: 'M' },
    { id: 'duelist',  name: 'Master Duelist Seminar', tier: 3, skillReq: 40, dur: 240, gold: 1400,  xp: 420,  arch: 'R' },
    { id: 'higharc',  name: 'High Arcane Lecture',    tier: 4, skillReq: 55, dur: 360, gold: 7000,  xp: 1100, arch: 'I' },
    { id: 'legends',  name: 'Legends Symposium',      tier: 5, skillReq: 70, dur: 600, gold: 42000, xp: 3200, arch: 'N' }
  ];
  GC.TRAINING_CHATTER = {
    M: ['swings at the dummy and misses gloriously.', 'finally lands a clean parry!', 'asks if the dummy can feel pain.', 'drops the sword. Again.', 'is getting the hang of footwork.', 'shouts a battle cry that startles the pigeons.'],
    R: ['hits the outer ring. Progress!', 'nocks two arrows at once and regrets it.', 'pins an apple to the post.', 'complains the wind is cheating.', 'adjusts their stance like the instructor showed.'],
    I: ['set their notes on fire. Briefly.', 'conjures a spark the size of a firefly.', 'mispronounces a glyph; a frog appears.', 'is reading ahead in the textbook.', 'asks a question the instructor cannot answer.'],
    N: ['takes very neat notes.', 'bandages a dummy with surprising care.', 'is asking all the right questions.', 'brought snacks for everyone.', 'practices diligently in the corner.']
  };

  // ---------------------------------------------------------------- JOB BOARD
  GC.JOB_TIERS = [
    { id: 'Errand',       w: 40, gold: [8, 18],     time: [20, 40],   color: '#7a6a55' },
    { id: 'Delivery',     w: 28, gold: [18, 40],    time: [40, 75],   color: '#4f7a43' },
    { id: 'Escort',       w: 16, gold: [40, 90],    time: [75, 140],  color: '#3a6a9a' },
    { id: 'Bounty',       w: 10, gold: [90, 200],   time: [140, 240], color: '#8a4a2a' },
    { id: 'Monster Hunt', w: 5,  gold: [200, 450],  time: [240, 420], color: '#7b3fa0' },
    { id: 'Royal Decree', w: 1,  gold: [500, 1200], time: [420, 720], color: '#c27a12' }
  ];
  GC.JOB_TEXT = {
    'Errand': ['Find {npc}\'s runaway goat', 'Fetch well water for {npc}', 'Sweep the chimney at {npc}\'s cottage', 'Return {npc}\'s overdue library books', 'Chase the crows off {npc}\'s turnips'],
    'Delivery': ['Deliver a sealed letter for {npc}', 'Carry {npc}\'s pies to the next village', 'Haul lumber for {npc}', 'Bring medicine to {npc}\'s grandmother'],
    'Escort': ['Escort {npc} through Wolfwood', 'Guard {npc}\'s wagon to market', 'Walk {npc} home after dark', 'Protect {npc}\'s traveling circus'],
    'Bounty': ['Bring in the bandit who robbed {npc}', 'Catch the thief at {npc}\'s bakery', 'Track the poachers troubling {npc}'],
    'Monster Hunt': ['Slay the beast terrorizing {npc}\'s farm', 'Clear the giant spiders from {npc}\'s mine', 'Drive off the troll under {npc}\'s bridge'],
    'Royal Decree': ['Recover the crown jewel {npc} misplaced', 'Defend {npc}\'s manor from a siege', 'Retrieve a relic for Lord {npc}']
  };

  // ---------------------------------------------------------------- DUNGEONS
  // mats: [id, min, max, chance]
  GC.DUNGEONS = [
    { id: 'cellars',  name: 'Rat-Choked Cellars', tier: 1, rec: 25,   weak: 'melee',  dur: 45,  gold: [25, 50],          xp: 25,   renown: 1,  drop: 0.15, rw: [80, 18, 2, 0, 0],   mats: [['0000101', 2, 5, 0.8], ['0000103', 1, 3, 0.45], ['0000105', 1, 3, 0.4], ['0000104', 1, 3, 0.5]], boss: null, flavor: 'Rats the size of dogs. Dogs the size of rats. Nobody is happy.' },
    { id: 'woods',    name: 'Whispering Woods',   tier: 1, rec: 60,   weak: 'ranged', dur: 90,  gold: [70, 130],         xp: 50,   renown: 2,  drop: 0.2,  rw: [65, 28, 6, 1, 0],   mats: [['0000101', 4, 9, 0.9], ['0000104', 3, 6, 0.7], ['0000105', 2, 4, 0.5], ['0000106', 2, 5, 0.5]], boss: null, flavor: 'The trees gossip. Mostly about you.' },
    { id: 'warrens',  name: 'Goblin Warrens',     tier: 2, rec: 110,  weak: 'melee',  dur: 150, gold: [300, 500],        xp: 100,  renown: 3,  drop: 0.25, rw: [50, 35, 12, 3, 0],  mats: [['0000102', 4, 10, 0.8], ['0000103', 3, 8, 0.8], ['0000105', 2, 5, 0.5]], boss: null, flavor: 'Tunnels full of tiny traps and tinier tempers.' },
    { id: 'chapel',   name: 'Sunken Chapel',      tier: 2, rec: 180,  weak: 'magic',  dur: 240, gold: [700, 1200],       xp: 170,  renown: 6,  drop: 0.35, rw: [35, 40, 18, 6, 1],  mats: [['0000102', 6, 12, 0.7], ['0000107', 1, 3, 0.5], ['0000106', 4, 8, 0.6]], boss: 'The Drowned Abbot', curse: 0.3, flavor: 'Bells still ring beneath the water. Nobody rings them.' },
    { id: 'mines',    name: 'Ironjaw Mines',      tier: 3, rec: 300,  weak: 'melee',  dur: 300, gold: [4000, 6000],      xp: 320,  renown: 8,  drop: 0.3,  rw: [25, 40, 25, 9, 1],  mats: [['0000103', 10, 20, 0.95], ['0000102', 8, 15, 0.8], ['0000107', 1, 4, 0.5]], boss: null, flavor: 'The mine bites back. Literally, in places.' },
    { id: 'peaks',    name: 'Frostfang Peaks',    tier: 3, rec: 420,  weak: 'magic',  dur: 420, gold: [8000, 12000],     xp: 500,  renown: 12, drop: 0.4,  rw: [15, 38, 32, 13, 2], mats: [['0000105', 6, 12, 0.8], ['0000107', 2, 5, 0.6], ['0000103', 6, 12, 0.6]], boss: 'Frostfang Matriarch', flavor: 'The wind howls. So does something else.' },
    { id: 'bog',      name: 'Mirewitch Bog',      tier: 4, rec: 600,  weak: 'ranged', dur: 540, gold: [60000, 90000],    xp: 850,  renown: 16, drop: 0.4,  rw: [8, 30, 40, 19, 3],  mats: [['0000104', 15, 30, 0.9], ['0000107', 3, 7, 0.6], ['0000108', 4, 10, 0.5]], boss: null, curse: 0.35, flavor: 'Every step squelches. Some squelch back.' },
    { id: 'clockwork', name: 'Clockwork Ruins',   tier: 4, rec: 800,  weak: 'magic',  dur: 660, gold: [120000, 180000],  xp: 1300, renown: 22, drop: 0.5,  rw: [5, 25, 42, 24, 4],  mats: [['0000109', 4, 10, 0.8], ['0000108', 6, 12, 0.7], ['0000111', 1, 2, 0.3]], boss: 'The Grand Automaton', flavor: 'Gears turn. Nobody wound them.' },
    { id: 'citadel',  name: 'Ashen Citadel',      tier: 5, rec: 1050, weak: 'ranged', dur: 780, gold: [1e6, 1.4e6],      xp: 2000, renown: 30, drop: 0.5,  rw: [2, 18, 42, 32, 6],  mats: [['0000111', 1, 4, 0.6], ['0000109', 8, 16, 0.7], ['0000108', 10, 20, 0.6]], boss: null, curse: 0.4, flavor: 'Smoke where there should be banners.' },
    { id: 'maw',      name: "Dragon's Maw",       tier: 6, rec: 1500, weak: 'magic',  dur: 900, gold: [8e6, 1.2e7],      xp: 3500, renown: 50, drop: 0.7,  rw: [0, 10, 40, 38, 12], mats: [['0000112', 1, 2, 0.5], ['0000111', 3, 8, 0.8], ['0000107', 6, 12, 0.7]], boss: 'Vorthax the Ember King', flavor: 'It is warm here. It should not be this warm.' }
  ];

  // ---------------------------------------------------------------- TRANSMUTATION
  GC.RECIPES = [
    { id: 'ingot',   name: 'Smelt Iron Ingot',   in: { '0000103': 5 },                    out: { '0000109': 1 }, time: 30 },
    { id: 'tonic',   name: 'Brew Healing Tonic', in: { '0000104': 6, '0000106': 1 },      out: { '0000110': 1 }, time: 40 },
    { id: 'dust',    name: 'Grind Arcane Dust',  in: { '0000107': 1 },                    out: { '0000108': 3 }, time: 25 },
    { id: 'essence', name: 'Distill Ember Essence', in: { '0000108': 8, '0000109': 2 },   out: { '0000111': 1 }, time: 90 },
    { id: 'stone',   name: 'Carve Moonstone',    in: { '0000102': 40, '0000108': 2 },     out: { '0000107': 1 }, time: 60 },
    { id: 'hide',    name: 'Cure Hides into Timber Crates', in: { '0000105': 10 },        out: { '0000101': 25 }, time: 30 }
  ];

  // ---------------------------------------------------------------- TAVERN FEASTS (temporary buffs)
  GC.FEASTS = [
    { id: 'hearty',  name: 'Hearty Feast',     dur: 300, costMult: 60,  key: 'gold',      value: 25, desc: '+25% gold from jobs and quests' },
    { id: 'bards',   name: "Bards' Night",     dur: 300, costMult: 80,  key: 'renown',    value: 50, desc: '+50% renown gains' },
    { id: 'lucky',   name: 'Lucky Brew',       dur: 300, costMult: 100, key: 'rare',      value: 30, desc: '+30% rare find on expeditions' },
    { id: 'mixer',   name: 'Recruiting Mixer', dur: 300, costMult: 120, key: 'recruit',   value: 200, desc: 'More new heroes on the Job Board, ×3 special hero chance' }
  ];

  // ---------------------------------------------------------------- GUILD SIGN COSMETICS
  GC.SIGN_COSMETICS = [
    { id: 'ban_parch',  kind: 'banner', name: 'Parchment',  color: '#e8d9b5', cost: 0 },
    { id: 'ban_crim',   kind: 'banner', name: 'Crimson',    color: '#8e2b2b', cost: 150 },
    { id: 'ban_forest', kind: 'banner', name: 'Forest',     color: '#2f5a34', cost: 150 },
    { id: 'ban_royal',  kind: 'banner', name: 'Royal Blue', color: '#2b4a8e', cost: 400 },
    { id: 'ban_night',  kind: 'banner', name: 'Midnight',   color: '#1f2236', cost: 1200, tier: 1 },
    { id: 'ban_gild',   kind: 'banner', name: 'Gilded',     color: '#c9a03a', cost: 25000, tier: 3 },
    { id: 'emb_shield', kind: 'emblem', name: 'Shield',  cost: 0 },
    { id: 'emb_sword',  kind: 'emblem', name: 'Sword',   cost: 100 },
    { id: 'emb_bow',    kind: 'emblem', name: 'Bow',     cost: 100 },
    { id: 'emb_staff',  kind: 'emblem', name: 'Staff',   cost: 100 },
    { id: 'emb_tank',   kind: 'emblem', name: 'Tankard', cost: 300 },
    { id: 'emb_key',    kind: 'emblem', name: 'Key',     cost: 600, tier: 1 },
    { id: 'emb_crown',  kind: 'emblem', name: 'Crown',   cost: 8000, tier: 2 },
    { id: 'emb_dragon', kind: 'emblem', name: 'Dragon',  cost: 150000, tier: 4 },
    { id: 'frm_rope',   kind: 'frame', name: 'Rope',   color: '#8b6a3e', cost: 0 },
    { id: 'frm_iron',   kind: 'frame', name: 'Iron',   color: '#5b6066', cost: 500, tier: 1 },
    { id: 'frm_thorn',  kind: 'frame', name: 'Thorn',  color: '#3e5a2a', cost: 3000, tier: 2 },
    { id: 'frm_gild',   kind: 'frame', name: 'Gilded', color: '#c9a03a', cost: 40000, tier: 3 },
    { id: 'frm_rune',   kind: 'frame', name: 'Runic',  color: '#6a5acd', cost: 500000, tier: 5 }
  ];

  // ---------------------------------------------------------------- STORE UPGRADES
  // cost(lvl) = gold × scale^lvl ; mats optional {id: qty} × (lvl+1)
  GC.UPGRADES = [
    { id: 'clickPower',   cat: 'Guild',     name: 'Calloused Hands',     max: 40, gold: 15,   scale: 1.45, desc: '+1 gold per click' },
    { id: 'clickGps',     cat: 'Guild',     name: "Merchant's Patter",   max: 15, gold: 600,  scale: 2.1,  req: { tier: 1 }, desc: 'Each click also earns 1% of your passive gold/sec' },
    { id: 'donationUnlock', cat: 'Donation Box', name: 'Donation Box',   max: 1,  gold: 40,   scale: 1,    desc: 'Set out a donation box. Passersby drop coins in, even while you’re away.' },
    { id: 'donationRate', cat: 'Donation Box', name: 'Painted Sign',     max: 25, gold: 60,   scale: 1.6,  req: { up: 'donationUnlock' }, desc: '+60% donation rate' },
    { id: 'donationCap',  cat: 'Donation Box', name: 'Iron-Banded Chest', max: 20, gold: 80,  scale: 1.7,  req: { up: 'donationUnlock' }, desc: 'Chest holds ×1.7 more' },
    { id: 'autoCollect',  cat: 'Donation Box', name: 'Collection Runner', max: 1, gold: 8000, scale: 1,    req: { tier: 2, up: 'donationUnlock' }, desc: 'A runner empties the chest whenever it’s full' },
    { id: 'trainStudents', cat: 'Training', name: 'More Students',       max: 30, gold: 50,   scale: 1.55, desc: '+30% training payout' },
    { id: 'trainSpeed',   cat: 'Training',  name: 'Veteran Instructors', max: 12, gold: 120,  scale: 1.8,  desc: 'Classes take 6% less time' },
    { id: 'trainSpeedUp', cat: 'Training',  name: 'Hourglass Drills',    max: 10, gold: 75,   scale: 1.7,  desc: 'Speed Up clicks skip +0.5s more' },
    { id: 'trainAuto',    cat: 'Training',  name: 'Enrollment Clerk',    max: 1,  gold: 300,  scale: 1,    desc: 'Classes re-enroll automatically' },
    { id: 'jobSlots',     cat: 'Job Board', name: 'Extra Notice Pins',   max: 3,  gold: 500,  scale: 6,    req: { tier: 1 }, mats: { '0000101': 15 }, desc: '+1 Job Board slot' },
    { id: 'jobSpeed',     cat: 'Job Board', name: 'Swift Couriers',      max: 8,  gold: 400,  scale: 2,    req: { tier: 1 }, desc: 'Jobs finish 8% faster' },
    { id: 'rosterSize',   cat: 'Heroes',    name: 'Barracks Bunks',      max: 10, gold: 800,  scale: 2.6,  req: { tier: 1 }, mats: { '0000101': 10, '0000102': 10 }, desc: '+2 hired hero capacity' },
    { id: 'hallLevel',    cat: 'Heroes',    name: 'Hero Training Hall',  max: 5,  gold: 1500, scale: 5,    req: { tier: 1 }, mats: { '0000102': 25, '0000101': 25 }, desc: '+1 Hall level: more XP per session, unlocks promotions' },
    { id: 'hallSlots',    cat: 'Heroes',    name: 'Training Dummies',    max: 4,  gold: 900,  scale: 3,    req: { tier: 1 }, mats: { '0000101': 12 }, desc: '+1 Hero Training slot' },
    { id: 'expSlots',     cat: 'Heroes',    name: 'Expedition Charter',  max: 3,  gold: 4000, scale: 10,   req: { tier: 2 }, desc: '+1 concurrent expedition' },
    { id: 'invSlots',     cat: 'Storage',   name: 'Bigger Satchel',      max: 12, gold: 300,  scale: 1.9,  req: { tier: 1 }, mats: { '0000105': 4 }, desc: '+6 inventory slots' },
    { id: 'stackSize',    cat: 'Storage',   name: 'Stacking Crates',     max: 10, gold: 400,  scale: 2,    req: { tier: 1 }, mats: { '0000101': 8 }, desc: 'Stack limit ×1.5' },
    { id: 'vaultSlots',   cat: 'Storage',   name: 'Vault Expansion',     max: 10, gold: 5000, scale: 2.2,  req: { tier: 2 }, mats: { '0000102': 30 }, desc: '+10 vault slots' },
    { id: 'tavernTables', cat: 'Tavern',    name: 'Extra Tables',        max: 20, gold: 3000, scale: 1.6,  req: { tier: 2 }, mats: { '0000101': 10 }, desc: '+2 patrons' },
    { id: 'tavernAle',    cat: 'Tavern',    name: 'Better Ale',          max: 15, gold: 5000, scale: 1.8,  req: { tier: 2 }, mats: { '0000104': 10 }, desc: '+25% tavern income' },
    { id: 'transSlots',   cat: 'Transmutation', name: 'Second Crucible', max: 3,  gold: 60000, scale: 5,   req: { tier: 3 }, mats: { '0000109': 10 }, desc: '+1 transmutation slot' },
    { id: 'transSpeed',   cat: 'Transmutation', name: 'Refined Alembics', max: 10, gold: 40000, scale: 1.9, req: { tier: 3 }, desc: 'Transmutation 10% faster' }
  ];

  // ---------------------------------------------------------------- HOTBAR
  GC.HOTBAR = [
    { key: 'training',      name: 'Training Classes', unlock: 'training' },
    { key: 'donation',      name: 'Donation Box',     unlock: 'donation' },
    { key: 'store',         name: 'Store',            unlock: 'store' },
    { key: 'skills',        name: 'Guild Skills',     unlock: 'skills' },
    { key: 'jobBoard',      name: 'Job Board',        unlock: 'jobBoard' },
    { key: 'roster',        name: 'Guild Roster',     unlock: 'roster' },
    { key: 'inventory',     name: 'Inventory',        unlock: 'inventory' },
    { key: 'expeditions',   name: 'Expeditions',      unlock: 'expeditions' },
    { key: 'heroTraining',  name: 'Hero Training',    unlock: 'heroTraining' },
    { key: 'tavern',        name: 'Tavern',           unlock: 'tavern' },
    { key: 'transmutation', name: 'Transmutation',    unlock: 'transmutation' },
    { key: 'cosmetics',     name: 'Guild Sign',       unlock: 'cosmetics' },
    { key: 'guild',         name: 'Guild Hall',       unlock: 'guild' },
    { key: 'multiplayer',   name: 'Co-op',            unlock: 'multiplayer' },
    { key: 'settings',      name: 'Settings',         unlock: 'settings' }
  ];

  // ---------------------------------------------------------------- HINTS / TUTORIAL
  GC.HINTS = {
    welcome: { steps: [
      { text: 'Welcome, Guildmaster. This crumbling plot is all you have — for now.', skipAfter: 0 },
      { text: 'Click the guild building to hustle for gold.', skipAfter: 1.5 },
      { text: 'Open Training Classes on the hotbar below. Classes keep earning while the window is closed.', skipAfter: 1.5 },
      { text: 'When you have enough renown and gold, rank up in the Guild Hall to unlock heroes.', skipAfter: 1.5 }
    ] },
    bronze: { steps: [
      { text: 'Bronze Guild! The Job Board is open. Pin up jobs — heroes take them and you get paid on the spot.', skipAfter: 0 },
      { text: 'Heroes who finish 3 jobs for you can be hired from the Roster’s Recruitment tab.', skipAfter: 1.5 }
    ] },
    firstHire: { steps: [
      { text: 'Your first hero! Send them on Expeditions for loot, or train them in Hero Training.', skipAfter: 0 },
      { text: 'Assign heroes to guild systems in the Roster’s Job Assignments tab for always-on bonuses.', skipAfter: 1.5 }
    ] },
    vault: { steps: [{ text: 'The Vault is unlocked! It’s a tab in your Inventory. Everything stacks in it.', skipAfter: 0 }] },
    salary: { steps: [{ text: 'A hero reached Steel grade. Steel and above draw a daily salary. Unpaid heroes go inactive until you pay them.', skipAfter: 0 }] },
    coop: { steps: [{ text: 'Host a co-op session and share the room code. Friends who join play in your guild — your browser runs the game.', skipAfter: 0 }] }
  };
})(window.GC);
