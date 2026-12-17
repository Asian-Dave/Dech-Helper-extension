const api = globalThis.browser ?? globalThis.chrome;
const list = document.getElementById('list');
const out = document.getElementById('out');

api.storage.local.get('lastPaste').then((v) => { if (v.lastPaste) list.value = v.lastPaste; });

document.getElementById('go').addEventListener('click', async () => {
  api.storage.local.set({ lastPaste: list.value });
  const style = document.createElement('style');
  style.textContent = MSD.ui.CSS;
  const panel = document.createElement('div');
  panel.className = 'msd';
  out.replaceChildren(style, panel);
  document.getElementById('paste').hidden = true;
  try {
    await MSD.ui.mount(panel, MSD.parseDecklist(list.value), { send: MSD.sources.send });
  } catch (e) {
    panel.replaceChildren(MSD.ui.el('div', { class: 'detail err' }, String(e.message || e)));
  }
  const back = MSD.ui.el('a', { style: 'display:block;padding:0 16px 14px', onclick: () => { out.replaceChildren(); document.getElementById('paste').hidden = false; } }, '← Paste another list');
  out.append(back);
});

document.getElementById('clear').addEventListener('click', async () => {
  await MSD.sources.send({ type: 'clearCache' });
  document.getElementById('clear').textContent = 'Cache cleared';
});

const auto = document.getElementById('auto');
api.storage.local.get('autoBadge').then((v) => { auto.checked = v.autoBadge !== false; });
auto.addEventListener('change', () => api.storage.local.set({ autoBadge: auto.checked }));

// Card role index status: once it's complete, decks are analysed without any role searches.
const idx = document.getElementById('idx');
async function showIndex() {
  try {
    const st = await MSD.sources.send({ type: 'indexStatus' });
    const p = st.progress;
    let text;
    if (st.ready === st.total) text = `Card role index ready (${st.cards.toLocaleString()} cards, updated ${new Date(st.updated).toLocaleDateString()}). Analyses are fast.`;
    else if (st.building || (p && Date.now() - p.at < 15000 && !p.error)) text = `Building card role index: ${st.ready}/${st.total} roles${p?.tag ? ` (now: ${p.tag}${p.page ? `, page ${p.page}` : ''})` : ''}. About a minute; decks work meanwhile, a little slower.`;
    else text = `Card role index: ${st.ready}/${st.total} roles.${p?.error ? ' Last error: ' + p.error : ''}`;
    idx.replaceChildren(text, MSD.ui.el('a', { onclick: () => drive(st.ready === st.total) }, st.ready === st.total ? 'Refresh' : 'Build now'));
  } catch (e) {
    idx.textContent = 'Card role index: ' + (e.message || e);
  }
}
showIndex();
setInterval(showIndex, 2000);

// While the popup is open it drives the download one page at a time (keeps the background awake).
let driving = false;
async function drive(force = false) {
  if (driving) return;
  driving = true;
  try {
    let st = await MSD.sources.send({ type: 'indexStep', force });
    while (!st.complete) { showIndex(); st = await MSD.sources.send({ type: 'indexStep' }); }
  } finally { driving = false; showIndex(); }
}
MSD.sources.send({ type: 'indexStatus' }).then((st) => { if (st.ready < st.total) drive(); }).catch(() => {});
