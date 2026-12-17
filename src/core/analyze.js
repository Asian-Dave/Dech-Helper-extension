// Step 1 analysis: Mana Health (7 checks + odds) and the power metrics.
// Thresholds marked "Mythic" are the ones Mythic Tools shows in its own panel; the rest are our own.
(function (root) {
  const MSD = (root.MSD = root.MSD || {});
  const C = () => MSD.classify;
  const clamp = (x) => Math.max(0, Math.min(100, Math.round(x)));
  const linear = (value, zeroAt, fullAt) => clamp(((value - zeroAt) / (fullAt - zeroAt)) * 100);

  // Mana Health weights: tuned so the Clown reference deck lands near Mythic's 74.
  const MANA_WEIGHTS = { landCount: 1.5, colorBalance: 1.5, commanderCast: 1.5, ramp: 1, tapLands: 1, colorlessLands: 0.5, fetchTargets: 0.5 };

  function buildRows(deck, data) {
    const { cards, roles } = data;
    const k = MSD.scryfall.cardKey;
    const rows = [];
    const missing = [];
    for (const e of deck.entries) {
      const card = cards[k(e.name)];
      if (!card) { missing.push(e.name); continue; }
      rows.push({ name: card.name, qty: e.qty, card, roles: roles[k(e.name)] || [] });
    }
    const commanders = deck.commanders.map((n) => cards[k(n)]).filter(Boolean);
    return { rows, commanders, missing };
  }

  function seededRng(rows, cmd) {
    let h = 2166136261;
    for (const ch of cmd.name + rows.map((r) => r.qty + r.name).sort().join('|')) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
    let a = h >>> 0;
    return () => { // mulberry32
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function analyze(deck, data, opts = {}) {
    const cls = C();
    const { rows, commanders, missing } = buildRows(deck, data);
    const deckColors = commanders.length
      ? [...new Set(commanders.flatMap((c) => c.colorIdentity))]
      : [...new Set(rows.flatMap((r) => r.card.colorIdentity))];
    const N = rows.reduce((a, r) => a + r.qty, 0);
    const landRows = rows.filter((r) => cls.isLand(r.card));
    const spellRows = rows.filter((r) => !cls.isLand(r.card));
    const landCount = landRows.reduce((a, r) => a + r.qty, 0);
    const deckLandTypes = [...new Set(landRows.flatMap((r) => cls.landTypes(r.card)))];
    const has = (r, role) => r.roles.includes(role);
    const count = (list, pred) => list.filter(pred).reduce((a, r) => a + r.qty, 0);
    const names = (list, pred) => list.filter(pred).map((r) => (r.qty > 1 ? `${r.qty}× ${r.name}` : r.name));

    // ---- Basic numbers
    const spellCount = spellRows.reduce((a, r) => a + r.qty, 0);
    const avgMv = spellCount ? spellRows.reduce((a, r) => a + r.card.cmc * r.qty, 0) / spellCount : 0;
    // Average mana value as Mythic shows it: nonland cards including the commander.
    const avgMvWithCmd = (spellRows.reduce((a, r) => a + r.card.cmc * r.qty, 0) + commanders.reduce((a, c) => a + c.cmc, 0)) / ((spellCount + commanders.length) || 1);
    const rampCount = count(spellRows, (r) => has(r, 'ramp'));
    const cheapHelpers = count(spellRows, (r) => r.card.cmc <= 2 && (has(r, 'ramp') || has(r, 'draw')));

    // ---- 1. Land count: Frank Karsten's 99-card formula
    const recommended = 31.42 + 3.13 * avgMv - 0.28 * cheapHelpers;
    const landDiff = landCount - recommended;
    const landCountScore = clamp(100 - 15 * Math.max(0, Math.abs(landDiff) - 1));

    // ---- 2. Color balance: share of colored pips vs share of colored sources
    const pipTotals = { W: 0, U: 0, B: 0, R: 0, G: 0 };
    for (const r of [...spellRows, ...commanders.map((c) => ({ card: c, qty: 1 }))]) {
      const p = cls.pips(r.card.manaCost);
      for (const col of cls.COLORS) pipTotals[col] += p[col] * r.qty;
    }
    const sourceTotals = { W: 0, U: 0, B: 0, R: 0, G: 0 };
    const landInfo = landRows.map((r) => {
      const colors = cls.landColors(r.card, deckColors, deckLandTypes);
      for (const col of colors) sourceTotals[col] += r.qty;
      return { ...r, colors, enters: cls.enterState(r.card), fetch: cls.isFetch(r.card) };
    });
    const pipSum = deckColors.reduce((a, c) => a + pipTotals[c], 0) || 1;
    const srcSum = deckColors.reduce((a, c) => a + sourceTotals[c], 0) || 1;
    let deficit = 0;
    let lowSourcePenalty = 0;
    const colorRows = deckColors.map((col) => {
      const pipShare = pipTotals[col] / pipSum;
      const srcShare = sourceTotals[col] / srcSum;
      deficit += Math.max(0, pipShare - srcShare);
      if (pipTotals[col] > 0 && sourceTotals[col] < 10) lowSourcePenalty += 5 * (10 - sourceTotals[col]);
      return { color: col, pips: pipTotals[col], sources: sourceTotals[col], pipShare, srcShare };
    });
    const colorScore = clamp(100 - 150 * deficit - lowSourcePenalty);

    // ---- 3. Commander castability (simulation)
    let commanderCast = null;
    const library = [];
    for (const r of rows) {
      const isLand = cls.isLand(r.card);
      const li = isLand ? landInfo.find((l) => l.name === r.name) : null;
      const ramp = isLand ? null : cls.rampKind(r.card, r.roles);
      const colors = isLand ? li.colors
        : ramp?.kind === 'land' ? deckColors
        : r.card.produced.filter((x) => deckColors.includes(x));
      for (let i = 0; i < r.qty; i++) library.push({ land: isLand, enters: li?.enters, colors, ramp, cmc: r.card.cmc });
    }
    if (commanders.length && library.length >= 30) {
      const cmd = commanders.slice().sort((a, b) => b.cmc - a.cmc)[0];
      const p = cls.pips(cmd.manaCost);
      const need = { ...p, cmc: cmd.cmc };
      // Seeded from the deck list, so the same deck always gets the same numbers.
      // Opening hands with 3+ lands only (land-light hands get mulliganed), on the play.
      const sims = opts.sims || 10000;
      const curve = MSD.math.simulateCommander(library, need, { sims, rng: opts.rng || seededRng(rows, cmd), minLands: 3, onDraw: true });
      const t = Math.max(1, Math.round(cmd.cmc));
      const onCurve = curve[t - 1] ?? 0;
      const oneLate = curve[t] ?? onCurve;
      const ahead = t >= 2 ? curve[t - 2] ?? 0 : 0;
      // Color bottleneck: a commander color with fewer than 12 sources.
      const weak = cls.COLORS.filter((col) => p[col] > 0).map((col) => ({ col, n: sourceTotals[col] })).filter((x) => x.n < 12).sort((a, b) => a.n - b.n)[0];
      commanderCast = { name: cmd.name, cmc: cmd.cmc, curve, onCurve, oneLate, ahead, valid: curve.valid, sims, bottleneck: weak ? `${weak.col} (${weak.n} sources)` : null,
        score: clamp(onCurve * 100) };
    }

    // ---- 4. Ramp: weighted for cost. Cheap ramp counts fully, 3-drops 0.7, 4+ 0.4, one-shot
    // rituals 0.5. 10 effective ramp scores 100.
    const rampRows = spellRows.filter((r) => has(r, 'ramp') || cls.rampKind(r.card, r.roles));
    const rampKindOf = (r) => {
      const c = r.card, k = cls.rampKind(c, r.roles);
      if (/\b(Instant|Sorcery)\b/.test(c.typeLine) && /\badd \{/i.test(c.oracle) && !/search/i.test(c.oracle)) return 'ritual';
      if (k?.kind === 'permanent') return k.dork ? 'dork' : /\bArtifact\b/.test(c.typeLine) ? 'rock' : 'other';
      if (k?.kind === 'land' || /\bland\b[^.]*onto the battlefield/i.test(c.oracle)) return 'land';
      if (/treasure/i.test(c.oracle)) return 'treasure';
      return 'other';
    };
    const rampItems = rampRows.map((r) => {
      const kind = rampKindOf(r);
      const weight = kind === 'ritual' ? 0.5 : r.card.cmc <= 2 ? 1 : r.card.cmc === 3 ? 0.7 : 0.4;
      return { name: r.name, qty: r.qty, kind, cmc: r.card.cmc, weight };
    });
    const effectiveRamp = rampItems.reduce((a, x) => a + x.weight * x.qty, 0);
    const rampScore = clamp((effectiveRamp / 10) * 100);
    const kindCount = (k) => rampItems.filter((x) => x.kind === k).reduce((a, x) => a + x.qty, 0);
    const rampKinds = [['Mana rocks', 'rock'], ['Mana dorks', 'dork'], ['Land ramp', 'land'], ['Rituals', 'ritual'], ['Treasure', 'treasure'], ['Other', 'other']]
      .map(([label, k]) => ({ label, kind: k, count: kindCount(k), cards: rampItems.filter((x) => x.kind === k).map((x) => x.name) })).filter((x) => x.count);
    const tierOf = (x) => (x.kind === 'ritual' ? 'ritual' : x.cmc <= 2 ? 'cheap' : x.cmc === 3 ? 'mid' : 'high');
    const rampTiers = [['Cheap ramp (mana value 0–2)', 'cheap', 1], ['Mid-cost ramp (mana value 3)', 'mid', 0.7], ['Expensive ramp (mana value 4+)', 'high', 0.4], ['Rituals (one-time)', 'ritual', 0.5]]
      .map(([label, t, w]) => ({ label, weight: w, count: rampItems.filter((x) => tierOf(x) === t).reduce((a, x) => a + x.qty, 0) })).filter((x) => x.count);
    const cheapRamp = rampItems.filter((x) => tierOf(x) === 'cheap');
    const cheapRocks = cheapRamp.filter((x) => x.kind === 'rock').reduce((a, x) => a + x.qty, 0);

    // ---- 5. Tapped lands
    const alwaysTapped = landInfo.filter((l) => l.enters === 'tapped');
    const condTapped = landInfo.filter((l) => l.enters === 'conditional');
    const sumQty = (l) => l.reduce((a, r) => a + r.qty, 0);
    const tapScore = clamp(100 - 8 * sumQty(alwaysTapped) - 2.5 * sumQty(condTapped));

    // ---- 6. Colorless lands
    const colorless = deckColors.length ? landInfo.filter((l) => !l.colors.length) : [];
    const colorlessScore = clamp(100 - 12 * sumQty(colorless));

    // ---- 7. Fetch targets
    const fetches = landInfo.filter((l) => l.fetch);
    const fetchDetails = fetches.map((f) => {
      const named = cls.fetchTypes(f.card);
      const basicOnly = /basic land/i.test(f.card.frontOracle);
      const targets = landRows.filter((r) => r !== f && cls.landTypes(r.card).some((t) => !named.length || named.includes(t))
        && (!basicOnly || /\bBasic\b/.test(r.card.typeLine)));
      return { name: f.name, targets: targets.reduce((a, r) => a + r.qty, 0) };
    });
    const fetchScore = fetches.length ? clamp(fetchDetails.reduce((a, f) => a + Math.min(1, f.targets / 3), 0) / fetches.length * 100) : 100;

    const recRange = [Math.round(recommended) - 1, Math.round(recommended) + 1];
    const COLOR_NAMES = { W: 'White', U: 'Blue', B: 'Black', R: 'Red', G: 'Green' };
    for (const c of colorRows) c.diff = c.srcShare - c.pipShare;
    const worstColor = colorRows.filter((c) => c.pips).sort((a, b) => a.diff - b.diff)[0] || null;
    const fetchTargets = landRows.filter((r) => !cls.isFetch(r.card) && fetches.some((f) => {
      const named = cls.fetchTypes(f.card);
      return cls.landTypes(r.card).some((t) => !named.length || named.includes(t)) && (!/basic land/i.test(f.card.frontOracle) || /\bBasic\b/.test(r.card.typeLine));
    })).reduce((a, r) => a + r.qty, 0);

    const checks = [
      { id: 'landCount', label: 'Land count', score: landCountScore,
        detail: landCount < recRange[0] ? `Running ${landCount} lands — ${recRange[0] - landCount} below the recommended ${recRange.join('–')} range (average mana value ${avgMv.toFixed(2)}, ${cheapHelpers} cheap ramp and draw cards).`
          : landCount > recRange[1] ? `Running ${landCount} lands — ${landCount - recRange[1]} above the recommended ${recRange.join('–')} range (average mana value ${avgMv.toFixed(2)}, ${cheapHelpers} cheap ramp and draw cards).`
          : `Running ${landCount} lands, inside the recommended ${recRange.join('–')} range (average mana value ${avgMv.toFixed(2)}).`,
        extra: { landCount, recRange, avgMv, tip: landCount < recRange[0] ? `Consider adding ${recRange[0] - landCount} more ${recRange[0] - landCount === 1 ? 'land' : 'lands'}.` : landCount > recRange[1] ? `Consider cutting ${landCount - recRange[1]} ${landCount - recRange[1] === 1 ? 'land' : 'lands'}.` : null } },
      { id: 'colorBalance', label: 'Color balance', score: colorScore,
        detail: !colorRows.length ? 'Colorless deck.' : worstColor && worstColor.diff < -0.1 ? `${COLOR_NAMES[worstColor.color]} is under-produced: ${Math.round(worstColor.pipShare * 100)}% of your color costs, ${Math.round(worstColor.srcShare * 100)}% of your colored sources.`
          : 'Color production is well balanced with your color costs.',
        extra: { colorRows, worst: worstColor, cost: pipSum, production: srcSum } },
      { id: 'commanderCast', label: 'Commander cast', score: commanderCast ? commanderCast.score : null,
        detail: commanderCast ? `${commanderCast.name}: ${Math.round(commanderCast.onCurve * 100)}% on curve by turn ${Math.round(commanderCast.cmc)}, ${Math.round(commanderCast.ahead * 100)}% a turn ahead.` : 'No commander set.',
        extra: commanderCast ? { ...commanderCast, fast: [...spellRows, ...landRows].filter((r) => cls.FAST_MANA.has(r.name.toLowerCase())).map((r) => r.name), lands: landCount, ramp: rampItems.length } : null },
      { id: 'ramp', label: 'Ramp', score: rampScore,
        detail: `${rampItems.reduce((a, x) => a + x.qty, 0)} ramp sources. Weighted for cost they amount to ${effectiveRamp.toFixed(1)} effective ramp — higher-cost cards and one-shot rituals count for less.`
          + (cheapRamp.length && cheapRocks / cheapRamp.length > 0.6 ? ` ${cheapRocks} of ${cheapRamp.reduce((a, x) => a + x.qty, 0)} cheap ramp pieces are mana rocks — vulnerable to artifact sweepers.` : ''),
        cards: rampItems.map((x) => x.name), extra: { kinds: rampKinds, tiers: rampTiers, effective: effectiveRamp } },
      { id: 'tapLands', label: 'Tapped lands', score: tapScore,
        detail: `${sumQty(alwaysTapped)} always tapped, ${sumQty(condTapped)} conditionally tapped, ${landCount - sumQty(alwaysTapped) - sumQty(condTapped)} untapped.`,
        cards: [...alwaysTapped.map((l) => l.name), ...condTapped.map((l) => `${l.name} (conditional)`)],
        extra: { tapped: alwaysTapped.map((l) => l.name), conditional: condTapped.map((l) => l.name), nTapped: sumQty(alwaysTapped), nCond: sumQty(condTapped), nUntapped: landCount - sumQty(alwaysTapped) - sumQty(condTapped) } },
      { id: 'colorlessLands', label: 'Colorless lands', score: colorlessScore,
        detail: !sumQty(colorless) ? 'Every land makes at least one of your colors.' : sumQty(colorless) <= 2 ? `Only ${sumQty(colorless)} colorless-only ${sumQty(colorless) === 1 ? 'land' : 'lands'} — good color density.` : `${sumQty(colorless)} lands make no mana of your colors.`,
        cards: colorless.map((l) => l.name), extra: { n: sumQty(colorless), total: landCount } },
      { id: 'fetchTargets', label: 'Fetch targets', score: fetchScore,
        detail: !fetches.length ? 'No fetch lands, nothing to check.' : `${sumQty(fetches)} fetch lands with ${fetchTargets} targets` + (fetchDetails.every((f) => f.targets >= 2) ? ' — every fetch has multiple options.' : ' — some fetches have few options.'),
        cards: fetchDetails.map((f) => `${f.name} (${f.targets})`), extra: { fetches: sumQty(fetches), targets: fetchTargets } },
    ];
    const QUESTIONS = {
      landCount: 'Do you run enough lands for your mana curve?',
      colorBalance: 'Do your lands make the colors your spells need?',
      commanderCast: 'How often can you cast your commander on curve?',
      ramp: 'Do you have enough ramp to speed up your game plan?',
      tapLands: 'How many of your lands enter tapped, slowing your tempo?',
      colorlessLands: 'How many lands make no mana of your colors?',
      fetchTargets: 'Do your fetch lands have enough targets?',
    };
    for (const c of checks) c.question = QUESTIONS[c.id];
    let wSum = 0, sSum = 0;
    for (const c of checks) if (c.score != null) { wSum += MANA_WEIGHTS[c.id]; sSum += MANA_WEIGHTS[c.id] * c.score; }
    const manaHealth = wSum ? clamp(sSum / wSum) : null;

    // ---- Odds
    const hand = MSD.math.openingHand(N, landCount);
    const recommendedRange = avgMv >= 2.8 ? [3, 4] : [2, 4];

    // ---- Power metrics (Mythic's on-screen thresholds)
    const tutors = count(spellRows, (r) => has(r, 'tutor'));
    const counters = count(spellRows, (r) => has(r, 'counterspell'));
    const removal = count(spellRows, (r) => has(r, 'removal') && !has(r, 'counterspell'));
    const fast = [...spellRows, ...landRows].filter((r) => cls.FAST_MANA.has(r.name.toLowerCase()));
    const fastCount = fast.reduce((a, r) => a + r.qty, 0);
    const gameChangers = rows.filter((r) => r.card.gameChanger).concat(commanders.filter((c) => c.gameChanger).map((c) => ({ name: c.name, qty: 1 })));
    const ci = deckColors.join('') || 'C';
    const find = (q) => `https://scryfall.com/search?order=edhrec&q=${encodeURIComponent(`${q} id<=${ci} f:commander`)}`;
    const combosComplete = data.meta?.combos?.included || [];
    const power = [
      { id: 'avgMv', label: 'Average mana value', score: linear(avgMvWithCmd, 3.5, 1.5), detail: `${avgMvWithCmd.toFixed(2)} now · 3.5+ scores 0, 1.5 scores 100.`,
        scale: ['3.5+ → 0/100', `${avgMvWithCmd.toFixed(1)} now`, '1.5 → 100/100'], cards: names(spellRows, (r) => r.card.cmc >= 5).slice(0, 30), cardsLabel: 'Cards with mana value 5+' },
      { id: 'tutors', label: 'Tutors', score: linear(tutors, 0, 10), detail: `${tutors} tutors · 10 tutors scores 100`, cards: names(spellRows, (r) => has(r, 'tutor')),
        finds: [['Find tutors', find('otag:tutor')]] },
      { id: 'combos', label: 'Combos', score: linear(combosComplete.length, 0, 5),
        detail: data.meta?.combos ? `${combosComplete.length} complete · 5 combos scores 100` : 'Combo data unavailable (Commander Spellbook)',
        cards: combosComplete.map((c) => c.cards.join(' + ')),
        finds: data.meta?.combos?.almost?.length ? [[`${data.meta.combos.almost.length} one card away`, `https://commanderspellbook.com/search/?q=${encodeURIComponent(commanders.map((c) => `card="${c.name}"`).join(' ') || 'ci:' + ci)}`]] : [] },
      { id: 'interaction', label: 'Interaction', score: linear(counters + removal, 0, 20),
        detail: `${counters + removal} interaction cards = ${counters} counterspells + ${removal} removal spells · 20 cards scores 100`,
        cards: names(spellRows, (r) => has(r, 'counterspell') || has(r, 'removal')),
        finds: [['Find removal', find('otag:removal')], ['Find counterspells', find('otag:counterspell')]] },
      { id: 'fastMana', label: 'Fast mana', score: linear(fastCount, 0, 8), detail: `${fastCount} fast mana sources · 8 sources scores 100`, cards: fast.map((r) => r.name),
        finds: [['Find fast mana', find('otag:mana-rock cmc<=1')]] },
      { id: 'gameChangers', label: 'Game Changers', score: null, detail: `${gameChangers.length} Game Changers · they count toward the bracket`, cards: gameChangers.map((r) => r.name),
        finds: [['See all Game Changers', 'https://scryfall.com/search?q=' + encodeURIComponent(`is:gamechanger id<=${ci}`)]] },
    ];

    // ---- Deck Health: role counts against recommended ranges (ranges as Mythic shows them;
    // graveyard hate is our guess). The commander counts too.
    const FINISHER = /each opponent loses|damage to each opponent|you win the game|additional combat phase|creatures you control get \+\d+\/\+\d+/i;
    const healthRows = [...spellRows, ...commanders.map((c) => ({ name: c.name, qty: 1, card: c, roles: data.roles[MSD.scryfall.cardKey(c.name)] || [] }))];
    const HEALTH = [
      { id: 'ramp', label: 'Ramp', range: [8, 12], tag: 'ramp', noun: 'ramp cards' },
      { id: 'draw', label: 'Card draw', range: [8, 12], tag: 'draw', noun: 'card draw sources' },
      { id: 'removal', label: 'Removal', range: [8, 12], tag: 'removal', noun: 'removal cards' },
      { id: 'tutors', label: 'Tutors', range: [1, 6], tag: 'tutor', noun: 'tutors' },
      { id: 'protection', label: 'Protection', range: [4, 6], tag: 'protection', noun: 'protection cards' },
      { id: 'recursion', label: 'Recursion', range: [4, 8], tag: 'recursion', noun: 'recursion cards' },
      { id: 'wipes', label: 'Board wipes', range: [1, 5], tag: 'sweeper', noun: 'board wipes' },
      { id: 'finishers', label: 'Finishers', range: [2, 3], tag: 'win-condition', noun: 'finishers', extra: (r) => FINISHER.test(r.card.oracle) },
      { id: 'gyHate', label: 'Graveyard hate', range: [2, 4], tag: 'graveyard-hate', noun: 'graveyard hate cards' },
    ];
    // Verdict wording per level (low, in range, at or above the range).
    const VERDICTS = {
      ramp: ['Slow mana development', 'Steady mana development', 'Fast mana development'],
      draw: ['Low card advantage', 'Adequate card advantage', 'High card advantage'],
      removal: ['Light removal suite', 'Adequate removal', 'Deep removal suite'],
      tutors: ['No tutors', 'Adequate tutors', 'Many tutors'],
      protection: ['Exposed key pieces', 'Some protection', 'Well-protected key pieces'],
      recursion: ['Limited recursion', 'Some recursion', 'Strong recursion'],
      wipes: ['No reset button', 'Adequate board wipes', 'Plenty of board wipes'],
      finishers: ['Few finishers', 'Some finishers', 'Strong finishers'],
      gyHate: ['Little graveyard hate', 'Some graveyard hate', 'Plenty of graveyard hate'],
    };
    const healthChecks = HEALTH.map((h) => {
      const match = (r) => has(r, h.tag) || (h.extra && h.extra(r));
      const n = count(healthRows, match);
      const [lo, hi] = h.range;
      const score = clamp(n < lo ? (60 * n) / lo : n >= hi ? 100 : 70 + (30 * (n - lo)) / (hi - lo));
      const level = n < lo ? 'low' : n >= hi ? 'high' : 'ok';
      const verdict = (VERDICTS[h.id] || [`Light on ${h.label.toLowerCase()}`, `Adequate ${h.label.toLowerCase()}`, `Strong ${h.label.toLowerCase()}`])[{ low: 0, ok: 1, high: 2 }[level]];
      const sentence = level === 'low' ? `Only ${n} ${h.noun}; ${lo}–${hi} is typical.` : level === 'ok' ? `${n} ${h.noun}, within the usual ${lo}–${hi}.` : `${n} ${h.noun}, at or above the usual ${lo}–${hi}.`;
      const ci = deckColors.join('') || 'C';
      return { ...h, count: n, score, level, verdict, detail: sentence, cards: names(healthRows, match),
        search: `https://scryfall.com/search?order=edhrec&q=${encodeURIComponent(`otag:${h.tag} id<=${ci} f:commander`)}` };
    });
    // Strategy: does the deck lean on one thing that a single answer shuts down? Our own rules.
    {
      const nonland = healthRows.reduce((a, r) => a + r.qty, 0) || 1;
      const hc = (id) => healthChecks.find((c) => c.id === id).count;
      const isType = (t) => (r) => new RegExp(`\\b${t}\\b`).test(r.card.typeLine);
      const creatures = healthRows.filter(isType('Creature'));
      const artifacts = healthRows.filter((r) => isType('Artifact')(r) && !has(r, 'ramp'));
      const gy = healthRows.filter((r) => /from (a|your) graveyard|cards? in your graveyard|mill|flashback|escape|unearth/i.test(r.card.oracle));
      const cmdRef = healthRows.filter((r) => !commanders.some((c) => c.name === r.name) && /\byour commander\b|commander you control/i.test(r.card.oracle));
      const big = spellRows.filter((r) => r.card.cmc >= 6);
      const tests = [
        { id: 'curve', ok: !(avgMv > 3.8 && rampCount < 10), label: 'Top-heavy curve', text: `average mana value ${avgMv.toFixed(1)} with ${rampCount} ramp cards`, cards: names(big, () => true) },
        { id: 'creatures', ok: !(count(creatures, () => true) >= 35 && hc('protection') < 4), label: 'Creature-dependent', text: `${count(creatures, () => true)} creatures and little protection against board wipes`, cards: [] },
        { id: 'artifacts', ok: count(artifacts, () => true) < 25, label: 'Artifact-dependent', text: `${count(artifacts, () => true)} non-ramp artifacts, exposed to artifact removal`, cards: [] },
        { id: 'graveyard', ok: !(count(gy, () => true) / nonland >= 0.3 && hc('recursion') < 4), label: 'Graveyard-dependent', text: `${count(gy, () => true)} cards use the graveyard, with little backup against graveyard hate`, cards: names(gy, () => true) },
        { id: 'commander', ok: count(cmdRef, () => true) < 5, label: 'Commander-dependent', text: `${count(cmdRef, () => true)} card${count(cmdRef, () => true) === 1 ? '' : 's'} need your commander on the battlefield`, cards: names(cmdRef, () => true) },
        { id: 'wincons', ok: hc('finishers') >= 2 || (data.meta?.combos?.included?.length || 0) > 0, label: 'One way to win', text: `${hc('finishers')} finisher${hc('finishers') === 1 ? '' : 's'}, ${data.meta?.combos?.included?.length || 0} complete combos`, cards: [] },
      ];
      const flags = tests.filter((t) => !t.ok);
      const score = clamp(100 - 22 * flags.length);
      healthChecks.push({
        id: 'strategy', label: 'Strategy', score, level: flags.length === 0 ? 'high' : flags.length === 1 ? 'ok' : 'low', tests,
        verdict: flags.length === 0 ? 'Balanced construction' : flags.length === 1 ? flags[0].label : 'Narrow construction',
        detail: flags.length === 0 ? 'Balanced construction without extreme dependencies.' : `Leans on: ${flags.map((f) => `${f.label.toLowerCase()} (${f.text})`).join('; ')}.`,
        cards: [...new Set(flags.flatMap((f) => f.cards))].slice(0, 30),
      });
      // Mythic's order: strategy before graveyard hate.
      healthChecks.splice(healthChecks.length - 2, 0, healthChecks.pop());
    }
    const deckHealth = clamp(healthChecks.reduce((a, c) => a + c.score, 0) / healthChecks.length);
    // Structure: the five power metrics, averaged.
    const metricIds = ['avgMv', 'tutors', 'combos', 'interaction', 'fastMana'];
    const metric = (id) => power.find((p) => p.id === id).score;
    const structure = clamp(metricIds.map(metric).reduce((a, b) => a + b, 0) / metricIds.length);

    // ---- Power: Deck DNA + card quality + cEDH signature + structure (see core/insights.js)
    const ins = MSD.insights;
    const cardPower = ins.cardPower(rows, commanders, data.meta);
    const cmdInfo = data.meta?.commander;
    const brackets = cmdInfo?.brackets || {};
    const bracketTotal = Object.values(brackets).reduce((a, b) => a + b, 0);
    const cedhShare = bracketTotal ? (brackets['5'] || 0) / bracketTotal : 0;
    const features = { quality: cardPower.quality, signature: cardPower.signature, structure, gameChangers: gameChangers.length, fastMana: fastCount, tutors, curve: metric('avgMv'),
      commanderBonus: Math.min(3, Math.round(cedhShare * 8)) };
    const pw = ins.powerScore(features);
    const powerLevel = cardPower.available ? pw.score : null;
    const overall = clamp(manaHealth == null ? deckHealth : powerLevel == null ? (manaHealth + deckHealth) / 2 : powerLevel * 0.5 + manaHealth * 0.25 + deckHealth * 0.25);

    // Tips: the power change if one number moved, recomputed with the same model.
    const delta = (change) => ins.powerScore({ ...features, ...change }).score - pw.score;
    const tips = [];
    const mvGain = delta({ structure: clamp(structure + (linear(avgMvWithCmd - 0.2, 3.5, 1.5) - metric('avgMv')) / 5), curve: linear(avgMvWithCmd - 0.2, 3.5, 1.5) });
    if (avgMvWithCmd > 1.5) tips.push({ gain: Math.max(1, mvGain), text: `Average mana value ${avgMvWithCmd.toFixed(1)}. Lowering it by 0.2 adds about ${Math.max(1, mvGain)} ${Math.max(1, mvGain) === 1 ? 'point' : 'points'}.` });
    const tutorGain = delta({ tutors: tutors + 1, structure: clamp(structure + 2) });
    if (tutors < 10) tips.push({ gain: Math.max(1, tutorGain), text: `${tutors} tutors. Each extra tutor adds about ${Math.max(1, tutorGain)} ${Math.max(1, tutorGain) === 1 ? 'point' : 'points'}.` });
    const fastGain = delta({ fastMana: fastCount + 1, structure: clamp(structure + 2.5) });
    if (fastCount < 8) tips.push({ gain: Math.max(1, fastGain), text: `${fastCount} fast mana sources. Each adds about ${Math.max(1, fastGain)} ${Math.max(1, fastGain) === 1 ? 'point' : 'points'}; fast mana also moves the bracket.` });
    if (counters + removal < 20) tips.push({ gain: 1, text: `${counters + removal} interaction cards. Cheap removal and counterspells help most against faster tables.` });

    const tiers = ins.REFERENCES.map((r) => [r.name, r.power]);
    const tier = pw.dna.closest.name;
    const confidence = pw.dna.gap >= 30 ? 'high' : pw.dna.gap >= 12 ? 'medium' : 'low';

    // ---- Overall: themes and functional categories
    const themeList = ins.themes(rows, commanders, data, data.meta);
    const cat = (label, pred) => ({ label, count: count(healthRows, pred) });
    const categories = [
      cat('Card Draw', (r) => has(r, 'draw')), cat('Ramp', (r) => has(r, 'ramp')), cat('Protection', (r) => has(r, 'protection')),
      cat('Spot Removal', (r) => has(r, 'removal') && !has(r, 'sweeper') && !has(r, 'counterspell')), cat('Tutor', (r) => has(r, 'tutor')),
      cat('Graveyard Hate', (r) => has(r, 'graveyard-hate')), cat('Finisher', (r) => has(r, 'win-condition') || FINISHER.test(r.card.oracle)),
      cat('Board Wipes', (r) => has(r, 'sweeper')), cat('Recursion', (r) => has(r, 'recursion')), cat('Counterspell', (r) => has(r, 'counterspell')),
    ].filter((c) => c.count).sort((a, b) => b.count - a.count);

    return {
      overall, deckHealth, healthChecks, powerMetrics: powerLevel ?? structure, powerLevel, structure, tips, tier, tiers, confidence,
      powerParts: pw.parts, powerBonus: pw.bonus, dna: pw.dna, cardPower, features, themes: themeList, categories,
      commanderInfo: cmdInfo ? { ...cmdInfo, cedhShare, bracketTotal } : null, combos: data.meta?.combos || null, metaErrors: data.meta?.errors || (data.meta ? [] : ['unavailable']),
      deckColors, N, landCount, avgMv, missing,
      commanders: commanders.map((c) => c.name),
      manaHealth, checks, commanderCast,
      odds: { hand, recommendedRange, N, landCount },
      power,
      counts: { rampCount, tutors, counters, removal, fastCount, sweepers: count(spellRows, (r) => has(r, 'sweeper')), draw: count(spellRows, (r) => has(r, 'draw')) },
    };
  }

  MSD.analyze = analyze;
})(typeof globalThis !== 'undefined' ? globalThis : self);
