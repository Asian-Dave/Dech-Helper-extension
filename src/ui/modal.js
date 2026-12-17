// "Deck Analysis" window shown over the page: four score cards that switch between the Overall,
// Mana Health, Deck Health and Power tabs. Lives in its own shadow root so page styles stay out.
(function (root) {
  const MSD = (root.MSD = root.MSD || {});
  const { el } = MSD.ui;

  const COLORS = { overall: '#57AAED', mana: '#FF8A3D', health: '#2DB570', power: '#5B8DEF' }; // same as the gauges
  const NS = 'http://www.w3.org/2000/svg';
  const svgEl = (tag, attrs = {}, ...kids) => {
    const e = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
    for (const c of kids) if (c) e.append(c);
    return e;
  };

  const tone = (s) => (s == null ? '' : s >= 75 ? 'good' : s >= 50 ? 'ok' : 'bad');
  // Score colors measured from Mythic's window: red at 0, orange around 35-55, green at 100.
  const STOPS = [[0, [232, 88, 88]], [36, [236, 136, 87]], [53, [225, 156, 89]], [74, [145, 167, 99]], [100, [45, 181, 112]]];
  const rgb = (s) => {
    if (s == null) return [125, 130, 136];
    const v = Math.max(0, Math.min(100, s));
    let k = 0;
    while (k < STOPS.length - 2 && v > STOPS[k + 1][0]) k++;
    const [a, ca] = STOPS[k], [b, cb] = STOPS[k + 1];
    const t = (v - a) / (b - a);
    return ca.map((c, i) => Math.round(c + (cb[i] - c) * t));
  };
  const toneColor = (s, alpha = 1) => `rgba(${rgb(s).join(',')},${alpha})`;
  const scoreBadge = (s) => el('span', { class: 'sb', style: `color:${toneColor(s)};background:${toneColor(s, 0.125)};border-color:${toneColor(s, 0.19)}` },
    s ?? '–', el('small', {}, '/100'));
  const ICONS = { // small line icons
    chart: 'M3 3v18h18 M7 15l4-4 3 3 5-6',
    gem: 'M6 3h12l4 6-10 12L2 9z M2 9h20',
    wand: 'M15 4V2 M15 10V8 M19 6h2 M9 6h2 M4 20L14 10',
    bulb: 'M9 18h6 M10 22h4 M12 2a7 7 0 0 0-4 12.7V17h8v-2.3A7 7 0 0 0 12 2z',
    search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14z M21 21l-5-5',
    layers: 'M12 2l10 5-10 5L2 7z M2 12l10 5 10-5 M2 17l10 5 10-5',
    lock: 'M6 11h12v10H6z M8 11V7a4 4 0 0 1 8 0v4',
    download: 'M12 3v12 M7 10l5 5 5-5 M4 21h16',
    dna: 'M6 3c0 6 12 6 12 12 M18 3c0 6-12 6-12 12 M6 21c0-2 1-3 2-4 M18 21c0-2-1-3-2-4 M8 7h8 M8 13h8',
  };
  const icon = (name, color = 'currentColor', size = 14) => svgEl('svg', { viewBox: '0 0 24 24', width: size, height: size, fill: 'none', stroke: color, 'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' },
    svgEl('path', { d: ICONS[name] }));
  const sectionHead = (iconName, title) => el('div', { class: 'sh' }, iconName ? icon(iconName) : null, el('span', {}, title));
  const pct = (p) => `${Math.round(p * 100)}%`;
  // Measured from Mythic's Deck Analysis window, so both look the same.
  const CSS = `
  .ov { all: initial; position: fixed; inset: 0; z-index: 2147483647; background: rgba(0,0,0,.6); backdrop-filter: blur(4px);
    display: flex; align-items: center; justify-content: center; padding: 24px 140px; box-sizing: border-box;
    font: 400 16px/1.5 "Be Vietnam Pro", system-ui, -apple-system, "Segoe UI", sans-serif; color: #C7CACA; }
  .ov * { box-sizing: border-box; }
  .win { width: min(1400px, 100%); max-height: calc(100vh - 48px); display: flex; flex-direction: column; background: #131314;
    border: 1px solid rgba(255,255,255,.08); border-radius: 16px; box-shadow: 0 25px 50px -12px rgba(0,0,0,.25); overflow: hidden; }
  .top { padding: 20px 24px 12px; }
  .head { display: flex; align-items: center; gap: 12px; }
  .logo { width: 34px; height: 34px; display: grid; place-items: center; color: #57AAED; }
  .head h1 { font-size: 18px; line-height: 28px; margin: 0; color: #57AAED; font-weight: 600; }
  .head .sub { color: rgba(199,202,202,.4); font-size: 12px; line-height: 16px; margin-top: 2px; }
  .head .sp { flex: 1; }
  .head select { background: rgba(255,255,255,.03); color: #C7CACA; border: 1px solid rgba(255,255,255,.06); border-radius: 8px; padding: 6px 10px;
    font: 500 12px/1.4 inherit; font-family: inherit; max-width: 260px; outline: none; }
  .x { all: unset; cursor: pointer; width: 40px; height: 40px; display: grid; place-items: center; border-radius: 8px; color: rgba(199,202,202,.6); font-size: 22px; }
  .x:hover { color: #fff; background: rgba(255,255,255,.05); }
  .cards { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin-top: 12px; }
  .sc { all: unset; cursor: pointer; background: rgba(255,255,255,.03); border: 1px solid rgba(255,255,255,.06); border-radius: 12px; padding: 12px;
    display: flex; flex-direction: column; align-items: center; transition: background .15s, border-color .15s; }
  .sc:hover { background: rgba(255,255,255,.05); }
  .sc[aria-selected=true] { background: rgba(87,170,237,.15); border-color: rgba(87,170,237,.3); }
  .sc[aria-selected=true] .glabel { color: #57AAED !important; }
  .sc .tag { font-size: 9px; color: rgba(199,202,202,.3); margin-top: 1px; }
  .body { overflow-y: auto; padding: 4px 24px 24px; display: flex; flex-direction: column; gap: 16px; }
  .body::-webkit-scrollbar { width: 8px; } .body::-webkit-scrollbar-thumb { background: rgba(255,255,255,.12); border-radius: 8px; }
  .box { background: rgba(255,255,255,.03); border: 1px solid rgba(255,255,255,.06); border-radius: 12px; padding: 12px 16px; }
  .box.pad { padding: 16px 18px; }
  .cap { margin: 0 0 12px; font-size: 11px; letter-spacing: .05em; text-transform: uppercase; color: rgba(199,202,202,.5); font-weight: 600; }
  .sh { display: flex; align-items: center; gap: 8px; padding: 0 8px; margin-bottom: 8px; font-size: 14px; font-weight: 600; color: #C7CACA; }
  .sh svg { color: rgba(199,202,202,.8); }
  .grid2 { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }
  .muted { color: rgba(199,202,202,.4); font-size: 12px; }
  .center { text-align: center; }
  .note { color: rgba(199,202,202,.4); font-size: 11px; }
  .warn { color: #FF8A3D; font-size: 12px; }
  .good { color: rgb(45,181,112); } .ok { color: rgb(225,156,89); } .bad { color: rgb(232,88,88); }

  /* verdict chips (Overall) */
  .chips { display: flex; flex-wrap: wrap; gap: 8px; }
  .chip { all: unset; cursor: pointer; font-size: 12px; font-weight: 500; line-height: 16px; padding: 6px 12px; border-radius: 9999px; border: 1px solid; white-space: nowrap; }
  .chip.good { color: #4fc98a; border-color: rgba(45,181,112,.3); background: rgba(45,181,112,.1); }
  .chip.ok { color: #9b93f3; border-color: rgba(139,128,240,.3); background: rgba(139,128,240,.1); }
  .chip.bad { color: #FF8A3D; border-color: rgba(255,138,61,.3); background: rgba(255,138,61,.1); }

  /* check tabs (Mana / Deck Health) */
  .tabs { display: flex; flex-wrap: wrap; justify-content: center; gap: 8px; }
  .ct { all: unset; cursor: pointer; position: relative; display: inline-flex; align-items: center; gap: 6px; padding: 6px 12px; border-radius: 8px;
    background: rgba(255,255,255,.02); border: 1px solid rgba(255,255,255,.04); font-size: 11px; font-weight: 500; line-height: 17px; }
  .ct:hover { background: rgba(255,255,255,.05); }
  .ct .dot { width: 6px; height: 6px; border-radius: 9999px; }
  .ct .l { color: rgba(199,202,202,.6); }
  .ct .n { color: rgba(199,202,202,.3); }
  .ct .n b { font-weight: 500; }
  .ct.sel::after { content: ''; position: absolute; left: 50%; bottom: -6px; margin-left: -5px; border: 5px solid transparent; border-bottom: 0; border-top-color: var(--c); }

  /* check detail */
  .split { display: grid; grid-template-columns: minmax(300px, 380px) 1fr; gap: 24px; align-items: start; }
  .detail { display: flex; flex-direction: column; gap: 12px; }
  .dh { display: flex; align-items: center; gap: 12px; }
  .dh h3 { margin: 0; font-size: 18px; line-height: 28px; font-weight: 600; color: #fff; }
  .sb { display: inline-flex; align-items: baseline; padding: 6px 10px; border-radius: 8px; border: 1px solid; font-size: 13px; font-weight: 700; line-height: 20px; flex: none; }
  .sb small { font-size: 10px; font-weight: 500; opacity: .6; }
  .rangebar { display: flex; align-items: center; gap: 12px; }
  .rangebar .track { flex: 1; }
  .track { height: 8px; border-radius: 9999px; background: rgba(255,255,255,.04); overflow: hidden; }
  .track i { display: block; height: 100%; border-radius: 9999px; }
  .vp { display: inline-block; font-size: 10px; font-weight: 600; padding: 4px 10px; border-radius: 9999px; border: 1px solid; white-space: nowrap; }
  .vrow { display: flex; align-items: center; gap: 10px; font-size: 13px; color: #C7CACA; }
  .names { display: flex; flex-wrap: wrap; gap: 6px 12px; color: rgba(199,202,202,.5); font-size: 12px; }
  .findbox { background: rgba(255,138,61,.08); border: 1px solid rgba(255,138,61,.15); border-radius: 12px; padding: 16px; }
  .findbox .t { display: flex; align-items: center; gap: 8px; color: rgba(255,138,61,.8); font-size: 12px; font-weight: 600; }
  .findbox .muted { margin: 6px 0 12px; color: rgba(199,202,202,.5); }
  .obtn { all: unset; cursor: pointer; display: inline-flex; align-items: center; gap: 6px; height: 30px; padding: 0 10px; border-radius: 8px; font-size: 12px; font-weight: 500;
    color: #FF8A3D; background: rgba(255,138,61,.1); border: 1px solid rgba(255,138,61,.4); }
  .obtn:hover { background: rgba(255,138,61,.18); }

  /* opening hand / land drops */
  .hist { display: grid; grid-template-columns: repeat(8, 1fr); gap: 4px; align-items: end; height: 110px; margin-top: 12px; }
  .hist div { display: flex; flex-direction: column; justify-content: flex-end; align-items: center; height: 100%; font-size: 10px; color: rgba(199,202,202,.4); cursor: pointer; }
  .hist span.b { width: 100%; background: rgba(255,255,255,.08); border-radius: 3px 3px 0 0; min-height: 2px; margin-top: 4px; }
  .hist div.in span.b { background: #2f8a5b; }
  .hist div.in { color: #4fc98a; }
  .axis { display: grid; grid-template-columns: repeat(8, 1fr); gap: 4px; text-align: center; font-size: 11px; color: rgba(199,202,202,.4); margin-top: 6px; }
  .slider { position: relative; height: 24px; margin: 6px 8px 8px; }
  .slider .rail { position: absolute; left: 0; right: 0; top: 11px; height: 2px; background: rgba(255,255,255,.08); }
  .slider .fill { position: absolute; top: 10px; height: 4px; background: #C8A06A; border-radius: 2px; }
  .slider .tick { position: absolute; top: 9px; width: 6px; height: 6px; margin-left: -3px; border-radius: 9999px; background: rgba(255,255,255,.15); cursor: pointer; }
  .slider .h { position: absolute; top: 3px; width: 18px; height: 18px; margin-left: -9px; border-radius: 9999px; background: #C8A06A; border: 2px solid #131314; box-shadow: 0 0 0 1px #C8A06A; }
  .stat { font-size: 13px; color: #C7CACA; margin-top: 6px; }
  .stat b { color: #fff; }
  .sep { border-top: 1px solid rgba(255,255,255,.06); margin: 12px 0; }
  .seg { display: inline-flex; border: 1px solid rgba(255,255,255,.1); border-radius: 8px; overflow: hidden; }
  .seg button { all: unset; cursor: pointer; padding: 6px 16px; font-size: 13px; color: #C7CACA; border-left: 1px solid rgba(255,255,255,.1); }
  .seg button:first-child { border-left: 0; }
  .seg button[aria-pressed=true] { background: #C8A06A; color: #131314; font-weight: 600; }
  .drow { display: grid; grid-template-columns: 44px 1fr 44px; gap: 10px; align-items: center; margin: 6px 0; font-size: 11px; }
  .drow .r { text-align: right; font-weight: 600; font-variant-numeric: tabular-nums; }
  .drow .track { height: 10px; background: rgba(255,255,255,.06); }
  .stepper { display: inline-flex; align-items: center; gap: 18px; margin-top: 8px; font-weight: 700; font-size: 18px; color: #fff; }
  .stepper button { all: unset; cursor: pointer; width: 32px; height: 32px; display: grid; place-items: center; background: rgba(255,255,255,.06); border-radius: 8px; color: #C7CACA; font-size: 14px; }
  .rowbar { display: grid; grid-template-columns: 130px 1fr 44px; gap: 12px; align-items: center; margin: 7px 0; font-size: 12px; }
  .rowbar .r { text-align: right; font-variant-numeric: tabular-nums; }

  /* power tab */
  .pw { display: grid; grid-template-columns: minmax(0,1fr) minmax(0,1fr); gap: 24px; align-items: start; }
  .pcol { display: flex; flex-direction: column; gap: 16px; min-width: 0; }
  .lead { font-size: 14px; line-height: 23px; color: #E8E8E8; margin-bottom: 8px; }
  .conf { display: inline-flex; align-items: center; gap: 6px; font-size: 11px; font-weight: 700; letter-spacing: .025em; text-transform: uppercase;
    padding: 4px 10px; border-radius: 9999px; border: 1px solid; }
  .conf.okp { background: rgba(127,176,105,.133); border-color: rgba(127,176,105,.24); color: #7FB069; }
  .conf.warnp { background: rgba(255,138,61,.12); border-color: rgba(255,138,61,.24); color: #FF8A3D; }
  .built { padding: 0; }
  .built summary { display: flex; align-items: center; gap: 8px; padding: 12px 16px; cursor: pointer; list-style: none; font-size: 14px; font-weight: 600; }
  .built summary::-webkit-details-marker { display: none; }
  .built summary .chev { margin-left: auto; transition: transform .15s; color: rgba(199,202,202,.5); }
  .built[open] summary .chev { transform: rotate(180deg); }
  .built .in { padding: 0 16px 14px; }
  .spec { display: block; }
  .pm { padding: 12px 0; display: flex; flex-direction: column; gap: 8px; }
  .pm + .pm { border-top: 1px solid rgba(255,255,255,.06); }
  .pm .track { flex: none; }
  .pmh { display: flex; justify-content: space-between; align-items: center; }
  .pmh b { font-size: 14px; font-weight: 700; color: #E8E8E8; }
  .pms { font-size: 13px; font-weight: 700; }
  .pscale { display: flex; justify-content: space-between; gap: 8px; font-size: 11px; color: rgba(199,202,202,.4); }
  .pscale .now { color: rgba(199,202,202,.7); font-weight: 600; }
  .pfoot { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 4px 12px; font-size: 12px; color: rgba(199,202,202,.4); }
  .plinks { display: flex; gap: 12px; margin-left: auto; font-weight: 600; }
  .plinks a { cursor: pointer; text-decoration: none; }
  .plinks .see { color: #57AAED; }
  .plinks .find { color: #FF8A3D; }
  .improve { background: linear-gradient(135deg, rgb(22,32,47), rgb(20,19,23)); border: 1px solid rgba(87,170,237,.25); border-radius: 16px; padding: 16px; }
  .improve .t { display: flex; align-items: center; gap: 8px; font-size: 16px; font-weight: 700; color: #E8E8E8; margin-bottom: 12px; }
  .tipl { display: flex; gap: 12px; align-items: center; margin: 10px 0; font-size: 13px; color: #E8E8E8; }
  .gain { flex: none; font-size: 11px; font-weight: 700; padding: 2px 8px; border-radius: 9999px; background: rgba(127,176,105,.2); color: #9FCF89; }
  .improve .note { color: rgba(199,202,202,.6); margin-top: 12px; }

  /* overall: themes */
  .theme { all: unset; cursor: pointer; display: flex; align-items: center; gap: 10px; width: 100%; box-sizing: border-box; padding: 7px 10px; border-radius: 8px; }
  .theme:hover, .theme.open { background: rgba(255,255,255,.03); }
  .theme .star { width: 14px; text-align: center; color: rgba(199,202,202,.4); font-size: 13px; }
  .theme .star.on { color: #FF8A3D; }
  .theme .tn { font-size: 14px; color: #C7CACA; }
  .theme .tn.on { color: #fff; font-weight: 600; }
  .theme .sp { flex: 1; }
  .theme .edh { font-size: 9px; font-weight: 600; letter-spacing: .04em; color: rgba(87,170,237,.8); border: 1px solid rgba(87,170,237,.3); border-radius: 4px; padding: 1px 5px; }
  .theme .mm { font-size: 10px; font-weight: 500; padding: 2px 8px; border-radius: 9999px; border: 1px solid rgba(255,255,255,.1); color: rgba(199,202,202,.5); }
  .theme .mm.major { color: #FF8A3D; border-color: rgba(255,138,61,.35); background: rgba(255,138,61,.1); }
  .theme .tp { width: 42px; text-align: right; font-size: 12px; color: rgba(199,202,202,.6); }
  .theme .tc { width: 64px; text-align: right; font-size: 12px; color: rgba(199,202,202,.4); }
  .fch { font-size: 12px; font-weight: 600; color: rgba(199,202,202,.6); margin-bottom: 8px; }
  .fc { display: grid; grid-template-columns: 110px 1fr 32px; gap: 10px; align-items: center; margin: 5px 0; font-size: 12px; }
  .fc .fl { text-align: right; color: rgba(199,202,202,.7); }
  .fc .r { text-align: right; color: #C7CACA; font-weight: 600; }

  /* mana check visuals */
  .stats { display: grid; gap: 8px; }
  .st { background: rgba(255,255,255,.03); border: 1px solid rgba(255,255,255,.06); border-radius: 12px; padding: 12px; text-align: center; }
  .st .sl { font-size: 12px; color: rgba(199,202,202,.6); }
  .st .sv { font-size: 15px; font-weight: 700; color: #fff; margin-top: 2px; display: flex; justify-content: center; align-items: center; gap: 4px; }
  .strip { position: relative; height: 40px; width: 200px; margin: 6px auto 0; }
  .strip .rail { position: absolute; left: 0; right: 0; top: 10px; height: 8px; border-radius: 9999px; background: rgba(255,255,255,.05); }
  .strip .ok { position: absolute; top: 10px; height: 8px; border-radius: 9999px; background: rgba(45,181,112,.45); }
  .strip .mk { position: absolute; top: 2px; width: 4px; height: 24px; margin-left: -2px; border-radius: 2px; }
  .strip .ml { position: absolute; top: 28px; transform: translateX(-50%); font-size: 11px; font-weight: 700; white-space: nowrap; }
  .strip .ml.dim { color: rgba(199,202,202,.45); font-weight: 500; }
  .tipline { display: flex; align-items: center; gap: 6px; font-size: 12px; color: #FF8A3D; border-top: 1px solid rgba(255,255,255,.06); padding-top: 10px; }
  .pip { display: inline-grid; place-items: center; width: 20px; height: 20px; border-radius: 9999px; color: #131314; font-size: 10px; font-weight: 800; flex: none; }
  .cbal { display: flex; flex-direction: column; gap: 10px; }
  .cb { display: flex; align-items: center; gap: 12px; }
  .cbr { flex: 1; display: flex; flex-direction: column; gap: 4px; }
  .cbl { display: grid; grid-template-columns: 60px 1fr 40px; gap: 10px; align-items: center; font-size: 11px; color: rgba(199,202,202,.6); }
  .cbl .r { text-align: right; }
  .cgauge { display: flex; flex-direction: column; align-items: center; }
  .cgauge .cn { font-size: 11px; color: rgba(199,202,202,.6); text-decoration: underline; text-decoration-color: rgba(199,202,202,.25); margin-bottom: 2px; }
  .cgauge .cv { margin-top: -26px; font-size: 16px; font-weight: 700; }
  .infob { display: flex; gap: 10px; font-size: 12px; color: rgba(199,202,202,.7); line-height: 1.6; }
  .infob svg { flex: none; margin-top: 3px; }
  .kinds { display: flex; flex-direction: column; }
  .eff { border-left: 2px solid rgba(255,255,255,.08); padding-left: 12px; }
  .effr { display: flex; justify-content: space-between; font-size: 12px; color: rgba(199,202,202,.55); margin: 3px 0; }
  .effr small { color: rgba(199,202,202,.35); }
  .stack { display: flex; height: 12px; width: 200px; margin: 4px auto; border-radius: 9999px; overflow: hidden; }
  .stack i { display: block; height: 100%; }
  .ringrow { display: flex; align-items: center; gap: 16px; }
  .ring { position: relative; width: 50px; height: 50px; flex: none; }
  .ring span { position: absolute; inset: 0; display: grid; place-items: center; font-size: 11px; font-weight: 700; color: #fff; }
  .nodes { display: flex; align-items: center; justify-content: center; gap: 6px; margin: 4px 0; }
  .nd { display: grid; place-items: center; min-width: 26px; height: 26px; padding: 0 4px; border-radius: 9999px; border: 2px solid rgba(45,181,112,.6); color: #fff; font-size: 12px; font-weight: 700; }
  .nd.sm { border-radius: 6px; min-width: 24px; height: 20px; font-size: 10px; border-width: 1px; color: #4fc98a; background: rgba(45,181,112,.12); }
  .nd.big { min-width: 40px; height: 40px; font-size: 14px; background: rgba(45,181,112,.12); }
  .nodes .dash { width: 28px; border-top: 2px dashed rgba(45,181,112,.35); }

  /* power: build-up, DNA, quality cards */
  .stackbar { display: flex; height: 10px; border-radius: 9999px; overflow: hidden; background: rgba(255,255,255,.05); margin: 4px 0 12px; }
  .stackbar i { display: block; height: 100%; }
  .legend { display: grid; grid-template-columns: 1fr 1fr; gap: 6px 24px; font-size: 12px; }
  .legend div { display: flex; align-items: center; gap: 8px; }
  .legend .sq { width: 9px; height: 9px; border-radius: 2px; }
  .legend .ll { flex: 1; color: rgba(199,202,202,.7); }
  .legend b { color: #E8E8E8; font-weight: 700; }
  .bonus { display: flex; gap: 16px; align-items: baseline; border-top: 1px solid rgba(255,255,255,.06); margin-top: 12px; padding-top: 10px; font-size: 12px; color: rgba(199,202,202,.6); }
  .bonus b { color: #7FB069; }
  .helix { display: block; margin-top: 4px; }
  .sh .sp { flex: 1; }
  .ib { all: unset; cursor: pointer; width: 15px; height: 15px; border-radius: 9999px; background: rgba(87,170,237,.85); color: #131314; font: 700 10px/15px serif; text-align: center; font-style: italic; }
  .ib.on { background: #57AAED; box-shadow: 0 0 0 3px rgba(87,170,237,.25); }
  .infot { background: rgba(87,170,237,.06); border: 1px solid rgba(87,170,237,.25); border-radius: 10px; padding: 10px 12px; font-size: 12px; line-height: 1.6; color: #E8E8E8; margin: 0 0 10px; }
  .qbox { display: flex; flex-direction: column; gap: 10px; }
  .qbox:has(.ib.on) { border-color: rgba(87,170,237,.2); }
  .qh { display: flex; align-items: center; gap: 12px; }
  .qh b { font-size: 15px; color: #fff; font-weight: 700; }
  .qh .sp { flex: 1; }
  .qd { font-size: 12px; line-height: 1.6; color: rgba(199,202,202,.7); }
  .gbs { display: flex; flex-wrap: wrap; gap: 8px; }
  .gb { all: unset; cursor: pointer; font-size: 12px; font-weight: 600; color: #E8E8E8; padding: 6px 12px; border-radius: 9999px; background: rgba(255,255,255,.06); border: 1px solid rgba(255,255,255,.08); }
  .gb:hover, .gb.on { background: rgba(255,255,255,.1); }
  .lnk { cursor: pointer; color: #57AAED; text-decoration: underline; font-weight: 600; }

  .stt { display: flex; gap: 10px; font-size: 13px; padding: 4px 0; color: #E8E8E8; }
  .stt > span:first-child { width: 12px; font-weight: 700; }
  /* manabase packages */
  .mbban { display: flex; align-items: center; gap: 14px; padding: 12px 16px; border-radius: 12px; border: 1px solid rgba(87,170,237,.2); background: linear-gradient(135deg, rgba(87,170,237,.08), rgba(255,255,255,.02)); }
  .mbban b { color: #fff; font-size: 14px; }
  .mbi { width: 36px; height: 36px; border-radius: 10px; display: grid; place-items: center; background: rgba(87,170,237,.12); }
  .bbtn { all: unset; cursor: pointer; font-size: 13px; font-weight: 600; color: #fff; background: #3b82d6; padding: 8px 16px; border-radius: 10px; white-space: nowrap; }
  .bbtn:hover { background: #4a90e2; }
  .mbov { position: absolute; inset: 0; background: rgba(0,0,0,.55); display: grid; place-items: center; padding: 24px; z-index: 5; }
  .mbwin { width: min(1000px, 100%); max-height: calc(100vh - 48px); display: flex; flex-direction: column; background: #131314; border: 1px solid rgba(255,255,255,.08); border-radius: 16px; box-shadow: 0 24px 80px rgba(0,0,0,.6); overflow: hidden; }
  .mbh { display: flex; align-items: flex-start; gap: 12px; padding: 18px 20px 14px; border-bottom: 1px solid rgba(255,255,255,.06); }
  .mbh h2 { margin: 0 0 4px; font-size: 17px; color: #fff; }
  .pips { display: inline-flex; gap: 3px; vertical-align: middle; }
  .pips .pip { width: 15px; height: 15px; font-size: 8px; }
  .mbbody { overflow: auto; display: flex; flex-direction: column; gap: 14px; padding: 16px 20px; }
  .mbbody > * { flex: none; }
  .mbbud { display: flex; flex-direction: column; gap: 10px; padding-bottom: 14px; border-bottom: 1px solid rgba(255,255,255,.06); }
  .mbbl { display: flex; justify-content: space-between; align-items: center; }
  .mbbl b { color: #fff; font-size: 14px; }
  .mbrange { -webkit-appearance: none; appearance: none; width: 100%; height: 6px; border-radius: 9999px; background: linear-gradient(90deg, #4a7fd4 var(--p), rgba(255,255,255,.08) var(--p)); outline: none; margin: 4px 0; }
  .mbrange::-webkit-slider-thumb { -webkit-appearance: none; width: 16px; height: 16px; border-radius: 50%; background: #5B8DEF; border: 2px solid #fff; cursor: pointer; }
  .mbrange::-moz-range-thumb { width: 14px; height: 14px; border-radius: 50%; background: #5B8DEF; border: 2px solid #fff; cursor: pointer; }
  .mbtiers { display: grid; grid-template-columns: repeat(5, 1fr); gap: 4px; }
  .mbtiers button { all: unset; cursor: pointer; text-align: center; font-size: 12px; color: rgba(199,202,202,.55); padding: 4px; border-radius: 6px; }
  .mbtiers button.on { color: #8CB4F5; background: rgba(91,141,239,.15); font-weight: 600; }
  .mbck { display: flex; align-items: center; gap: 8px; font-size: 13px; color: #C7CACA; cursor: pointer; }
  .mbck input { accent-color: #5B8DEF; }
  .mbstats { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; }
  .mbstats .st { text-align: left; padding: 10px 14px; }
  .mbstats .sl { font-size: 10px; letter-spacing: .04em; }
  .mbstats .big { font-size: 22px; font-weight: 700; color: #fff; margin-top: 2px; }
  .mbstats small { font-size: 12px; font-weight: 600; color: rgba(199,202,202,.5); }
  .mbmain { display: grid; grid-template-columns: 1fr 320px; gap: 16px; min-height: 0; }
  .mbgrid { display: grid; grid-template-columns: repeat(auto-fill, minmax(118px, 1fr)); gap: 10px; max-height: 420px; overflow: auto; padding-right: 4px; align-content: start; grid-auto-rows: max-content; }
  .lt { position: relative; border-radius: 7px; overflow: hidden; background: rgba(255,255,255,.04); min-height: 60px; }
  .lt img { width: 100%; height: auto; aspect-ratio: 146 / 204; display: block; }
  .ltn { padding: 8px; font-size: 11px; color: #C7CACA; }
  .lt .lp { position: absolute; left: 4px; top: 30%; font-size: 10px; font-weight: 700; color: #fff; background: #d9772f; padding: 1px 5px; border-radius: 5px; }
  .lt .lc { position: absolute; right: 4px; top: 30%; font-size: 9px; font-weight: 700; letter-spacing: .03em; color: #fff; background: rgba(0,0,0,.75); padding: 2px 5px; border-radius: 4px; }
  .lt .lq { position: absolute; right: 4px; bottom: 6px; font-size: 11px; font-weight: 700; color: #fff; background: rgba(0,0,0,.8); padding: 1px 6px; border-radius: 6px; }
  .mbside { border-left: 1px solid rgba(255,255,255,.06); padding-left: 16px; display: flex; flex-direction: column; min-height: 0; }
  .mbsh { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 10px; }
  .mbsh b { color: #fff; font-size: 14px; }
  .exp { display: flex; gap: 6px; }
  .exp button { all: unset; cursor: pointer; display: inline-flex; align-items: center; gap: 5px; font-size: 12px; font-weight: 600; color: #E8E8E8; padding: 5px 10px; border-radius: 8px; border: 1px solid rgba(255,255,255,.12); }
  .exp button:hover { background: rgba(255,255,255,.06); }
  .seg3 { display: grid; grid-template-columns: repeat(3, 1fr); background: rgba(255,255,255,.04); border-radius: 10px; padding: 3px; }
  .seg3 button { all: unset; cursor: pointer; text-align: center; font-size: 12px; color: rgba(199,202,202,.6); padding: 6px; border-radius: 8px; }
  .seg3 button.on { background: rgba(255,255,255,.08); color: #fff; font-weight: 600; }
  .chgs { overflow: auto; max-height: 300px; }
  .chg { display: grid; grid-template-columns: 28px 32px 1fr auto auto; gap: 10px; align-items: center; padding: 6px 0; border-bottom: 1px solid rgba(255,255,255,.05); font-size: 13px; }
  .chg img, .chg .noimg { width: 32px; height: 44px; object-fit: cover; border-radius: 3px; background: rgba(255,255,255,.05); }
  .chg .cq { font-weight: 700; font-size: 12px; }
  .chg .cn { color: #E8E8E8; }
  .chg .cpr { color: rgba(199,202,202,.6); font-size: 12px; }
  .chg .inpk { font-size: 11px; color: rgba(199,202,202,.4); }
  .lock { all: unset; cursor: pointer; color: rgba(199,202,202,.45); padding: 4px; border-radius: 6px; display: grid; }
  .lock:hover { color: #fff; background: rgba(255,255,255,.06); }
  .lock.on { color: #FF8A3D; }
  .mbfoot { display: flex; align-items: center; gap: 16px; justify-content: space-between; border-top: 1px solid rgba(255,255,255,.06); padding-top: 12px; }
  @media (max-width: 860px) { .mbmain { grid-template-columns: 1fr; } .mbside { border: 0; padding: 0; } }

  @media (max-width: 1100px) { .ov { padding: 16px; } }
  @media (max-width: 900px) { .split, .grid2, .pw { grid-template-columns: 1fr; } .cards { grid-template-columns: repeat(2, 1fr); } }
  `;

  // Radar chart over checks; clicking a point or label selects that check.
  function radar(items, selected, onSelect, color, center) {
    const n = items.length, cx = 170, cy = 160, R = 100;
    const pt = (i, v) => {
      const a = -Math.PI / 2 + (2 * Math.PI * i) / n;
      return [cx + Math.cos(a) * R * v, cy + Math.sin(a) * R * v];
    };
    const svg = svgEl('svg', { viewBox: '-25 0 390 330', width: '100%' });
    const gid = 'rg' + Math.random().toString(36).slice(2, 7);
    svg.append(svgEl('defs', {}, svgEl('radialGradient', { id: gid },
      svgEl('stop', { offset: '0%', 'stop-color': color, 'stop-opacity': 0.35 }), svgEl('stop', { offset: '100%', 'stop-color': color, 'stop-opacity': 0.08 }))));
    for (const ring of [0.2, 0.4, 0.6, 0.8, 1]) {
      svg.append(svgEl('polygon', { points: items.map((_, i) => pt(i, ring).join(',')).join(' '), fill: 'none', stroke: 'rgba(255,255,255,0.07)' }));
    }
    items.forEach((_, i) => { const [x, y] = pt(i, 1); svg.append(svgEl('line', { x1: cx, y1: cy, x2: x, y2: y, stroke: 'rgba(255,255,255,0.05)' })); });
    svg.append(svgEl('polygon', { points: items.map((it, i) => pt(i, Math.max(0.04, (it.score ?? 0) / 100)).join(',')).join(' '),
      fill: `url(#${gid})`, stroke: color, 'stroke-width': 1.5, 'stroke-linejoin': 'round' }));
    if (center) {
      const t1 = svgEl('text', { x: cx, y: cy + 6, 'text-anchor': 'middle', fill: color, 'font-size': 22, 'font-weight': 700 }); t1.textContent = center[0];
      const t2 = svgEl('text', { x: cx, y: cy + 20, 'text-anchor': 'middle', fill: 'rgba(199,202,202,0.4)', 'font-size': 7 }); t2.textContent = center[1];
      svg.append(t1, t2);
    }
    items.forEach((it, i) => {
      const [x, y] = pt(i, Math.max(0.04, (it.score ?? 0) / 100));
      const sel = i === selected;
      const dot = svgEl('circle', { cx: x, cy: y, r: sel ? 5 : 3.5, fill: toneColor(it.score), stroke: sel ? '#fff' : 'none', 'stroke-width': 1.5, style: 'cursor:pointer' });
      dot.addEventListener('click', () => onSelect(i));
      svg.append(dot);
      const [lx, ly] = pt(i, 1.2);
      const anchor = Math.abs(lx - cx) < 12 ? 'middle' : lx > cx ? 'start' : 'end';
      const words = it.label.split(' ');
      const lines = words.length > 1 && it.label.length > 9 ? [words.slice(0, Math.ceil(words.length / 2)).join(' '), words.slice(Math.ceil(words.length / 2)).join(' ')] : [it.label];
      const t = svgEl('text', { x: lx, y: ly - (lines.length - 1) * 6, 'text-anchor': anchor, 'font-size': 9.5, 'font-weight': 500,
        fill: sel ? toneColor(it.score) : 'rgba(199,202,202,0.75)', style: 'cursor:pointer' });
      lines.forEach((ln, k) => { const sp = svgEl('tspan', { x: lx, dy: k ? 11 : 0 }); sp.textContent = ln; t.append(sp); });
      const sc = svgEl('tspan', { x: lx, dy: 11, 'font-size': 8, fill: sel ? toneColor(it.score) : 'rgba(199,202,202,0.45)' });
      sc.textContent = `${it.score ?? '–'}/100`;
      t.append(sc);
      t.addEventListener('click', () => onSelect(i));
      svg.append(t);
    });
    return svg;
  }

  // ---- tabs

  const verdictClass = (c) => (c.level === 'low' ? 'bad' : c.level === 'high' ? 'good' : 'ok');
  function healthChips(state, r) {
    return el('div', { class: 'chips' }, r.healthChecks.map((c, i) =>
      el('button', { class: `chip ${verdictClass(c)}`, onclick: () => state.go('health', i) }, c.verdict)));
  }

  // Check tabs above the radar, like Mythic's: dot, label, score/100, arrow under the selected one.
  function checkTabs(items, sel, pick) {
    return el('div', { class: 'tabs' }, items.map((h, j) => {
      const on = j === sel;
      return el('button', {
        class: 'ct' + (on ? ' sel' : ''), onclick: () => pick(j),
        style: on ? `--c:${toneColor(h.score, 0.6)};background:${toneColor(h.score, 0.12)};border-color:${toneColor(h.score, 0.35)}` : '',
      },
      el('span', { class: 'dot', style: `background:${toneColor(h.score)}` }),
      el('span', { class: 'l', style: on ? `color:${toneColor(h.score)}` : '' }, h.label),
      el('span', { class: 'n' }, el('b', { style: on ? `color:${toneColor(h.score)}` : '' }, h.score ?? '–'), '/100'));
    }));
  }

  function openingHand(state, r) {
    const { hand, recommendedRange } = r.odds;
    let [lo, hi] = state.handRange || recommendedRange;
    const box = el('div', { class: 'box pad' });
    const set = (k) => { if (k < lo || (k - lo <= hi - k && k !== hi)) lo = k; else hi = k; if (lo > hi) [lo, hi] = [hi, lo]; state.handRange = [lo, hi]; draw(); };
    const draw = () => {
      const p = hand.slice(lo, hi + 1).reduce((a, b) => a + b, 0);
      const max = Math.max(...hand);
      const x = (k) => `${(k / 7) * 100}%`;
      box.replaceChildren(
        el('div', { class: 'cap' }, 'Opening hand'),
        el('div', { class: 'muted center', style: 'font-size:13px' }, `Recommended for your curve: ${recommendedRange.join('–')} lands`),
        el('div', { class: 'hist' }, hand.map((v, k) => el('div', { class: k >= lo && k <= hi ? 'in' : '', onclick: () => set(k) },
          v >= 0.005 ? pct(v) : '', el('span', { class: 'b', style: `height:${(v / max) * 75}%` })))),
        el('div', { class: 'axis' }, hand.map((_, k) => el('div', {}, k))),
        el('div', { class: 'muted center', style: 'font-size:13px;margin-top:14px' }, `Ideal range: ${lo}–${hi} lands`),
        el('div', { class: 'slider' },
          el('div', { class: 'rail' }),
          el('div', { class: 'fill', style: `left:${x(lo)};width:${((hi - lo) / 7) * 100}%` }),
          hand.map((_, k) => el('span', { class: 'tick', style: `left:${x(k)}`, onclick: () => set(k) })),
          el('span', { class: 'h', style: `left:${x(lo)}` }), el('span', { class: 'h', style: `left:${x(hi)}` })),
        el('div', { class: 'sep' }),
        el('div', { class: 'stat' }, 'Chance of drawing this many lands: ', el('b', {}, pct(p))),
        el('div', { class: 'stat' }, 'After free mulligan: ', el('b', { style: 'color:#FF8A3D' }, pct(1 - (1 - p) ** 2))));
    };
    draw();
    return box;
  }

  function landDrops(state, r) {
    let start = state.startLands || 3;
    let lands = state.landsOverride ?? r.landCount;
    const box = el('div', { class: 'box pad' });
    const draw = () => {
      const drops = MSD.math.landDrops(r.N, lands, start, 7).slice(0, 6);
      const c = (p) => (p >= 0.8 ? ['#2f8a5b', '#3fbf7f'] : ['#9b4646', '#e05a5a']); // Mythic: green or red
      box.replaceChildren(
        el('div', { class: 'cap' }, 'Land drops'),
        el('div', { class: 'center muted', style: 'font-size:13px' }, 'Starting lands in hand'),
        el('div', { class: 'center', style: 'margin:10px 0 14px' }, el('span', { class: 'seg' }, [2, 3, 4, 5].map((n) =>
          el('button', { 'aria-pressed': String(n === start), onclick: () => { start = state.startLands = n; draw(); } }, n)))),
        ...drops.map((p, i) => el('div', { class: 'drow' },
          el('span', { style: 'color:rgba(199,202,202,.7)' }, `Turn ${i + 1}`),
          el('div', { class: 'track' }, el('i', { style: `width:${p * 100}%;background:${c(p)[0]}` })),
          el('span', { class: 'r', style: `color:${c(p)[1]}` }, pct(p)))),
        el('div', { class: 'sep' }),
        el('div', { class: 'center muted', style: 'font-size:13px' }, 'Lands in deck'),
        el('div', { class: 'center' }, el('span', { class: 'stepper' },
          el('button', { onclick: () => { lands = state.landsOverride = Math.max(0, lands - 1); draw(); } }, '−'),
          lands,
          el('button', { onclick: () => { lands = state.landsOverride = Math.min(r.N, lands + 1); draw(); } }, '+'))),
        el('div', { class: 'note center', style: 'margin-top:8px' }, 'On the play, no mulligan'));
    };
    draw();
    return box;
  }

  function overallTab(state, r) {
    const cats = r.categories;
    const maxCount = Math.max(1, ...cats.map((c) => c.count));
    const open = state.themeOpen;
    return [
      el('div', { class: 'box pad' }, el('div', { class: 'cap' }, 'Deck health'), healthChips(state, r)),
      el('div', { class: 'grid2' }, openingHand(state, r), landDrops(state, r)),
      el('div', { class: 'box pad' },
        el('div', { class: 'cap' }, 'Themes'),
        r.themes.length ? r.themes.map((t, i) => [
          el('button', { class: 'theme' + (open === i ? ' open' : ''), onclick: () => { state.themeOpen = open === i ? null : i; state.render(); },
            title: t.edhrecRank != null ? `#${t.edhrecRank + 1} theme for ${r.commanderInfo?.name?.split(' // ')[0] || 'this commander'} on EDHREC` : '' },
            el('span', { class: 'star' + (t.major ? ' on' : '') }, t.major ? '★' : '·'),
            el('span', { class: 'tn' + (t.major ? ' on' : '') }, t.name),
            t.edhrecRank != null && t.edhrecRank < 10 ? el('span', { class: 'edh' }, 'EDHREC') : null,
            el('span', { class: 'sp' }),
            el('span', { class: 'mm' + (t.major ? ' major' : '') }, t.major ? 'Major' : 'Minor'),
            el('span', { class: 'tp' }, `${Math.round(t.share * 100)}%`),
            el('span', { class: 'tc' }, `${t.count} cards`)),
          open === i ? el('div', { class: 'names', style: 'padding:4px 10px 10px 34px' }, t.cards.map((n) => el('span', {}, n))) : null,
        ]) : el('div', { class: 'muted' }, 'No clear theme found.'),
        el('div', { class: 'note', style: 'margin-top:6px' }, '% = share of your nonland cards. Themes marked EDHREC are among the most built for your commander there.'),
        el('div', { class: 'sep' }),
        el('div', { class: 'fch' }, 'Functional Categories'),
        cats.map((c) => el('div', { class: 'fc' }, el('span', { class: 'fl' }, c.label),
          el('div', { class: 'track' }, el('i', { style: `width:${(c.count / maxCount) * 100}%;background:#7b4a33` })),
          el('span', { class: 'r' }, c.count)))),
      el('div', { class: 'note' }, r.powerLevel != null ? 'Overall = Power × 0.5 + Mana Health × 0.25 + Deck Health × 0.25.' : 'Overall = average of Mana Health and Deck Health (power data unavailable).'),
    ];
  }

  function checkDetail(c, extra) {
    const col = toneColor(c.score);
    return el('div', { class: 'detail' },
      el('div', { class: 'dh' }, scoreBadge(c.score),
        el('div', {}, el('h3', {}, c.label),
          c.range ? el('div', { class: 'muted' }, el('span', { style: `color:${col}` }, `${c.count} cards`), ` / ${c.range.join('–')} recommended`)
            : c.question ? el('div', { class: 'muted' }, c.question) : null)),
      c.range ? el('div', { class: 'box rangebar' },
        el('div', { class: 'track' }, el('i', { style: `width:${Math.min(100, (c.count / c.range[1]) * 100)}%;background:${toneColor(c.score, 0.6)}` })),
        el('span', { style: `color:${col};font-size:12px;font-weight:500` }, `${c.count}/${c.range[1]}`)) : null,
      el('div', { class: 'box vrow' },
        c.verdict ? el('span', { class: 'vp', style: `color:${col};background:${toneColor(c.score, 0.15)};border-color:${toneColor(c.score, 0.3)}` }, c.verdict) : null,
        el('span', {}, c.detail)),
      c.cards?.length ? el('div', { class: 'box' }, el('div', { class: 'cap', style: 'margin-bottom:8px' }, c.tests ? 'Cards behind it' : `${c.label} cards in your deck`),
        el('div', { class: 'names' }, c.cards.map((n) => el('span', {}, n)))) : null,
      extra || null);
  }

  function healthTab(state, r) {
    const sel = state.healthSel ?? r.healthChecks.findIndex((c) => c.level === 'low');
    const i = sel < 0 ? 0 : sel;
    const c = r.healthChecks[i];
    const pick = (j) => { state.healthSel = j; state.render(); };
    const find = c.tests ? el('div', { class: 'box' }, el('div', { class: 'cap', style: 'margin-bottom:8px' }, 'What we check'),
      c.tests.map((t) => el('div', { class: 'stt' }, el('span', { style: `color:${t.ok ? GREEN : ORANGE}` }, t.ok ? '✓' : '!'),
        el('span', {}, el('b', {}, t.label), el('span', { class: 'muted' }, ` — ${t.text}`)))))
      : el('div', { class: 'findbox' },
        el('div', { class: 't' }, icon('bulb', '#FF8A3D', 13), `Looking for ${c.label.toLowerCase()} cards?`),
        el('div', { class: 'muted' }, `Search for ${c.label.toLowerCase()} cards that fit your deck`),
        el('a', { class: 'obtn', href: c.search, target: '_blank', rel: 'noopener' }, icon('search', '#FF8A3D', 12), 'Find cards'));
    return [
      checkTabs(r.healthChecks, i, pick),
      el('div', { class: 'split' }, el('div', {}, radar(r.healthChecks, i, pick, COLORS.health, [r.deckHealth, 'Deck Health'])), checkDetail(c, find)),
      el('div', { class: 'note' }, 'Roles come from Scryfall tags. Recommended ranges follow common Commander deckbuilding guidance.'),
    ];
  }

  const stat = (label, value, color) => el('div', { class: 'st' }, el('div', { class: 'sl' }, label), el('div', { class: 'sv', style: color ? `color:${color}` : '' }, value));
  const stats = (...items) => el('div', { class: 'stats', style: `grid-template-columns:repeat(${items.length},1fr)` }, items);
  const MANA_COLORS = { W: '#f3ecd2', U: '#4aa3df', B: '#a69ba3', R: '#e8664f', G: '#3fa66b' };
  const pipIcon = (col) => el('span', { class: 'pip', style: `background:${MANA_COLORS[col]}` }, col);
  const GREEN = 'rgb(45,181,112)', ORANGE = '#FF8A3D', RED = 'rgb(232,88,88)';

  function manaVisual(c, r) {
    const x = c.extra || {};
    switch (c.id) {
      case 'landCount': {
        const [lo, hi] = x.recRange;
        const min = Math.min(x.landCount, lo) - 4, max = Math.max(x.landCount, hi) + 4;
        const pos = (v) => `${((v - min) / (max - min)) * 100}%`;
        const inside = x.landCount >= lo && x.landCount <= hi;
        return [
          el('div', { class: 'strip' }, el('div', { class: 'rail' }),
            el('div', { class: 'ok', style: `left:${pos(lo)};width:calc(${pos(hi)} - ${pos(lo)})` }),
            el('div', { class: 'mk', style: `left:${pos(x.landCount)};background:${inside ? GREEN : ORANGE}` }),
            el('span', { class: 'ml', style: `left:${pos(x.landCount)};color:#fff` }, x.landCount),
            el('span', { class: 'ml dim', style: `left:calc((${pos(lo)} + ${pos(hi)}) / 2)` }, `${lo}–${hi}`)),
          stats(stat('Current lands', x.landCount, inside ? GREEN : ORANGE), stat('Recommended range', `${lo}–${hi}`), stat('Avg mana value', x.avgMv.toFixed(1))),
          x.tip ? el('div', { class: 'tipline' }, icon('bulb', ORANGE, 12), x.tip) : null,
        ];
      }
      case 'colorBalance': {
        if (!x.colorRows?.length) return [];
        return [
          el('div', { class: 'cbal' }, x.colorRows.map((row) => el('div', { class: 'cb' }, pipIcon(row.color),
            el('div', { class: 'cbr' },
              el('div', { class: 'cbl' }, el('span', {}, 'Needed'), el('div', { class: 'track' }, el('i', { style: `width:${row.pipShare * 100}%;background:rgba(255,255,255,.22)` })), el('span', { class: 'r' }, `${Math.round(row.pipShare * 100)}%`)),
              el('div', { class: 'cbl' }, el('span', {}, 'Produced'), el('div', { class: 'track' }, el('i', { style: `width:${row.srcShare * 100}%;background:${row.diff >= -0.05 ? '#2f8a5b' : '#b5652f'}` })),
                el('span', { class: 'r', style: `color:${row.diff >= -0.05 ? GREEN : ORANGE}` }, `${Math.round(row.srcShare * 100)}%`)))))),
          stats(stat('Worst color', x.worst ? el('span', {}, pipIcon(x.worst.color), ` ${x.worst.diff >= 0 ? '+' : ''}${Math.round(x.worst.diff * 100)}%`) : '–', x.worst && x.worst.diff < -0.05 ? ORANGE : GREEN),
            stat('Colored pips', x.cost), stat('Colored sources', x.production)),
        ];
      }
      case 'commanderCast': {
        if (!c.extra) return [el('div', { class: 'muted' }, 'Pick a commander in the header to simulate it.')];
        const short = x.name.split(' // ')[0];
        const col = toneColor(x.onCurve * 100);
        const d = 'M 12 54 A 38 38 0 0 1 88 54', len = 38 * Math.PI;
        const g = svgEl('svg', { viewBox: '0 0 100 60', width: 110, height: 66 },
          svgEl('path', { d, fill: 'none', stroke: 'rgba(255,255,255,0.06)', 'stroke-width': 7, 'stroke-linecap': 'round' }),
          svgEl('path', { d, fill: 'none', stroke: col, 'stroke-width': 7, 'stroke-linecap': 'round', 'stroke-dasharray': `${x.onCurve * len} ${len}` }));
        return [
          el('div', { class: 'cgauge' }, el('div', { class: 'cn' }, short), g, el('div', { class: 'cv', style: `color:${col}` }, pct(x.onCurve))),
          stats(stat('On curve probability', pct(x.onCurve), col), stat('A turn ahead', pct(x.ahead)), stat('Color bottleneck', x.bottleneck || '–')),
          el('div', { class: 'box infob' }, icon('bulb', '#57AAED', 13),
            el('div', {}, `Simulation of ${x.sims.toLocaleString('en')} games from opening hands with 3+ lands (${pct(x.valid / x.sims)} of hands qualify without a mulligan), drawing on turn 1 as in three of four seats. Counts ${x.lands} lands and ${x.ramp} ramp cards; mana rocks tap the turn they come down.`,
              x.fast.length ? el('div', { style: 'margin-top:6px' }, 'Fast mana: ', x.fast.join(', ')) : null)),
        ];
      }
      case 'ramp': {
        const max = Math.max(1, ...x.kinds.map((k) => k.count));
        const KC = { rock: '#3b6fb0', dork: '#2f8a5b', land: '#9a5f3c', ritual: '#8b7cf6', treasure: '#c9a33f', other: '#6f737d' };
        return [
          el('div', { class: 'kinds' }, x.kinds.map((k) => el('div', { class: 'fc', title: k.cards.join(', ') }, el('span', { class: 'fl' }, k.label),
            el('div', { class: 'track' }, el('i', { style: `width:${(k.count / max) * 100}%;background:${KC[k.kind]}` })), el('span', { class: 'r' }, k.count)))),
          el('div', { class: 'eff' }, el('div', { class: 'cap', style: 'margin-bottom:6px' }, 'Cost efficiency breakdown'),
            x.tiers.map((t) => el('div', { class: 'effr' }, el('span', {}, t.label), el('span', {}, `${t.count} `, el('small', {}, `×${t.weight}`))))),
          stats(stat('Mana rocks', x.kinds.find((k) => k.kind === 'rock')?.count || 0), stat('Mana dorks', x.kinds.find((k) => k.kind === 'dork')?.count || 0),
            stat('Effective / recommended', `${x.effective.toFixed(1)}/10`, toneColor(c.score))),
        ];
      }
      case 'tapLands': {
        const tot = x.nTapped + x.nCond + x.nUntapped || 1;
        return [
          el('div', { class: 'stack' }, el('i', { style: `width:${(x.nUntapped / tot) * 100}%;background:#2f6b4c` }), el('i', { style: `width:${(x.nCond / tot) * 100}%;background:#b5873f` }), el('i', { style: `width:${(x.nTapped / tot) * 100}%;background:#a24b4b` })),
          x.tapped.length ? el('div', { class: 'names', style: 'color:rgba(199,202,202,.75)' }, x.tapped.map((n) => el('span', {}, n))) : null,
          x.conditional.length ? el('div', { class: 'names' }, el('span', { style: `color:${ORANGE}` }, 'Conditional:'), x.conditional.map((n) => el('span', {}, n))) : null,
          stats(stat('Always tapped', x.nTapped, RED), stat('Conditionally tapped', x.nCond, ORANGE), stat('Untapped', x.nUntapped, GREEN)),
        ];
      }
      case 'colorlessLands': {
        const share = x.total ? x.n / x.total : 0;
        const R = 20, L = 2 * Math.PI * R;
        const ring = svgEl('svg', { viewBox: '0 0 50 50', width: 50, height: 50 },
          svgEl('circle', { cx: 25, cy: 25, r: R, fill: 'none', stroke: 'rgba(45,181,112,0.25)', 'stroke-width': 5 }),
          svgEl('circle', { cx: 25, cy: 25, r: R, fill: 'none', stroke: ORANGE, 'stroke-width': 5, 'stroke-dasharray': `${share * L} ${L}`, transform: 'rotate(-90 25 25)' }));
        return [
          el('div', { class: 'ringrow' }, el('div', { class: 'ring' }, ring, el('span', {}, pct(share))), el('div', { class: 'names' }, (c.cards.length ? c.cards : ['None']).map((n) => el('span', {}, n)))),
          stats(stat('Colorless-only lands', `${x.n}/${x.total}`), stat('Share', pct(share), toneColor(c.score))),
        ];
      }
      case 'fetchTargets': {
        if (!x.fetches) return [stats(stat('Fetch lands', 0), stat('Fetchable targets', x.targets), stat('Target surplus', '–'))];
        const surplus = x.targets - x.fetches;
        return [
          el('div', { class: 'nodes' }, el('span', { class: 'nd' }, x.fetches), el('span', { class: 'dash' }), el('span', { class: 'nd sm' }, `${surplus >= 0 ? '+' : ''}${surplus}`), el('span', { class: 'dash' }), el('span', { class: 'nd big' }, x.targets)),
          c.cards?.length ? el('div', { class: 'names' }, c.cards.map((n) => el('span', {}, n))) : null,
          stats(stat('Fetch lands', x.fetches), stat('Fetchable targets', x.targets), stat('Target surplus', `${surplus >= 0 ? '+' : ''}${surplus}`, surplus >= 0 ? GREEN : ORANGE)),
        ];
      }
      default: return [];
    }
  }

  function manaDetail(c, r) {
    const ci = r.deckColors.join('') || 'C';
    const landSearch = `https://scryfall.com/search?order=edhrec&q=${encodeURIComponent(`t:land -t:basic id<=${ci} f:commander`)}`;
    return el('div', { class: 'detail' },
      el('div', { class: 'dh' }, scoreBadge(c.score), el('div', {}, el('h3', {}, c.label), el('div', { class: 'muted' }, c.question))),
      el('div', { class: 'box', style: 'font-size:14px;color:#C7CACA;padding:14px 16px' }, c.detail),
      manaVisual(c, r),
      el('div', { class: 'findbox' },
        el('div', { class: 't' }, icon('layers', ORANGE, 13), 'Browse land cycles'),
        el('div', { class: 'muted' }, 'Duals, fetches, shocks and other lands that fit your colors, most played first'),
        el('a', { class: 'obtn', href: landSearch, target: '_blank', rel: 'noopener' }, icon('search', ORANGE, 12), 'Browse land cycles')));
  }

  function manaTab(state, r) {
    const checks = r.checks;
    const i = state.manaSel ?? checks.reduce((m, c, j) => ((c.score ?? 101) < (checks[m].score ?? 101) ? j : m), 0);
    const pick = (j) => { state.manaSel = j; state.render(); };
    return [
      r.deckColors.length >= 2 ? el('div', { class: 'mbban' },
        el('div', { class: 'mbi' }, icon('layers', '#57AAED', 18)),
        el('div', { style: 'flex:1' }, el('b', {}, 'Manabase packages'),
          el('div', { class: 'muted' }, 'Build a land base for your colors at your budget and see how it changes Mana Health.')),
        el('button', { class: 'bbtn', onclick: () => { state.mb = { ...(state.mb || {}), open: true }; state.render(); } }, 'Build a manabase')) : null,
      checkTabs(checks, i, pick),
      el('div', { class: 'split' }, el('div', {}, radar(checks, i, pick, COLORS.mana, [r.manaHealth, 'Mana Health'])), manaDetail(checks[i], r)),
    ];
  }

  // Deck DNA: a double helix from casual (bottom left) to competitive (top right), with the four
  // reference deck types on it and this deck at its power level.
  function helix(r) {
    const W = 500, H = 340, A = [40, 282], B = [462, 46];
    const len = Math.hypot(B[0] - A[0], B[1] - A[1]);
    const ux = (B[0] - A[0]) / len, uy = (B[1] - A[1]) / len, nx = -uy, ny = ux;
    const amp = 26, turns = 2.6;
    const at = (t, side) => {
      const w = Math.sin(2 * Math.PI * turns * t) * amp * side;
      return [A[0] + (B[0] - A[0]) * t + nx * w, A[1] + (B[1] - A[1]) * t + ny * w];
    };
    const path = (side) => 'M' + Array.from({ length: 121 }, (_, k) => at(k / 120, side).map((v) => v.toFixed(1)).join(',')).join(' L');
    const svg = svgEl('svg', { viewBox: `0 0 ${W} ${H}`, width: '100%', class: 'helix' });
    const defs = svgEl('defs', {});
    svg.append(defs);
    const glow = (id, color) => defs.append(svgEl('radialGradient', { id }, svgEl('stop', { offset: '0%', 'stop-color': color, 'stop-opacity': 0.35 }), svgEl('stop', { offset: '100%', 'stop-color': color, 'stop-opacity': 0 })));
    for (const side of [1, -1]) {
      svg.append(svgEl('path', { d: path(side), fill: 'none', stroke: 'rgba(100,190,255,0.06)', 'stroke-width': 7 }));
      svg.append(svgEl('path', { d: path(side), fill: 'none', stroke: 'rgba(100,190,255,0.22)', 'stroke-width': 1.4 }));
    }
    for (let k = 1; k < 34; k++) {
      const t = k / 34, p1 = at(t, 1), p2 = at(t, -1);
      svg.append(svgEl('line', { x1: p1[0], y1: p1[1], x2: p2[0], y2: p2[1], stroke: 'rgba(100,190,255,0.07)', 'stroke-width': 1 }));
    }
    const text = (x, y, str, attrs = {}) => { const t = svgEl('text', { x, y, ...attrs }); t.textContent = str; return t; };
    const refs = r.dna.refs;
    refs.forEach((ref, i) => {
      const t = ref.power / 100, side = i % 2 ? -1 : 1;
      const [x, y] = at(t, side);
      const id = 'hg' + i + Math.random().toString(36).slice(2, 6);
      glow(id, ref.color);
      svg.append(svgEl('circle', { cx: x, cy: y, r: 18 + ref.similarity / 4, fill: `url(#${id})` }));
      svg.append(svgEl('circle', { cx: x, cy: y, r: 5, fill: ref.color }));
      const below = y < 70;
      const lx = x + (x > 400 ? -14 : 14);
      const anchor = x > 400 ? 'end' : 'start';
      svg.append(text(lx, y + (below ? 20 : 18), ref.name, { fill: '#C7CACA', 'font-size': 12, 'font-weight': 500, 'text-anchor': anchor }));
      svg.append(text(lx, y + (below ? 34 : 32), `${ref.similarity}%`, { fill: 'rgba(199,202,202,0.55)', 'font-size': 10.5, 'font-weight': 600, 'text-anchor': anchor }));
    });
    const lvl = r.powerLevel ?? r.structure;
    const [mx, my] = at(Math.max(0.02, Math.min(0.98, lvl / 100)), 0);
    const id = 'hgme' + Math.random().toString(36).slice(2, 6);
    glow(id, '#5B8DEF');
    svg.append(svgEl('circle', { cx: mx, cy: my, r: 30, fill: `url(#${id})` }));
    svg.append(svgEl('circle', { cx: mx, cy: my, r: 7, fill: '#5B8DEF', stroke: '#fff', 'stroke-width': 2 }));
    svg.append(svgEl('rect', { x: mx - 19, y: my - 40, width: 38, height: 22, rx: 6, fill: 'rgba(30,40,60,0.9)', stroke: 'rgba(91,141,239,0.35)' }));
    svg.append(text(mx, my - 24, lvl, { fill: '#5B8DEF', 'font-size': 14, 'font-weight': 700, 'text-anchor': 'middle' }));
    return svg;
  }

  const infoBtn = (state, id) => el('button', { class: 'ib' + (state.info?.[id] ? ' on' : ''), title: 'What is this?', onclick: () => { state.info = { ...state.info, [id]: !state.info?.[id] }; state.render(); } }, 'i');
  const infoText = (state, id, text) => (state.info?.[id] ? el('div', { class: 'infot' }, text) : null);

  function powerTab(state, r) {
    const metrics = r.power.filter((p) => p.score != null);
    const open = state.powerOpen || (state.powerOpen = {});
    const toggle = (id) => () => { open[id] = !open[id]; state.render(); };
    const row = (p) => el('div', { class: 'pm' },
      el('div', { class: 'pmh' }, el('b', {}, p.label), p.score == null ? null : el('span', { class: 'pms', style: `color:${toneColor(p.score)}` }, `${p.score}/100`)),
      p.score == null ? null : el('div', { class: 'track' }, el('i', { style: `width:${Math.max(p.score, 0)}%;background:${toneColor(p.score, 0.5)}` })),
      p.scale ? el('div', { class: 'pscale' }, p.scale.map((t, k) => el('span', { class: k === 1 ? 'now' : '' }, t))) : null,
      el('div', { class: 'pfoot' }, p.scale ? el('span', {}) : el('span', {}, p.detail),
        el('span', { class: 'plinks' },
          p.cards?.length ? el('a', { class: 'see', onclick: toggle(p.id) }, open[p.id] ? 'Hide cards' : p.id === 'combos' ? 'See combos' : 'See cards') : null,
          (p.finds || []).map(([label, url]) => el('a', { class: 'find', href: url, target: '_blank', rel: 'noopener' }, label)))),
      open[p.id] && p.cards?.length ? el('div', { class: 'names' }, p.cards.map((n) => el('span', {}, n))) : null);

    const cp = r.cardPower;
    const level = r.powerLevel;
    const W = MSD.insights.WEIGHTS;
    const chipBtn = (id, label) => el('button', { class: 'gb' + (open[id] ? ' on' : ''), onclick: toggle(id) }, label);
    const list = (cards, fmt) => el('div', { class: 'names', style: 'margin-top:10px' }, cards.length ? cards.map((c) => el('span', {}, fmt ? fmt(c) : c)) : el('span', {}, 'None'));

    if (level == null) {
      return [el('div', { class: 'box', style: 'font-size:13px' }, 'Card quality, cEDH signature and Deck DNA need EDHREC data, which could not be loaded. Showing the power metrics only.'),
        el('div', {}, sectionHead('chart', 'Power Metrics'), el('div', { class: 'box' }, metrics.map(row)))];
    }
    const parts = r.powerParts;
    const segs = [['Deck DNA', parts.dna, '#8b7cf6'], ['Card quality', parts.quality, '#57AAED'], ['cEDH signature', parts.signature, '#b5a642'], ['Structure', parts.structure, '#FF8A3D']];
    const closest = r.dna.closest;
    const qualityTier = cp.quality >= 75 ? 'cEDH' : cp.quality >= 40 ? 'Optimized' : cp.quality >= 15 ? 'Precon' : 'Homebrew';
    const agree = qualityTier === closest.name;
    const ci = r.commanderInfo;

    return [
      el('div', { class: 'pw' },
        el('div', { class: 'pcol' },
          el('div', { class: 'box' },
            el('div', { class: 'lead' }, `Closest match: ${closest.name} (${closest.similarity}%). `,
              agree ? 'Its structure and its card quality point the same way.' : `Its card quality alone looks more like ${qualityTier}.`),
            el('span', { class: 'conf ' + (r.confidence === 'low' ? 'warnp' : 'okp') }, `${r.confidence} confidence`)),
          el('details', { class: 'box built', open: state.builtOpen ? '' : null, ontoggle: (e) => { state.builtOpen = e.target.open; } },
            el('summary', {}, icon('chart', 'rgba(199,202,202,.8)'), el('span', {}, `How the ${level} is built`),
              el('span', { class: 'chev' }, svgEl('svg', { viewBox: '0 0 24 24', width: 16, height: 16, fill: 'none', stroke: 'currentColor', 'stroke-width': 2 }, svgEl('path', { d: 'M6 9l6 6 6-6' })))),
            el('div', { class: 'in' },
              el('div', { class: 'stackbar' }, segs.map(([, v, col]) => el('i', { style: `width:${v}%;background:${col}` }))),
              el('div', { class: 'legend' }, segs.map(([label, v, col]) => el('div', {}, el('span', { class: 'sq', style: `background:${col}` }), el('span', { class: 'll' }, label), el('b', {}, `${Math.round(v)} pts`)))),
              r.powerBonus ? el('div', { class: 'bonus' }, el('b', {}, `+${r.powerBonus}`),
                el('span', {}, `${ci.name.split(' // ')[0]} has ${(ci.brackets['5'] || 0).toLocaleString('en')} cEDH decks on EDHREC (${pct(ci.cedhShare)} of its ${ci.bracketTotal.toLocaleString('en')} decks).`)) : null)),
          el('div', {},
            el('div', { class: 'sh' }, icon('dna'), el('span', {}, 'Deck DNA'), el('span', { class: 'sp' }), infoBtn(state, 'dna')),
            infoText(state, 'dna', 'How closely your deck resembles four reference deck types we model: tournament cEDH lists, high-power Bracket 4 lists, official precons and loosely built homebrews. The comparison uses card quality, cEDH signature, structure, Game Changers, fast mana, tutors and curve.'),
            el('div', { class: 'muted', style: 'padding:0 8px' }, 'Similarity to reference deck types'),
            helix(r))),
        el('div', { class: 'pcol' },
          el('div', {},
            sectionHead('gem', 'Intrinsic card quality'),
            el('div', { class: 'box qbox' },
              el('div', { class: 'qh' }, scoreBadge(cp.quality), el('div', {}, el('b', {}, 'Intrinsic card quality'), el('div', { class: 'muted' }, `${Math.round(W.quality * 100)}% of score`)), el('span', { class: 'sp' }), infoBtn(state, 'quality')),
              el('div', { class: 'track' }, el('i', { style: `width:${cp.quality}%;background:${toneColor(cp.quality, 0.5)}` })),
              el('div', { class: 'qd' }, 'How many of your cards are strong on their own — Game Changers, or cards that show up in cEDH decks — whatever archetype they sit in. Cards with no cEDH play data count as zero.'),
              infoText(state, 'quality', 'A Game Changer counts fully; any other card counts by how often EDHREC sees it in cEDH decks (30% of decks or more is full marks). The average over your unique nonbasic cards gives the score.'),
              el('div', { class: 'gbs' }, chipBtn('gc', 'See game changers'), chipBtn('meta', 'See cards in the cEDH meta')),
              open.gc ? list(r.power.find((p) => p.id === 'gameChangers')?.cards || []) : null,
              open.meta ? list(cp.meta, (c) => `${c.name} ${pct(c.rate)}`) : null,
              el('div', { class: 'note', style: 'margin-top:8px' }, `${pct(cp.footprint)} of your cards show up in cEDH play data.`))),
          el('div', {},
            sectionHead('layers', 'cEDH signature'),
            el('div', { class: 'box qbox' },
              el('div', { class: 'qh' }, scoreBadge(cp.signature), el('div', {}, el('b', {}, 'cEDH signature'), el('div', { class: 'muted' }, `${Math.round(W.signature * 100)}% of score`)), el('span', { class: 'sp' }), infoBtn(state, 'sig')),
              infoText(state, 'sig', 'How distinctive your cards are for cEDH: cards that show up far more often in cEDH than in Commander generally. Universal staples like Sol Ring score low here precisely because everyone plays them, so a low score means "not specific to cEDH", not "weak".'),
              el('div', { class: 'track' }, el('i', { style: `width:${cp.signature}%;background:${toneColor(cp.signature, 0.5)}` })),
              el('div', { class: 'qd' }, `${cp.tracked} of ${cp.unique} unique cards are tracked in cEDH play data (${pct(cp.footprint)}) — `,
                el('a', { class: 'lnk', onclick: toggle('untracked') }, `${cp.untracked.length} cards aren't`)),
              open.untracked ? list(cp.untracked) : null,
              el('div', { class: 'gbs' }, chipBtn('top', 'Top 5 by card power'), chipBtn('bottom', 'Bottom 5')),
              open.top ? list(cp.top, (c) => `${c.name}${c.gameChanger ? ' (Game Changer)' : c.rate ? ' ' + pct(c.rate) : ''}`) : null,
              open.bottom ? list(cp.bottom, (c) => `${c.name}${c.rate ? ' ' + pct(c.rate) : ''}`) : null)),
          el('div', {}, el('div', { class: 'sh' }, icon('chart'), el('span', {}, 'Power Metrics'), el('span', { class: 'sp' }), infoBtn(state, 'pm')),
            infoText(state, 'pm', `Structure: the average of these five metrics, ${Math.round(W.structure * 100)}% of the score. They also feed Deck DNA.`),
            el('div', { class: 'box' }, metrics.map(row))),
          el('div', { class: 'improve' },
            el('div', { class: 't' }, icon('wand', '#8CC5F2', 16), 'Improve this deck'),
            r.tips.length ? r.tips.map((t) => el('div', { class: 'tipl' }, el('span', { class: 'gain' }, `~+${t.gain} pt`), el('span', {}, t.text)))
              : el('div', { class: 'muted' }, 'Nothing obvious to improve in these metrics.'),
            el('div', { class: 'note' }, 'Estimates are rough pointers, and never tell you to cut a specific card.')))),
    ];
  }

  // ---- Manabase packages window (over the analysis window)
  const COLOR_NAMES2 = { WU: 'Azorius', UB: 'Dimir', BR: 'Rakdos', RG: 'Gruul', WG: 'Selesnya', WB: 'Orzhov', UR: 'Izzet', BG: 'Golgari', WR: 'Boros', UG: 'Simic',
    WUB: 'Esper', UBR: 'Grixis', BRG: 'Jund', WRG: 'Naya', WUG: 'Bant', WBG: 'Abzan', WUR: 'Jeskai', UBG: 'Sultai', WBR: 'Mardu', URG: 'Temur',
    UBRG: 'Glint-Eye', WBRG: 'Dune-Brood', WURG: 'Ink-Treader', WUBG: 'Witch-Maw', WUBR: 'Yore-Tiller', WUBRG: 'Five-color' };
  // Scryfall's image CDN path from a card id (works for cards loaded without image links).
  const cardImg = (c) => c.image || (c.scryfallId ? `https://cards.scryfall.io/small/front/${c.scryfallId[0]}/${c.scryfallId[1]}/${c.scryfallId}.jpg` : null);
  function manabaseLayer(state) {
    const mb = state.mb;
    const ctx = { deck: state.s.deck, data: state.s.data, result: state.s.result };
    const r = ctx.result;
    const ci = 'WUBRG'.split('').filter((c) => r.deckColors.includes(c)).join('');
    mb.tier ??= 'optimized';
    mb.preferOwn ??= true;
    mb.locked ??= new Set();
    mb.unlocked ??= new Set();
    mb.tab ??= 'added';
    const close = () => { mb.open = false; state.render(); };
    const set = (patch) => { Object.assign(mb, patch); state.render(); };
    if (!mb.pool && !mb.loading) {
      mb.loading = true;
      Promise.resolve(state.s.send ? state.s.send({ type: 'landPool', colors: r.deckColors }) : Promise.reject(new Error('No connection to the extension')))
        .then((pool) => { mb.pool = pool; }, (e) => { mb.error = e.message; })
        .finally(() => { mb.loading = false; if (mb.open) state.render(); });
    }
    const head = el('div', { class: 'mbh' },
      el('div', { style: 'flex:1' }, el('h2', {}, 'Manabase packages'),
        el('div', { class: 'muted' }, 'Lands for this color identity from Scryfall, most played first ', el('span', { class: 'pips' }, ci.split('').map(pipIcon)), ` (${COLOR_NAMES2[ci] || ci})`)),
      el('button', { class: 'x', title: 'Close', onclick: close }, '×'));
    let content;
    if (mb.error) content = el('div', { class: 'mbbody' }, el('div', { class: 'warn' }, `Could not load lands from Scryfall: ${mb.error}`));
    else if (!mb.pool) content = el('div', { class: 'mbbody muted', style: 'padding:40px;text-align:center' }, 'Loading lands from Scryfall… (about 2 seconds the first time, then cached for a week)');
    else {
      const pkg = MSD.manabase.build(ctx, { ...mb, pool: mb.pool });
      const k = [mb.tier, mb.preferOwn, [...mb.locked].join('|'), [...mb.unlocked].join('|')].join('#');
      if (mb.predKey !== k) { mb.pred = MSD.manabase.predict(ctx, pkg); mb.predKey = k; }
      const delta = mb.pred - r.manaHealth;
      const ti = MSD.manabase.TIERS.findIndex((t) => t.id === mb.tier);
      const slider = el('input', { type: 'range', min: 0, max: 4, step: 1, value: ti, class: 'mbrange', style: `--p:${ti * 25}%`, oninput: (e) => set({ tier: MSD.manabase.TIERS[+e.target.value].id }) });
      const tile = (l) => el('div', { class: 'lt', title: `${l.card.name}${l.qty > 1 ? ` ×${l.qty}` : ''}` },
        cardImg(l.card) ? el('img', { src: cardImg(l.card), alt: l.card.name, loading: 'lazy' }) : el('div', { class: 'ltn' }, l.card.name),
        el('span', { class: 'lp' }, l.card.priceUsd != null ? `$${l.card.priceUsd}` : '–'),
        el('span', { class: 'lc' }, MSD.manabase.cycle(l.card).toUpperCase()),
        l.qty > 1 ? el('span', { class: 'lq' }, `×${l.qty}`) : null);
      const lists = { added: pkg.added, removed: pkg.removed, kept: pkg.kept };
      const help = { added: 'These lands join your deck.', removed: 'These lands leave your deck. Lock one to keep it: the package makes room for it.', kept: 'Utility lands are kept automatically. Unlock one to let the package replace it.' };
      const row = (l, kind) => el('div', { class: 'chg' },
        el('span', { class: 'cq', style: `color:${kind === 'added' ? GREEN : kind === 'removed' ? RED : 'rgba(199,202,202,.5)'}` }, kind === 'added' ? `+${l.qty}` : kind === 'removed' ? `−${l.qty}` : l.qty),
        cardImg(l.card) ? el('img', { src: cardImg(l.card), alt: '' }) : el('span', { class: 'noimg' }),
        el('span', { class: 'cn' }, l.card.name),
        el('span', { class: 'cpr' }, l.card.priceUsd != null ? `$${l.card.priceUsd.toFixed(2)}` : ''),
        kind === 'removed' ? el('button', { class: 'lock', title: 'Keep this land', onclick: () => { mb.locked.add(l.card.name); mb.unlocked.delete(l.card.name); state.render(); } }, icon('lock', 'currentColor', 13))
          : kind === 'kept' && (l.utility || l.locked) ? el('button', { class: 'lock on', title: 'Let the package replace it', onclick: () => { mb.locked.delete(l.card.name); if (l.utility) mb.unlocked.add(l.card.name); state.render(); } }, icon('lock', 'currentColor', 13))
            : kind === 'kept' ? el('span', { class: 'inpk' }, 'In package') : null);
      const download = (name, text, type) => {
        const a = el('a', { href: URL.createObjectURL(new Blob([text], { type })), download: name });
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 2000);
      };
      const slug = (state.s.deck.title || 'deck').replace(/[^\w-]+/g, '-');
      content = el('div', { class: 'mbbody' },
        el('div', { class: 'mbbud' }, el('div', { class: 'mbbl' }, el('span', { class: 'cap' }, 'Budget'), el('b', {}, pkg.tier.name)), slider,
          el('div', { class: 'mbtiers' }, MSD.manabase.TIERS.map((t, j) => el('button', { class: j === ti ? 'on' : '', onclick: () => set({ tier: t.id }) }, t.label))),
          el('div', { class: 'note' }, 'Highest price per land: ' + MSD.manabase.TIERS.map((t) => `${t.label} ${t.cap === Infinity ? 'none' : '$' + t.cap}`).join(' · ') + ' (Scryfall prices).')),
        el('label', { class: 'mbck' }, el('input', { type: 'checkbox', checked: mb.preferOwn ? '' : null, onchange: (e) => set({ preferOwn: e.target.checked }) }), 'Prefer lands already in the deck (ignores the budget for them)'),
        el('div', { class: 'mbstats' },
          el('div', { class: 'st' }, el('div', { class: 'sl' }, 'PREDICTED MANA HEALTH'), el('div', { class: 'big', style: `color:${toneColor(mb.pred)}` }, mb.pred, el('small', { style: `color:${delta >= 0 ? GREEN : RED}` }, ` ${delta >= 0 ? '+' : ''}${delta}`))),
          el('div', { class: 'st' }, el('div', { class: 'sl' }, 'LANDS'), el('div', { class: 'big' }, pkg.lands, el('small', {}, ` / ${pkg.target}`))),
          el('div', { class: 'st' }, el('div', { class: 'sl' }, 'MANABASE PRICE'), el('div', { class: 'big' }, `$${pkg.price.toLocaleString('en', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`),
            el('div', { class: 'muted', style: 'font-size:11px' }, `new lands: $${pkg.added.reduce((a, l) => a + (l.card.priceUsd || 0) * l.qty, 0).toFixed(2)}`))),
        el('div', { class: 'mbmain' },
          el('div', { class: 'mbgrid' }, pkg.pkg.map(tile)),
          el('div', { class: 'mbside' },
            el('div', { class: 'mbsh' }, el('div', {}, el('b', {}, 'Changes'), el('div', { class: 'muted' }, `${pkg.utility} utility land${pkg.utility === 1 ? '' : 's'} kept`)),
              el('span', { class: 'exp' }, el('button', { onclick: () => download(`${slug}-manabase.txt`, MSD.manabase.exportText(pkg), 'text/plain') }, icon('download', 'currentColor', 12), 'TXT'),
                el('button', { onclick: () => download(`${slug}-manabase.csv`, MSD.manabase.exportCsv(pkg), 'text/csv') }, 'CSV'))),
            el('div', { class: 'seg3' }, [['added', 'Added', pkg.added.length, GREEN], ['removed', 'Removed', pkg.removed.length, RED], ['kept', 'Kept', pkg.kept.length, null]].map(([id, label, n, col]) =>
              el('button', { class: mb.tab === id ? 'on' : '', onclick: () => set({ tab: id }) }, `${label} `, el('span', { style: col ? `color:${col}` : '' }, n)))),
            el('div', { class: 'muted', style: 'font-size:12px;margin:8px 0' }, help[mb.tab]),
            el('div', { class: 'chgs' }, lists[mb.tab].length ? lists[mb.tab].map((l) => row(l, mb.tab)) : el('div', { class: 'muted' }, 'None')))),
        el('div', { class: 'mbfoot' }, el('span', { class: 'note' }, 'Our own suggestion from Scryfall popularity and prices; predicted Mana Health uses this extension\'s analysis. Nothing changes in your deck: export the list and edit the deck yourself.'),
          el('button', { class: 'bbtn', onclick: close }, 'Done')));
    }
    const layer = el('div', { class: 'mbov', onmousedown: (e) => { if (e.target === layer) close(); } }, el('div', { class: 'mbwin', role: 'dialog', 'aria-label': 'Manabase packages' }, head, content));
    return layer;
  }

  // ---- window

  // open(prepared, { tab, onChange }) — prepared is MSD.ui.prepare()'s result.
  let current = null; // the open window, so a new one closes it properly first
  function open(prepared, { tab = 'overall', onChange } = {}) {
    current?.close();
    document.getElementById('msd-modal')?.remove();
    const host = document.createElement('div');
    host.id = 'msd-modal';
    const shadow = host.attachShadow({ mode: 'open' });
    const style = document.createElement('style');
    style.textContent = CSS;
    const ov = el('div', { class: 'ov' });
    shadow.append(style, ov);
    document.documentElement.append(host);
    const prevOverflow = document.documentElement.style.overflow;
    document.documentElement.style.overflow = 'hidden';

    const close = () => {
      host.remove();
      document.documentElement.style.overflow = prevOverflow;
      document.removeEventListener('keydown', onKey, true);
      if (current?.close === close) current = null;
    };
    const onKey = (e) => { if (e.key === 'Escape') { e.stopPropagation(); if (state.mb?.open) { state.mb.open = false; state.render(); } else close(); } };
    document.addEventListener('keydown', onKey, true);
    ov.addEventListener('mousedown', (e) => { if (e.target === ov) close(); });

    const state = { s: prepared, tab, scroll: 0 };
    state.go = (t, sel) => { state.tab = t; if (t === 'health' && sel != null) state.healthSel = sel; state.render(); };
    state.render = () => {
      const r = state.s.result;
      const oldBody = ov.querySelector('.body');
      const keepScroll = oldBody && state.lastTab === state.tab ? oldBody.scrollTop : 0;
      const cmdSel = el('select', { title: 'Commander', onchange: (e) => setCommander(e.target.value ? [e.target.value] : []) },
        el('option', { value: '' }, 'No commander'),
        state.s.candidates.map((n) => { const o = el('option', { value: n }, n.split(' // ')[0]); if (state.s.deck.commanders.includes(n)) o.selected = true; return o; }));
      const card = (id, label, score, color, tag) => el('button', { class: 'sc', 'aria-selected': String(state.tab === id), onclick: () => state.go(id) },
        MSD.ui.arcGauge(score, color, 'card', label), tag ? el('span', { class: 'tag' }, tag) : null);
      const tabs = { overall: overallTab, mana: manaTab, health: healthTab, power: powerTab };
      const body = el('div', { class: 'body' },
        r.missing.length ? el('div', { class: 'warn' }, `Not found on Scryfall, left out: ${r.missing.join(', ')}`) : null,
        state.s.data.estimated?.length ? el('div', { class: 'warn' }, `Card roles are estimated from card text while the role index downloads (${state.s.data.estimated.length} of 10 roles pending). Close and reopen in a minute for exact numbers.`) : null,
        tabs[state.tab](state, r));
      ov.replaceChildren(el('div', { class: 'win', role: 'dialog', 'aria-label': 'Deck analysis' },
        el('div', { class: 'top' },
          el('div', { class: 'head' }, el('div', { class: 'logo' }, icon('layers', '#57AAED', 26)),
            el('div', {}, el('h1', {}, 'Deck Analysis'), el('div', { class: 'sub' }, `${state.s.deck.title || 'Deck'} · our own estimate from Scryfall data (Deck Helper)`)),
            el('div', { class: 'sp' }), cmdSel, el('button', { class: 'x', title: 'Close (Esc)', onclick: close }, '×')),
          el('div', { class: 'cards' },
            card('overall', 'Overall', r.overall, COLORS.overall),
            card('mana', 'Mana Health', r.manaHealth, COLORS.mana),
            card('health', 'Deck Health', r.deckHealth, COLORS.health),
            card('power', 'Power', r.powerLevel ?? r.structure, COLORS.power))),
        body));
      body.scrollTop = keepScroll;
      state.lastTab = state.tab;
      if (state.mb?.open) {
        const old = state.mbScroll;
        ov.append(manabaseLayer(state));
        const chg = ov.querySelector('.mbgrid');
        if (chg && old) chg.scrollTop = old;
        chg?.addEventListener('scroll', () => { state.mbScroll = chg.scrollTop; });
      }
    };
    const setCommander = (cmds) => {
      const cur = state.s.deck;
      const entries = [...cur.entries, ...cur.commanders.map((n) => ({ name: n, qty: 1 }))];
      const next = MSD.normalizeDeck({ ...cur, commanders: cmds, entries });
      state.s = { ...state.s, deck: next, result: Object.assign(MSD.analyze(next, state.s.data), { estimated: state.s.data.estimated?.length || 0 }) };
      state.s.remember?.set(cmds);
      onChange?.(state.s);
      state.render();
    };
    state.render();
    current = { close };
    return current;
  }

  // Loading window while card data is fetched.
  function openLoading() {
    current?.close();
    document.getElementById('msd-modal')?.remove();
    const host = document.createElement('div');
    host.id = 'msd-modal';
    const shadow = host.attachShadow({ mode: 'open' });
    const style = document.createElement('style');
    style.textContent = CSS;
    const msg = el('div', { class: 'muted' }, 'Reading the deck…');
    const ov = el('div', { class: 'ov' }, el('div', { class: 'win', style: 'max-width:520px' }, el('div', { class: 'top', style: 'padding-bottom:22px' },
      el('div', { class: 'head' }, el('div', { class: 'logo' }, icon('layers', '#57AAED', 26)), el('div', {}, el('h1', {}, 'Deck Analysis'), msg), el('div', { class: 'sp' }),
        el('button', { class: 'x', onclick: () => host.remove() }, '×')))));
    shadow.append(style, ov);
    document.documentElement.append(host);
    return { set: (t) => { msg.textContent = t; }, error: (t) => { msg.textContent = t; msg.className = 'bad'; }, host };
  }

  MSD.modal = { open, openLoading };
})(typeof globalThis !== 'undefined' ? globalThis : self);
