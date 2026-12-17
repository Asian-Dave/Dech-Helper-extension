// Adds the Deck Helper button and the Deck Analysis window to supported deck pages. On Mythic Tools deck pages without a
// Mythic+ Smart Deck, it also analyses the deck automatically and shows our score card where Mythic's
// locked "?" gauges are. Decks that are real Smart Decks keep Mythic's own scores untouched.
(function () {
  const api = globalThis.browser ?? globalThis.chrome;
  const { el } = MSD.ui;
  let host = null;      // shadow host for the Deck Helper button
  let badgeHost = null; // shadow host for the score card inside Mythic's header
  let state = null;     // last prepared analysis { data, deck, candidates, result }
  let stateSig = '';
  let running = false;
  let autoBadge = true;

  api.storage.local.get('autoBadge').then((v) => { autoBadge = v.autoBadge !== false; });
  api.storage.onChanged.addListener((changes) => {
    if (changes.autoBadge) { autoBadge = changes.autoBadge.newValue !== false; if (!autoBadge) removeBadge(); }
  });
  api.runtime.onMessage.addListener((msg) => {
    if (msg?.type === 'progress' && MSD.ui.onProgress) MSD.ui.onProgress(msg.text);
  });

  const rememberFor = () => {
    const key = 'cmdr:' + location.hostname + location.pathname;
    return { get: async () => (await api.storage.local.get(key))[key] || null, set: (v) => api.storage.local.set({ [key]: v }) };
  };

  function ensureHost() {
    if (host) return host;
    host = document.createElement('div');
    host.id = 'msd-host';
    const shadow = host.attachShadow({ mode: 'open' });
    const style = document.createElement('style');
    style.textContent = MSD.ui.CSS + `
      .fab { all: initial; position: fixed; right: 18px; bottom: 18px; z-index: 2147483646;
        font: 600 13px system-ui, sans-serif; background: #3d5afe; color: #fff; padding: 9px 14px;
        border-radius: 20px; cursor: pointer; box-shadow: 0 4px 14px rgba(0,0,0,.35); }`;
    shadow.append(style, el('button', { class: 'fab', onclick: () => open('overall') }, 'Deck Helper'));
    document.documentElement.append(host);
    return host;
  }

  // Opens the Deck Analysis window on a tab ('overall', 'mana', 'health' or 'power').
  async function open(tab = 'overall') {
    const onChange = (st) => { state = st; renderBadge(); };
    if (isMythicDeck() && stateFits()) { MSD.modal.open(state, { tab, onChange }); return; }
    const loading = MSD.modal.openLoading();
    MSD.ui.onProgress = (t) => loading.set(t);
    try {
      const deck = await MSD.sources.extract();
      if (!deck) throw new Error('This page is not a deck page.');
      loading.set('Loading card data from Scryfall…');
      const prepared = await MSD.ui.prepare(deck, { send: MSD.sources.send, remember: rememberFor() });
      if (!loading.host.isConnected) return; // closed while loading
      if (isMythicDeck()) { state = prepared; stateSig = mythicSig(); renderBadge(); if (prepared.data.estimated?.length) refineWhenIndexed(stateSig); }
      MSD.modal.open(prepared, { tab, onChange });
    } catch (e) {
      loading.error(String(e.message || e));
    }
  }

  // ---- Mythic Tools: automatic score card in place of the locked gauges

  const isMythicDeck = () => location.hostname === 'mythic.tools' && /\/deck\//.test(location.pathname);

  // The last analysis still fits this page: same deck, and either the same cards or no card list on screen
  // (the Stats, Games and Combos tabs hide it).
  const hasCardList = () => !!document.querySelector('.masonry-item .deck-card-stack-item');
  const stateFits = () => !!state && stateSig.startsWith(location.pathname + '|') && (!hasCardList() || stateSig === mythicSig());

  // Changes whenever a card is added, removed or its count changes.
  function mythicSig() {
    return location.pathname + '|' + [...document.querySelectorAll('.masonry-item .deck-card-stack-item')]
      .map((it) => (parseInt(it.innerText.trim(), 10) || 1) + (it.querySelector('[alt]')?.getAttribute('alt') || '')).join('|');
  }

  function renderBadge(status) {
    if (!badgeHost) return;
    const style = el('style');
    style.textContent = MSD.ui.BADGE_CSS;
    badgeHost.shadowRoot.replaceChildren(style, MSD.ui.badge(status ? null : state?.result, { onOpen: open, status }));
  }

  function removeBadge() {
    badgeHost?.remove();
    badgeHost = null;
    for (const e of document.querySelectorAll('[data-msd-hidden]')) { e.style.display = ''; e.removeAttribute('data-msd-hidden'); }
  }

  async function autoMythic() {
    if (!autoBadge || !isMythicDeck()) { removeBadge(); return; }
    const locked = document.querySelector('.locked-gauges');
    if (!locked) { removeBadge(); return; } // a real Smart Deck, or the page is still loading
    if (!badgeHost || !badgeHost.isConnected || badgeHost.previousElementSibling !== locked) {
      badgeHost?.remove();
      badgeHost = document.createElement('div');
      badgeHost.id = 'msd-badge';
      badgeHost.attachShadow({ mode: 'open' });
      locked.after(badgeHost);
      renderBadge(stateFits() ? undefined : hasCardList() ? 'Analysing deck…' : 'Open the Cards tab to analyse this deck.');
    }
    if (locked.style.display !== 'none') { locked.style.display = 'none'; locked.setAttribute('data-msd-hidden', ''); }

    if (!hasCardList() || running) return;
    const sig = mythicSig();
    if (sig === stateSig) return;
    running = true;
    renderBadge('Analysing deck…');
    MSD.ui.onProgress = (text) => renderBadge(text);
    try {
      const deck = await MSD.sources.extract();
      state = await MSD.ui.prepare(deck, { send: MSD.sources.send, remember: rememberFor() });
      stateSig = sig;
      renderBadge();
      if (state.data.estimated?.length) refineWhenIndexed(sig);
    } catch (e) {
      stateSig = sig; // no retry loop; the next deck change tries again
      renderBadge('Could not analyse: ' + (e.message || e));
    } finally {
      running = false;
    }
  }

  // Until the role index is complete, roles are estimated from card text. This page then downloads
  // the index one page per message (which keeps Firefox's background page awake) and re-analyses.
  let refining = false;
  async function refineWhenIndexed(sig) {
    if (refining) return;
    refining = true;
    try {
      let st;
      do {
        st = await MSD.sources.send({ type: 'indexStep' });
        if (badgeHost && state?.result) badgeHost.shadowRoot.querySelector('.by')?.replaceChildren(`refining roles… ${st.done}/${st.total}`);
      } while (!st.complete);
      if (stateSig === sig && document.visibilityState !== 'unloaded') {
        const deck = await MSD.sources.extract().catch(() => null);
        if (deck) { state = await MSD.ui.prepare(deck, { send: MSD.sources.send, remember: rememberFor() }); renderBadge(); }
      }
    } catch (e) {
      // try again on the next deck change
    } finally {
      refining = false;
    }
  }

  // Deck sites are single-page apps: check the page every second.
  let lastUrl = '';
  function tick() {
    if (location.href !== lastUrl) {
      lastUrl = location.href;
      if (MSD.sources.isDeckPage()) ensureHost().style.display = '';
      else if (host) host.style.display = 'none';
      document.getElementById('msd-modal')?.remove();
    }
    autoMythic().catch(() => {});
  }
  tick();
  setInterval(tick, 1000);
})();
