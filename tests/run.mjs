// Headless checks: builds nothing, serves dist/ on loopback, drives the game through window.kcl.
// Usage: npm run build && npm test            (screenshots land in tests/out/)
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import { serveDist } from './serve.mjs';
import { soundChecks } from './sound.mjs';

const out = path.resolve('tests/out');
fs.mkdirSync(out, { recursive: true });
const server = await serveDist();
const url = server.url;

const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 900, height: 600 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
await page.goto(url);
await page.waitForFunction(() => window.kcl?.ready, null, { timeout: 30000 });

let failed = 0;
const evalIdx = process.argv.indexOf('--eval');
async function check(name, fn) {
  try {
    const r = await page.evaluate(fn);
    const ok = r === true || r?.ok === true;
    if (!ok) failed++;
    console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok && r === true ? '' : ' ' + JSON.stringify(r)}`);
  } catch (e) {
    failed++;
    console.log(`FAIL ${name} ${e}`);
  }
}

// Shared helpers inside the page. Tests run the machine (out of build mode), pause the live loop
// and step the world themselves.
const helpers = () => page.evaluate(() => {
  const { game } = window.kcl;
  window.t = {
    // (poke(): the frame loop, stopped while nothing happens, runs again for what the test does next.)
    reset() { window.kcl.poke(); window.kcl.play(); game.paused = true; game.clear(); },
    run(seconds) { for (let i = 0; i < seconds * 60; i++) game.step(); game.render(); },
    pos(e, i = 0) { const t = e.parts[i].body.translation(); return { x: t.x, y: t.y }; },
    /** How many decals of sprite `name` (view.ts decal()) are on `e`, e.g. t.decals(paper) is 1 once stamped. */
    decals(e, name = 'stamp_ink') { return e.parts.reduce((n, p) => n + (p.removed ? 0 : p.view.children.filter((c) => c.decal === name).length), 0); },
    sane() {
      for (const e of game.entities.values()) for (const p of e.parts) {
        if (p.removed) continue;
        const t = p.body.translation();
        if (!Number.isFinite(t.x) || !Number.isFinite(t.y) || Math.abs(t.x) > 60 || t.y > 3 || t.y < -40) return `${e.def.kind} at ${t.x},${t.y}`;
      }
      return true;
    },
  };
});
await helpers();

if (evalIdx > 0) {
  const code = fs.readFileSync(process.argv[evalIdx + 1], 'utf8');
  console.log(JSON.stringify(await page.evaluate(`(() => { ${code} })()`), null, 1)); await page.evaluate(() => window.kcl.poke()); await page.waitForTimeout(300); await page.screenshot({ path: path.join(out, "eval.png") });
  if (errors.length) console.log(errors);
  await browser.close(); server.close(); process.exit(0);
}

await check('30 random objects dropped in one after another all settle inside the world', () => {
  const { game, pickKinds } = window.kcl;
  t.reset();
  const kinds = [...pickKinds(game, 30), ...pickKinds(game, 30)].slice(0, 30);
  kinds.forEach((kind, i) => { game.add(kind, -6 + (i % 10) * 1.3, -3 - Math.floor(i / 10) * 2); t.run(0.3); });
  t.run(5);
  const s = t.sane();
  return { ok: s === true && kinds.length === 30, sane: s, alive: game.entities.size };
});

await check('switched-on toaster toasts bread and pops it out', () => {
  const { game } = window.kcl;
  t.reset();
  const toaster = game.add('toaster', 0, -0.56);
  const bread = game.add('bread', 0, -1.4);
  t.run(1.5);
  const inSlot = t.pos(bread).y;
  toaster.def.poke(game, toaster);
  t.run(0.5);
  const latched = toaster.state.latched;
  let maxRise = 0;
  for (let i = 0; i < 9 * 60; i++) { game.step(); maxRise = Math.max(maxRise, inSlot - bread.parts[0].body.translation().y); }
  return { ok: latched && bread.state.toast > 0.7 && maxRise > 0.5, latched, toast: bread.state.toast, maxRise, inSlot };
});

await check('switched-off toaster just pops bread out', () => {
  const { game } = window.kcl;
  t.reset();
  const toaster = game.add('toaster', 0, -0.56, { on: false });
  const bread = game.add('bread', 0, -1.4);
  t.run(1.5);
  const y0 = t.pos(bread).y;
  toaster.def.poke(game, toaster);
  let maxRise = 0;
  for (let i = 0; i < 120; i++) { game.step(); maxRise = Math.max(maxRise, y0 - bread.parts[0].body.translation().y); }
  return { ok: !toaster.state.latched && maxRise > 0.5 && bread.state.toast < 0.05, maxRise };
});

await check('balloon rises over a hot toaster and pops', () => {
  const { game } = window.kcl;
  t.reset();
  const toaster = game.add('toaster', 0, -0.56);
  t.run(0.5);
  toaster.def.poke(game, toaster);
  t.run(3);
  if (!toaster.state.latched) return { ok: false, why: 'toaster not heating' };
  const balloon = game.add('balloon', 0, -2.2);
  const y0 = t.pos(balloon).y;
  let minY = y0;
  for (let i = 0; i < 4 * 60 && !balloon.removed; i++) { game.step(); minY = Math.min(minY, balloon.parts[0].body.translation().y); }
  return { ok: y0 - minY > 0.3 || !!balloon.removed, rose: y0 - minY, popped: !!balloon.removed };
});

await check('candle burns a pinned string through', () => {
  const { game } = window.kcl;
  t.reset();
  const candle = game.add('candle', 0, -0.5);
  const string = game.add('string', 0, -1.4);
  game.addPin(t.pos(string, 0));
  game.addPin(t.pos(string, 15));
  t.run(6);
  const gone = string.removed || string.parts.some((p) => p.removed);
  return { ok: gone, removedSegments: string.parts.filter((p) => p.removed).length, lit: candle.state.lit };
});

await check('fan blows out a candle', () => {
  const { game } = window.kcl;
  t.reset();
  const fan = game.add('fan', 2, -0.35);
  const candle = game.add('candle', 0.3, -0.5);
  t.run(2);
  return { ok: !candle.state.lit, lit: candle.state.lit };
});

await check('scissors snip a string', () => {
  const { game } = window.kcl;
  t.reset();
  // Pinned at the pivot, mid-air, with a string pinned straight through the open blades.
  const sc = game.add('scissors', 0, -2);
  game.addPin({ x: 0, y: -2 });
  const s = game.add('string', 1.5, -2);
  game.addPin(t.pos(s, 0));
  game.addPin(t.pos(s, 15));
  t.run(0.05);
  sc.def.poke(game, sc);
  t.run(0.6);
  return { ok: s.removed || s.parts.some((p) => p.removed), removed: s.parts.filter((p) => p.removed).length };
});

await check('strokes weld, pinned shelf holds a marble, one-legged stool falls', () => {
  const { game, makeStroke } = window.kcl;
  t.reset();
  // Shelf pinned twice, high up.
  const shelf = makeStroke(game, [{ x: -2, y: -3 }, { x: 0, y: -3 }]);
  game.addPin({ x: -1.8, y: -3 }); game.addPin({ x: -0.2, y: -3 });
  const marble = game.add('marble', -1, -3.5);
  // Stool: seat plus one leg in the middle; welded, it should tip over.
  const seat = makeStroke(game, [{ x: 2, y: -1.2 }, { x: 3, y: -1.2 }], true);
  const leg = makeStroke(game, [{ x: 2.35, y: -1.2 }, { x: 2.35, y: -0.08 }], true);
  t.run(4);
  const welded = leg.state.welds.length === 1;
  const shelfY = t.pos(shelf).y, marbleY = t.pos(marble).y;
  const seatTilt = Math.abs(seat.parts[0].body.rotation());
  return { ok: welded && Math.abs(shelfY + 3) < 0.05 && marbleY < -3 && seatTilt > 0.5, welded, shelfY, marbleY, seatTilt };
});

await check('snapshot round trip keeps everything', () => {
  const { game, makeStroke } = window.kcl;
  t.reset();
  const toaster = game.add('toaster', 0, -0.56, { on: false });
  makeStroke(game, [{ x: -3, y: -2 }, { x: -1, y: -1.5 }]);
  const pin = game.addPin({ x: -2.9, y: -1.98 });
  if (!pin) return { ok: false, why: 'pin missed the stroke' };
  t.run(1);
  const s = JSON.parse(JSON.stringify(game.save()));
  const before = { n: game.entities.size, pins: game.pins.length, x: t.pos(toaster).x };
  game.load(s);
  const toaster2 = [...game.entities.values()].find((e) => e.def.kind === 'toaster');
  const after = { n: game.entities.size, pins: game.pins.length, on: toaster2.state.on, x: t.pos(toaster2).x };
  t.run(0.5);
  return { ok: after.n === before.n && after.pins === before.pins && after.on === false && Math.abs(after.x - before.x) < 0.1 && t.sane() === true, before, after };
});

await check('a domino in a running toaster scorches, then burns on the second go', () => {
  const { game } = window.kcl;
  t.reset();
  const T = game.add('toaster', 0, -0.56);
  const d = game.add('domino', 0.4, -2);
  T.def.catchRelease(game, T, d); t.run(1); T.def.poke(game, T); t.run(6.5);
  const once = { scorch: d.state.scorch, burning: d.removed || d.parts[0].burn > 0 };
  d.parts[0].body.setTranslation({ x: 0.2, y: -2 }, true); T.def.catchRelease(game, T, d); t.run(1); T.def.poke(game, T); t.run(6);
  const twice = d.removed || d.parts[0].burn > 0;
  return { ok: once.scorch > 0.6 && !once.burning && twice, once, twice };
});

await check('scissors in a running toaster short it: its switch trips, scissors fly', () => {
  const { game } = window.kcl;
  t.reset();
  const T = game.add('toaster', 0, -0.56);
  const sc = game.add('scissors', 0.3, -2.2);
  T.def.catchRelease(game, T, sc); t.run(1); T.def.poke(game, T); t.run(0.6);
  const y = sc.parts[0].body.translation().y;
  return { ok: !T.state.on && !T.state.latched && y < -2, on: T.state.on, y };
});

await check('build mode: Stop puts back exactly the built machine; things let go settle on the floor or a shelf', () => {
  const { game, restore, play, stop, buildRelease, makeStroke } = window.kcl;
  restore({ v: 1, entities: [], pins: [] });
  makeStroke(game, [{ x: -3, y: -2.5 }, { x: -1.5, y: -1.8 }]);
  makeStroke(game, [{ x: 0.5, y: -4.5 }, { x: 2.5, y: -4.5 }]);
  const marble = game.add('marble', -2.8, -3.2); buildRelease(game, [marble], marble, marble.parts[0]);
  const toaster = game.add('toaster', 3.5, -2); buildRelease(game, [toaster], toaster, toaster.parts[0]);
  const kettle = game.add('kettle', 1.5, -6); buildRelease(game, [kettle], kettle, kettle.parts[0]);
  const ys = [toaster, kettle].map((e) => +e.parts[0].body.translation().y.toFixed(2));
  const rests = Math.abs(ys[0] + 0.56) < 0.05 && ys[1] < -4.6 && ys[1] > -5.2;
  const at = () => JSON.stringify([...game.entities.values()].map((e) => [e.id, e.def.kind, e.parts.map((p) => p.removed ? null : [p.body.translation().x.toFixed(5), p.body.translation().y.toFixed(5), p.body.rotation().toFixed(5)])]));
  const built = at();
  play(); game.paused = true;
  for (let i = 0; i < 180; i++) game.step();
  const moved = at() !== built;
  stop();
  const back = at() === built && game.building;
  return { ok: rests && moved && back, rests, moved, back, ys };
});

// Per-object checks: tests/objects/<kind>.mjs exports `checks`, a list of { name, fn } where fn runs
// in the page like the checks above (window.kcl, t.reset/run/pos/sane) and returns true or { ok, ... }.
for (const f of fs.readdirSync('tests/objects').filter((f) => f.endsWith('.mjs')).sort()) {
  const { checks } = await import(path.resolve('tests/objects', f));
  // A fresh page per object, so leftovers from earlier checks (sleeping bodies, ids) can't change results.
  // (Storage cleared after the page's own autosave on its way out, too.)
  await page.evaluate(() => { localStorage.clear(); window.addEventListener('pagehide', () => localStorage.clear()); });
  await page.reload();
  await page.waitForFunction(() => window.kcl?.ready, null, { timeout: 30000 });
  await helpers();
  for (const c of checks) await check(`${f.slice(0, -4)}: ${c.name}`, c.fn);
}

// Real input through the browser: draw with the mouse, drag an object, tap to poke.
await page.evaluate(() => { const { game } = window.kcl; t.reset(); game.paused = false; window.kcl.cam.x = 0; window.kcl.cam.y = -2; window.kcl.cam.zoom = 1; });
await page.waitForTimeout(100);
const scr = (x, y) => page.evaluate(([x, y]) => { const c = window.kcl.cam; const s = c.scale(); return [innerWidth / 2 + (x - c.x) * s, innerHeight / 2 + (y - c.y) * s]; }, [x, y]);
{
  const [ax, ay] = await scr(-2, -2.5), [bx, by] = await scr(1, -2.5);
  await page.mouse.move(ax, ay); await page.mouse.down();
  for (let i = 1; i <= 10; i++) await page.mouse.move(ax + (bx - ax) * i / 10, ay + (by - ay) * i / 10);
  await page.mouse.up();
  const drew = await page.evaluate(() => [...window.kcl.game.entities.values()].some((e) => e.def.kind === 'stroke'));
  console.log(`${drew ? 'PASS' : 'FAIL'} mouse draws a stroke`); if (!drew) failed++;

  await page.evaluate(() => { window.kcl.game.add('marble', 3, -0.2); });
  await page.waitForTimeout(500);
  const [mx, my] = await scr(3, -0.15), [tx, ty] = await scr(3, -3);
  await page.mouse.move(mx, my); await page.mouse.down();
  for (let i = 1; i <= 10; i++) { await page.mouse.move(mx, my + (ty - my) * i / 10); await page.waitForTimeout(30); }
  await page.waitForTimeout(300);
  const lifted = await page.evaluate(() => { const m = [...window.kcl.game.entities.values()].find((e) => e.def.kind === 'marble'); return m.parts[0].body.translation().y; });
  await page.mouse.up();
  console.log(`${lifted < -2 ? 'PASS' : 'FAIL'} mouse drags a marble up (y=${lifted.toFixed(2)})`); if (!(lifted < -2)) failed++;

  await page.evaluate(() => { const g = window.kcl.game; g.add('candle', -4, -0.5); });
  await page.waitForTimeout(800);
  const [cx, cy] = await scr(-4, -0.1);
  await page.mouse.click(cx, cy);
  const out = await page.evaluate(() => !([...window.kcl.game.entities.values()].find((e) => e.def.kind === 'candle').state.lit));
  console.log(`${out ? 'PASS' : 'FAIL'} tap blows out the candle`); if (!out) failed++;
  // A slow press that doesn't move the candle counts as a tap; a slow press that carries it doesn't.
  await page.evaluate(() => { const c = [...window.kcl.game.entities.values()].find((e) => e.def.kind === 'candle'); c.state.lit = true; });
  await page.mouse.move(cx, cy); await page.mouse.down(); await page.waitForTimeout(800); await page.mouse.up();
  const slow = await page.evaluate(() => !([...window.kcl.game.entities.values()].find((e) => e.def.kind === 'candle').state.lit));
  console.log(`${slow ? 'PASS' : 'FAIL'} a slow press on the candle blows it out too`); if (!slow) failed++;
  await page.evaluate(() => { const c = [...window.kcl.game.entities.values()].find((e) => e.def.kind === 'candle'); c.state.lit = true; });
  await page.mouse.move(cx, cy); await page.mouse.down();
  for (let i = 1; i <= 10; i++) { await page.mouse.move(cx + i * 8, cy); await page.waitForTimeout(60); }
  await page.mouse.up();
  const carried = await page.evaluate(() => [...window.kcl.game.entities.values()].find((e) => e.def.kind === 'candle').state.lit);
  console.log(`${carried ? 'PASS' : 'FAIL'} carrying the candle for a moment doesn't blow it out`); if (!carried) failed++;
  // Zoomed in, a slow careful 20 px nudge of a domino stays a drag (no poke shove).
  await page.evaluate(() => { const { game, cam } = window.kcl; t.reset(); game.paused = false; window.D = game.add('domino', 0, -0.4); cam.x = 0; cam.y = -0.6; cam.zoom = 2.5; });
  await page.waitForTimeout(800);
  { const [dx, dy] = await scr(0, -0.4);
    await page.mouse.move(dx, dy); await page.mouse.down();
    for (let i = 1; i <= 10; i++) { await page.mouse.move(dx + i * 2, dy); await page.waitForTimeout(70); }
    await page.mouse.up(); await page.waitForTimeout(600);
    const r = await page.evaluate(() => ({ x: D.parts[0].body.translation().x, a: D.parts[0].body.rotation() }));
    const ok = r.x > 0 && Math.abs(r.a) < 0.3;
    console.log(`${ok ? 'PASS' : 'FAIL'} a slow nudge while zoomed in moves a domino instead of shoving it ${ok ? '' : JSON.stringify(r)}`); if (!ok) failed++;
    await page.evaluate(() => { window.kcl.cam.zoom = 1; }); }
}

// Hidden guides (assists.ts), through real mouse input.
async function drag(from, path, holdMs = 400) {
  let [mx, my] = await scr(from.x, from.y);
  await page.mouse.move(mx, my); await page.mouse.down();
  for (const w of path) {
    const [tx, ty] = await scr(w.x, w.y);
    for (let i = 1; i <= 12; i++) { await page.mouse.move(mx + (tx - mx) * i / 12, my + (ty - my) * i / 12); await page.waitForTimeout(25); }
    mx = tx; my = ty;
  }
  await page.waitForTimeout(holdMs);
}
const pass = (ok, name, info) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok ? '' : ' ' + JSON.stringify(info)}`); if (!ok) failed++; };
{
  await page.evaluate(() => { t.reset(); window.kcl.game.paused = false; window.T = window.kcl.game.add('toaster', 0, -0.56); window.B = window.kcl.game.add('bread', 3, -0.4); });
  await page.waitForTimeout(800);
  const b = await page.evaluate(() => B.parts[0].body.translation());
  // Grabbed by its edge, carried over and let go a bit to the side of the slot.
  await drag({ x: b.x + 0.28, y: b.y }, [{ x: 3.3, y: -3 }, { x: 0.6, y: -3 }, { x: 0.6, y: -2 }]);
  const angle = await page.evaluate(() => B.parts[0].body.rotation());
  await page.mouse.up(); await page.waitForTimeout(1500);
  const r = await page.evaluate(() => ({ y: B.parts[0].body.translation().y, inSlot: window.kcl.game.inSensor(T.rt.slot).some((s) => s.entity === B) }));
  pass(Math.abs(angle) < 0.1, 'a dragged slice keeps its angle', { angle });
  pass(r.inSlot, 'bread let go near the toaster drops into the slot', r);
}
{
  const r = await page.evaluate(() => {
    const { game, makeStroke } = window.kcl;
    t.reset();
    makeStroke(game, [{ x: -1, y: -2 }, { x: 1, y: -2 }]);
    return !!game.addPin({ x: 0, y: -2.25 }, 0.3) && !game.addPin({ x: 0, y: -3 }, 0.3);
  });
  pass(r, 'a tack dropped just off a stroke still pins it');
}
{
  // Built in build mode: the broom keeps the room as built in the rewind slot.
  await page.evaluate(() => { t.reset(); window.kcl.stop(); const g = window.kcl.game; g.clear(); g.add('marble', 0, -1); g.add('domino', 1, -1); window.kcl.makeStroke(g, [{ x: -1, y: -3 }, { x: 1, y: -3 }]); });
  await page.click('button[aria-label="Clear the room"]');
  const kinds = await page.evaluate(() => [...window.kcl.game.entities.values()].map((e) => e.def.kind).sort().join(','));
  pass(kinds === '', 'clear button leaves the starting room, an empty one', { kinds });
  await page.click('button[aria-label="Rewind"]');
  const back = await page.evaluate(() => [...window.kcl.game.entities.values()].map((e) => e.def.kind).sort().join(','));
  pass(back === 'domino,marble,stroke', 'rewind brings the cleared room back', { back });
}

{
  // A toaster lying upside down stands up when dragged.
  await page.evaluate(() => { t.reset(); const g = window.kcl.game; g.paused = false; window.T = g.add('toaster', 0, -0.7); T.parts.forEach((p) => p.body.setRotation(Math.PI, true)); });
  await page.waitForTimeout(1000);
  const tp = await page.evaluate(() => ({ a: T.parts[0].body.rotation(), ...T.parts[0].body.translation() }));
  await drag({ x: tp.x, y: tp.y }, [{ x: tp.x + 1, y: tp.y - 1 }, { x: tp.x + 2, y: -0.8 }], 800);
  const held = await page.evaluate(() => { const m = window.kcl.input.mode; return m.kind === 'drag' ? (m.part.tag ?? m.entity.def.kind) + (m.free ? ' free' : '') : m.kind; });
  await page.mouse.up(); await page.waitForTimeout(1500);
  const a = await page.evaluate(() => { const a = T.parts[0].body.rotation(); return Math.atan2(Math.sin(a), Math.cos(a)); });
  pass(Math.abs(tp.a) > 1 && Math.abs(a) < 0.1, 'an upside-down toaster stands up when dragged', { before: tp.a, after: a, held });
}
{
  // A click on (or just beside) the toaster's switch flips it; a click on its body pushes the lever.
  await page.evaluate(() => { t.reset(); const g = window.kcl.game; g.paused = false; window.T = g.add('toaster', 0.5, -0.56); });
  await page.waitForTimeout(800);
  const sw = await page.evaluate(() => window.kcl.game.localToWorld(T.parts[0], { x: -0.46, y: 0.22 }));
  let [x, y] = await scr(sw.x - 0.2, sw.y + 0.1);
  await page.mouse.click(x, y); await page.waitForTimeout(300);
  const off = await page.evaluate(() => ({ on: T.state.on, press: T.state.press }));
  [x, y] = await scr(sw.x + 0.05, sw.y);
  await page.mouse.click(x, y); await page.waitForTimeout(300);
  const on = await page.evaluate(() => ({ on: T.state.on, press: T.state.press }));
  [x, y] = await scr(sw.x + 0.9, sw.y - 0.3);
  await page.mouse.click(x, y); await page.waitForTimeout(100);
  const lever = await page.evaluate(() => ({ on: T.state.on, press: T.state.press, latched: T.state.latched }));
  pass(!off.on && !off.press && on.on && !on.press && lever.on && (lever.press > 0 || lever.latched), 'a click on the toaster switch flips it, one on its body pushes the lever', { off, on, lever });
}
{
  // Mouse: holding still just off a book doesn't take it (that is for fingers, clumsy grab-off-object):
  // a quick stroke from there draws, and so does a held one; let go without moving, nothing happens.
  await page.evaluate(() => { t.reset(); window.kcl.stop(); const g = window.kcl.game; g.clear(); window.B = g.add('book', 0, -0.15); window.kcl.buildRelease(g, [B], B, B.parts[0]); });
  const b = await page.evaluate(() => B.parts[0].body.translation()), s = await page.evaluate(() => window.kcl.cam.scale());
  const [bx, by] = await scr(b.x - 0.55, b.y);
  const state = () => page.evaluate(() => ({ x: +B.parts[0].body.translation().x.toFixed(3), strokes: [...window.kcl.game.entities.values()].filter((e) => e.def.kind === 'stroke').length, mode: window.kcl.input.mode.kind }));
  await page.mouse.move(bx - 70, by - 60); await page.mouse.down();
  for (let i = 1; i <= 8; i++) { await page.mouse.move(bx - 70 - i * 15, by - 60 - i * 10); await page.waitForTimeout(20); }
  await page.mouse.up(); await page.waitForTimeout(200);
  const drawn = await state();
  await page.mouse.move(bx - 70, by - 10); await page.mouse.down(); await page.waitForTimeout(450);
  const held = await state();
  await page.mouse.up(); await page.waitForTimeout(200);
  const lifted = await state();
  await page.mouse.move(bx - 70, by - 10); await page.mouse.down(); await page.waitForTimeout(450);
  for (let i = 1; i <= 8; i++) { await page.mouse.move(bx - 70 - i * 15, by - 10); await page.waitForTimeout(20); }
  await page.mouse.up(); await page.waitForTimeout(200);
  const dragged = await state();
  pass(drawn.strokes === 1 && drawn.x === +b.x.toFixed(3) && held.mode === 'draw' && lifted.x === drawn.x && lifted.strokes === 1 && dragged.x === drawn.x && dragged.strokes === 2,
    'a mouse held just off a book draws, quick or held, and leaves the book alone', { b: b.x, s, held, lifted, dragged, drawn });
}
// Long-pressing a Polaroid with a real touch deletes it; a short tap restores it.
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const tp = await ctx.newPage();
  await tp.goto(url);
  await tp.waitForFunction(() => window.kcl?.ready, null, { timeout: 30000 });
  await tp.evaluate(() => localStorage.removeItem('kcl-photos'));
  await tp.click('button[aria-label="Snapshot"]'); await tp.waitForTimeout(500);
  await tp.click('button[aria-label="Snapshot"]'); await tp.waitForTimeout(500);
  const cdp = await ctx.newCDPSession(tp);
  const box = await tp.locator('.photo:not(.rewind)').first().boundingBox();
  const pt = (dx) => [{ x: box.x + box.width / 2 + dx, y: box.y + box.height / 2, id: 1, radiusX: 11, radiusY: 11 }];
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pt(0) });
  for (let i = 1; i <= 5; i++) { await tp.waitForTimeout(150); await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pt(i % 2 ? 4 : -4) }); }
  await tp.waitForTimeout(400);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await tp.waitForTimeout(300);
  const left = await tp.locator('.photo:not(.rewind)').count();
  pass(left === 1, 'long-pressing a snapshot with a wobbly finger deletes it', { left });
  // A new snapshot lands at the end of the strip: it scrolls there.
  for (let i = 0; i < 9; i++) { await tp.click('button[aria-label="Snapshot"]'); await tp.waitForTimeout(300); }
  await tp.waitForTimeout(800);
  const last = await tp.locator('.photo:not(.rewind)').last().boundingBox();
  pass(last && last.x + last.width <= 390 + 1 && last.x >= 0, 'a new snapshot scrolls into view', { last });
  await ctx.close();
}

// Touch near a book: a finger resting still 60 px off it takes it (hold), a slow, careful stroke
// from there draws (30 px/s for 600 ms, then on; positions follow the clock, so a slow machine
// sends fewer moves, never a pause).
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const tp = await ctx.newPage();
  tp.on('pageerror', (e) => errors.push(String(e)));
  await tp.goto(url);
  await tp.waitForFunction(() => window.kcl?.ready, null, { timeout: 30000 });
  const cdp = await ctx.newCDPSession(tp);
  const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1, radiusX: 11, radiusY: 11 }] });
  const state = () => tp.evaluate(() => ({ x: +B.parts[0].body.translation().x.toFixed(3), strokes: [...window.kcl.game.entities.values()].filter((e) => e.def.kind === 'stroke').length, mode: window.kcl.input.mode.kind }));
  const [x0, y0] = await tp.evaluate(() => {
    const { game, cam } = window.kcl; game.clear(); cam.x = 0; cam.y = -2.6;
    window.B = game.add('book', 1.5, -0.15); window.kcl.buildRelease(game, [B], B, B.parts[0]);
    const s = cam.scale(), t = B.parts[0].body.translation();
    return [innerWidth / 2 + (t.x - 0.55 - cam.x) * s - 60, innerHeight / 2 + (t.y - cam.y) * s - 10];
  });
  const before = await state();
  await touch('touchStart', x0, y0); await tp.waitForTimeout(450);
  const held = await state();
  await touch('touchEnd'); await tp.waitForTimeout(200);
  await touch('touchStart', x0, y0);
  const T0 = Date.now();
  for (let dt = 0; dt < 600; dt = Date.now() - T0) { await touch('touchMove', x0 - 0.03 * dt, y0 - 0.01 * dt); await tp.waitForTimeout(16); }
  const slow = await state();
  for (let i = 1; i <= 10; i++) { await touch('touchMove', x0 - 18 - i * 12, y0 - 6 - i * 10); await tp.waitForTimeout(16); }
  await touch('touchEnd'); await tp.waitForTimeout(200);
  const drawn = await state();
  pass(held.mode === 'drag' && slow.mode === 'draw' && drawn.strokes === 1 && drawn.x === before.x,
    'touch: a finger resting just off a book takes it, a slow stroke from there draws and leaves it', { before, held, slow, drawn });
  await ctx.close();
}

// App: the loading screen goes once the game is up, Chrome can install it, and after one visit it
// starts offline (the service worker, which the page skips under navigator.webdriver: here it is unset).
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  await ctx.addInitScript(() => Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false }));
  const tp = await ctx.newPage();
  tp.on('pageerror', (e) => errors.push(String(e)));
  await tp.goto(url);
  const loading = await tp.locator('.loading').count();
  await tp.waitForFunction(() => window.kcl?.ready, null, { timeout: 30000 });
  await tp.waitForFunction(() => !document.querySelector('.loading'), null, { timeout: 5000 }).catch(() => {});
  const gone = await tp.locator('.loading').count() === 0;
  await tp.evaluate(() => navigator.serviceWorker.ready);
  const cdp = await ctx.newCDPSession(tp);
  const { installabilityErrors } = await cdp.send('Page.getInstallabilityErrors');
  await ctx.setOffline(true);
  await tp.reload();
  const offline = await tp.waitForFunction(() => window.kcl?.ready, null, { timeout: 30000 }).then(() => true, () => false);
  pass(loading === 1 && gone && !installabilityErrors.length && offline,
    'the loading screen goes once the game is up, it can be installed as an app, and it starts offline after one visit', { loading, gone, installabilityErrors, offline });
  await ctx.close();
}

// Battery: build mode left alone draws no frames (the frame loop stops), and the first touch after
// that draws at once and takes the book it lands on.
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const tp = await ctx.newPage();
  tp.on('pageerror', (e) => errors.push(String(e)));
  await tp.goto(url);
  await tp.waitForFunction(() => window.kcl?.ready, null, { timeout: 30000 });
  const cdp = await ctx.newCDPSession(tp);
  const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1, radiusX: 11, radiusY: 11 }] });
  const [x0, y0] = await tp.evaluate(() => {
    const { game, cam, app } = window.kcl; game.clear(); cam.x = 0; cam.y = -2.6;
    window.B = game.add('book', 0, -0.15); window.kcl.buildRelease(game, [B], B, B.parts[0]);
    const render = app.render.bind(app);
    window.F = 0;
    app.render = () => { window.F++; render(); };
    window.kcl.poke();
    const s = cam.scale(), t = B.parts[0].body.translation();
    return [innerWidth / 2 + (t.x - cam.x) * s, innerHeight / 2 + (t.y - cam.y) * s];
  });
  await tp.waitForTimeout(1000);
  const f0 = await tp.evaluate(() => window.F);
  await tp.waitForTimeout(2000);
  const idle = await tp.evaluate(() => ({ frames: window.F, ticking: window.kcl.app.ticker.started }));
  await touch('touchStart', x0, y0); await tp.waitForTimeout(100);
  const down = await tp.evaluate(() => ({ frames: window.F, mode: window.kcl.input.mode.kind }));
  for (let i = 1; i <= 10; i++) { await touch('touchMove', x0 + i * 10, y0); await tp.waitForTimeout(16); }
  await touch('touchEnd'); await tp.waitForTimeout(300);
  const x = await tp.evaluate(() => B.parts[0].body.translation().x);
  pass(idle.frames === f0 && !idle.ticking && down.frames > idle.frames && down.mode === 'drag' && x > 0.5,
    'build mode left alone for 2 s draws no frames; a touch after that draws and drags the book', { f0, idle, down, x });
  await ctx.close();
}

await soundChecks({ page, browser, url, check, pass, out, helpers });
await helpers();

// A picture of a busy scene for a human to look at.
await page.evaluate(() => {
  const { game, makeStroke, cam } = window.kcl;
  t.reset();
  const toaster = game.add('toaster', 0, -0.56);
  game.add('bread', 0, -1.4);
  const fan = game.add('fan', 4.2, -0.35);
  game.add('candle', -2, -0.5);
  game.add('balloon', 0.2, -3);
  makeStroke(game, [{ x: -5, y: -3 }, { x: -2.5, y: -2.2 }]);
  game.addPin({ x: -4.8, y: -2.95 }); game.addPin({ x: -2.7, y: -2.27 });
  for (let i = 0; i < 6; i++) game.add('domino', -4.6 + i * 0.35, -3.6);
  game.add('marble', -4.9, -3.4);
  game.add('scissors', 6.5, -0.25);
  game.add('string', 6.5, -2);
  t.run(1.5);
  toaster.def.poke(game, toaster);
  t.run(2);
  cam.x = -0.5; cam.y = -2.6; cam.zoom = 0.85;
  game.render();
});
await page.waitForTimeout(500);
await page.screenshot({ path: path.join(out, 'scene.png') });

// Fresh start on a phone-sized screen.
const phone = await browser.newPage({ viewport: { width: 390, height: 780 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
phone.on('pageerror', (e) => errors.push(String(e)));
await phone.goto(url);
await phone.waitForFunction(() => window.kcl?.ready, null, { timeout: 30000 });
await phone.waitForTimeout(1500);
await phone.screenshot({ path: path.join(out, 'phone.png') });

if (errors.length) { failed++; console.log('FAIL page errors:', errors.slice(0, 5)); }
await browser.close();
server.close();
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
