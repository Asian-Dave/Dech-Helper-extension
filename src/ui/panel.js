// The analysis panel. Used inside a shadow root on deck pages and in the popup.
(function (root) {
  const MSD = (root.MSD = root.MSD || {});

  const CSS = `
  .msd { all: initial; }
  .msd { font: 13px/1.45 system-ui, -apple-system, "Segoe UI", sans-serif; color: #e8e6e3; background: #17181c;
    display: block; box-sizing: border-box; padding: 14px 16px 18px; }
  .msd * { box-sizing: border-box; }
  .msd h2 { font-size: 15px; margin: 0 0 2px; font-weight: 650; color: #fff; }
  .msd h3 { font-size: 12px; letter-spacing: .06em; text-transform: uppercase; color: #a4a7b0; margin: 18px 0 8px; font-weight: 600; }
  .msd .sub { color: #a4a7b0; font-size: 12px; }
  .msd .big { display: flex; align-items: baseline; gap: 10px; margin-top: 12px; }
  .msd .big b { font-size: 34px; font-variant-numeric: tabular-nums; }
  .msd .row { padding: 6px 0; border-top: 1px solid #262830; }
  .msd .row summary { display: flex; align-items: center; gap: 10px; cursor: pointer; list-style: none; }
  .msd .row summary::-webkit-details-marker { display: none; }
  .msd .label { flex: 1; }
  .msd .bar { width: 90px; height: 6px; background: #2a2c34; border-radius: 3px; overflow: hidden; }
  .msd .bar i { display: block; height: 100%; border-radius: 3px; }
  .msd .num { width: 30px; text-align: right; font-variant-numeric: tabular-nums; font-weight: 600; }
  .msd .detail { color: #b9bcc4; font-size: 12px; margin: 6px 0 2px; }
  .msd .cards { color: #8d919b; font-size: 11.5px; margin-top: 4px; }
  .msd .good { color: #4cc38a; } .msd .ok { color: #e0b341; } .msd .bad { color: #ef6b5b; }
  .msd .bg-good { background: #4cc38a; } .msd .bg-ok { background: #e0b341; } .msd .bg-bad { background: #ef6b5b; }
  .msd .turns { display: grid; grid-template-columns: repeat(7, 1fr); gap: 4px; margin-top: 6px; text-align: center; font-size: 11.5px; }
  .msd .turns div { background: #20222a; border-radius: 4px; padding: 4px 0; }
  .msd .turns small { display: block; color: #8d919b; }
  .msd select, .msd input[type=number] { background: #20222a; color: #e8e6e3; border: 1px solid #343743; border-radius: 4px; padding: 3px 6px; font: inherit; }
  .msd .controls { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; margin: 4px 0; }
  .msd .seg button { background: #20222a; color: #e8e6e3; border: 1px solid #343743; padding: 2px 9px; font: inherit; cursor: pointer; }
  .msd .seg button[aria-pressed=true] { background: #3d5afe; border-color: #3d5afe; color: #fff; }
  .msd .note { color: #8d919b; font-size: 11.5px; margin-top: 16px; }
  .msd .warn { color: #e0b341; font-size: 12px; margin-top: 8px; }
  .msd .err { color: #ef6b5b; }
  `;

  const tone = (s) => (s == null ? '' : s >= 75 ? 'good' : s >= 50 ? 'ok' : 'bad');
  const pct = (p) => `${Math.round(p * 100)}%`;

  function el(tag, attrs = {}, ...children) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (k === 'class') e.className = v;
      else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
      else if (v != null && v !== false) e.setAttribute(k, v);
    }
    for (const c of children.flat(Infinity)) if (c != null && c !== false) e.append(c instanceof Node ? c : String(c));
    return e;
  }

  function scoreRow(item) {
    const bar = el('div', { class: 'bar' }, item.score == null ? null : el('i', { class: 'bg-' + tone(item.score), style: `width:${item.score}%` }));
    return el('details', { class: 'row' },
      el('summary', {}, el('span', { class: 'label' }, item.label), bar, el('span', { class: 'num ' + tone(item.score) }, item.score ?? '–')),
      el('div', { class: 'detail' }, item.detail),
      item.cards?.length ? el('div', { class: 'cards' }, item.cards.join(' · ')) : null);
  }

  function oddsSection(r) {
    const { hand, recommendedRange, N, landCount } = r.odds;
    const wrap = el('div');
    let [lo, hi] = recommendedRange;
    let start = 3;
    const handOut = el('div', { class: 'detail' });
    const drops = el('div', { class: 'turns' });
    const loIn = el('input', { type: 'number', min: 0, max: 7, value: lo, style: 'width:48px' });
    const hiIn = el('input', { type: 'number', min: 0, max: 7, value: hi, style: 'width:48px' });
    const seg = el('span', { class: 'seg' });
    const draw = () => {
      lo = Math.min(+loIn.value, +hiIn.value); hi = Math.max(+loIn.value, +hiIn.value);
      const p = hand.slice(lo, hi + 1).reduce((a, b) => a + b, 0);
      handOut.textContent = `Chance of ${lo}–${hi} lands in the opening 7: ${pct(p)} · after the free mulligan: ${pct(1 - (1 - p) ** 2)}. Distribution 0–7 lands: ${hand.map(pct).join(' ')}`;
      drops.replaceChildren(...MSD.math.landDrops(N, landCount, start).map((p2, i) => el('div', {}, el('small', {}, `T${i + 1}`), pct(p2))));
      for (const b of seg.children) b.setAttribute('aria-pressed', String(+b.dataset.n === start));
    };
    for (const n of [2, 3, 4, 5]) seg.append(el('button', { 'data-n': n, onclick: () => { start = n; draw(); } }, n));
    loIn.addEventListener('input', draw); hiIn.addEventListener('input', draw);
    wrap.append(
      el('div', { class: 'controls' }, 'Lands in hand from', loIn, 'to', hiIn, el('span', { class: 'sub' }, `(recommended ${recommendedRange.join('–')})`)),
      handOut,
      el('div', { class: 'controls', style: 'margin-top:12px' }, 'Land drops on the play, starting with', seg, 'lands'),
      drops,
    );
    draw();
    return wrap;
  }

  function render(container, deck, r, { onCommander, candidates }) {
    const head = el('div', {},
      el('h2', {}, deck.title || 'Deck'),
      el('div', { class: 'sub' }, `${r.N} cards in the library · ${r.landCount} lands · colors ${r.deckColors.join('') || 'colorless'}`));
    const cmdSel = el('select', { onchange: (e) => onCommander(e.target.value ? [e.target.value] : []) },
      el('option', { value: '' }, '— none —'),
      candidates.map((n) => { const o = el('option', { value: n }, n); if (r.commanders.includes(n) || deck.commanders.includes(n)) o.selected = true; return o; }));
    const body = el('div', {},
      el('div', { class: 'controls', style: 'margin-top:8px' }, 'Commander:', cmdSel),
      r.missing.length ? el('div', { class: 'warn' }, `Not found on Scryfall, left out: ${r.missing.join(', ')}`) : null,
      el('div', { class: 'big' }, el('b', { class: tone(r.manaHealth) }, r.manaHealth ?? '–'), el('span', {}, 'Mana Health')),
      el('h3', {}, 'Mana checks'), r.checks.map(scoreRow),
      el('h3', {}, 'Opening hand & land drops'), oddsSection(r),
      el('h3', {}, 'Power metrics'), r.power.map(scoreRow),
      el('div', { class: 'note' }, 'Step 1: mana and power metrics. Deck Health, combos, power level and recommendations come next. Card data and roles: Scryfall.'));
    container.replaceChildren(head, body);
  }

  // Loads card data for the deck, analyses it and renders the panel. Re-renders when the commander changes.
  // Loads card data and settles the commander. remember: optional { get(), set(names) } per deck.
  async function prepare(deck, { send, remember }) {
    if (!deck.entries.length) throw new Error('The deck has no cards.');
    const names = [...deck.commanders, ...deck.entries.map((e) => e.name)];
    const data = await send({ type: 'cards', names });
    const k = MSD.scryfall.cardKey;
    const candidates = [...new Set([...deck.commanders, ...deck.entries.map((e) => e.name)])]
      .filter((n) => { const c = data.cards[k(n)]; return c && (/Legendary.*Creature/.test(c.typeLine) || /can be your commander/i.test(c.oracle)); })
      .map((n) => data.cards[k(n)].name);
    let current = deck;
    if (!deck.commanders.length) {
      const saved = (await remember?.get())?.filter((n) => candidates.includes(n));
      // Best guess: a legendary whose color identity covers every card; a second copy in the list
      // (Mythic Tools lists the commander among the creatures) breaks ties.
      const deckCI = new Set(deck.entries.flatMap((e) => data.cards[k(e.name)]?.colorIdentity || []));
      const qtyOf = (n) => deck.entries.find((e) => k(e.name) === k(n))?.qty || 0;
      const ranked = candidates
        .filter((n) => [...deckCI].every((c) => data.cards[k(n)].colorIdentity.includes(c)))
        .sort((a, b) => qtyOf(b) - qtyOf(a));
      const pick = saved?.length ? saved : (ranked.length ? ranked : candidates).slice(0, 1);
      if (pick.length) current = MSD.normalizeDeck({ ...deck, commanders: pick });
    }
    // EDHREC / Commander Spellbook data; the analysis still works without it.
    data.meta = await send({ type: 'meta', commanders: current.commanders, names: current.entries.map((e) => e.name) }).catch(() => null);
    const result = MSD.analyze(current, data);
    result.estimated = data.estimated?.length || 0;
    return { data, deck: current, candidates, result, remember, send };
  }

  // Renders the full panel. Pass a deck (loads everything) or an already prepared state.
  // onChange(state) is called after the commander is changed in the panel.
  async function mount(container, deck, { send, remember, prepared, onChange } = {}) {
    let state = prepared;
    if (!state) {
      const status = el('div', { class: 'detail' }, 'Loading card data from Scryfall…');
      container.replaceChildren(el('h2', {}, deck.title || 'Deck'), status);
      MSD.ui.onProgress = (text) => { status.textContent = text; };
      state = await prepare(deck, { send, remember });
    }
    const draw = () => {
      render(container, state.deck, state.result, {
        candidates: state.candidates,
        onCommander: (cmds) => {
          // Put the old commander back into the library, take the new one out.
          const cur = state.deck;
          const entries = [...cur.entries, ...cur.commanders.map((n) => ({ name: n, qty: 1 }))];
          const next = MSD.normalizeDeck({ ...cur, commanders: cmds, entries });
          state = { ...state, deck: next, result: MSD.analyze(next, state.data) };
          (state.remember || remember)?.set(cmds);
          onChange?.(state);
          draw();
        },
      });
    };
    draw();
    return state;
  }

  // Gauges in the same style as Mythic Tools' score gauges (measured on its page): a ~200° arc with
  // a 7px round-capped stroke on a dark track, the number tucked under the arc and a dim label below.
  // Fixed colors per score, as there.
  const GAUGE_COLORS = { overall: '#57AAED', power: '#5B8DEF', mana: '#FF8A3D', health: '#2DB570' };
  const GAUGE_SIZES = {
    lg: { w: 128, h: 72, cx: 64, cy: 50, r: 40, num: 30, numUp: 16, label: 10 },
    sm: { w: 80, h: 48, cx: 40, cy: 32, r: 24, num: 18, numUp: 8, label: 9 },
    // Score cards in the analysis window: a half circle, measured from Mythic's window.
    card: { w: 96, h: 56, num: 30, numUp: 12, label: 10, semi: true },
  };
  const FONT = '"Be Vietnam Pro", system-ui, -apple-system, "Segoe UI", sans-serif';
  function arcGauge(score, color, size = 'lg', label) {
    const g = GAUGE_SIZES[size];
    const ns = 'http://www.w3.org/2000/svg';
    const mk = (tag, attrs) => { const e = document.createElementNS(ns, tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); return e; };
    let d, len, viewBox, trackColor = '#262626';
    if (g.semi) {
      d = 'M 12 54 A 38 38 0 0 1 88 54'; len = 38 * Math.PI; viewBox = '0 0 100 60'; trackColor = 'rgba(255,255,255,0.06)';
    } else {
      const a = (10 * Math.PI) / 180;
      const x0 = g.cx - g.r * Math.cos(a), x1 = g.cx + g.r * Math.cos(a), y = g.cy + g.r * Math.sin(a);
      len = g.r * ((200 * Math.PI) / 180);
      d = `M ${x0.toFixed(2)} ${y.toFixed(2)} A ${g.r} ${g.r} 0 1 1 ${x1.toFixed(2)} ${y.toFixed(2)}`;
      viewBox = `0 0 ${g.w} ${g.h}`;
    }
    const track = mk('path', { d, fill: 'none', stroke: trackColor, 'stroke-width': 7, 'stroke-linecap': 'round' });
    const value = mk('path', { d, fill: 'none', stroke: color, 'stroke-width': 7, 'stroke-linecap': 'round',
      'stroke-dasharray': `${(((score ?? 0) / 100) * len).toFixed(2)} ${len.toFixed(2)}` });
    const svg = mk('svg', { viewBox, width: g.w, height: g.h });
    svg.append(track);
    if (score) svg.append(value);
    return el('div', { style: `display:flex;flex-direction:column;align-items:center;font-family:${FONT}` },
      svg,
      el('div', { style: `margin-top:-${g.numUp}px;font-size:${g.num}px;line-height:1.2;font-weight:700;color:${color};font-variant-numeric:tabular-nums` }, score ?? '–'),
      label ? el('div', { class: 'glabel', style: `margin-top:2px;font-size:${g.label}px;line-height:1.25;font-weight:500;color:rgba(199,202,202,.5);text-align:center` }, label) : null);
  }

  // Score card that takes the place of Mythic's locked gauges: Overall on top, then Power,
  // Mana Health and Deck Health. Each gauge opens its own tab in the analysis window.
  const BADGE_CSS = `
  .badge { all: initial; display: flex; flex-direction: column; align-items: center; gap: 8px; width: 256px; font-family: ${FONT}; }
  .g { all: unset; cursor: pointer; border-radius: 12px; transition: transform .15s; }
  .g:hover { transform: scale(1.05); }
  .row { display: flex; gap: 8px; align-items: center; }
  .by { color: rgba(199,202,202,.35); font: 500 9px/1.2 ${FONT}; margin-top: -2px; }
  .status { color: rgba(199,202,202,.6); font: 500 11px/1.4 ${FONT}; padding: 40px 0 10px; text-align: center; }
  `;
  function badge(result, { onOpen, status } = {}) {
    if (!result) return el('div', { class: 'badge' }, el('div', { class: 'status' }, status || 'Analysing deck…'), el('div', { class: 'by' }, 'Deck Helper'));
    const g = (tab, label, score, size) => el('button', { class: 'g', title: `Open ${label}`, onclick: () => onOpen?.(tab) }, arcGauge(score, GAUGE_COLORS[tab], size, label));
    return el('div', { class: 'badge' },
      g('overall', 'Overall', result.overall, 'lg'),
      el('div', { class: 'row' },
        g('power', 'Power', result.powerMetrics, 'sm'),
        g('mana', 'Mana Health', result.manaHealth, 'sm'),
        g('health', 'Deck Health', result.deckHealth, 'sm')),
      el('div', { class: 'by' }, result.estimated ? 'refining roles…' : 'our estimate · Deck Helper'));
  }

  MSD.ui = { CSS, BADGE_CSS, GAUGE_COLORS, FONT, arcGauge, mount, prepare, badge, el, onProgress: null };
})(typeof globalThis !== 'undefined' ? globalThis : self);
