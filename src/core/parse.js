// Deck model and decklist text parsing.
// A deck is { title, commanders: [name], entries: [{ name, qty }] } where entries is the library
// (the 99), commanders excluded.
(function (root) {
  const MSD = (root.MSD = root.MSD || {});

  const SKIP_SECTIONS = /^(sideboard|maybeboard|maybe|considering|tokens?|packages?|attractions|stickers)\b/i;
  const COMMANDER_SECTION = /^(commanders?|command zone)\b/i;
  const MAIN_SECTION = /^(deck|main ?deck|mainboard|main|companion)\b/i;

  // "1 Sol Ring", "1x Sol Ring (CMR) 472 *F*", "Sol Ring", "1 Kefka, Court Mage // Kefka, Ruler of Ruin *CMDR*"
  function parseLine(line) {
    let s = line.trim();
    if (!s) return null;
    const isCmdr = /\*CMDR\*|\[commander\]/i.test(s);
    s = s.replace(/\*[A-Z]+\*/g, '').replace(/\[[^\]]*\]/g, '').replace(/\^[^^]*\^/g, '');
    const m = s.match(/^(\d+)\s*x?\s+(.+)$/i);
    let qty = 1;
    if (m) {
      qty = parseInt(m[1], 10);
      s = m[2];
    }
    s = s.replace(/\s+\([A-Z0-9]{2,6}\)(\s+[\w★-]+)?\s*$/i, ''); // set code and collector number
    s = s.replace(/\s+/g, ' ').trim();
    if (!s) return null;
    return { name: s, qty, isCmdr };
  }

  function parseDecklist(text) {
    const commanders = [];
    const entries = [];
    let section = 'main';
    for (const raw of text.split(/\r?\n/)) {
      const line = raw.trim();
      if (!line || line.startsWith('//') || line.startsWith('#')) {
        const header = line.replace(/^(\/\/|#)\s*/, '');
        if (header && SKIP_SECTIONS.test(header)) section = 'skip';
        else if (header && COMMANDER_SECTION.test(header)) section = 'commander';
        else if (header && MAIN_SECTION.test(header)) section = 'main';
        continue;
      }
      const header = line.replace(/:$/, '').replace(/\s*\(\d+\)$/, '');
      if (!/^\d/.test(line)) {
        if (SKIP_SECTIONS.test(header) && header.split(' ').length <= 2) { section = 'skip'; continue; }
        if (COMMANDER_SECTION.test(header) && header.split(' ').length <= 2) { section = 'commander'; continue; }
        if (MAIN_SECTION.test(header) && header.split(' ').length <= 2) { section = 'main'; continue; }
      }
      const p = parseLine(line);
      if (!p || section === 'skip') continue;
      if (section === 'commander' || p.isCmdr) commanders.push(p.name);
      else entries.push({ name: p.name, qty: p.qty });
    }
    return normalizeDeck({ title: 'Pasted deck', commanders, entries });
  }

  // Merge duplicates and take one copy of each commander out of the library if it was listed there too.
  // Names match on the front face, so "Kefka, Court Mage" and "Kefka, Court Mage // Kefka, Ruler of Ruin" are one card.
  const nameKey = (n) => n.split(' // ')[0].trim().toLowerCase();
  function normalizeDeck(deck) {
    const map = new Map();
    for (const e of deck.entries) {
      const k = nameKey(e.name);
      if (map.has(k)) map.get(k).qty += e.qty;
      else map.set(k, { name: e.name, qty: e.qty });
    }
    for (const c of deck.commanders) {
      const e = map.get(nameKey(c));
      if (e) {
        e.qty -= 1;
        if (e.qty <= 0) map.delete(nameKey(c));
      }
    }
    return { ...deck, commanders: [...new Set(deck.commanders)], entries: [...map.values()] };
  }

  MSD.parseDecklist = parseDecklist;
  MSD.normalizeDeck = normalizeDeck;
})(typeof globalThis !== 'undefined' ? globalThis : self);
