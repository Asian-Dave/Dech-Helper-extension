// Themes, card quality, cEDH signature, Deck DNA and the power score. Our own model on public data:
// Scryfall card text and popularity, EDHREC cEDH play rates, Commander Spellbook combos.
(function (root) {
  const MSD = (root.MSD = root.MSD || {});
  const clamp = (x) => Math.max(0, Math.min(100, Math.round(x)));
  const clamp01 = (x) => Math.max(0, Math.min(1, x));
  const key = (n) => n.split(' // ')[0].trim().toLowerCase();

  // ---- Themes: card-text rules. `slug` matches EDHREC's theme slugs where one exists.
  const has = (re) => (c) => re.test(c.oracle);
  const THEMES = [
    { name: 'Ramp', slug: 'ramp', test: (c, r) => r.includes('ramp') },
    { name: 'Card Draw', slug: 'card-draw', test: (c, r) => r.includes('draw') },
    { name: 'Burn', slug: 'burn', test: has(/deals? (\d+|X|that much|damage equal)[^.]*damage|deals? damage equal/i) },
    { name: 'Graveyard', slug: 'graveyard', test: has(/graveyard/i) },
    { name: 'Discard', slug: 'discard', test: has(/(each opponent|target opponent|each player|target player|that player)[^.]*discards?/i) },
    { name: 'Self-Discard', slug: 'self-discard', test: has(/\bdiscard (a|an|one|two|x|any number of|your hand|that)\b[^.]*card|whenever you discard|\bmadness\b|\bcycling\b/i) },
    { name: 'Big Mana', slug: 'big-mana', test: (c) => c.cmc >= 6 || /\{X\}/.test(c.manaCost) },
    { name: 'Tokens', slug: 'tokens', test: has(/create[^.]*token/i) },
    { name: '+1/+1 Counters', slug: 'plus-1-plus-1-counters', test: has(/\+1\/\+1 counter/i) },
    { name: 'Artifacts', slug: 'artifacts', test: (c) => /\bArtifact\b/.test(c.typeLine) && !/\{T\}: Add/.test(c.oracle) || /\bartifacts? you control\b|whenever an artifact/i.test(c.oracle) },
    { name: 'Enchantments', slug: 'enchantress', test: (c) => /\bEnchantment\b/.test(c.typeLine) || /enchantment spell/i.test(c.oracle) },
    { name: 'Equipment', slug: 'equipment', test: (c) => /\bEquipment\b/.test(c.typeLine) || /equipped creature|\bequip\b/i.test(c.oracle) },
    { name: 'Spellslinger', slug: 'spellslinger', test: (c) => /\b(Instant|Sorcery)\b/.test(c.typeLine) || /whenever you cast an? (instant|sorcery|noncreature)/i.test(c.oracle) },
    { name: 'Lifegain', slug: 'lifegain', test: has(/\bgains? (\d+|x|that much) life|whenever you gain life/i) },
    { name: 'Sacrifice', slug: 'sacrifice', test: has(/sacrifice (a|an|another) (creature|permanent|artifact)|whenever (a|another) creature (you control )?dies/i) },
    { name: 'Blink', slug: 'blink', test: has(/exile[^.]*(then )?return[^.]*to the battlefield|return (it|that card|those cards) to the battlefield under/i) },
    { name: 'Reanimator', slug: 'reanimator', test: has(/(creature card|creature cards?)[^.]*from (a|your|any|all|an opponent's|target player's) graveyards? (on)?to the battlefield|from (a|your|all) graveyards? onto the battlefield/i) },
    { name: 'Mill', slug: 'mill', test: has(/\bmills? (\w+|x) cards?|put the top \w+ cards? of (your|their|target player's|each player's) library into/i) },
    { name: 'Counterspells', slug: 'counterspells', test: (c, r) => r.includes('counterspell') },
    { name: 'Wheels', slug: 'wheels', test: has(/discards? (their|his or her|your) hand[^.]*(then )?draws?|each player draws seven/i) },
    { name: 'Clones', slug: 'clones', test: has(/(becomes|enter as|as) a copy of|create a token that's a copy of (target|another|a) creature/i) },
    { name: 'Theft', slug: 'theft', test: has(/gain control of|cast[^.]*spells? (from among|you don't own)|you may cast [^.]*(exiled|opponent)/i) },
    { name: 'Lands Matter', slug: 'lands-matter', test: has(/\blandfall\b|whenever a land (you control )?enters|play an additional land/i) },
    { name: 'Treasure', slug: 'treasure', test: has(/\btreasure\b/i) },
    { name: 'Extra Turns', slug: 'extra-turns', test: has(/extra turn/i) },
    { name: 'Stax', slug: 'stax', test: has(/(can't|don't) untap|cost \{\d\} more|spells? (your opponents cast )?cost \{\d\} more|players can't|each opponent can't/i) },
    { name: 'Haste', slug: 'haste', test: has(/\bhaste\b/i) },
  ];

  function themes(rows, commanders, data, meta) {
    const cls = MSD.classify;
    const pool = [
      ...commanders.map((c) => ({ card: c, roles: data.roles[key(c.name)] || [], qty: 1 })),
      ...rows.filter((r) => !cls.isLand(r.card)),
    ];
    const nonland = pool.length || 1;
    const popular = new Map((meta?.commander?.themes || []).map((t, i) => [t.slug, i]));
    const found = [];
    for (const t of THEMES) {
      const cards = pool.filter((r) => t.test(r.card, r.roles)).map((r) => r.card.name);
      if (cards.length >= 5) found.push({ name: t.name, slug: t.slug, cards, count: cards.length, share: cards.length / nonland, edhrecRank: popular.get(t.slug) });
    }
    // Typal: the most common creature type, when at least 8 creatures share it.
    const typeCount = {};
    for (const r of pool) if (/\bCreature\b/.test(r.card.typeLine)) for (const s of r.card.subtypes || []) (typeCount[s] ||= []).push(r.card.name);
    const top = Object.entries(typeCount).sort((a, b) => b[1].length - a[1].length)[0];
    if (top && top[1].length >= 8) found.push({ name: `${top[0]} typal`, slug: top[0].toLowerCase() + 's', cards: top[1], count: top[1].length, share: top[1].length / nonland, edhrecRank: popular.get(top[0].toLowerCase() + 's') });
    // Combo: cards that take part in a complete combo.
    const comboCards = [...new Set((meta?.combos?.included || []).flatMap((c) => c.cards))];
    if (comboCards.length) found.push({ name: 'Combo', slug: 'combo', cards: comboCards, count: comboCards.length, share: comboCards.length / nonland, edhrecRank: popular.get('combo') });
    // Archetypes: how the deck plays, from its curve, creatures, ramp and staples.
    const spells = rows.filter((r) => !cls.isLand(r.card));
    const avgMv = spells.reduce((a, r) => a + r.card.cmc, 0) / (spells.length || 1);
    const creatures = pool.filter((r) => /\bCreature\b/.test(r.card.typeLine));
    const interaction = pool.filter((r) => r.roles.some((x) => ['removal', 'counterspell', 'sweeper'].includes(x)));
    const ramp = pool.filter((r) => r.roles.includes('ramp'));
    const big = pool.filter((r) => r.card.cmc >= 6);
    const staples = pool.filter((r) => r.card.edhrecRank != null && r.card.edhrecRank <= 300);
    const arch = (name, slug, list) => found.push({ name, slug, cards: list.map((r) => r.card.name), count: list.length, share: list.length / nonland, edhrecRank: popular.get(slug), archetype: true });
    if (avgMv <= 2.6 && creatures.length >= 25) arch('Aggro', 'aggro', creatures);
    else if (interaction.length >= 18 && creatures.length <= 15) arch('Control', 'control', interaction);
    else if (creatures.length >= 10 && avgMv >= 2.6 && avgMv <= 3.8) arch('Midrange', 'midrange', creatures);
    if (ramp.length >= 12 && big.length >= 3) arch('Big Mana', 'big-mana', [...ramp, ...big]);
    if (staples.length / nonland >= 0.2) arch('Good Stuff', 'good-stuff', staples);
    // Rank: share of the deck, nudged up when the theme is popular for this commander on EDHREC.
    for (const f of found) f.weight = f.share + (f.edhrecRank != null ? 0.12 * (1 - f.edhrecRank / 30) : 0);
    found.sort((a, b) => b.weight - a.weight);
    return found.slice(0, 9).map((f, i) => ({ ...f, major: i === 0 || f.share >= 0.3 }));
  }

  // ---- Card quality and cEDH signature
  // Popularity across all Commander decks from Scryfall's EDHREC rank (1 = most played).
  const popularity = (rank) => (rank == null ? 0 : clamp01(1 - Math.log10(rank) / Math.log10(25000)));

  function cardPower(rows, commanders, meta) {
    const cls = MSD.classify;
    const seen = new Set();
    const pool = [];
    for (const c of [...commanders, ...rows.filter((r) => !cls.isLand(r.card) || !/\bBasic\b/.test(r.card.typeLine)).map((r) => r.card)]) {
      if (seen.has(c.name)) continue;
      seen.add(c.name);
      pool.push(c);
    }
    const cedh = meta?.cedh || {};
    const cards = pool.map((c) => {
      const rate = cedh[key(c.name)];
      const tracked = rate != null || c.gameChanger;
      const quality = c.gameChanger ? 1 : clamp01((rate || 0) / 0.3); // in 30% of cEDH decks = full marks
      const signature = (rate || 0) * (1 - popularity(c.edhrecRank)); // played in cEDH, rare elsewhere
      return { name: c.name, rate: rate || 0, tracked, quality, signature, gameChanger: c.gameChanger };
    });
    const n = cards.length || 1;
    const qRaw = cards.reduce((a, c) => a + c.quality, 0) / n;
    const sRaw = cards.reduce((a, c) => a + c.signature, 0) / n;
    const tracked = cards.filter((c) => c.tracked);
    const byPower = cards.slice().sort((a, b) => b.quality - a.quality || b.rate - a.rate);
    return {
      available: !!meta?.cedhSource,
      quality: clamp(qRaw * 105), // scales calibrated once on the Clown reference deck
      signature: clamp(sRaw * 285),
      footprint: tracked.length / n,
      tracked: tracked.length,
      unique: cards.length,
      untracked: cards.filter((c) => !c.tracked).map((c) => c.name),
      top: byPower.slice(0, 5),
      bottom: byPower.slice(-5).reverse(),
      meta: tracked.filter((c) => c.rate > 0).sort((a, b) => b.rate - a.rate),
    };
  }

  // ---- Deck DNA: distance to four reference deck types we define from deckbuilding norms.
  // Features (0..1): card quality, cEDH signature, structure, game changers, fast mana, tutors, curve.
  const REFERENCES = [
    { name: 'Homebrew', power: 15, color: '#9aa0a6', f: [0.05, 0.03, 0.1, 0, 0.05, 0.03, 0.15] },
    { name: 'Precon', power: 35, color: '#FF8A3D', f: [0.18, 0.08, 0.22, 0.05, 0.15, 0.1, 0.3] },
    { name: 'Optimized', power: 70, color: '#5B8DEF', f: [0.55, 0.32, 0.4, 0.35, 0.35, 0.35, 0.5] },
    { name: 'cEDH', power: 95, color: '#A78BFA', f: [0.85, 0.75, 0.75, 0.8, 0.85, 0.8, 0.9] },
  ];
  function dna(features) {
    const sims = REFERENCES.map((ref) => {
      const d2 = ref.f.reduce((a, v, i) => a + (v - features[i]) ** 2, 0) / ref.f.length;
      return { ...ref, similarity: clamp(100 * Math.exp(-d2 / (2 * 0.16 ** 2))) };
    });
    const w = sims.reduce((a, s) => a + s.similarity ** 2, 0) || 1;
    const score = sims.reduce((a, s) => a + s.power * s.similarity ** 2, 0) / w;
    const ranked = sims.slice().sort((a, b) => b.similarity - a.similarity);
    return { refs: sims, score: clamp(score), closest: ranked[0], gap: ranked[0].similarity - ranked[1].similarity };
  }

  const WEIGHTS = { dna: 0.65, quality: 0.13, signature: 0.12, structure: 0.1 };
  function powerScore(f) {
    const d = dna([f.quality / 100, f.signature / 100, f.structure / 100, Math.min(1, f.gameChangers / 8), Math.min(1, f.fastMana / 8), Math.min(1, f.tutors / 10), f.curve / 100]);
    const parts = {
      dna: d.score * WEIGHTS.dna,
      quality: f.quality * WEIGHTS.quality,
      signature: f.signature * WEIGHTS.signature,
      structure: f.structure * WEIGHTS.structure,
    };
    const bonus = f.commanderBonus || 0;
    return { score: clamp(parts.dna + parts.quality + parts.signature + parts.structure + bonus), parts, bonus, dna: d };
  }

  MSD.insights = { themes, cardPower, powerScore, REFERENCES, WEIGHTS, THEMES };
})(typeof globalThis !== 'undefined' ? globalThis : self);
