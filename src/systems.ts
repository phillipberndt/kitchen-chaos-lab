// Shared physics-of-everyday-things: heat, fire, hot air, wind and light, and what water and sand
// do to them (put fire out, soak paper, boil off in heat).
// Objects take part by declaring a Material and emitters()/winds()/lights(); no object knows about another.
import RAPIER from '@dimforge/rapier2d-deterministic-compat';
import { Sprite } from 'pixi.js';
import { AMBIENT, Emitter, Entity, Game, GRAVITY, Light, OBJ_GROUPS, Part, Vec, Wind } from './game';
import { hum, sfx } from './sound';
import { SAND, WATER } from './fluid/pool';
import { tex } from './view';

const FIRE_T = 650;
/** A burning part puffs smoke this often (s). */
const SMOKE_EVERY = 0.25;

/**
 * One step of them all. Returns whether anything is still changing apart from moving bodies and
 * temperatures (Game.idle tells those): a part burning, getting wetter or drying, water boiling.
 */
export function runSystems(game: Game, dt: number): boolean {
  passiveSystems(game);
  heat(game, dt);
  const busy = [fire(game, dt), water(game, dt)];
  hotAir(game, dt);
  wind(game, dt);
  return busy.some((b) => b);
}

/**
 * Build mode (the world stands still): the heat sources and the winds, as they are now, for the
 * guides that look at them. Changes nothing else.
 */
export function passiveSystems(game: Game) {
  game.emitters = collectEmitters(game);
  game.insulators = [...game.entities.values()].filter((e) => e.def.material.insulates).flatMap((e) => e.parts);
  game.winds = [...game.entities.values()].flatMap((e) => e.def.winds?.(game, e) ?? []).map((w) => shelter(game, w));
  game.lights = collectLights(game);
}

/** At most this many mirrors or lenses in a row, for light and aimed clicks (clicks.ts). */
export const BOUNCES = 4;

/**
 * Every light: what objects shine (lights()), and a glow around everything burning. A beam that
 * shines on a mirror or a lens (ObjectDef.bend) goes on from there as a new beam, up to BOUNCES times.
 */
function collectLights(game: Game): Light[] {
  const out: Light[] = [];
  for (const e of game.entities.values()) {
    out.push(...(e.def.lights?.(game, e) ?? []));
    for (const p of e.parts) {
      if (p.removed || p.burn <= 0) continue;
      const t = p.body.translation();
      out.push({ x: t.x, y: t.y, strength: 0.6, r: 2, from: e });
    }
  }
  const benders = [...game.entities.values()].filter((e) => e.def.bend), depth = new Map<Light, number>();
  for (let i = 0; i < out.length; i++) {
    const l = out[i], n = depth.get(l) ?? 0;
    if (l.dx === undefined || n >= BOUNCES) continue;
    for (const e of benders) {
      const b = e !== l.from && !e.removed ? e.def.bend!(game, e, l) : null;
      if (b) { out.push(b); depth.set(b, n + 1); }
    }
  }
  return out;
}

/** How much light falls on `e` at p: each light's strength times shine(). */
export function lightAt(game: Game, p: Vec, e?: Entity): number {
  let sum = 0;
  for (const l of game.lights) sum += l.strength * shine(game, l, p, e);
  return sum;
}

/**
 * How much of light `l` reaches `e` at p, 0 to 1: fading out over its glow radius or along its
 * beam, 0 when something solid (other than `e` and the light's own object) is in between.
 */
export function shine(game: Game, l: Light, p: Vec, e?: Entity): number {
  const dx = p.x - l.x, dy = p.y - l.y, d = Math.hypot(dx, dy);
  let k: number;
  if (l.r !== undefined) k = Math.max(0, 1 - d / l.r);
  else {
    const along = dx * l.dx! + dy * l.dy!, side = Math.abs(-dx * l.dy! + dy * l.dx!);
    k = along > 0 && along < l.len! && side < l.width! / 2 + along * (l.spread ?? 0.25) ? 1 - along / l.len! : 0;
  }
  if (k <= 0) return 0;
  if (d > 1e-3 && game.rayHit(l, { x: dx / d, y: dy / d }, d, (o) => o === e || o === l.from)) return 0;
  return k;
}

function collectEmitters(game: Game): Emitter[] {
  const out: Emitter[] = [];
  for (const e of game.entities.values()) {
    out.push(...(e.def.emitters?.(game, e) ?? []));
    for (const p of e.parts) {
      if (p.removed || p.burn <= 0) continue;
      const t = p.body.translation();
      out.push({ x: t.x, y: t.y, T: FIRE_T, r: 0.55, part: p });
    }
  }
  return out;
}

/** Heat above ambient at (x, y), ignoring the emitters of `self`. Heat reaches further upwards; an insulator in between stops it. */
export function heatAt(game: Game, x: number, y: number, skip?: Part): number {
  let h = 0;
  for (const em of game.emitters) {
    if (skip && em.part === skip) continue;
    const dx = x - em.x, dy = y - em.y;
    const d = Math.hypot(dx * 1.4, dy < 0 ? dy * 0.45 : dy * 1.6);
    if (d < em.r && !insulated(game, em, x, y)) h += (em.T - AMBIENT) * (1 - d / em.r);
  }
  return h;
}

/** An insulator whose middle is farther than this from the way the heat goes is not in it (an oven mitt is about 1.2 long). */
const INSULATOR_REACH = 0.8;

/** Whether an insulator's solid is in the way from emitter `em` to (x, y) (a burning one's own fire gets out). */
function insulated(game: Game, em: Emitter, x: number, y: number) {
  const dx = x - em.x, dy = y - em.y, d = Math.hypot(dx, dy);
  if (d < 1e-4) return false;
  let ray: RAPIER.Ray | null = null;
  for (const p of game.insulators) {
    if (p.removed || p === em.part) continue;
    // Its middle's distance from the segment em -> (x, y).
    const t = p.body.translation(), u = Math.max(0, Math.min(1, ((t.x - em.x) * dx + (t.y - em.y) * dy) / (d * d)));
    if (Math.hypot(t.x - em.x - u * dx, t.y - em.y - u * dy) > INSULATOR_REACH) continue;
    ray ??= new RAPIER.Ray(em, { x: dx / d, y: dy / d });
    for (let i = 0; i < p.body.numColliders(); i++) {
      const c = p.body.collider(i);
      if (!c.isSensor() && c.castRay(ray, d, false) >= 0) return true;
    }
  }
  return false;
}

/** A part within this many °C of where its temperature is heading is there. */
const T_THERE = 0.01;

/**
 * Temperature `T` moved `k` (0 to 1) of the way to `target`, and there once within T_THERE of it,
 * so a temperature settles and stops changing (Game.idle). E.g. towards(100, 20, 0.5) is 60.
 */
export function towards(T: number, target: number, k: number) {
  const n = T + (target - T) * k;
  return Math.abs(target - n) < T_THERE ? target : n;
}

function heat(game: Game, dt: number) {
  const owned = new Set(game.emitters.filter((em) => em.part && em.part.burn <= 0).map((em) => em.part));
  for (const e of game.entities.values()) {
    const rate = e.def.material.heatRate ?? 0.5;
    for (const p of e.parts) {
      if (p.removed || owned.has(p)) continue;
      const t = p.body.translation();
      const target = AMBIENT + Math.min(heatAt(game, t.x, t.y, p), 900);
      p.T = towards(p.T, target, Math.min(1, rate * dt));
      if (p.burn > 0) p.T = Math.max(p.T, 400);
      // Wet, it gets no hotter than boiling water until it has dried (so soggy paper doesn't burn).
      if (p.wet) p.T = Math.min(p.T, BOIL_T);
    }
  }
}

/** Returns whether anything burns. */
function fire(game: Game, dt: number) {
  smother(game);
  // One crackle for all fires, at their middle, louder the more is burning.
  let n = 0, x = 0, y = 0;
  for (const e of [...game.entities.values()]) {
    const f = e.def.material.flammable;
    if (!f) continue;
    for (const p of [...e.parts]) {
      if (p.removed) continue;
      if (p.burn <= 0 && p.T > f.ignite && !p.burnt) ignite(p, f.burnTime);
      if (p.burn <= 0) continue;
      const t = p.body.translation();
      n++; x += t.x; y += t.y;
      p.burn -= dt;
      // Smoke rising off it now and then (the smoke detector smells it).
      if (Math.floor(p.burn / SMOKE_EVERY) !== Math.floor((p.burn + dt) / SMOKE_EVERY)) game.fx('smoke', t.x, t.y - 0.3);
      const fl = p.flame!;
      fl.scale.y = fl.scale.x * (1 + 0.15 * Math.sin(game.time * 23 + p.body.handle));
      fl.rotation = -p.body.rotation();
      if (p.burn <= 0) {
        p.burnt = true;
        if (e.def.burnOut) e.def.burnOut(game, e, p);
        else game.remove(e);
      }
    }
  }
  if (n) hum('fire', 'fire', { x: x / n, y: y / n, strength: Math.min(0.9, 0.3 + 0.1 * n) });
  return n > 0;
}

/**
 * SPLASH_N water particles at once this close to a small flame, with nothing solid in between (water
 * in a bucket just beside it, behind the tin, doesn't reach it), put it out (it splashes: sand has to
 * be right at it); fewer, stray drips (a melting ice cube's) only sputter on it.
 */
const SPLASH_R = 0.3, SPLASH_N = 3;

/**
 * Sand and water put fire out: a burning part either ran into in the last step goes out (sand
 * aside for a sandbag, full of it), and so does a small lit flame (`state.lit`: a candle, a match,
 * a lighter, a fuse's spark) with some at it. Sand puts it out in smoke, water hisses out in steam.
 */
function smother(game: Game) {
  if (!game.fluid.pool.n) return;
  for (const kind of [SAND, WATER]) {
    const puff = kind === WATER ? 'steam' : 'smoke';
    for (const e of game.entities.values()) {
      if (kind === SAND && e.def.kind === 'sandbag') continue;
      for (const p of e.parts) {
        if (p.removed || p.burn <= 0 || !game.fluid.touched(kind, p)) continue;
        extinguish(p);
        const t = p.body.translation();
        game.fx(puff, t.x, t.y - 0.2);
        sfx('sizzle', { ...t, strength: 0.4, pitch: 0.7 });
      }
    }
    for (const em of game.emitters) {
      const o = (em.part?.body.userData as { entity: Entity } | undefined)?.entity;
      if (!o || o.removed || o.state.lit !== true) continue;
      const n = kind === WATER ? splash(game, em, o) : game.fluid.near(SAND, em.x, em.y, 0.18);
      if (n < (kind === WATER ? SPLASH_N : 1)) continue;
      o.state.lit = false;
      game.fx(puff, em.x, em.y - 0.1);
      sfx('sizzle', { x: em.x, y: em.y, strength: 0.4, pitch: 0.7 });
    }
  }
}

/** Water particles (up to SPLASH_N) within SPLASH_R of flame `em` of `o` that nothing solid hides from it (as the tin does what is in a bucket). */
function splash(game: Game, em: Emitter, o: Entity) {
  const pool = game.fluid.pool;
  let n = 0;
  for (let i = 0; i < pool.n && n < SPLASH_N; i++) {
    if (pool.kind[i] !== WATER || pool.life[i] <= 0) continue;
    const dx = pool.x[i] - em.x, dy = pool.y[i] - em.y, d = Math.hypot(dx, dy);
    if (d >= SPLASH_R) continue;
    // Not what the flame itself is in (a candle poking up through a shelf): toi 0.
    const hit = d > 1e-3 && game.rayHit(em, { x: dx / d, y: dy / d }, d, (e) => e === o);
    if (hit && hit.toi > 1e-4) continue;
    n++;
  }
  return n;
}

/**
 * Wet things get no hotter than this (°C); water hotter than BOIL_AT above ambient there boils off:
 * in a running toaster's slots, at a flame, not in the warm air around them (a bucket beside a toaster).
 */
const BOIL_T = 100, BOIL_AT = 120;
/** Per water particle that runs into it: a paper or cardboard part soaks up SOAK of being soaked through, anything else that burns SPLASH. */
const SOAK = 0.004, SPLASH = 0.25;
/** Dried per second at room temperature: paper and cardboard (DRY), anything else (DRY_FAST); every DRY_HEAT °C above ambient adds as much again. */
const DRY = 1 / 40, DRY_FAST = 1 / 2, DRY_HEAT = 8;
/** Wetter than this, paper and cardboard are soggy. */
const SOGGY = 0.4;
/** A water particle where it is `h` °C above ambient boils off with this chance per second per °C above BOIL_AT. */
const BOIL_RATE = 0.015;
/** A hot wind this hot (°C) boils water it blows on: a hair dryer, a blowtorch; not a lamp's warm beam. */
const BOIL_WIND = 300;
/** A steam puff per this many water particles boiled off (every STEAM_EVERY-th one spawned, so a run puffs the same every time). */
const STEAM_EVERY = 6;

/** Soaked paper or cardboard: dark, limp and weak (a paper plane doesn't glide, cardboard tears under weight), and it won't burn. */
export const soggy = (p: Part) => (p.wet ?? 0) > SOGGY;

/**
 * Water soaks what burns where it runs into it (paper and cardboard go dark and soggy, see soggy())
 * and dries off again slowly, fast in heat (wet, it stays at BOIL_T); heat and hot wind boil water off in steam.
 * Returns whether something got wetter or drier, or water is hot enough to boil.
 */
function water(game: Game, dt: number) {
  const any = game.fluid.pool.live > 0;
  let changed = false;
  for (const e of game.entities.values()) {
    const m = e.def.material;
    if (!m.flammable && !m.soaks) continue;
    for (const p of e.parts) {
      if (p.removed) continue;
      const n = any ? game.fluid.touched(WATER, p) : 0;
      if (!n && !p.wet) continue;
      const w = Math.min(1, (p.wet ?? 0) + n * (m.soaks ? SOAK : SPLASH)) - dt * (m.soaks ? DRY : DRY_FAST) * (1 + Math.max(0, p.T - AMBIENT) / DRY_HEAT);
      if ((w > 0 ? w : undefined) !== p.wet) changed = true;
      p.wet = w > 0 ? w : undefined;
      if (m.soaks) {
        // Darker and a little greyer the wetter.
        const k = Math.min(1, (p.wet ?? 0) / SOGGY), c = Math.round(255 - 100 * k), b = Math.round(255 - 80 * k);
        p.view.tint = (c << 16) | (c << 8) | b;
      }
    }
  }
  return (any && boil(game, dt)) || changed;
}

/** Heat (heatAt) and hot winds boil water off where they are hot enough, in little steam puffs. Returns whether any is hot enough. */
function boil(game: Game, dt: number) {
  const pool = game.fluid.pool, winds = game.winds.filter((w) => (w.hot ?? 0) >= BOIL_WIND);
  if (!game.emitters.length && !winds.length) return false;
  let boiling = false;
  for (let i = 0; i < pool.n; i++) {
    if (pool.kind[i] !== WATER || pool.fading[i]) continue;
    const at = { x: pool.x[i], y: pool.y[i] };
    let h = heatAt(game, at.x, at.y);
    for (const w of winds) h = Math.max(h, (w.hot! - AMBIENT) * inCone(w, at));
    if (h <= BOIL_AT) continue;
    boiling = true;
    if (game.random() >= (h - BOIL_AT) * BOIL_RATE * dt) continue;
    const puff = pool.born[i] % STEAM_EVERY === 0;
    pool.kill(i);
    if (!puff) continue;
    game.fx('steam', at.x, at.y - 0.1);
    sfx('sizzle', { ...at, strength: 0.2, pitch: 1.2 });
  }
  return boiling;
}

export function ignite(p: Part, burnTime: number) {
  p.burn = burnTime;
  const fl = new Sprite(tex('flame'));
  (fl as any).isFlame = true;
  fl.anchor.set(0.5, 0.85);
  fl.width = 0.35; fl.height = 0.5;
  for (const ch of p.view.children) (ch as Sprite).tint = 0x868e96;
  p.view.addChild(fl);
  p.flame = fl;
}

/** Puts out a burning part: no more flame, cooled to ambient so it doesn't flare up again; it stays charred. */
export function extinguish(p: Part) {
  p.burn = 0;
  p.T = AMBIENT;
  const fl = p.flame;
  if (fl) { fl.destroy(); p.flame = undefined; }
}

function hotAir(game: Game, dt: number) {
  for (const e of game.entities.values()) {
    if (!e.def.material.airFilled) continue;
    for (const p of e.parts) {
      if (p.removed) continue;
      const t = p.body.translation();
      const h = heatAt(game, t.x, t.y, p);
      if (h > 10) p.body.applyImpulse({ x: 0, y: -p.body.mass() * GRAVITY * Math.min(0.7, h / 150) * dt }, true);
    }
  }
}

/**
 * Water and sand in a wind speed up along it by WIND_FLUID (water, sand) of its strength (units/s²),
 * up to WIND_V of its strength (units/s): a leaf blower blows a tap's stream aside and a puddle along
 * the floor, a fan ripples the water in a bucket without emptying it.
 */
const WIND_FLUID = [1.5, 1.5], WIND_V = 0.3;

/**
 * Wind pushes what is in its cone, water and sand too. Hot wind (a hair dryer, steam) also warms every part in it
 * (except the blower's own) towards its temperature there. It heats the parts directly instead of
 * adding a heat emitter, so a candle in it goes out instead of relighting itself from the hot air.
 */
function wind(game: Game, dt: number) {
  for (const w of game.winds) {
    const cx = w.x + w.dx * w.len / 2, cy = w.y + w.dy * w.len / 2;
    const half = w.len / 2 + w.width;
    for (const i of game.inBox({ x: cx, y: cy }, { x: half, y: half })) {
      const f = inCone(w, i.part.body.translation());
      if (f <= 0) continue;
      if (w.hot !== undefined && i.entity !== w.from) {
        const target = AMBIENT + (w.hot - AMBIENT) * f, rate = 3 * (i.entity.def.material.heatRate ?? 0.5);
        if (i.part.T < target) i.part.T = towards(i.part.T, target, Math.min(1, rate * dt));
      }
      const k = Math.min(i.part.body.mass(), 0.4) * w.strength * f * (i.entity.def.material.airFilled ? 2 : 1);
      if (k > 0) i.part.body.applyImpulse({ x: w.dx * k * dt, y: w.dy * k * dt }, true);
    }
    const pool = game.fluid.pool, at = { x: 0, y: 0 };
    for (let i = 0; i < pool.n; i++) {
      at.x = pool.x[i]; at.y = pool.y[i];
      const f = inCone(w, at);
      if (f <= 0) continue;
      if (pool.vx[i] * w.dx + pool.vy[i] * w.dy > WIND_V * w.strength * f) continue;
      const k = WIND_FLUID[pool.kind[i]] * w.strength * f * dt;
      pool.vx[i] += w.dx * k; pool.vy[i] += w.dy * k;
      pool.asleep = false;
    }
  }
}

/** Where p is in wind cone `w`: 1 at its start, falling to 0 at its end and outside it (and past where a wall stops it). */
export function inCone(w: Wind, p: Vec): number {
  const rx = p.x - w.x, ry = p.y - w.y, along = rx * w.dx + ry * w.dy, side = Math.abs(-rx * w.dy + ry * w.dx);
  return along > 0 && along < (w.stop ?? w.len) && side < w.width / 2 + along * 0.25 ? 1 - along / w.len : 0;
}

/** A wind stops at the first fixed thing on its middle line (a nailed board, the room's wall): what is behind it is sheltered. */
function shelter(game: Game, w: Wind): Wind {
  const hit = game.world.castRay(new RAPIER.Ray(w, { x: w.dx, y: w.dy }), w.len, true,
    RAPIER.QueryFilterFlags.EXCLUDE_SENSORS | RAPIER.QueryFilterFlags.EXCLUDE_DYNAMIC, OBJ_GROUPS, undefined, undefined, (c) => !w.from || game.info(c)?.entity !== w.from);
  return hit ? { ...w, stop: hit.timeOfImpact } : w;
}

/** The nearest burning part (not e's) up to `reach` ahead of `from` along unit vector d, at most `side` off that line: the fire a gust fans. */
export function fireAhead(game: Game, e: Entity, from: Vec, d: Vec, reach: number, side: number): Part | null {
  let best: Part | null = null, near = reach;
  for (const i of game.inBox({ x: from.x + d.x * reach / 2, y: from.y + d.y * reach / 2 }, { x: reach / 2 + side, y: reach / 2 + side })) {
    const t = i.part.body.translation(), rx = t.x - from.x, ry = t.y - from.y, along = rx * d.x + ry * d.y;
    if (i.part.burn <= 0 || i.entity === e || along < 0 || along > near || Math.abs(-rx * d.y + ry * d.x) > side) continue;
    near = along;
    best = i.part;
  }
  return best;
}

/** How much hotter than ambient the hottest wind blowing at p is, for things that track their own heat (ice). */
export function hotWindAt(game: Game, p: Vec): number {
  let h = 0;
  for (const w of game.winds) if (w.hot !== undefined) h = Math.max(h, (w.hot - AMBIENT) * inCone(w, p));
  return h;
}
