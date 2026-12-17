// Reads the deck shown on the current page. Returns { title, commanders, entries } or throws.
(function (root) {
  const MSD = (root.MSD = root.MSD || {});
  const api = root.browser ?? root.chrome;

  const send = (msg) => api.runtime.sendMessage(msg).then((r) => {
    if (!r?.ok) throw new Error(r?.error || 'No answer from the extension background');
    return r.result;
  });

  // mythic.tools/user/<user>/deck/<id>: the card list is in the page as image stacks per section.
  function fromMythic() {
    const sections = [...document.querySelectorAll('.masonry-item')];
    if (!sections.length) throw new Error('No card list found on this page yet. Open the deck\'s Cards tab and try again.');
    const commanders = [];
    const entries = [];
    for (const sec of sections) {
      const header = (sec.innerText || '').split('\n')[0].trim();
      if (/^(sideboard|maybeboard|tokens?|packages?)/i.test(header)) continue;
      const isCmdr = /^commander/i.test(header);
      for (const item of sec.querySelectorAll('.deck-card-stack-item')) {
        const name = item.querySelector('[alt]')?.getAttribute('alt');
        if (!name) continue;
        const qty = parseInt(item.innerText.trim(), 10) || 1;
        if (isCmdr) commanders.push(name);
        else entries.push({ name, qty });
      }
    }
    const title = document.title.split('|')[0].trim();
    return MSD.normalizeDeck({ title, commanders, entries });
  }

  async function fromMoxfield(id) {
    // Moxfield's own site calls this API. Not checked from here: Moxfield blocks scripted requests outside a browser.
    const res = await fetch(`https://api2.moxfield.com/v3/decks/all/${encodeURIComponent(id)}`, { credentials: 'include' });
    if (!res.ok) throw new Error(`Moxfield answered ${res.status}. Use Export → Copy for MTGA/plain text and paste it in the extension's popup instead.`);
    const d = await res.json();
    const board = (b) => Object.values(d.boards?.[b]?.cards || {}).map((c) => ({ name: c.card.name, qty: c.quantity }));
    return MSD.normalizeDeck({
      title: d.name,
      commanders: board('commanders').map((c) => c.name),
      entries: [...board('mainboard'), ...board('companions')],
    });
  }

  async function extract(loc = location) {
    const host = loc.hostname.replace(/^www\./, '');
    if (host === 'mythic.tools' && /\/deck\//.test(loc.pathname)) return fromMythic();
    let m;
    if (host === 'archidekt.com' && (m = loc.pathname.match(/^\/decks\/(\d+)/))) return MSD.normalizeDeck(await send({ type: 'archidekt', id: m[1] }));
    if (host === 'moxfield.com' && (m = loc.pathname.match(/^\/decks\/([\w-]+)/))) return fromMoxfield(m[1]);
    return null;
  }

  function isDeckPage(loc = location) {
    const host = loc.hostname.replace(/^www\./, '');
    return (host === 'mythic.tools' && /\/deck\//.test(loc.pathname))
      || (host === 'archidekt.com' && /^\/decks\/\d+/.test(loc.pathname))
      || (host === 'moxfield.com' && /^\/decks\/[\w-]+/.test(loc.pathname) && !/^\/decks\/(personal|public|following|liked)/.test(loc.pathname));
  }

  MSD.sources = { extract, isDeckPage, send };
})(typeof globalThis !== 'undefined' ? globalThis : self);
