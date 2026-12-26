// Combination fuzzer driver. node tests/fuzz/fuzz.mjs <fromSeed> <toSeed> [workers]  -> tests/out/fuzz-<from>.jsonl
// node tests/fuzz/fuzz.mjs --plan plan.json   runs one plan (JSON file) in a fresh page and prints the result.
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import { serveDist } from '../serve.mjs';

const lib = fs.readFileSync(path.resolve('tests/fuzz/fuzzlib.js'), 'utf8');
const server = await serveDist();
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });

export async function freshPage() {
  const page = await browser.newPage({ viewport: { width: 900, height: 600 } });
  // No live frames: the game only moves when a plan steps it, so a plan always starts from the
  // same world (Rapier's solver order depends on everything that ever ran in it). --shot needs them.
  if (!process.argv.includes('--shot')) await page.addInitScript(() => { window.requestAnimationFrame = () => 0; });
  page.errs = [];
  page.on('pageerror', (e) => page.errs.push(String(e).slice(0, 300)));
  page.on('console', (m) => { if (m.type() === 'error') page.errs.push(m.text().slice(0, 300)); });
  try {
    await page.goto(server.url);
    await page.waitForFunction(() => window.kcl?.ready, null, { timeout: 30000, polling: 100 });
  } catch (e) { await page.close().catch(() => {}); throw e; }
  await page.evaluate(() => localStorage.clear());
  await page.evaluate(() => {
    // Every kind the object column offers.
    window.fzKinds = [...window.kcl.registry.values()].filter((d) => d.dispensable !== false).map((d) => d.kind).sort();
    const { game } = window.kcl;
    window.t = { sane() {
      for (const e of game.entities.values()) for (const p of e.parts) {
        if (p.removed) continue;
        const t = p.body.translation();
        if (!Number.isFinite(t.x) || !Number.isFinite(t.y) || Math.abs(t.x) > 60 || t.y > 3 || t.y < -40) return `${e.def.kind} at ${t.x},${t.y}`;
      }
      return true; } };
  });
  await page.evaluate(lib);
  return page;
}

async function runPlan(page, plan, opts = {}) {
  page.errs.length = 0;
  const r = await page.evaluate(([p, o]) => window.fz.run(p, o), [plan, opts]);
  if (page.errs.length) r.problems.push({ k: 'console', errs: page.errs.slice(0, 3) });
  return r;
}

const a = process.argv;
if (a[2] === '--plan') {
  const plan = JSON.parse(fs.readFileSync(a[3], 'utf8'));
  const page = await freshPage();
  const ti = a.indexOf('--trace-kinds'); const res = await runPlan(page, plan, ti > 0 ? { trace: a[ti + 1].split(',') } : {}); const tr = res.trace; delete res.trace; console.log(JSON.stringify(res)); if (tr) console.log(tr.join('\n'));
  if (a.includes('--trace')) console.log(JSON.stringify(await page.evaluate(() => {
    // 2 more seconds: per part, mean speed, velocity sign flips per second (vibration), net move
    const { game } = window.kcl, rows = [];
    const parts = []; for (const e of game.entities.values()) e.parts.forEach((p, i) => { if (!p.removed) parts.push({ e, p, i, s: 0, flips: 0, lv: null, x0: { ...p.body.translation() }, w: 0, wflips: 0, lw: 0 }); });
    for (let k = 0; k < 120; k++) { game.step(); for (const q of parts) { const v = q.p.body.linvel(), w = q.p.body.angvel(); q.s += Math.hypot(v.x, v.y) / 120; q.w += Math.abs(w) / 120; if (q.lv && v.x * q.lv.x + v.y * q.lv.y < 0) q.flips++; if (w * q.lw < 0) q.wflips++; q.lv = { x: v.x, y: v.y }; q.lw = w; } }
    for (const q of parts) if (q.s > 0.05 || q.w > 0.3) { const t = q.p.body.translation(); rows.push(`${q.e.def.kind}#${q.e.id}.${q.p.tag ?? q.i} at ${t.x.toFixed(2)},${t.y.toFixed(2)} speed ${q.s.toFixed(2)} flips/s ${(q.flips / 2).toFixed(0)} spin ${q.w.toFixed(2)} spinflips/s ${(q.wflips / 2).toFixed(0)} net ${Math.hypot(t.x - q.x0.x, t.y - q.x0.y).toFixed(3)} sleeping ${q.p.body.isSleeping()}`); }
    return rows;
  }), null, 1));
  if (a.includes('--shot')) { await page.evaluate(() => { const c = window.kcl.cam; c.x = (window.SHX ?? 0); c.y = (window.SHY ?? -3); c.zoom = (window.SHZ ?? 0.6); window.kcl.game.render(); }); await page.waitForTimeout(300); await page.screenshot({ path: 'tests/out/plan.png' }); }
} else {
  const from = +a[2], to = +a[3], W = +(a[4] ?? 4);
  const outf = `tests/out/fuzz-${from}.jsonl`;
  fs.mkdirSync('tests/out', { recursive: true });
  fs.writeFileSync(outf, '');
  let next = from;
  // A fresh page per plan, so a result never depends on the plans run before it.
  await Promise.all(Array.from({ length: W }, async () => {
    while (next < to) {
      const seed = next++;
      // Under load a fresh page can time out: try the seed once more, then report it skipped.
      let page, plan, err;
      for (let k = 0; k < 2 && !plan; k++) {
        try { page = await freshPage(); plan = await page.evaluate((s) => window.fz.plan(s), seed); }
        catch (e) { err = String(e).slice(0, 300); await page?.close().catch(() => {}); page = undefined; }
      }
      if (!plan) {
        fs.appendFileSync(outf, JSON.stringify({ seed, skipped: err, problems: [] }) + '\n');
        console.log(seed, 'skipped:', err.split('\n')[0]);
        continue;
      }
      let r;
      try { r = await runPlan(page, plan); } catch (e) { r = { seed, problems: [{ k: 'driver', err: String(e).slice(0, 300) }] }; }
      await page.close().catch(() => {});
      r.plan = plan;
      fs.appendFileSync(outf, JSON.stringify(r) + '\n');
      if (r.problems.length) console.log(seed, r.problems.map((p) => p.k).join(','), r.kinds?.join(' '));
    }
  }));
}
await browser.close(); server.close();
