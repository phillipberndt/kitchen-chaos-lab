// Sleep census: every dispensable kind alone on the floor (upright, and turned over by 1.3 rad and
// by pi), left alone 10 s, then watched 2 s more: which parts are awake all that time, how fast
// they move and how often their velocity flips sign (vibration). Switched off, unlit, untouched; a
// fresh page per setup, like the fuzzer. Build first (`npx vite build --minify false`), run from
// the repo root:
//
//     node tests/fuzz/census.mjs            # every kind
//     node tests/fuzz/census.mjs pan lamp   # some kinds
//     node tests/fuzz/census.mjs --tacked   # also each kind on a stroke held by one tack
import { chromium } from 'playwright';
import { serveDist } from '../serve.mjs';

const args = process.argv.slice(2), tacked = args.includes('--tacked');
const only = args.filter((a) => !a.startsWith('--'));
const server = await serveDist();
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });

async function freshPage() {
  const page = await browser.newPage({ viewport: { width: 900, height: 600 } });
  await page.addInitScript(() => { window.requestAnimationFrame = () => 0; });
  await page.goto(server.url);
  await page.waitForFunction(() => window.kcl?.ready, null, { timeout: 30000, polling: 100 });
  return page;
}

function setupRun([kind, turn, onStroke]) {
  const { game, makeStroke } = window.kcl;
  window.kcl.play(); game.paused = true; game.clear();
  let y = -0.8;
  if (onStroke) {
    makeStroke(game, [{ x: -2, y: -2 }, { x: 0, y: -2 }, { x: 2, y: -2 }]);
    game.addPin({ x: -1.6, y: -2 }, 0.3);
    y = -2.9;
  }
  const e = game.add(kind, 0, y, { on: false });
  if (turn) for (const p of e.parts) p.body.setRotation(p.body.rotation() + turn, true);
  for (let k = 0; k < 600; k++) game.step();
  const parts = [];
  for (const q of game.entities.values()) q.parts.forEach((p, i) => { if (!p.removed) parts.push({ q, p, i, flips: 0, lv: null, s: 0, awake: 0 }); });
  const t0 = performance.now();
  for (let k = 0; k < 120; k++) {
    game.step();
    for (const r of parts) {
      const v = r.p.body.linvel();
      r.s += Math.hypot(v.x, v.y) / 120;
      if (r.lv && v.x * r.lv.x + v.y * r.lv.y < 0) r.flips++;
      r.lv = { x: v.x, y: v.y };
      if (!r.p.body.isSleeping()) r.awake++;
    }
  }
  const awake = parts.filter((r) => r.awake === 120);
  return { kind, turn: +turn.toFixed(2), onStroke, parts: parts.length, awake: awake.length, ms: +((performance.now() - t0) / 120).toFixed(3),
    who: awake.map((r) => `${r.q.def.kind}.${r.p.tag ?? r.i} v${r.s.toFixed(2)} f${(r.flips / 2).toFixed(0)}`).join(' ') };
}

const first = await freshPage();
const kinds = only.length ? only : await first.evaluate(() => [...window.kcl.registry.values()].filter((d) => d.dispensable !== false).map((d) => d.kind).sort());
await first.close();
const setups = [];
for (const kind of kinds) for (const turn of [0, 1.3, Math.PI]) for (const onStroke of tacked ? [false, true] : [false]) setups.push([kind, turn, onStroke]);
const rows = [];
let next = 0;
await Promise.all(Array.from({ length: 8 }, async () => {
  while (next < setups.length) {
    const i = next++, page = await freshPage();
    rows[i] = await page.evaluate(setupRun, setups[i]);
    await page.close();
  }
}));
let awake = 0, total = 0, jittery = 0;
for (const r of rows) {
  awake += r.awake; total += r.parts;
  if (r.awake) console.log(`${r.kind} turn ${r.turn}${r.onStroke ? ' on tacked stroke' : ''}: ${r.awake}/${r.parts} awake, ${r.ms} ms/step: ${r.who}`);
  if (/ f([5-9]|\d\d)/.test(r.who)) jittery++;
}
console.log(`census: ${rows.length} setups, ${awake}/${total} parts awake after 10 s, ${jittery} setups vibrating (>=5 flips/s)`);
await browser.close(); server.close();
