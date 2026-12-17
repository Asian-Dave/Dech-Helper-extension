// Scryfall access: card data via /cards/collection and card roles via Scryfall's tagger tags.
// Runs in the extension background (Chrome service worker / Firefox event page) and in Node tests.
// Callers pass in fetch and a key-value cache so the same code works everywhere.
//
// Speed: roles come from a local "tag index" (every card name per tag, downloaded as compact CSV
// about once a week, ~110 requests in the background). While a tag is not in the index yet, the
// deck's cards are looked up with per-deck searches instead, which jump ahead of the index download.
(function (root) {
  const MSD = (root.MSD = root.MSD || {});
  const BASE = 'https://api.scryfall.com';
  const TTL_MS = 7 * 24 * 3600 * 1000;
  const ROLE_TAGS = ['ramp', 'draw', 'removal', 'tutor', 'counterspell', 'sweeper', 'protection', 'recursion', 'graveyard-hate', 'win-condition'];
  const COLLECTION_CHUNK = 75; // Scryfall's maximum per /cards/collection request
  const QUERY_MAX = 950; // Scryfall rejects longer search queries with 400
  const SPACING_MS = 550; // Scryfall allows about 2 searches a second

  const front = (name) => name.split(' // ')[0].trim();
  const key = (name) => front(name).toLowerCase();

  // One request queue for everything in this context, so parallel decks and the index download
  // share Scryfall's rate limit. High-priority requests (a deck someone is looking at) go first.
  let client = null;
  function getClient(fetchImpl) {
    if (client) return client;
    const queues = { high: [], low: [] };
    let busy = false;
    let last = 0;
    async function pump() {
      if (busy) return;
      busy = true;
      while (queues.high.length || queues.low.length) {
        const job = queues.high.shift() || queues.low.shift();
        const wait = last + SPACING_MS - Date.now();
        if (wait > 0) await new Promise((r) => setTimeout(r, wait));
        last = Date.now();
        try { job.resolve(await job.run()); } catch (e) { job.reject(e); }
      }
      busy = false;
    }
    client = function request(path, { body, low = false, text = false } = {}) {
      const run = async () => {
        for (let attempt = 0; ; attempt++) {
          let res;
          try {
            res = await fetchImpl(BASE + path, {
              method: body ? 'POST' : 'GET',
              headers: body ? { Accept: 'application/json', 'Content-Type': 'application/json' } : { Accept: text ? 'text/csv' : 'application/json' },
              body: body ? JSON.stringify(body) : undefined,
            });
          } catch (e) { // dropped connection: retry a few times
            if (attempt >= 3) throw e;
            await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
            continue;
          }
          if (res.status === 429 && attempt < 4) {
            await new Promise((r) => setTimeout(r, Number(res.headers.get('Retry-After')) * 1000 || 2000 * (attempt + 1)));
            continue;
          }
          if (res.status === 404) return null; // search with no matches
          if (!res.ok) throw new Error(`Scryfall answered ${res.status} for ${path.split('?')[0]}`);
          return text ? res.text() : res.json();
        }
      };
      return new Promise((resolve, reject) => {
        queues[low ? 'low' : 'high'].push({ run, resolve, reject });
        pump();
      });
    };
    return client;
  }

  function slimCard(c) {
    const faces = c.card_faces || [];
    const f0 = faces[0] || c;
    return {
      name: c.name,
      front: front(c.name),
      cmc: c.cmc ?? 0,
      typeLine: f0.type_line || c.type_line || '',
      fullTypeLine: c.type_line || faces.map((f) => f.type_line).join(' // '),
      manaCost: f0.mana_cost ?? c.mana_cost ?? '',
      oracle: c.oracle_text ?? faces.map((f) => f.oracle_text || '').join('\n//\n'),
      frontOracle: f0.oracle_text ?? c.oracle_text ?? '',
      produced: c.produced_mana || [],
      colorIdentity: c.color_identity || [],
      gameChanger: !!c.game_changer,
      scryfallId: c.id,
      priceUsd: c.prices?.usd ? Number(c.prices.usd) : null,
      edhrecRank: c.edhrec_rank ?? null,
      subtypes: (f0.type_line || c.type_line || '').split(' — ')[1]?.split(' ').filter(Boolean) || [],
    };
  }

  async function cacheRead(cache, prefix, names) {
    const hits = {};
    const misses = [];
    const now = Date.now();
    const stored = await cache.get(names.map((n) => prefix + key(n)));
    for (const n of names) {
      const v = stored[prefix + key(n)];
      if (v && now - v.ts < TTL_MS) hits[key(n)] = v.data;
      else misses.push(n);
    }
    return { hits, misses };
  }

  // ---- Tag index

  // Minimal CSV reader for Scryfall's export (quoted fields, doubled quotes, commas in names).
  function csvColumn(text, column) {
    const rows = [];
    let field = '', row = [], q = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (q) {
        if (ch === '"' && text[i + 1] === '"') { field += '"'; i++; }
        else if (ch === '"') q = false;
        else field += ch;
      } else if (ch === '"') q = true;
      else if (ch === ',') { row.push(field); field = ''; }
      else if (ch === '\n') { row.push(field); rows.push(row); row = []; field = ''; }
      else if (ch !== '\r') field += ch;
    }
    if (field || row.length) { row.push(field); rows.push(row); }
    const idx = rows[0]?.indexOf(column) ?? -1;
    return idx < 0 ? [] : rows.slice(1).map((r) => r[idx]).filter(Boolean);
  }

  // The index is built one page per step, and the partial state is saved after every page, so a
  // background page that the browser suspends (Firefox does after ~30 s) resumes where it stopped.
  // Layout in the cache: 'tagidx:<tag>' -> { ts, data: [lowercased front names] }
  //                      'tagidx-partial' -> { tag, page, names } while a tag is half done.
  let stepChain = Promise.resolve();
  function stepTagIndex({ fetch: fetchImpl, cache, force = false }) {
    const run = async () => {
      const request = getClient(fetchImpl);
      const stored = await cache.get([...ROLE_TAGS.map((t) => 'tagidx:' + t), 'tagidx-partial', 'tagidx-force']);
      let forceSince = stored['tagidx-force'] || 0;
      if (force) { forceSince = Date.now(); await cache.set({ 'tagidx-force': forceSince, 'tagidx-partial': null }); stored['tagidx-partial'] = null; }
      const stale = (t) => { const v = stored['tagidx:' + t]; return !v || Date.now() - v.ts > TTL_MS || v.ts < forceSince; };
      const todo = ROLE_TAGS.filter(stale);
      const status = (extra = {}) => ({ done: ROLE_TAGS.length - todo.length, total: ROLE_TAGS.length, complete: !todo.length, ...extra });
      if (!todo.length) return status();
      let partial = stored['tagidx-partial'];
      if (!partial || !todo.includes(partial.tag)) partial = { tag: todo[0], page: 1, names: [] };
      const q = encodeURIComponent(`otag:${partial.tag} (f:commander or banned:commander)`);
      const csv = await request(`/cards/search?format=csv&unique=cards&order=name&page=${partial.page}&q=${q}`, { low: true, text: true });
      const rows = csv ? csvColumn(csv, 'name') : [];
      const names = [...new Set([...partial.names, ...rows.map(key)])];
      if (rows.length === 175) { // Scryfall pages hold 175 cards: there is more
        await cache.set({ 'tagidx-partial': { tag: partial.tag, page: partial.page + 1, names } });
        return status({ tag: partial.tag, page: partial.page });
      }
      await cache.set({ ['tagidx:' + partial.tag]: { ts: Date.now(), data: names }, 'tagidx-partial': null });
      todo.splice(todo.indexOf(partial.tag), 1);
      return status({ tag: partial.tag, page: partial.page });
    };
    const p = stepChain.then(run, run);
    stepChain = p.catch(() => {});
    return p;
  }

  // Runs steps until the index is complete. Callers may also drive steps themselves.
  let building = null;
  function buildTagIndex({ fetch: fetchImpl, cache, onProgress, force = false }) {
    if (building && !force) return building;
    building = (async () => {
      let st = await stepTagIndex({ fetch: fetchImpl, cache, force });
      onProgress?.(st);
      while (!st.complete) { st = await stepTagIndex({ fetch: fetchImpl, cache }); onProgress?.(st); }
      return st;
    })().finally(() => { building = null; });
    return building;
  }

  async function indexStatus(cache) {
    const stored = await cache.get(ROLE_TAGS.map((t) => 'tagidx:' + t));
    const fresh = ROLE_TAGS.filter((t) => stored['tagidx:' + t] && Date.now() - stored['tagidx:' + t].ts < TTL_MS);
    const oldest = Math.min(...ROLE_TAGS.map((t) => stored['tagidx:' + t]?.ts ?? 0));
    const cards = ROLE_TAGS.reduce((a, t) => a + (stored['tagidx:' + t]?.data.length || 0), 0);
    return { ready: fresh.length, total: ROLE_TAGS.length, building: !!building, updated: oldest || null, cards };
  }

  // ---- Role estimates from card text, used until a tag is in the index. Rougher than Scryfall's tags.
  const ROLE_PATTERNS = {
    ramp: (c) => !/\bLand\b/.test(c.typeLine) && (/\badds? (\{[WUBRGC]\}|one mana|two mana|three mana|X mana|\w+ mana in any combination)/i.test(c.oracle)
      || /search your library for [^.]*\b(land|Plains|Island|Swamp|Mountain|Forest)\b[^.]*onto the battlefield/i.test(c.oracle)
      || /land card[^.]*put (it|that card) onto the battlefield/i.test(c.oracle) || /create (a|an|one|two|three|X) Treasure/i.test(c.oracle)),
    draw: (c) => /\bdraws? (a|an|one|two|three|four|X|that many|\w+) cards?\b|\bdraw a card\b/i.test(c.oracle),
    removal: (c) => /\b(destroy|exile) (up to (one|two|\w+) )?(other )?target [^.]*(creature|artifact|enchantment|planeswalker|permanent|nonland)/i.test(c.oracle)
      || /deals? (\w+|X) damage to (any target|target creature|target planeswalker|target creature or planeswalker|each of up to \w+ target)/i.test(c.oracle)
      || /return (up to \w+ )?target [^.]*(creature|nonland permanent|permanent)[^.]* to (its|their) owner'?s'? hand/i.test(c.oracle)
      || /target (permanent|creature|nonland permanent)[^.]*(shuffles it into|puts it on the (top|bottom) of)/i.test(c.oracle)
      || /exile that creature|\b(destroy|exile) all\b|damage to each creature/i.test(c.oracle),
    tutor: (c) => /search your library for (a|an|up to|any|one|two|three|\w+ )/i.test(c.oracle), // Scryfall's tag includes land searches
    counterspell: (c) => /\bcounter target [^.]*spell/i.test(c.oracle),
    sweeper: (c) => /\b(destroy|exile) all (other )?(tapped )?(creatures|nonland permanents|permanents|artifacts|enchantments|planeswalkers)|deals? (\w+|X) damage to each creature|all creatures get -|\boverload\b|destroy any number of target/i.test(c.oracle),
    protection: (c) => /(creatures you control|target creature|equipped creature|enchanted creature|target permanent|permanents you control|your commander)[^.]*\b(gains?|has|have)\b[^.]*(hexproof|indestructible|shroud|protection from|ward)/i.test(c.oracle)
      || /phases? out|exile [^.]*\byou control, then return (that card|those cards|it|them) to the battlefield|when this creature dies, return it to the battlefield/i.test(c.oracle),
    recursion: (c) => /return [^.]*from (your|a|target player's) graveyard to (the battlefield|your hand)|from (your|a|that player's|all|an opponent's) graveyards? onto the battlefield|creature cards? from [^.]*graveyards? onto the battlefield|\bEscape\b—/i.test(c.oracle),
    'graveyard-hate': (c) => /exile (all cards from |all |target |each )?(target player's |each opponent's |all )?graveyards?|exile [^.]*from (each opponent's|target player's|an opponent's) graveyard|exile target card from a graveyard|cards in graveyards can't|if a card would be put into an opponent's graveyard/i.test(c.oracle),
    'win-condition': (c) => /you win the game|each opponent loses|deals? (\w+|X) damage to each opponent/i.test(c.oracle),
  };

  // ---- Deck lookup

  // search: true runs per-deck Scryfall searches for tags missing from the index (slow, ~2/s);
  // otherwise those tags are estimated from card text right away and listed in `estimated`.
  async function fetchCards(names, { fetch: fetchImpl, cache, onProgress, search = false }) {
    const request = getClient(fetchImpl);
    const unique = [...new Map(names.map((n) => [key(n), n])).values()];

    // 1. Card data (cached per card)
    const { hits: cards, misses } = await cacheRead(cache, 'card2:', unique);
    const notFound = [];
    for (let i = 0; i < misses.length; i += COLLECTION_CHUNK) {
      const chunk = misses.slice(i, i + COLLECTION_CHUNK);
      onProgress?.(`Loading card data (${Math.min(i + COLLECTION_CHUNK, misses.length)}/${misses.length})`);
      const res = await request('/cards/collection', { body: { identifiers: chunk.map((n) => ({ name: front(n) })) } });
      const toStore = {};
      for (const c of res.data || []) {
        const s = slimCard(c);
        cards[key(s.name)] = s;
        toStore['card2:' + key(s.name)] = { ts: Date.now(), data: s };
      }
      for (const nf of res.not_found || []) notFound.push(nf.name);
      await cache.set(toStore);
    }

    // 2. Roles: from the tag index where it is ready, per-deck searches for the rest
    const found = unique.filter((n) => cards[key(n)]);
    const roles = Object.fromEntries(found.map((n) => [key(n), []]));
    const stored = await cache.get(ROLE_TAGS.map((t) => 'tagidx:' + t));
    const missingTags = [];
    for (const tag of ROLE_TAGS) {
      const idx = stored['tagidx:' + tag];
      if (idx && Date.now() - idx.ts < TTL_MS * 2) { // a slightly stale index beats waiting
        const set = new Set(idx.data);
        for (const n of found) if (set.has(key(n))) roles[key(n)].push(tag);
      } else missingTags.push(tag);
    }
    if (missingTags.length && !search) {
      for (const n of found) {
        const c = cards[key(n)];
        for (const t of missingTags) if (ROLE_PATTERNS[t](c) && !roles[key(n)].includes(t)) roles[key(n)].push(t);
      }
      return { cards, roles, notFound, indexMissing: missingTags, estimated: missingTags };
    }
    if (missingTags.length) {
      // Earlier per-deck search results are cached per card, so the same cards are never searched twice.
      const { hits: cachedRoles, misses: toSearch } = await cacheRead(cache, 'roles3:', found);
      for (const [k, tags] of Object.entries(cachedRoles)) for (const t of tags) if (missingTags.includes(t) && !roles[k].includes(t)) roles[k].push(t);
      if (toSearch.length) {
        const searchable = toSearch.filter((n) => !front(n).includes('"'));
        const groups = [[]];
        let len = 0;
        for (const n of searchable) {
          const part = `!"${front(n)}"`.length + 4;
          if (len + part > QUERY_MAX - 40 && groups[groups.length - 1].length) { groups.push([]); len = 0; }
          groups[groups.length - 1].push(n);
          len += part;
        }
        // Only the tags the index lacks are searched.
        const fresh = Object.fromEntries(toSearch.map((n) => [key(n), []]));
        let step = 0;
        const total = missingTags.length * groups.length;
        for (const tag of missingTags) {
          for (const chunk of groups) {
            if (!chunk.length) continue;
            onProgress?.(`Detecting card roles (${++step}/${total})`);
            const q = `otag:${tag} (${chunk.map((n) => `!"${front(n)}"`).join(' or ')})`;
            const csv = await request(`/cards/search?format=csv&unique=cards&q=${encodeURIComponent(q)}`, { text: true });
            // Exact-name search can also hit a card whose back face shares the name: match the front only.
            for (const n of csv ? csvColumn(csv, 'name') : []) if (fresh[key(n)] && !fresh[key(n)].includes(tag)) fresh[key(n)].push(tag);
          }
        }
        const toStore = {};
        for (const [k, tags] of Object.entries(fresh)) {
          for (const t of tags) if (!roles[k].includes(t)) roles[k].push(t);
          // Cache per card only when every tag was searched, so a cached entry is always complete.
          if (missingTags.length === ROLE_TAGS.length) toStore['roles3:' + k] = { ts: Date.now(), data: tags };
        }
        await cache.set(toStore);
      }
    }
    return { cards, roles, notFound, indexMissing: missingTags, estimated: [] };
  }

  // Every Commander-legal nonbasic land in a color identity, most played first, plus the basics:
  // the candidates for a manabase package. Cached a week per color identity.
  async function landPool(colors, { fetch: fetchImpl, cache, pages = 3 }) {
    const request = getClient(fetchImpl);
    const ci = (colors.length ? 'WUBRG'.split('').filter((c) => colors.includes(c)).join('') : 'C');
    const k = 'lands:' + ci;
    const hit = (await cache.get([k]))[k];
    if (hit && Date.now() - hit.ts < TTL_MS) return hit.data;
    const slim = (c) => ({ ...slimCard(c), image: c.image_uris?.small || c.card_faces?.[0]?.image_uris?.small || null });
    const lands = [];
    let url = `/cards/search?order=edhrec&unique=cards&q=${encodeURIComponent(`f:commander t:land -t:basic id<=${ci} -is:dfc`)}`;
    for (let p = 0; p < pages && url; p++) {
      const res = await request(url);
      if (!res) break;
      lands.push(...res.data.map(slim));
      url = res.has_more ? res.next_page.replace(BASE, '') : null;
    }
    const basicNames = ['Plains', 'Island', 'Swamp', 'Mountain', 'Forest', 'Wastes'];
    const b = await request('/cards/collection', { body: { identifiers: basicNames.map((name) => ({ name })) } });
    const data = { ci, lands, basics: (b?.data || []).map(slim) };
    await cache.set({ [k]: { ts: Date.now(), data } });
    return data;
  }

  MSD.scryfall = { fetchCards, landPool, buildTagIndex, stepTagIndex, indexStatus, csvColumn, ROLE_PATTERNS, ROLE_TAGS, cardKey: key };
})(typeof globalThis !== 'undefined' ? globalThis : self);
