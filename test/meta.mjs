// Fetches EDHREC / Commander Spellbook data for a deck: node test/meta.mjs [fixture]
import fs from 'node:fs'; import vm from 'node:vm';
const ctx = vm.createContext({ console, setTimeout, Date, Math, JSON, Promise, Set, Map, URL, fetch: (u, o = {}) => fetch(u, { ...o, headers: { 'User-Agent': 'DeckHelperDev/0.1 (test)', ...(o.headers || {}) } }) });
for (const f of ['scryfall', 'meta', 'parse']) vm.runInContext(fs.readFileSync(`src/core/${f}.js`, 'utf8'), ctx);
const M = ctx.MSD;
const file = 'test/.cache.json';
const store = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};
const cache = { get: async (ks) => Object.fromEntries([].concat(ks).filter((k) => k in store).map((k) => [k, store[k]])), set: async (o) => { Object.assign(store, o); fs.writeFileSync(file, JSON.stringify(store)); } };
const deck = M.parseDecklist(fs.readFileSync(`test/fixtures/${process.argv[2] || 'clown'}.txt`, 'utf8'));
const t0 = Date.now();
const m = await M.meta.deckMeta({ fetch: ctx.fetch, cache }, { commanders: deck.commanders, names: deck.entries.map((e) => e.name) });
console.log(`${Date.now() - t0} ms · errors: ${m.errors.join('; ') || 'none'}`);
console.log('cEDH index commanders:', m.cedhSource, '· deck cards with cEDH data:', Object.keys(m.cedh).length);
console.log('top rates:', Object.entries(m.cedh).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([n, r]) => `${n} ${(r * 100).toFixed(0)}%`).join(', '));
console.log('commander:', m.commander?.brackets, m.commander?.themes.slice(0, 8).map((t) => t.name).join(', '));
console.log('combos:', m.combos?.included.length, 'complete;', m.combos?.almost.length, 'one card away');
for (const c of (m.combos?.included || []).slice(0, 3)) console.log('  ', c.cards.join(' + '), '→', c.results.join(', '));
if (process.argv.includes('--save')) fs.writeFileSync(`test/fixtures/${process.argv[2] || 'clown'}.meta.json`, JSON.stringify(m));
