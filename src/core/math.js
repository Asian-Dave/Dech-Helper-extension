// Probability helpers and the commander-castability simulation.
(function (root) {
  const MSD = (root.MSD = root.MSD || {});

  const logFact = [0];
  function lf(n) {
    for (let i = logFact.length; i <= n; i++) logFact[i] = logFact[i - 1] + Math.log(i);
    return logFact[n];
  }
  function choose(n, k) {
    if (k < 0 || k > n) return 0;
    return Math.exp(lf(n) - lf(k) - lf(n - k));
  }
  // P(exactly k successes in n draws from N cards with K successes)
  function hyper(N, K, n, k) {
    return (choose(K, k) * choose(N - K, n - k)) / choose(N, n);
  }
  function hyperAtLeast(N, K, n, k) {
    let p = 0;
    for (let i = Math.max(0, k); i <= Math.min(n, K); i++) p += hyper(N, K, n, i);
    return Math.min(1, p);
  }

  // Opening hand land distribution for a 7-card hand.
  function openingHand(N, lands) {
    return Array.from({ length: 8 }, (_, k) => hyper(N, lands, 7, k));
  }

  // On the play: by turn t you have drawn t-1 extra cards. Chance to have made every land drop up to t.
  function landDrops(N, lands, startLands, maxTurn = 7) {
    const out = [];
    for (let t = 1; t <= maxTurn; t++) {
      const need = t - startLands;
      out.push(need <= 0 ? 1 : hyperAtLeast(N - 7, lands - startLands, t - 1, need));
    }
    return out;
  }

  // Can these sources pay the colored pips? Bipartite matching of pips to sources (each source pays one pip).
  function canPay(sources, need) {
    const pipList = [];
    for (const col of ['W', 'U', 'B', 'R', 'G']) for (let i = 0; i < (need[col] || 0); i++) pipList.push(col);
    const total = sources.reduce((a, s) => a + s.amount, 0);
    if (total < need.cmc) return false;
    const owner = new Array(sources.length).fill(-1);
    const tryPip = (p, seen) => {
      for (let s = 0; s < sources.length; s++) {
        if (seen[s] || !sources[s].colors.includes(pipList[p])) continue;
        seen[s] = true;
        if (owner[s] === -1 || tryPip(owner[s], seen)) { owner[s] = p; return true; }
      }
      return false;
    };
    for (let p = 0; p < pipList.length; p++) if (!tryPip(p, new Array(sources.length).fill(false))) return false;
    return true;
  }

  // Monte Carlo: how often the commander can be cast by each turn, on the play, with one free mulligan.
  // library: [{ land, enters: 'untapped'|'tapped'|'conditional', colors, ramp: {kind, amount, dork} | null, cmc }]
  // minLands: keep only opening hands with at least that many lands (redraw otherwise), like a
  // player who mulligans land-light hands. valid counts the first hands that already qualified.
  function simulateCommander(library, need, { sims = 10000, maxTurn = 10, rng = Math.random, minLands = 0, onDraw = false } = {}) {
    const castBy = new Array(maxTurn + 2).fill(0);
    let valid = 0;
    const n = library.length;
    const idx = Array.from({ length: n }, (_, i) => i);
    const shuffle = () => {
      for (let i = n - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [idx[i], idx[j]] = [idx[j], idx[i]];
      }
    };
    for (let s = 0; s < sims; s++) {
      shuffle();
      let landsInHand = idx.slice(0, 7).filter((i) => library[i].land).length;
      if (minLands) {
        if (landsInHand >= minLands) valid++;
        for (let k = 0; k < 50 && landsInHand < minLands; k++) { shuffle(); landsInHand = idx.slice(0, 7).filter((i) => library[i].land).length; }
      } else if (landsInHand < 2 || landsInHand > 5) shuffle(); // free first mulligan in Commander
      const hand = idx.slice(0, 7);
      let next = 7;
      const battlefield = []; // { amount, colors, readyTurn }
      let castTurn = maxTurn + 1;
      for (let t = 1; t <= maxTurn; t++) {
        if ((t > 1 || onDraw) && next < n) hand.push(idx[next++]);
        // Land drop: an untapped land first, so the mana is usable this turn.
        let li = hand.findIndex((i) => library[i].land && library[i].enters !== 'tapped');
        if (li === -1) li = hand.findIndex((i) => library[i].land);
        if (li !== -1) {
          const c = library[hand[li]];
          battlefield.push({ amount: 1, colors: c.colors, readyTurn: c.enters === 'tapped' ? t + 1 : t });
          hand.splice(li, 1);
        }
        const ready = battlefield.filter((b) => b.readyTurn <= t);
        if (canPay(ready, need)) { castTurn = t; break; }
        // Otherwise spend the turn's mana on ramp, cheapest first. A mana rock can be tapped the
        // turn it comes down, so it may still enable the commander this turn; dorks and fetched
        // lands are ready next turn.
        let mana = ready.reduce((a, b) => a + b.amount, 0);
        const ramps = hand.filter((i) => library[i].ramp && library[i].cmc <= mana).sort((a, b) => library[a].cmc - library[b].cmc);
        let spent = 0, extra = [];
        for (const i of ramps) {
          const c = library[i];
          if (c.cmc > mana) continue;
          mana -= c.cmc;
          spent += c.cmc;
          hand.splice(hand.indexOf(i), 1);
          const now = c.ramp.kind === 'permanent' && !c.ramp.dork;
          const b = { amount: c.ramp.amount, colors: c.colors, readyTurn: now ? t : t + 1 };
          battlefield.push(b);
          if (now) { extra.push(b); mana += b.amount; }
        }
        // Mana left after ramp (rocks included) may cast the commander this turn after all.
        if (extra.length && mana >= need.cmc) {
          const left = battlefield.filter((b) => b.readyTurn <= t);
          if (canPay(left, { ...need, cmc: need.cmc + spent })) { castTurn = t; break; }
        }
      }
      castBy[castTurn] += 1;
    }
    // cumulative probability of having cast it by turn t
    const cumulative = [];
    let acc = 0;
    for (let t = 1; t <= maxTurn; t++) { acc += castBy[t]; cumulative.push(acc / sims); }
    cumulative.valid = valid;
    return cumulative;
  }

  MSD.math = { choose, hyper, hyperAtLeast, openingHand, landDrops, canPay, simulateCommander };
})(typeof globalThis !== 'undefined' ? globalThis : self);
