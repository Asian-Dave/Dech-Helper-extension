// Extra public data for the Power and Overall tabs, all cached for a week:
//  - cEDH play data: EDHREC's public JSON pages for the top cEDH cards and for the most played
//    cEDH commanders (how often each card appears in their cEDH decks).
//  - The deck's commander on EDHREC: decks per bracket and the themes people build.
//  - Combos in the deck: Commander Spellbook's public "find my combos" endpoint.
// Runs in the background page; every request is spaced so neither site sees a burst.
(function (root) {
  const MSD = (root.MSD = root.MSD || {});
  const WEEK = 7 * 24 * 3600 * 1000;
  const EDHREC = 'https://json.edhrec.com/pages/';
  const SPACING_MS = 350;
  const CEDH_COMMANDERS = 30; // how many of the top cEDH commanders feed the play data

  const key = (n) => n.split(' // ')[0].trim().toLowerCase();
  // EDHREC page slugs: "Kefka, Court Mage" -> "kefka-court-mage"
  const slug = (n) => key(n).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/['’,.!]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

  let last = 0;
  async function get(fetchImpl, url, opts = {}) {
    const wait = last + SPACING_MS - Date.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    last = Date.now();
    for (let attempt = 0; ; attempt++) {
      try {
        const res = await fetchImpl(url, { ...opts, headers: { Accept: 'application/json', ...(opts.headers || {}) } });
        if (res.status === 404 || res.status === 403) return null;
        if (res.status === 429 && attempt < 3) { await new Promise((r) => setTimeout(r, 2000 * (attempt + 1))); continue; }
        if (!res.ok) throw new Error(`${new URL(url).host} answered ${res.status}`);
        return await res.json();
      } catch (e) {
        if (attempt >= 2 || /answered/.test(e.message)) throw e;
        await new Promise((r) => setTimeout(r, 1000 * (attempt + 1)));
      }
    }
  }

  const cardviews = (page) => (page?.container?.json_dict?.cardlists || []).flatMap((l) => l.cardviews || []);

  // name -> [decks that play it, decks that could] summed over the pages given
  function addViews(into, page) {
    for (const v of cardviews(page)) {
      if (!v.name || !v.potential_decks) continue;
      const k = key(v.name);
      const cur = into[k] || (into[k] = [0, 0]);
      cur[0] += v.num_decks || 0;
      cur[1] += v.potential_decks || 0;
    }
  }

  // Weekly index of cEDH play rates. Stored as 'cedhidx' -> { ts, cards: { name: [num, potential] } }.
  let building = null;
  function cedhIndex({ fetch: fetchImpl, cache, onProgress }) {
    if (building) return building;
    building = (async () => {
      const stored = (await cache.get(['cedhidx'])).cedhidx;
      if (stored && Date.now() - stored.ts < WEEK) return stored;
      const cards = {};
      addViews(cards, await get(fetchImpl, EDHREC + 'top/cedh/year.json'));
      const commanders = cardviews(await get(fetchImpl, EDHREC + 'commanders/cedh.json')).slice(0, CEDH_COMMANDERS);
      let i = 0;
      for (const c of commanders) {
        onProgress?.({ done: ++i, total: commanders.length });
        addViews(cards, await get(fetchImpl, `${EDHREC}commanders/${c.sanitized || slug(c.name)}/cedh.json`).catch(() => null));
      }
      const idx = { ts: Date.now(), cards, commanders: commanders.length };
      await cache.set({ cedhidx: idx });
      return idx;
    })().finally(() => { building = null; });
    return building;
  }

  // The commander on EDHREC: bracket counts, popular themes and its own cEDH card list.
  async function commanderInfo({ fetch: fetchImpl, cache }, name) {
    const k = 'edhcmd:' + slug(name);
    const stored = (await cache.get([k]))[k];
    if (stored && Date.now() - stored.ts < WEEK) return stored.data;
    const page = await get(fetchImpl, `${EDHREC}commanders/${slug(name)}.json`);
    let data = null;
    if (page) {
      const cedhPage = (page.bracket_counts?.['5'] || 0) > 0 ? await get(fetchImpl, `${EDHREC}commanders/${slug(name)}/cedh.json`).catch(() => null) : null;
      const cedhCards = {};
      addViews(cedhCards, cedhPage);
      data = {
        name,
        url: `https://edhrec.com/commanders/${slug(name)}`,
        brackets: page.bracket_counts || {},
        themes: (Array.isArray(page.tag_counts) ? page.tag_counts : []).slice(0, 30).map((t) => ({ name: t.value, slug: t.slug, decks: t.count })),
        cedhCards,
      };
    }
    await cache.set({ [k]: { ts: Date.now(), data } });
    return data;
  }

  // Combos from Commander Spellbook: complete ones and those one card away.
  async function combos({ fetch: fetchImpl, cache }, commanders, names) {
    const sig = [...commanders, '|', ...names.slice().sort()].join('\n');
    let h = 2166136261;
    for (let i = 0; i < sig.length; i++) h = Math.imul(h ^ sig.charCodeAt(i), 16777619);
    const k = 'combos:' + (h >>> 0).toString(36);
    const stored = (await cache.get([k]))[k];
    if (stored && Date.now() - stored.ts < WEEK) return stored.data;
    const body = { commanders: commanders.map((card) => ({ card })), main: names.map((card) => ({ card })) };
    const res = await get(fetchImpl, 'https://backend.commanderspellbook.com/find-my-combos', {
      method: 'POST', body: JSON.stringify(body), headers: { 'Content-Type': 'application/json' },
    });
    const slim = (v) => ({
      id: v.id,
      cards: (v.uses || []).map((u) => u.card?.name).filter(Boolean),
      results: (v.produces || []).map((p) => p.feature?.name || p.name).filter(Boolean).slice(0, 3),
      url: `https://commanderspellbook.com/combo/${v.id}/`,
    });
    const r = res?.results || {};
    const data = {
      included: (r.included || []).map(slim),
      almost: (r.almostIncluded || []).slice(0, 12).map(slim),
    };
    await cache.set({ [k]: { ts: Date.now(), data } });
    return data;
  }

  // Everything for one deck. Each part fails on its own: a missing part just hides its section.
  async function deckMeta(ctx, { commanders, names }) {
    const settle = (p) => p.then((v) => v, (e) => ({ error: String(e.message || e) }));
    const [idx, cmd, cmb] = await Promise.all([
      settle(cedhIndex(ctx)),
      commanders.length ? settle(commanderInfo(ctx, commanders[0])) : null,
      settle(combos(ctx, commanders, names)),
    ]);
    // Play rates for this deck's cards, from the cEDH index only. The commander's own cEDH page
    // is left out on purpose: it would make any deck of a commander with cEDH builds look cEDH.
    const cedh = {};
    for (const n of [...commanders, ...names]) {
      const a = idx?.cards?.[key(n)];
      if (a && a[1] > 0) cedh[key(n)] = a[0] / a[1];
    }
    return {
      cedh,
      cedhSource: idx?.error ? null : { commanders: idx?.commanders || 0 },
      commander: cmd && !cmd.error ? { name: cmd.name, url: cmd.url, brackets: cmd.brackets, themes: cmd.themes } : null,
      combos: cmb && !cmb.error ? cmb : null,
      errors: [idx?.error, cmd?.error, cmb?.error].filter(Boolean),
    };
  }

  MSD.meta = { deckMeta, cedhIndex, slug };
})(typeof globalThis !== 'undefined' ? globalThis : self);
