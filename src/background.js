// Background: all cross-site requests (Scryfall, Archidekt) go through here, with a 7-day cache.
// Chrome loads this as a service worker; Firefox as an event page with core/scryfall.js listed before it.
if (typeof importScripts === 'function' && !globalThis.MSD?.scryfall) importScripts('core/scryfall.js', 'core/meta.js');

const api = globalThis.browser ?? globalThis.chrome;

const cache = {
  get: (keys) => api.storage.local.get(keys),
  set: (obj) => api.storage.local.set(obj),
};

async function loadArchidekt(id) {
  const res = await fetch(`https://archidekt.com/api/decks/${encodeURIComponent(id)}/`, { headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error(`Archidekt answered ${res.status}`);
  const d = await res.json();
  const excluded = new Set(d.categories.filter((c) => !c.includedInDeck).map((c) => c.name));
  const commanders = [];
  const entries = [];
  for (const c of d.cards) {
    const name = c.card?.oracleCard?.name;
    if (!name || c.deletedAt) continue;
    const cats = c.categories || [];
    if (cats.includes('Commander')) { commanders.push(name); continue; }
    if (cats.length && excluded.has(cats[0])) continue; // a card's first category decides where it lives
    entries.push({ name, qty: c.quantity });
  }
  return { title: d.name, commanders, entries };
}

// Tag index: built in the background after install and on browser start, refreshed weekly.
// Progress is written to storage on every page; that also keeps Chrome's service worker awake.
function buildIndex(force = false) {
  return MSD.scryfall.buildTagIndex({
    fetch: (u, o) => fetch(u, o),
    cache,
    force,
    onProgress: (p) => api.storage.local.set({ tagIndexProgress: { ...p, at: Date.now() } }),
  }).catch((e) => api.storage.local.set({ tagIndexProgress: { error: String(e.message || e), at: Date.now() } }));
}
api.runtime.onInstalled.addListener(() => buildIndex());
api.runtime.onStartup.addListener(() => buildIndex());

async function handle(msg) {
  switch (msg.type) {
    case 'cards': {
      const progress = (text) => {
        if (msg.tabId == null) return;
        api.tabs.sendMessage(msg.tabId, { type: 'progress', text }).catch(() => {});
      };
      const result = await MSD.scryfall.fetchCards(msg.names, { fetch: (u, o) => fetch(u, o), cache, onProgress: progress });
      if (result.indexMissing.length) buildIndex(); // fill the gaps for next time, behind this deck's requests
      return result;
    }
    case 'indexStatus':
      return { ...(await MSD.scryfall.indexStatus(cache)), progress: (await api.storage.local.get('tagIndexProgress')).tagIndexProgress || null };
    case 'indexStep':
      // One page of the index. Pages call this in a loop: each message keeps the background awake.
      return MSD.scryfall.stepTagIndex({ fetch: (u, o) => fetch(u, o), cache, force: !!msg.force }).then(async (st) => {
        await api.storage.local.set({ tagIndexProgress: { ...st, at: Date.now() } });
        return st;
      });
    case 'rebuildIndex':
      buildIndex(true);
      return { started: true };
    case 'meta':
      // cEDH play data, the commander on EDHREC and combos; see core/meta.js.
      return MSD.meta.deckMeta({ fetch: (u, o) => fetch(u, o), cache }, { commanders: msg.commanders || [], names: msg.names || [] });
    case 'landPool':
      // Candidate lands for a manabase package (Scryfall, cached a week per color identity).
      return MSD.scryfall.landPool(msg.colors || [], { fetch: (u, o) => fetch(u, o), cache });
    case 'archidekt':
      return loadArchidekt(msg.id);
    case 'clearCache': {
      // Clears cached cards and roles but keeps settings and the tag index.
      const all = await api.storage.local.get(null);
      await api.storage.local.remove(Object.keys(all).filter((k) => /^(card\d?|roles\d?|combos|edhcmd|lands):/.test(k)));
      return { ok: true };
    }
    default:
      throw new Error('Unknown message ' + msg.type);
  }
}

api.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  const withTab = { ...msg, tabId: sender.tab?.id };
  handle(withTab).then(
    (result) => sendResponse({ ok: true, result }),
    (err) => sendResponse({ ok: false, error: String(err.message || err) }),
  );
  return true; // answer asynchronously
});
