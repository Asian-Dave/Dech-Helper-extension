// Runs the analysis on a decklist with live Scryfall data and prints the results.
// Usage: node test/run.mjs [decklist.txt]   (default: test/fixtures/clown.txt)
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const ctx = vm.createContext({ console, setTimeout, Date, Math, JSON, Promise, URL });
for (const f of ['scryfall', 'meta', 'parse', 'classify', 'math', 'insights', 'analyze', 'manabase'])
  vm.runInContext(fs.readFileSync(path.join(here, '../src/core', f + '.js'), 'utf8'), ctx, { filename: f + '.js' });
const MSD = ctx.MSD;

// File cache so repeated runs don't hit Scryfall.
const cacheFile = path.join(here, '.cache.json');
const store = fs.existsSync(cacheFile) ? JSON.parse(fs.readFileSync(cacheFile, 'utf8')) : {};
const cache = {
  get: async (keys) => Object.fromEntries(keys.filter((k) => k in store).map((k) => [k, store[k]])),
  set: async (obj) => { Object.assign(store, obj); fs.writeFileSync(cacheFile, JSON.stringify(store)); },
};
const fetchWithUA = (url, opts) => fetch(url, { ...opts, headers: { ...opts.headers, 'User-Agent': 'DeckHelperDev/0.1' } });

const file = process.argv[2] || path.join(here, 'fixtures/clown.txt');
const deck = MSD.parseDecklist(fs.readFileSync(file, 'utf8'));
console.log(`Commanders: ${deck.commanders.join(', ')} · library ${deck.entries.reduce((a, e) => a + e.qty, 0)} cards`);
const data = await MSD.scryfall.fetchCards([...deck.commanders, ...deck.entries.map((e) => e.name)], { fetch: fetchWithUA, cache, onProgress: (m) => process.stderr.write(m + '\r') });
if (data.notFound.length) console.log('Not found on Scryfall:', data.notFound);
data.meta = await MSD.meta.deckMeta({ fetch: fetchWithUA, cache }, { commanders: deck.commanders, names: deck.entries.map((e) => e.name) });

let seed = 42; const rng = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);
const r = MSD.analyze(deck, data);
if (process.env.DUMP) fs.writeFileSync(process.env.DUMP, JSON.stringify(r));
console.log(`\nMana Health ${r.manaHealth}`);
for (const c of r.checks) console.log(`  ${c.label.padEnd(22)} ${String(c.score).padStart(3)}  ${c.detail}${c.cards?.length ? '\n' + ' '.repeat(29) + c.cards.join(', ') : ''}`);
const h = r.odds.hand.map((p) => Math.round(p * 100) + '%');
console.log(`\nOpening hand lands 0-7: ${h.join(' ')}`);
const p34 = r.odds.hand[3] + r.odds.hand[4];
console.log(`3-4 lands: ${Math.round(p34 * 100)}%, after free mulligan ${Math.round((1 - (1 - p34) ** 2) * 100)}%`);
console.log('Land drops with 3 in hand, T1-7:', MSD.math.landDrops(r.N, r.landCount, 3).map((p) => Math.round(p * 100) + '%').join(' '));
console.log('\nPower metrics');
for (const p of r.power) console.log(`  ${p.label.padEnd(22)} ${String(p.score ?? '-').padStart(3)}  ${p.detail}${p.cards?.length ? '\n' + ' '.repeat(29) + p.cards.join(', ') : ''}`);
console.log('\nCounts', JSON.stringify(r.counts));
console.log(`\nDeck Health ${r.deckHealth} · Power ${r.powerLevel} · Overall ${r.overall} · Structure ${r.structure}`);
console.log(`Power parts: ${Object.entries(r.powerParts).map(([k, v]) => `${k} ${v.toFixed(1)}`).join(', ')} + bonus ${r.powerBonus}`);
console.log(`Card quality ${r.cardPower.quality} · cEDH signature ${r.cardPower.signature} · tracked ${r.cardPower.tracked}/${r.cardPower.unique} · footprint ${Math.round(r.cardPower.footprint * 100)}%`);
console.log(`Top 5: ${r.cardPower.top.map((c) => c.name).join(', ')}\nBottom 5: ${r.cardPower.bottom.map((c) => c.name).join(', ')}`);
console.log(`DNA: ${r.dna.refs.map((x) => `${x.name} ${x.similarity}%`).join(', ')} → ${r.dna.score} · closest ${r.tier} (${r.confidence})`);
console.log('Themes: ' + r.themes.map((t) => `${t.major ? '★' : ''}${t.name} ${t.count}${t.edhrecRank != null ? ' (EDHREC #' + (t.edhrecRank + 1) + ')' : ''}`).join(', '));
console.log('Categories: ' + r.categories.map((c) => `${c.label} ${c.count}`).join(', '));
for (const c of r.healthChecks) console.log(`  ${c.label.padEnd(16)} ${String(c.score).padStart(3)}  ${c.verdict} · ${c.range ? `${c.count} (${c.range.join('–')})` : c.detail}  ${c.cards.slice(0, 8).join(', ')}`);
// Manabase packages per budget tier
const pool = await MSD.scryfall.landPool(r.deckColors, { fetch: fetchWithUA, cache });
console.log(`\nLand pool ${pool.ci}: ${pool.lands.length} lands, ${pool.basics.length} basics`);
for (const t of MSD.manabase.TIERS) {
  const pkg = MSD.manabase.build({ deck, data, result: r }, { tier: t.id, pool });
  const mh = MSD.manabase.predict({ deck, data, result: r }, pkg);
  console.log(`  ${t.label.padEnd(10)} Mana ${mh} (${mh - r.manaHealth >= 0 ? '+' : ''}${mh - r.manaHealth}) · ${pkg.lands}/${pkg.target} lands · $${pkg.price.toFixed(2)} · +${pkg.added.length} -${pkg.removed.length} kept ${pkg.kept.length} (utility ${pkg.utility})`);
  if (t.id === 'optimized') console.log('    add: ' + pkg.added.map((l) => `${l.qty} ${l.card.name} [${MSD.manabase.cycle(l.card)}]`).join(', ') + '\n    remove: ' + pkg.removed.map((l) => `${l.qty} ${l.card.name}`).join(', '));
}
console.log(`Spectrum: ${r.tier}\nTips:\n  ` + r.tips.map((t) => `~+${t.gain} pts  ${t.text}`).join('\n  '));
if (process.env.KEPT) { const pkg = MSD.manabase.build({ deck, data, result: r }, { tier: 'eco', pool }); console.log('kept:', pkg.kept.map((k) => `${k.card.name}${k.utility ? ' (utility)' : ''}`).join(', ')); }
