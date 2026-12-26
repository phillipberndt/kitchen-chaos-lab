// In-page combination fuzzer. Defines window.fz = { plan(seed), run(plan) }.
// A plan is plain JSON, so a failing one can be minimized by deleting objects and re-run in a fresh page.
(() => {
  const { game } = window.kcl;
  const SKIP = new Set(['stroke', 'popcorn', 'shard']);
  function rng(seed) {
    let a = (seed * 2654435761) >>> 0;
    return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  const realRandom = Math.random;

  function plan(seed) {
    const r = rng(seed), pick = (a) => a[Math.floor(r() * a.length)];
    const kinds = window.fzKinds; // the dispensable kinds in the registry (fuzz.mjs)
    const n = 5 + Math.floor(r() * 11);
    const strokes = [];
    const ns = Math.floor(r() * 3);
    for (let i = 0; i < ns; i++) {
      const x = -6 + r() * 12, y = -1.5 - r() * 3, len = 1.5 + r() * 2.5, tilt = (r() - 0.5) * 0.8;
      strokes.push({ a: [x, y], b: [x + len * Math.cos(tilt), y + len * Math.sin(tilt)], tacks: r() < 0.8 ? (r() < 0.5 ? 1 : 2) : 0 });
    }
    const objs = [];
    for (let i = 0; i < n; i++) {
      const how = r() < 0.15 ? 'drop' : strokes.length && r() < 0.3 ? 'onStroke' : 'add';
      objs.push({ kind: pick(kinds), how, stroke: Math.floor(r() * strokes.length), x: -7 + r() * 14, y: -0.6 - r() * 3.5, t: how === 'drop' ? r() * 10 : 0, on: r() < 0.7, flip: r() < 0.3, light: r() < 0.3 });
    }
    const dur = 20 + Math.floor(r() * 41);
    const pokes = [];
    const np = Math.floor(r() * 14);
    for (let i = 0; i < np; i++) pokes.push({ t: r() * dur * 0.8, obj: Math.floor(r() * n) });
    return { seed, strokes, objs, pokes, dur, saveAt: 3 + r() * (dur - 8), mseed: Math.floor(r() * 1e9) };
  }

  function seedMath(s) { const r = rng(s); Math.random = r; }

  function run(P, opts = {}) {
    const errs = [];
    const onErr = (ev) => errs.push(String(ev.error || ev.reason || ev.message));
    window.addEventListener('error', onErr); window.addEventListener('unhandledrejection', onErr);
    seedMath(P.mseed);
    const res = { seed: P.seed, kinds: P.objs.map((o) => o.kind), problems: [] };
    const bad = (k, d) => { if (!res.problems.some((p) => p.k === k)) res.problems.push({ k, ...d }); };
    try {
      window.kcl.play(); game.paused = true; game.clear();
      const { makeStroke, input } = window.kcl;
      const strokeE = P.strokes.map((s) => {
        const e = makeStroke(game, [{ x: s.a[0], y: s.a[1] }, { x: (s.a[0] + s.b[0]) / 2, y: (s.a[1] + s.b[1]) / 2 }, { x: s.b[0], y: s.b[1] }]);
        if (e && s.tacks >= 1) game.addPin({ x: s.a[0] + (s.b[0] - s.a[0]) * 0.1, y: s.a[1] + (s.b[1] - s.a[1]) * 0.1 }, 0.3);
        if (e && s.tacks >= 2) game.addPin({ x: s.a[0] + (s.b[0] - s.a[0]) * 0.9, y: s.a[1] + (s.b[1] - s.a[1]) * 0.9 }, 0.3);
        return e;
      });
      const ents = [];
      const place = (o, i) => {
        let e;
        if (o.how === 'drop') e = game.add(o.kind, o.x, -6); // dropped in from high up, later on
        else if (o.how === 'onStroke' && strokeE[o.stroke]) {
          const s = P.strokes[o.stroke];
          e = game.add(o.kind, (s.a[0] + s.b[0]) / 2, Math.min(s.a[1], s.b[1]) - 0.9);
        } else e = game.add(o.kind, o.x, o.y);
        if (o.flip && !e.def.upright) for (const p of e.parts) p.body.setRotation(p.body.rotation() + 1.3, true);
        if (e.def.appliance) e.state.on = o.on;
        if (o.light && e.state.lit === false) e.state.lit = true;
        ents[i] = e;
        return true;
      };
      const pending = [];
      P.objs.forEach((o, i) => { if (o.how === 'drop') pending.push(i); else place(o, i); });
      let pokesLeft = P.pokes.slice().sort((a, b) => a.t - b.t);
      const steps = Math.round(P.dur * 60);
      const times = [];
      let maxEnt = 0, savedDone = false, maxSpeed = { v: 0 };
      const track = new Map(); // part -> {path, x0, y0}
      for (let i = 0; i < steps; i++) {
        const tsec = i / 60;
        while (pending.length && P.objs[pending[0]].t <= tsec) { if (!place(P.objs[pending[0]], pending[0])) break; pending.shift(); }
        while (pokesLeft.length && pokesLeft[0].t <= tsec) {
          const pk = pokesLeft.shift(), e = ents[pk.obj];
          if (e && !e.removed) { const part = e.parts.find((p) => !p.removed); if (part) { const tr = part.body.translation(); input.poke(e, part, { x: tr.x + 0.05, y: tr.y }); } }
        }
        if (!savedDone && tsec >= P.saveAt) {
          savedDone = true;
          const n0 = game.entities.size, pins0 = game.pins.length;
          const s = JSON.parse(JSON.stringify(game.save()));
          window.kcl.restore(s); window.kcl.play(); game.paused = true; // restoring lands in build mode
          // ents[] point at stale entities now: remap by id
          for (let k = 0; k < ents.length; k++) if (ents[k]) ents[k] = game.entities.get(ents[k].id);
          const n1 = game.entities.size, pins1 = game.pins.length;
          if (n1 !== n0 || pins1 !== pins0) bad('restore-count', { before: n0, after: n1, pins0, pins1, t: tsec });
          track.clear();
        }
        // escape check before the game's own safety net sweeps it
        if (i % 30 === 0) for (const e of game.entities.values()) {
          const t = e.parts.find((p) => !p.removed)?.body.translation();
          if (t && (t.y > 6 || t.y < -60 || Math.abs(t.x) > 45)) bad('escaped', { kind: e.def.kind, x: t.x, y: t.y, t: tsec });
        }
        if (opts.trace && i % 6 === 0) { const L = []; for (const e of game.entities.values()) if (opts.trace.includes(e.def.kind)) { const p = e.parts[0], q = e.parts.reduce((m, x) => { if (x.removed) return m; const v = x.body.linvel(); const sp = Math.hypot(v.x, v.y); return sp > m.sp ? { sp, tag: x.tag } : m; }, { sp: 0 }); const t = p.body.translation(); L.push(`${e.def.kind}#${e.id}(${t.x.toFixed(1)},${t.y.toFixed(1)} a${p.body.rotation().toFixed(1)} max ${q.sp.toFixed(0)} ${q.tag ?? ''}${e.rt.glued ? ' glued' : ''})`); } (res.trace ??= []).push(tsec.toFixed(1) + ' ' + L.join(' ')); }
        const t0 = performance.now();
        game.step();
        times.push(performance.now() - t0);
        if (times[times.length - 1] > (res.slowest?.ms ?? 0)) res.slowest = { ms: +times[times.length - 1].toFixed(1), t: +tsec.toFixed(2) };
        if (i % 6 === 0) game.render();
        maxEnt = Math.max(maxEnt, game.entities.size);
        for (const e of game.entities.values()) for (const p of e.parts) {
          if (p.removed) continue;
          const t = p.body.translation(), v = p.body.linvel();
          if (![t.x, t.y, v.x, v.y, p.body.rotation(), p.T].every(Number.isFinite)) { bad('nan', { kind: e.def.kind, tag: p.tag, t: tsec }); continue; }
          const sp = Math.hypot(v.x, v.y);
          if (tsec > 5 && sp > maxSpeed.v) maxSpeed = { v: sp, kind: e.def.kind, tag: p.tag, t: tsec, x: t.x, y: t.y };
          if (tsec >= P.dur - 3) {
            let tr = track.get(p);
            if (!tr) track.set(p, tr = { path: 0, x0: t.x, y0: t.y, lx: t.x, ly: t.y, kind: e.def.kind, tag: p.tag, sleepSteps: 0, n: 0 });
            tr.path += Math.hypot(t.x - tr.lx, t.y - tr.ly); tr.lx = t.x; tr.ly = t.y; tr.n++;
            if (tr.n % 20 === 0) { tr.coarse = (tr.coarse || 0) + Math.hypot(t.x - (tr.cx ?? tr.x0), t.y - (tr.cy ?? tr.y0)); tr.cx = t.x; tr.cy = t.y; }
            if (p.body.isSleeping()) tr.sleepSteps++;
          }
        }
      }
      if (maxSpeed.v > 40) bad('fast', maxSpeed);
      const sorted = times.slice().sort((a, b) => a - b);
      res.stepP95 = +sorted[Math.floor(sorted.length * 0.95)].toFixed(2);
      res.stepMax = +sorted[sorted.length - 1].toFixed(2);
      res.stepMean = +(times.reduce((a, b) => a + b, 0) / times.length).toFixed(2);
      if (res.stepP95 > 8) bad('slow', { p95: res.stepP95, max: res.stepMax, ents: game.entities.size });
      res.maxEnt = maxEnt; res.endEnt = game.entities.size;
      if (maxEnt > 120) bad('runaway', { maxEnt });
      // jitter: parts that wandered a lot over the last 3 s but ended where they started, and never slept
      let jit = 0; const jitters = [];
      for (const tr of track.values()) {
        const net = Math.hypot(tr.lx - tr.x0, tr.ly - tr.y0);
        const ratio = tr.path / Math.max(0.02, tr.coarse || 0);
        if (tr.path > 0.5 && ratio > 3 && tr.sleepSteps === 0 && tr.tag !== 'rope') { jit += tr.path; jitters.push(`${tr.kind}${tr.tag ? '/' + tr.tag : ''}:${tr.path.toFixed(2)}/${(tr.coarse||0).toFixed(2)}`); }
        void net;
      }
      res.jitter = +jit.toFixed(2);
      if (jitters.length) bad('jitter', { parts: jitters.slice(0, 6) });
      const s = window.t.sane(); if (s !== true) bad('insane', { s });
      // sunk into floor / stuck in a wall
      for (const e of game.entities.values()) for (const p of e.parts) {
        if (p.removed) continue;
        const t = p.body.translation();
        if (t.y > 0.15) bad('sunk', { kind: e.def.kind, tag: p.tag, y: t.y });
      }
    } catch (err) {
      bad('throw', { err: String(err && err.stack || err).slice(0, 600) });
    }
    window.removeEventListener('error', onErr); window.removeEventListener('unhandledrejection', onErr);
    Math.random = realRandom;
    if (errs.length) bad('pageerror', { errs: errs.slice(0, 3) });
    return res;
  }
  window.fz = { plan, run };
})();
