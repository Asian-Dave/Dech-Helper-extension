// Manabase packages: a land base for the deck's colors at a budget, built from Scryfall's list of
// Commander lands (most played first), then scored with our own Mana Health.
// Utility lands (lands that don't fix colors) and lands the user locks stay in the deck.
(function (root) {
  const MSD = (root.MSD = root.MSD || {});

  // Highest price per land for each budget tier (USD, Scryfall's nonfoil price).
  const TIERS = [
    { id: 'eco', label: 'Eco', name: 'Economy', cap: 1 },
    { id: 'budget', label: 'Budget', name: 'Budget', cap: 5 },
    { id: 'optimized', label: 'Optimized', name: 'Optimized', cap: 40 },
    { id: 'premium', label: 'Premium', name: 'Premium', cap: 150 },
    { id: 'unlimited', label: 'Unlimited', name: 'No limit', cap: Infinity },
  ];
  const BASIC_OF = { W: 'Plains', U: 'Island', B: 'Swamp', R: 'Mountain', G: 'Forest' };
  // Share of the lands that are nonbasic, by number of colors.
  const NONBASIC_SHARE = [0, 0, 0.6, 0.8, 0.9, 0.9];

  const key = (n) => n.split(' // ')[0].trim().toLowerCase();
  const isBasic = (c) => /\bBasic\b/.test(c.typeLine);
  const popularity = (rank) => (rank == null ? 0 : Math.max(0, 1 - Math.log10(rank) / Math.log10(25000)));

  // A short label for the land's cycle, like the tags on Mythic's land tiles.
  function cycle(c) {
    const t = c.frontOracle || '';
    const types = MSD.classify.landTypes(c);
    if (isBasic(c)) return 'Basic';
    if (MSD.classify.isFetch(c)) return 'Fetch';
    if (/Command Tower/.test(c.name)) return 'Staple';
    if (types.length >= 3) return 'Triome';
    if (types.length === 2 && !t.replace(/\([^)]*\)/g, '').trim()) return 'Original dual';
    if (/you may pay 2 life/i.test(t)) return 'Shock';
    if (/two or more opponents/i.test(t)) return 'Bond';
    if (/two or more basic lands/i.test(t)) return 'Battle';
    if (/two or more other lands/i.test(t)) return 'Slow';
    if (/two or fewer other lands/i.test(t)) return 'Fast';
    if (/unless you control an? (Plains|Island|Swamp|Mountain|Forest)/i.test(t)) return 'Check';
    if (/deals 1 damage to you/i.test(t)) return 'Pain';
    if (/enters (the battlefield )?tapped/i.test(t) && !/unless/i.test(t)) return 'Tapped';
    return 'Land';
  }

  // Builds the package. ctx: { deck, data, result }, opts: { tier, preferOwn, locked:Set<name>, pool }
  function build(ctx, opts) {
    const cls = MSD.classify;
    const { deck, data, result: r } = ctx;
    const colors = r.deckColors;
    const tier = TIERS.find((t) => t.id === opts.tier) || TIERS[2];
    const locked = opts.locked || new Set();
    const lc = r.checks.find((c) => c.id === 'landCount')?.extra;
    const target = lc ? Math.round((lc.recRange[0] + lc.recRange[1]) / 2) : Math.max(r.landCount, 36);
    const fetchTypes = colors.map((c) => BASIC_OF[c]);
    const made = (c) => cls.landColors(c, colors, fetchTypes);
    // A land "fixes" when it makes 2+ of the deck's colors for just {T}, or fetches cheaply,
    // without restrictions (creature type, legendary spells, only for the commander...).
    const direct = (c) => /(^|\n|\()\{T\}: Add (\{[WUBRG]\}|one mana of any color)/.test(c.frontOracle) || MSD.classify.landTypes(c).length >= 2;
    const cheapFetch = (c) => cls.isFetch(c) && !/\{[1-9]\}[^.]*Sacrifice/i.test(c.frontOracle) && !/destroy/i.test(c.frontOracle);
    const restricted = (c) => /Spend this mana only|choose a creature type|could produce|that a land an opponent/i.test(c.frontOracle);
    const fixes = (c) => colors.length >= 2 && made(c).length >= 2 && (direct(c) || cheapFetch(c)) && !restricted(c);

    // Current lands, with quantities.
    const current = [];
    for (const e of deck.entries) {
      const c = data.cards[key(e.name)];
      if (c && cls.isLand(c)) current.push({ card: c, qty: e.qty });
    }
    // Kept: utility lands (nonbasic, don't fix colors), unless unlocked; plus anything the user locked.
    const unlocked = opts.unlocked || new Set();
    // Utility lands: nonbasic lands that make at most one of the deck's colors (Reliquary Tower, Bojuka Bog...).
    const utilityLand = (c) => !isBasic(c) && !cls.isFetch(c) && made(c).length <= 1 && colors.length >= 2;
    const kept = current.filter(({ card }) => (utilityLand(card) && !unlocked.has(card.name)) || locked.has(card.name));
    const keptNames = new Set(kept.map((k) => k.card.name));
    const keptCount = kept.reduce((a, k) => a + k.qty, 0);
    const inDeck = new Set(current.map((c) => c.card.name));

    // Nonbasic slots for this color count; the rest are basics.
    const free = Math.max(0, target - keptCount);
    const nonbasicSlots = Math.round(free * (NONBASIC_SHARE[colors.length] ?? 0));
    const candidates = (opts.pool?.lands || [])
      .filter((c) => cls.isLand(c) && !keptNames.has(c.name) && fixes(c))
      .filter((c) => tier.cap === Infinity || (c.priceUsd != null && c.priceUsd <= tier.cap) || (opts.preferOwn && inDeck.has(c.name)))
      .map((c) => {
        // Fetches for basics bring the basic in tapped.
        const basicFetch = cls.isFetch(c) && !cls.fetchTypes(c).length;
        const enters = basicFetch && /battlefield tapped/i.test(c.frontOracle) ? 'tapped' : cls.enterState(c);
        let score = popularity(c.edhrecRank) + (enters === 'untapped' ? 0.35 : enters === 'conditional' ? 0.2 : -0.1);
        // EDHREC ranks favor lands every deck can play; on-color duals and triomes are the better fixers.
        const id = c.colorIdentity.filter((x) => colors.includes(x)).length;
        if (id >= 2) score += 0.2 + (id >= 3 ? 0.05 : 0);
        if (cls.isFetch(c) && cls.fetchTypes(c).length >= 2) score += 0.15;
        if (basicFetch) score -= 0.15;
        if (opts.preferOwn && inDeck.has(c.name)) score += 0.4;
        return { card: c, score };
      })
      .sort((a, b) => b.score - a.score);
    const chosen = candidates.slice(0, nonbasicSlots).map((c) => ({ card: c.card, qty: 1 }));

    // Basics for the remaining slots, split by colored pip share (largest remainder).
    const basicsNeeded = free - chosen.length;
    const cb = r.checks.find((c) => c.id === 'colorBalance')?.extra?.colorRows || [];
    const shares = colors.length ? colors.map((col) => ({ col, share: cb.find((x) => x.color === col)?.pipShare ?? 1 / colors.length })) : [];
    const basics = [];
    const pick = (name) => (opts.pool?.basics || []).find((b) => b.name === name) || data.cards[key(name)];
    if (!colors.length) basics.push({ name: 'Wastes', n: basicsNeeded });
    else {
      const raw = shares.map((s) => ({ ...s, exact: s.share * basicsNeeded }));
      raw.forEach((x) => { x.n = Math.floor(x.exact); });
      let left = basicsNeeded - raw.reduce((a, x) => a + x.n, 0);
      for (const x of raw.slice().sort((a, b) => (b.exact - b.n) - (a.exact - a.n))) { if (left-- <= 0) break; x.n += 1; }
      for (const x of raw) if (x.n) basics.push({ name: BASIC_OF[x.col], n: x.n });
    }
    const basicLines = basics.map((b) => ({ card: pick(b.name), qty: b.n })).filter((b) => b.card && b.qty > 0);

    const pkg = [...kept, ...chosen, ...basicLines];
    // Differences against the current lands, per card.
    const qty = (list) => { const m = new Map(); for (const l of list) m.set(l.card.name, (m.get(l.card.name) || 0) + l.qty); return m; };
    const before = qty(current), after = qty(pkg);
    const cardOf = new Map([...current, ...pkg].map((l) => [l.card.name, l.card]));
    const added = [], removed = [], keptList = [];
    for (const [name, n] of after) {
      const was = before.get(name) || 0;
      if (n > was) added.push({ card: cardOf.get(name), qty: n - was });
      if (was) keptList.push({ card: cardOf.get(name), qty: Math.min(n, was), utility: keptNames.has(name) && !locked.has(name), locked: locked.has(name) });
    }
    for (const [name, was] of before) {
      const n = after.get(name) || 0;
      if (was > n) removed.push({ card: cardOf.get(name), qty: was - n });
    }
    const price = pkg.reduce((a, l) => a + (l.card.priceUsd || 0) * l.qty, 0);
    const lands = pkg.reduce((a, l) => a + l.qty, 0);
    const utility = kept.filter((k) => !locked.has(k.card.name)).length;
    return { tier, target, lands, price, pkg, added, removed, kept: keptList, utility, candidates: candidates.length };
  }

  // Mana Health of the deck with the package in place of its lands (our own analysis, fewer sims).
  function predict(ctx, pkg) {
    const cls = MSD.classify;
    const { deck, data } = ctx;
    const entries = deck.entries.filter((e) => { const c = data.cards[key(e.name)]; return !(c && cls.isLand(c)); })
      .concat(pkg.pkg.map((l) => ({ name: l.card.name, qty: l.qty })));
    const cards = { ...data.cards };
    const roles = { ...data.roles };
    for (const l of pkg.pkg) { cards[key(l.card.name)] ||= l.card; roles[key(l.card.name)] ||= []; }
    return MSD.analyze({ ...deck, entries }, { ...data, cards, roles }, { sims: 3000 }).manaHealth;
  }

  const lines = (list) => list.map((l) => `${l.qty} ${l.card.name}`).join('\n');
  function exportText(pkg) {
    return `// Manabase package (${pkg.tier.name}), ${pkg.lands} lands, about $${pkg.price.toFixed(2)}\n${lines(pkg.pkg)}\n\n// Add\n${lines(pkg.added)}\n\n// Remove\n${lines(pkg.removed)}\n`;
  }
  function exportCsv(pkg) {
    const q = (s) => `"${String(s).replace(/"/g, '""')}"`;
    const rows = [['change', 'quantity', 'name', 'type', 'price_usd']];
    for (const [kind, list] of [['add', pkg.added], ['remove', pkg.removed], ['keep', pkg.kept]]) for (const l of list) rows.push([kind, l.qty, l.card.name, cycle(l.card), l.card.priceUsd ?? '']);
    return rows.map((r) => r.map(q).join(',')).join('\n') + '\n';
  }

  MSD.manabase = { TIERS, build, predict, cycle, exportText, exportCsv };
})(typeof globalThis !== 'undefined' ? globalThis : this);
