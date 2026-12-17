// Builds the tag index into test/.cache.json, then times an analysis of the Clown deck that uses it.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const ctx = vm.createContext({ console, setTimeout, Date, Math, JSON, Promise, Set, Map });
for (const f of ['scryfall', 'parse', 'classify', 'math', 'analyze'])
  vm.runInContext(fs.readFileSync(path.join(here, '../src/core', f + '.js'), 'utf8'), ctx, { filename: f + '.js' });
const MSD = ctx.MSD;
const cacheFile = path.join(here, '.cache.json');
const store = fs.existsSync(cacheFile) ? JSON.parse(fs.readFileSync(cacheFile, 'utf8')) : {};
let requests = 0;
const cache = {
  get: async (keys) => Object.fromEntries(keys.filter((k) => k in store).map((k) => [k, store[k]])),
  set: async (obj) => { Object.assign(store, obj); fs.writeFileSync(cacheFile, JSON.stringify(store)); },
};
const fetchUA = (url, opts) => { requests++; return fetch(url, { ...opts, headers: { ...opts.headers, 'User-Agent': 'DeckHelperDev/0.1' } }); };

let t = Date.now();
await MSD.scryfall.buildTagIndex({ fetch: fetchUA, cache, onProgress: (p) => p.page == null && console.log(`  ${p.tag} done (${p.done}/${p.total}) ${((Date.now() - t) / 1000).toFixed(0)}s`) });
const st = await MSD.scryfall.indexStatus(cache);
console.log(`Index: ${st.ready}/${st.total} tags, ${st.cards} names, ${requests} requests, ${((Date.now() - t) / 1000).toFixed(0)}s, ${(JSON.stringify(Object.fromEntries(Object.entries(store).filter(([k]) => k.startsWith('tagidx:')))).length / 1024).toFixed(0)} KB`);

// Analysis with the index and cold card cache for roles
for (const k of Object.keys(store)) if (k.startsWith('roles')) delete store[k];
const deck = MSD.parseDecklist(fs.readFileSync(path.join(here, 'fixtures/clown.txt'), 'utf8'));
requests = 0; t = Date.now();
const data = await MSD.scryfall.fetchCards([...deck.commanders, ...deck.entries.map((e) => e.name)], { fetch: fetchUA, cache });
const r = MSD.analyze(deck, data);
console.log(`Clown with index: ${requests} requests, ${Date.now() - t} ms · Mana ${r.manaHealth} · Deck Health ${r.deckHealth} · removal ${r.healthChecks.find((c) => c.id === 'removal').count} · tutors ${r.counts.tutors}`);
