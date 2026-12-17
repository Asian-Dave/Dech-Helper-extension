// Turns Scryfall card data into the facts the scores need: land behaviour, mana produced, ramp kind.
(function (root) {
  const MSD = (root.MSD = root.MSD || {});
  const COLORS = ['W', 'U', 'B', 'R', 'G'];
  const BASIC_TYPE_COLOR = { Plains: 'W', Island: 'U', Swamp: 'B', Mountain: 'R', Forest: 'G' };

  // Fast mana by name. Scryfall has no tag for it; this list follows the usual cEDH definition.
  const FAST_MANA = new Set([
    'sol ring', 'mana crypt', 'mana vault', 'grim monolith', 'chrome mox', 'mox diamond', 'mox opal', 'mox amber',
    'mox tantalite', 'jeweled lotus', 'lotus petal', "lion's eye diamond", 'lotus bloom', 'dark ritual', 'cabal ritual',
    'culling the weak', 'rite of flame', 'pyretic ritual', 'desperate ritual', 'seething song', 'simian spirit guide',
    'elvish spirit guide', 'ancient tomb', 'gemstone caverns', 'mana geyser', 'springleaf drum', 'jeweled amulet',
    'elvish mystic', 'llanowar elves', 'fyndhorn elves', 'birds of paradise', 'avacyn\'s pilgrim', 'boreal druid',
    'carpet of flowers', 'mox of the ages',
  ]);

  const isLand = (c) => /\bLand\b/.test(c.typeLine);
  const isPermanent = (c) => /\b(Artifact|Creature|Enchantment|Planeswalker|Battle|Land)\b/.test(c.typeLine);

  function pips(manaCost) {
    const out = { generic: 0, W: 0, U: 0, B: 0, R: 0, G: 0, C: 0, hybrid: 0 };
    for (const sym of manaCost.match(/\{[^}]+\}/g) || []) {
      const s = sym.slice(1, -1);
      if (/^\d+$/.test(s)) out.generic += Number(s);
      else if (COLORS.includes(s)) out[s] += 1;
      else if (s === 'C') out.C += 1;
      else if (s.includes('/')) out.hybrid += 1; // hybrid and phyrexian: payable flexibly, treated as generic
    }
    return out;
  }

  function enterState(c) {
    const t = c.frontOracle;
    if (!/enters (the battlefield )?tapped/i.test(t)) return 'untapped';
    if (/\bunless\b|if you don't|you may pay|if you control|if it's not your/i.test(t)) return 'conditional';
    return 'tapped';
  }

  // Colors a land can actually make in this deck.
  function landColors(c, deckColors, deckLandTypes) {
    if (isFetch(c)) {
      const named = fetchTypes(c);
      const types = named.length ? named : deckLandTypes; // "basic land card" style fetches
      const own = c.produced.filter((x) => deckColors.includes(x));
      return [...new Set([...own, ...types.map((t) => BASIC_TYPE_COLOR[t]).filter((x) => x && deckColors.includes(x))])];
    }
    let produced = c.produced.filter((x) => COLORS.includes(x));
    // "Any color" lands (Command Tower, Exotic Orchard...) list all five: limit to the deck's colors.
    produced = produced.filter((x) => deckColors.includes(x));
    return produced;
  }

  // Lands that sacrifice themselves to put a land from the library onto the battlefield (fetches, Myriad Landscape...)
  function isFetch(c) {
    return isLand(c) && /search your library for [^.]*\b(land|Plains|Island|Swamp|Mountain|Forest) cards?\b/i.test(c.frontOracle)
      && /sacrifice/i.test(c.frontOracle);
  }

  function fetchTypes(c) {
    return Object.keys(BASIC_TYPE_COLOR).filter((t) => new RegExp(`\\b${t}\\b`).test(c.frontOracle));
  }

  function landTypes(c) {
    return Object.keys(BASIC_TYPE_COLOR).filter((t) => new RegExp(`\\b${t}\\b`).test(c.typeLine));
  }

  // How a ramp card adds mana, for the castability simulation.
  function rampKind(c, roles) {
    if (isLand(c)) return null;
    const t = c.oracle;
    if (isPermanent(c) && c.produced.length && /\{T\}[^.]*: Add/i.test(t)) {
      const amount = /Add \{C\}\{C\}/.test(t) ? 2 : 1;
      return { kind: 'permanent', amount, dork: /\bCreature\b/.test(c.typeLine) };
    }
    if (/search your library for [^.]*\bland/i.test(t) && (roles.includes('ramp') || /put (it|them|those cards) onto the battlefield/i.test(t))) {
      return { kind: 'land', amount: 1 };
    }
    return null;
  }

  MSD.classify = { COLORS, BASIC_TYPE_COLOR, FAST_MANA, isLand, isPermanent, pips, enterState, landColors, isFetch, fetchTypes, landTypes, rampKind };
})(typeof globalThis !== 'undefined' ? globalThis : self);
