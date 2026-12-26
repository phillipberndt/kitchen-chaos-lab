// Clumsy-player playtests: build small machines from given objects with sloppy touch input on a
// phone-sized screen, many times with different random sloppiness, and report how often each
// works. A scenario that fails often points at a UX problem, not a player problem.
//
// Usage: npm run build && node tests/clumsy.mjs [--seeds N] [--only name[,name...]] [--shots]
//   --shots: screenshot every failed run to tests/out/clumsy-<scenario>-<seed>.png; -v: steps of failed runs
//
// Each scenario: setup() runs in the page and places objects (window.S holds named entities);
// play(p) drives a finger through p; goal() runs in the page and says whether the machine worked.
// Setup happens in build mode; then the harness presses play, so play(p) works with a running
// machine, unless the scenario sets `build: true` and presses play itself (p.play()).
// p.expect(label, pageFn) records intermediate checks, so the report says which step went wrong.
// The harness runs the page's clock and frames (see run()), so a seed plays the same way on any
// machine, however loaded: compare runs seed by seed.
import { chromium } from 'playwright';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { serveDist } from './serve.mjs';

const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const SEEDS = +arg('--seeds', 8), ONLY = arg('--only', null), SHOTS = process.argv.includes('--shots'), VERBOSE = process.argv.includes('-v');
const out = path.resolve('tests/out');
fs.mkdirSync(out, { recursive: true });

// --- sloppiness ----------------------------------------------------------------------------------
/** How sloppy the finger is: aim error at touch-down (px), drop error (world units), path wobble (px). */
const SLOP = { aimPx: 10, dropErr: 0.3, wobblePx: 6 };
/** One physics step (the game's STEP), in ms. */
const STEP_MS = 1000 / 60;

function rng(seed) {
  let a = seed * 2654435761 >>> 0;
  const r = () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  r.pm = (m) => (r() * 2 - 1) * m;
  r.disc = (m) => { const a = r() * Math.PI * 2, d = Math.sqrt(r()) * m; return [Math.cos(a) * d, Math.sin(a) * d]; };
  return r;
}

class Player {
  /** clock: { origin, now }, the page's performance.timeOrigin and its clock (ms), which only wait() advances. */
  constructor(page, cdp, r, clock) { this.page = page; this.cdp = cdp; this.r = r; this.checks = []; this.clock = clock; this.due = 0; }
  /**
   * Sends a touch event stamped with the page's clock (see run()) and waits until the page has
   * handled it, so it is in before the next frame and not merged with the next move. (CDP may
   * answer for a move before the page has it.) A move to where the finger is sends no event.
   */
  async touch(type, x, y) {
    const event = type !== 'touchMove' || x !== this.x || y !== this.y;
    this.x = x; this.y = y;
    if (type === 'touchStart') this.sent = 0;
    await this.cdp.send('Input.dispatchTouchEvent', { type, timestamp: (this.clock.origin + this.clock.now) / 1000, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1, radiusX: 11, radiusY: 11 }] });
    if (event) await this.page.evaluate((n) => window.__handled(n), ++this.sent);
  }
  /** World point -> screen point. */
  scr(w) { return this.page.evaluate(({ x, y }) => { const c = window.kcl.cam, s = c.scale(); return [innerWidth / 2 + (x - c.x) * s, innerHeight / 2 + (y - c.y) * s]; }, w); }
  /** Evaluates fn in the page (a world point, usually from S). */
  at(fn) { return this.page.evaluate(fn); }
  /**
   * Lets `ms` pass on the page's clock: as many frames, each with one physics step while the
   * machine runs, as a phone that keeps up runs in that time. However slow the machine, the page
   * goes through the same frames and sees the same times, only later.
   */
  async wait(ms) {
    this.due += ms / STEP_MS;
    const n = Math.floor(this.due + 1e-9);
    this.due -= n;
    if (n) this.clock.now = await this.page.evaluate((n) => window.__frames(n), n);
  }
  /** Finger pacing: the same as wait. */
  sleep(ms) { return this.wait(ms); }

  async path(x0, y0, x1, y1) {
    const n = 8 + Math.floor(this.r() * 10), bow = this.r.pm(30);
    for (let i = 1; i <= n; i++) {
      const t = i / n, nx = -(y1 - y0), ny = x1 - x0, L = Math.hypot(nx, ny) || 1;
      const b = Math.sin(Math.PI * t) * bow, j = i < n ? this.r.pm(SLOP.wobblePx) : 0;
      await this.touch('touchMove', x0 + (x1 - x0) * t + (nx / L) * b + j, y0 + (y1 - y0) * t + (ny / L) * b + j);
      await this.sleep(12 + this.r() * 25);
    }
  }
  /** Touch near `from`, drag to near `to` (world points), hold a moment, let go. */
  async drag(from, to, { dropErr = SLOP.dropErr } = {}) {
    const [ax, ay] = await this.scr(from), [ox, oy] = this.r.disc(SLOP.aimPx);
    const [bx, by] = await this.scr({ x: to.x + this.r.pm(dropErr), y: to.y + this.r.pm(dropErr * 0.7) });
    await this.touch('touchStart', ax + ox, ay + oy);
    await this.note('drag hit');
    await this.sleep(40 + this.r() * 60);
    await this.path(ax + ox, ay + oy, bx + ox, by + oy);
    await this.sleep(80 + this.r() * 350);
    await this.touch('touchEnd');
    await this.sleep(150);
  }
  async tap(w) {
    const [x, y] = await this.scr(w), [ox, oy] = this.r.disc(SLOP.aimPx);
    await this.touch('touchStart', x + ox, y + oy);
    await this.note('tap hit');
    await this.sleep(50 + this.r() * 120);
    if (this.r() < 0.5) await this.touch('touchMove', x + ox + this.r.pm(3), y + oy + this.r.pm(3));
    await this.touch('touchEnd');
    await this.sleep(100);
  }
  /**
   * Draws through world points with a shaky hand. It sets off from where it landed (not back
   * towards the exact first point, which looked like a finger at rest), and with no pause.
   */
  async draw(points) {
    const s = await Promise.all(points.map((p) => this.scr(p)));
    s[0] = [s[0][0] + this.r.pm(SLOP.aimPx), s[0][1] + this.r.pm(SLOP.aimPx)];
    await this.touch('touchStart', s[0][0], s[0][1]);
    for (let i = 1; i < s.length; i++) await this.path(s[i - 1][0], s[i - 1][1], s[i][0] + (i < s.length - 1 ? 0 : this.r.pm(SLOP.aimPx)), s[i][1]);
    await this.touch('touchEnd');
    await this.sleep(150);
  }
  /**
   * Fingers `f` ({ id: [x, y] } screen points, all fingers now down) after a change: sends them as
   * one touch event, as touch() does for one finger, and waits for `n` pointer events.
   */
  async fingers(type, f, n) {
    if (type === 'touchStart') this.sent = 0;
    await this.cdp.send('Input.dispatchTouchEvent', { type, timestamp: (this.clock.origin + this.clock.now) / 1000, touchPoints: Object.entries(f).map(([id, [x, y]]) => ({ id: +id, x, y, radiusX: 11 + this.r() * 4, radiusY: 11 + this.r() * 4, force: 0.5 + this.r() * 0.3 })) });
    if (n) await this.page.evaluate((k) => window.__handled(k), (this.sent += n));
  }
  /**
   * A sloppy two-finger pinch around screen point (x, y): the second finger lands `stagger` ms
   * after the first, which has moved `pre` px meanwhile; both spread apart by `spread` px each
   * (negative: pinch in); then they lift `lift` ms apart (0: together; negative: the first one
   * first), the one left moving on a little.
   */
  async pinch(x, y, { stagger = 80, pre = 0, spread = 60, lift = 0 } = {}) {
    const f = { 1: [x - 35 + this.r.pm(10), y + this.r.pm(15)] }, ang = this.r() * Math.PI * 2;
    await this.fingers('touchStart', f, 1);
    for (let t = 16; t <= stagger; t += 16) {
      await this.wait(16);
      f[1] = [f[1][0] + (Math.cos(ang) * pre * 16) / stagger, f[1][1] + (Math.sin(ang) * pre * 16) / stagger];
      if (pre) await this.fingers('touchMove', f, 1);
    }
    f[2] = [x + 35 + this.r.pm(10), y + this.r.pm(15)];
    await this.fingers('touchStart', f, 1);
    const n = 12 + Math.floor(this.r() * 10);
    for (let i = 0; i < n; i++) {
      await this.wait(12 + this.r() * 10);
      f[1] = [f[1][0] - spread / n + this.r.pm(2), f[1][1] + this.r.pm(2)];
      f[2] = [f[2][0] + spread / n + this.r.pm(2), f[2][1] + this.r.pm(2)];
      await this.fingers('touchMove', f, 2);
    }
    const first = lift < 0 ? 1 : 2, left = 3 - first;
    if (lift) {
      delete f[first];
      await this.fingers('touchEnd', f, 1);
      for (let t = 0; t < Math.abs(lift); t += 16) { await this.wait(16); f[left] = [f[left][0] + this.r.pm(8), f[left][1] + 3]; await this.fingers('touchMove', f, 1); }
    }
    await this.fingers('touchEnd', {}, Object.keys(f).length);
    await this.wait(150);
  }
  /** Takes a thumbtack from the tray and drops it near world point w. */
  async pin(w) {
    const box = await this.page.locator('.pin-tray').boundingBox();
    const [x, y] = await this.scr(w), [ox, oy] = this.r.disc(SLOP.aimPx * 1.5);
    await this.touch('touchStart', box.x + box.width / 2, box.y + box.height / 2);
    await this.path(box.x + box.width / 2, box.y + box.height / 2, x + ox, y + oy);
    await this.sleep(60 + this.r() * 150);
    await this.touch('touchEnd');
    await this.sleep(150);
  }
  /** Holds a finger on world point w for `ms` (a long press), wobbling a little. */
  async press(w, ms = 700) {
    const [x, y] = await this.scr(w), [ox, oy] = this.r.disc(SLOP.aimPx);
    await this.touch('touchStart', x + ox, y + oy);
    await this.note('press hit');
    for (let t = 0; t < ms; t += 100) { await this.sleep(100); await this.touch('touchMove', x + ox + this.r.pm(6), y + oy + this.r.pm(6)); }
    await this.touch('touchEnd');
    await this.sleep(150);
  }
  /**
   * Puts a finger down at screen point (x, y), holds it there `holdMs` (wobbling a little, less than
   * a tap's slack), then drags to near world point `to` and lets go. holdMs 0: a quick stroke.
   */
  async dragFromScreen(x, y, to, holdMs = 0, { dropErr = SLOP.dropErr } = {}) {
    const [bx, by] = await this.scr({ x: to.x + this.r.pm(dropErr), y: to.y + this.r.pm(dropErr * 0.7) });
    await this.touch('touchStart', x, y);
    for (let t = 0; t < holdMs; t += 60) { await this.sleep(60); await this.touch('touchMove', x + this.r.pm(3), y + this.r.pm(3)); }
    await this.note('drag hit');
    await this.sleep(20 + this.r() * 40);
    await this.path(x, y, bx, by);
    await this.sleep(80 + this.r() * 300);
    await this.touch('touchEnd');
    await this.sleep(150);
  }
  /** Drags what is in slot i of the object column to near world point `to`. */
  async fromSlot(i, to, { dropErr = SLOP.dropErr } = {}) {
    const box = await this.page.locator('.slot').nth(i).boundingBox();
    const [ox, oy] = this.r.disc(SLOP.aimPx), ax = box.x + box.width / 2 + ox, ay = box.y + box.height / 2 + oy;
    const [bx, by] = await this.scr({ x: to.x + this.r.pm(dropErr), y: to.y + this.r.pm(dropErr * 0.7) });
    await this.touch('touchStart', ax, ay);
    await this.sleep(40 + this.r() * 60);
    await this.path(ax, ay, bx, by);
    await this.sleep(80 + this.r() * 350);
    await this.touch('touchEnd');
    await this.sleep(150);
  }
  /** Drags from world point `from` onto slot i of the object column. */
  async toSlot(from, i) {
    const [ax, ay] = await this.scr(from), [ox, oy] = this.r.disc(SLOP.aimPx);
    const box = await this.page.locator('.slot').nth(i).boundingBox();
    await this.touch('touchStart', ax + ox, ay + oy);
    await this.note('drag hit');
    await this.sleep(40 + this.r() * 60);
    await this.path(ax + ox, ay + oy, box.x + box.width / 2 + this.r.pm(12), box.y + box.height / 2 + this.r.pm(12));
    await this.sleep(80 + this.r() * 200);
    await this.touch('touchEnd');
    await this.sleep(150);
  }
  /** Taps a button of the overlay (CSS selector), a little off its middle. */
  async button(sel) {
    const box = await this.page.locator(sel).first().boundingBox();
    const x = box.x + box.width / 2 + this.r.pm(box.width * 0.3), y = box.y + box.height / 2 + this.r.pm(box.height * 0.3);
    await this.touch('touchStart', x, y);
    await this.sleep(60 + this.r() * 80);
    await this.touch('touchEnd');
    await this.sleep(150);
  }
  /** The big button: play, or stop. */
  play() { return this.button('.play'); }
  /** Records what the finger is on right now (for the report). */
  async note(label) {
    this.checks.push([label + ' ' + await this.page.evaluate(() => { const m = window.kcl.input.mode; return m.kind === 'drag' ? `${m.entity.def.kind}${m.part.tag ? '/' + m.part.tag : ''}` : m.kind; }), true]);
  }
  async log(label, fn) { this.checks.push([`${label}=${JSON.stringify(await this.page.evaluate(fn))}`, true]); }
  async expect(label, fn) { const ok = !!(await this.page.evaluate(fn)); this.checks.push([label, ok]); return ok; }
}

// --- scenarios -----------------------------------------------------------------------------------
// World units: toaster 1.6 wide, floor at y = 0 (up is negative). The camera frames x -3.5..3.5.
const main = (e) => e.parts[0].body.translation();
const scenarios = [
  {
    name: 'breakfast',
    idea: 'a toaster that fell over: stand it up, add bread, start it',
    setup: () => {
      const g = window.kcl.game, r = window.R;
      S.toaster = g.add('toaster', 1.2, -0.85);
      S.toaster.parts.forEach((p) => p.body.setRotation(r() < 0.5 ? Math.PI / 2 : Math.PI, true));
      S.bread = g.add('bread', 2.8, -0.4);
    },
    async play(p) {
      await p.wait(1200);
      await p.drag(await p.at(() => S.toaster.parts[0].body.translation()), { x: -0.6, y: -1.0 });
      await p.wait(1000);
      await p.expect('toaster upright', () => Math.abs(Math.sin(S.toaster.parts[0].body.rotation())) < 0.2 && Math.cos(S.toaster.parts[0].body.rotation()) > 0);
      await p.log('toaster x', () => +S.toaster.parts[0].body.translation().x.toFixed(2));
      const t = await p.at(() => S.toaster.parts[0].body.translation());
      await p.drag(await p.at(() => S.bread.parts[0].body.translation()), { x: t.x, y: t.y - 1.6 });
      await p.wait(1200);
      await p.expect('bread in slot', () => window.kcl.game.inSensor(S.toaster.rt.slot).some((s) => s.entity === S.bread));
      await p.tap(await p.at(() => S.toaster.parts.find((q) => q.tag === 'lever').body.translation()));
      await p.wait(500);
      await p.expect('toaster started', () => S.toaster.state.latched);
      await p.wait(9000);
    },
    goal: () => S.bread.state.toast >= 0.9,
  },
  {
    name: 'fork-in-toaster',
    idea: 'stick the scissors into a toaster and start it (it shorts and trips its switch)',
    setup: () => {
      const g = window.kcl.game;
      S.toaster = g.add('toaster', -0.3, -0.56);
      S.scissors = g.add('scissors', 2.3, -0.25);
    },
    async play(p) {
      await p.wait(800);
      const t = await p.at(() => S.toaster.parts[0].body.translation());
      await p.drag(await p.at(() => S.scissors.parts[0].body.translation()), { x: t.x, y: t.y - 1.5 });
      await p.wait(800);
      await p.expect('scissors in slot', () => window.kcl.game.inSensor(S.toaster.rt.slot).some((s) => s.entity === S.scissors));
      await p.tap(await p.at(() => S.toaster.parts.find((q) => q.tag === 'lever').body.translation()));
      await p.wait(800);
    },
    goal: () => !S.toaster.state.on,
  },
  {
    name: 'balloon-lift',
    idea: 'hold a balloon over a running toaster so the hot air lifts it',
    setup: () => {
      const g = window.kcl.game;
      S.toaster = g.add('toaster', -0.5, -0.56);
      S.balloon = g.add('balloon', 2.5, -1.2);
    },
    async play(p) {
      await p.wait(800);
      await p.tap(await p.at(() => S.toaster.parts.find((q) => q.tag === 'lever').body.translation()));
      await p.wait(300);
      await p.expect('toaster started', () => S.toaster.state.latched);
      const t = await p.at(() => S.toaster.parts[0].body.translation());
      await p.drag(await p.at(() => window.kcl.game.localToWorld(S.balloon.parts[0], { x: 0, y: -0.2 })), { x: t.x, y: t.y - 1.8 });
      await p.expect('balloon above toaster', () => { const b = S.balloon.parts[0].body.translation(), t = S.toaster.parts[0].body.translation(); return !S.balloon.removed && Math.abs(b.x - t.x) < 0.8 && b.y < t.y - 1; });
      await p.at(() => { window.__minY = Infinity; window.__iv = setInterval(() => { if (!S.balloon.removed) window.__minY = Math.min(window.__minY, S.balloon.parts[0].body.translation().y); }, 50); });
      await p.wait(1000);
      await p.expect('balloon still there after 1 s', () => !S.balloon.removed);
      await p.wait(3000);
    },
    goal: () => window.__minY < -4,
  },
  {
    name: 'domino-row',
    idea: 'stand five dominoes from a heap up in a row and knock the first one over',
    setup: () => {
      const g = window.kcl.game;
      S.d = [];
      for (let i = 0; i < 5; i++) { const d = g.add('domino', 2.2 + (i % 2) * 0.5, -0.3 - i * 0.25); d.parts[0].body.setRotation(Math.PI / 2 + (i - 2) * 0.3, true); S.d.push(d); }
    },
    async play(p) {
      await p.wait(1500);
      for (let i = 0; i < 5; i++) {
        await p.drag(await p.at(`S.d[${i}].parts[0].body.translation()`), { x: -2.4 + i * 0.55, y: -0.5 }, { dropErr: 0.12 });
        await p.wait(300);
      }
      await p.wait(800);
      await p.expect('all standing', () => S.d.every((d) => Math.abs(Math.sin(d.parts[0].body.rotation())) < 0.15));
      const d0 = await p.at(() => S.d.map((d) => d.parts[0].body.translation()).sort((a, b) => a.x - b.x)[0]);
      await p.tap({ x: d0.x - 0.12, y: d0.y - 0.3 });
      await p.wait(3000);
    },
    goal: () => S.d.every((d) => Math.abs(Math.sin(d.parts[0].body.rotation())) > 0.4),
  },
  {
    name: 'marble-ramp',
    idea: 'draw a ramp (a fixed board), roll a marble down it',
    setup: () => { S.marble = window.kcl.game.add('marble', 2.8, -0.2); },
    async play(p) {
      await p.wait(500);
      await p.draw([{ x: -3, y: -4 }, { x: -1, y: -3.2 }, { x: 1, y: -2.4 }]);
      await p.expect('ramp drawn', () => [...window.kcl.game.entities.values()].some((e) => e.def.kind === 'stroke'));
      await p.wait(800);
      await p.expect('ramp fixed', () => [...window.kcl.game.entities.values()].some((e) => e.def.kind === 'stroke' && e.parts[0].body.isFixed()));
      await p.drag(await p.at(() => S.marble.parts[0].body.translation()), { x: -2.6, y: -4.5 }, { dropErr: 0.2 });
      await p.wait(3500);
    },
    goal: () => S.marble.parts[0].body.translation().x > 1,
  },
  {
    name: 'fan-candle',
    idea: 'move the fan next to the candle and tap it on to blow the candle out',
    setup: () => {
      const g = window.kcl.game;
      S.candle = g.add('candle', -2.6, -0.5);
      S.fan = g.add('fan', 1.0, -0.4, { on: false });
    },
    async play(p) {
      await p.wait(800);
      await p.drag(await p.at(() => S.fan.parts[0].body.translation()), { x: -0.4, y: -0.6 });
      await p.wait(600);
      await p.expect('fan upright', () => Math.cos(S.fan.parts[0].body.rotation()) > 0.95);
      await p.tap(await p.at(() => S.fan.parts[0].body.translation()));
      await p.wait(300);
      await p.expect('switched on', () => !!S.fan.state.on);
      await p.wait(2500);
    },
    goal: () => !S.candle.state.lit,
  },
  {
    name: 'snip',
    idea: 'tack a string up as a clothesline and cut it with the scissors',
    setup: () => {
      const g = window.kcl.game;
      S.string = g.add('string', 0, -3);
      S.scissors = g.add('scissors', 2.5, -0.25);
    },
    async play(p) {
      await p.wait(300);
      await p.pin(await p.at(() => S.string.parts[0].body.translation()));
      await p.pin(await p.at(() => S.string.parts[S.string.parts.length - 1].body.translation()));
      await p.wait(1000);
      await p.expect('string tacked up', () => window.kcl.game.pins.length === 2);
      const mid = await p.at(() => S.string.parts[8].body.translation());
      await p.drag(await p.at(() => S.scissors.parts[0].body.translation()), { x: mid.x - 0.35, y: mid.y }, { dropErr: 0.15 });
      await p.tap(await p.at(() => window.kcl.game.localToWorld(S.scissors.parts[0], { x: -0.3, y: 0 })));
      await p.wait(1000);
    },
    goal: () => S.string.parts.some((q) => q.removed),
  },
];

// More scenarios, one per file: tests/clumsy/<name>.mjs default-exports { name, idea, setup, play, goal }.
for (const f of fs.readdirSync('tests/clumsy').filter((f) => f.endsWith('.mjs')).sort()) {
  scenarios.push((await import(path.resolve('tests/clumsy', f))).default);
}

// --- runner --------------------------------------------------------------------------------------
const server = await serveDist();
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });

async function run(sc, seed) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(server.url);
  await page.waitForFunction(() => window.kcl?.ready, null, { timeout: 120000 });
  const cdp = await ctx.newCDPSession(page);
  await page.evaluate(({ seed, STEP_MS }) => {
    const { game, cam, input } = window.kcl;
    game.clear();
    let a = seed >>> 0; window.R = () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; };
    window.S = {};
    // The zoom and view the scenarios were laid out for (a phone started at zoom 0.6 then).
    cam.zoom = 0.6; cam.x = 0; cam.y = -2.6;
    // Play and Stop load the machine anew: the named entities in S are looked up again by id right
    // there, before a frame runs, so a scenario's step hook never touches a part of the old world.
    const load = game.load.bind(game), now = (v) => (Array.isArray(v) ? v.map(now) : v && typeof v === 'object' && 'id' in v && 'def' in v ? game.entities.get(v.id) ?? v : v);
    game.load = (s) => { load(s); for (const k of Object.keys(window.S)) window.S[k] = now(window.S[k]); };
    // The harness is the page's clock and frame loop (Player.wait): performance.now(), timers
    // and touch event times run on the frames it asks for, one physics step each while the
    // machine runs, and nothing is drawn (a failed run's screenshot draws once). Real frames
    // dropped steps on a loaded machine (as on a slow phone: the game catches up 4 steps a frame
    // at most), so scenarios swung with the machine's load; now a seed always plays the same way.
    // Intervals and animation frames a scenario asks for (to watch how high something flies) come
    // on these frames, after the step.
    // (For good: the game's frame loop starts it again on input once it stopped itself.)
    window.kcl.app.ticker.stop();
    window.kcl.app.ticker.start = () => {};
    const update = input.update.bind(input), advance = game.advance.bind(game), clear = clearTimeout, wait = setTimeout;
    input.update = () => {};
    game.advance = () => {};
    // (From a fixed time, so that times come out the same in every run.)
    let t = 1e6, id = 0;
    performance.now = () => t;
    const timers = new Map(), later = (every) => (fn, ms = 0, ...a) => { timers.set(`t${++id}`, { fn: () => fn(...a), at: t + ms, every: every && Math.max(ms, 1) }); return `t${id}`; };
    window.setTimeout = later(false);
    window.setInterval = later(true);
    window.clearTimeout = window.clearInterval = (i) => timers.delete(i) || clear(i);
    let next = new Map();
    window.requestAnimationFrame = (fn) => { next.set(++id, fn); return id; };
    window.cancelAnimationFrame = (i) => next.delete(i);
    window.__frames = (n) => {
      for (let i = 0; i < n; i++) {
        t += STEP_MS;
        update();
        advance(STEP_MS / 1000);
        game.render();
        for (const [k, w] of [...timers]) {
          if (w.at > t + 1e-6 || !timers.has(k)) continue;
          if (w.every) w.at = Math.max(w.at + w.every, t); else timers.delete(k);
          w.fn();
        }
        const due = next;
        next = new Map();
        for (const fn of due.values()) fn(t);
      }
      return t;
    };
    // The finger's pointer events so far (none more once cancelled): __handled(n) waits for the
    // nth (Player.touch), at most 3 s.
    let seen = 0, waiting = null;
    const saw = (n) => { seen = n; if (waiting && seen >= waiting.n) { waiting.done(); waiting = null; } };
    addEventListener('pointerdown', () => saw(1), true);
    for (const k of ['pointermove', 'pointerup']) addEventListener(k, () => saw(seen + 1), true);
    addEventListener('pointercancel', () => saw(Infinity), true);
    window.__handled = (n) => new Promise((done) => { if (seen >= n) done(); else { waiting = { n, done }; wait(done, 3000); } });
  }, { seed, STEP_MS });
  await page.evaluate(`(${sc.setup})()`);
  const p = new Player(page, cdp, rng(seed * 7919 + sc.name.length), await page.evaluate(() => ({ origin: performance.timeOrigin, now: performance.now() })));
  if (!sc.build) await page.evaluate(() => window.kcl.play());
  let ok = false, why = '';
  try {
    await sc.play(p);
    ok = !!(await page.evaluate(`(${sc.goal})()`));
  } catch (e) { why = String(e).split('\n')[0]; }
  if (errors.length) { ok = false; why = errors[0]; }
  if (!ok && SHOTS) {
    await page.evaluate(() => { window.kcl.cam.apply(); window.kcl.app.render(); });
    await page.screenshot({ path: path.join(out, `clumsy-${sc.name}-${seed}.png`) });
  }
  await ctx.close();
  const firstBad = p.checks.find(([, c]) => !c);
  return { ok, why: why || (firstBad ? `failed at: ${firstBad[0]}` : ok ? '' : 'goal not reached'), checks: p.checks };
}

const jobs = [];
for (const sc of scenarios.filter((s) => !ONLY || ONLY.split(',').includes(s.name))) for (let seed = 1; seed <= SEEDS; seed++) jobs.push({ sc, seed });
const results = new Map();
const POOL = Math.max(2, Math.min(6, Math.floor(os.cpus().length / 4)));
let next = 0;
await Promise.all(Array.from({ length: POOL }, async () => {
  while (next < jobs.length) {
    const { sc, seed } = jobs[next++];
    const r = await run(sc, seed);
    if (!results.has(sc.name)) results.set(sc.name, []);
    results.get(sc.name).push({ seed, ...r });
  }
}));

let total = 0, good = 0;
for (const sc of scenarios) {
  const rs = results.get(sc.name);
  if (!rs) continue;
  const n = rs.filter((r) => r.ok).length;
  total += rs.length; good += n;
  const reasons = {};
  for (const r of rs) if (!r.ok) reasons[r.why] = [...(reasons[r.why] ?? []), r.seed];
  console.log(`${n === rs.length ? 'OK  ' : 'MEH '} ${sc.name.padEnd(13)} ${n}/${rs.length}  ${sc.idea}`);
  for (const [w, seeds] of Object.entries(reasons)) console.log(`       ${w}  (seeds ${seeds.sort((a, b) => a - b).join(',')})`);
  if (VERBOSE) for (const r of rs.sort((a, b) => a.seed - b.seed)) if (!r.ok) console.log(`       seed ${r.seed}: ${r.checks.map(([l, c]) => (c ? '' : '✗ ') + l).join(' | ')}`);
}
console.log(`${good}/${total} clumsy runs reached their goal`);
await browser.close(); server.close();
