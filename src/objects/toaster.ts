// Toaster: spring-loaded lever, and a rocker switch at the bottom left of its front. Switched off,
// pushing the lever just pops out what's inside. Switched on, the lever latches, the toaster heats
// up (toasting bread, lifting balloons, igniting paper above it) and pops everything out after a
// timer; metal inside shorts it. A tap on the lower left quarter of the front (where the switch
// is), or just beside it, flips the switch; a tap anywhere else pushes the lever. Something running
// hard into that quarter (a rolling marble, a toppling domino) flips the switch too.
import RAPIER from '@dimforge/rapier2d-deterministic-compat';
import { clearBelow, placeUpright } from '../assists';
import type { Sprite } from 'pixi.js';
import { AMBIENT, Entity, Game, OBJ_GROUPS, register, motorPosition, Vec, wrap } from '../game';
import { sfx } from '../sound';
import { partView, sprite, tex } from '../view';
import { towards } from '../systems';

const W = 1.6, H = 1.1;
const LEVER_TOP = -0.35, LEVER_BOTTOM = 0.3, LEVER_X = 0.72;
const HOT = 260, TOAST_TIME = 6;
/** The switch: its middle and size (body-local). SWITCH_OFF: how far beside the body a tap still flips it. */
const SWITCH = { x: -0.46, y: 0.22, w: 0.34, h: 0.26 }, SWITCH_OFF = 0.25;
/** How hard something must run into the switch to flip it (units/s it loses there). */
const SWITCH_HIT = 1.5;
/** Slot: 1.0 wide, its floor raised so about half a slice of bread sticks out of the top. */
const SLOT_HALF = 0.5, SLOT_FLOOR = -0.15, TOP = -0.55;
/** What fits the slot, and how far to turn it so it goes in (scissors go in point first). */
const FITS: Record<string, number> = { bread: 0, domino: 0, scissors: Math.PI / 2, popcornbag: 0, dynamite: 0, rocket: 0, coin: 0 };

register({
  kind: 'toaster',
  gives: ['heat', 'launch'],
  takes: ['switch', 'push', 'bread'],
  appliance: true,
  upright: true,
  material: { metal: true, heatRate: 0.3 },

  create(game, e, x, y) {
    // Heavy base, light walls, so it takes a real shove to tip it over.
    const box = (hx: number, hy: number, cx: number, cy: number, d = 0.5) =>
      RAPIER.ColliderDesc.cuboid(hx, hy).setTranslation(cx, cy).setDensity(d).setFriction(0.7).setCollisionGroups(OBJ_GROUPS);
    // U-shaped body: base plus two walls; the gap between them is the slot.
    const wall = (0.8 - SLOT_HALF) / 2, base = (0.55 - SLOT_FLOOR) / 2;
    const body = game.addPart(e, x, y, 0, [
      box(0.8, base, 0, SLOT_FLOOR + base, 3),
      box(wall, (SLOT_FLOOR - TOP) / 2, -0.8 + wall, (TOP + SLOT_FLOOR) / 2),
      box(wall, (SLOT_FLOOR - TOP) / 2, 0.8 - wall, (TOP + SLOT_FLOOR) / 2),
    ], partView('toaster', W, H));
    const sw = sprite('toaster_switch_on', SWITCH.w, SWITCH.h, SWITCH.x, SWITCH.y);
    body.view.addChild(sw);
    e.rt.switch = sw;
    // Covers the slot below its top edge, so bread lying across the top doesn't count as inside.
    e.rt.slot = game.world.createCollider(RAPIER.ColliderDesc.cuboid(SLOT_HALF - 0.05, (SLOT_FLOOR - TOP - 0.1) / 2)
      .setTranslation(0, (TOP + 0.1 + SLOT_FLOOR) / 2).setSensor(true), body.body);
    e.view.zIndex = 10; // in front of the bread inside it

    const lever = game.addPart(e, x + LEVER_X, y + LEVER_TOP, 0,
      // Not out past the body's side (its sprite is): lying on that side, the toaster would rest on
      // its sprung lever and crawl along.
      [RAPIER.ColliderDesc.cuboid(0.07, 0.07).setDensity(0.5).setCollisionGroups(OBJ_GROUPS)],
      partView('toaster_lever', 0.3, 0.15), 'lever');
    const jd = RAPIER.JointData.prismatic({ x: LEVER_X, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 1 });
    jd.limitsEnabled = true;
    jd.limits = [LEVER_TOP, LEVER_BOTTOM];
    e.rt.lever = game.joint(jd, body.body, lever.body);
    e.state.on ??= true;
    e.state.latched ??= false;
    e.state.timer ??= 0;
    e.state.press ??= 0;
    e.state.wasDown ??= false;
  },

  update(game, e, dt) {
    const [body, lever] = e.parts;
    const s = e.state;
    const pos = (e.rt.lever as RAPIER.PrismaticImpulseJoint);
    const leverY = game.worldToLocal(body, lever.body.translation()).y;
    const down = leverY > LEVER_BOTTOM - 0.08;
    s.press = Math.max(0, s.press - dt);

    // The lever has to come back up before it can latch again (else it re-latches right after popping).
    if (leverY < LEVER_TOP + 0.15) s.armed = true;
    if (down && !s.latched && s.on && s.armed !== false) { s.latched = true; s.armed = false; s.timer = TOAST_TIME; }
    if (s.latched) {
      s.timer -= dt;
      if (!s.on || s.timer <= 0) { s.latched = false; eject(game, e); }
    } else if (s.wasDown && leverY < LEVER_TOP + 0.15) {
      eject(game, e); // spring brought the lever back up without heating: pop
      s.wasDown = false;
    }
    if (down && !e.rt.down) sfx('click', { ...body.body.translation(), pitch: 0.8 });
    e.rt.down = down;
    if (down) s.wasDown = true;
    const target = s.latched || s.press > 0 ? LEVER_BOTTOM : LEVER_TOP;
    motorPosition(pos, target, 400, 30);

    body.T = towards(body.T, s.latched ? HOT : AMBIENT, Math.min(1, 0.6 * dt));
    if (s.latched) inSlot(game, e, dt);
  },

  /** Not idle while it toasts (its timer). */
  idle: (game, e) => !e.state.latched,

  // Hidden guide: things that fit, let go roughly above the slot, drop in straight.
  catchRelease(game, e, other) {
    const turn = FITS[other.def.kind];
    if (turn === undefined || e.state.latched) return false;
    const body = e.parts[0];
    const p = game.worldToLocal(body, other.parts[0].body.translation());
    if (Math.abs(p.x) > 0.8 || p.y > TOP + 0.1 || p.y < TOP - 1.8 || !clearBelow(game, other, e, other.parts[0].body.translation(), game.localToWorld(body, { x: p.x, y: TOP }).y)) return false;
    if (game.inSensor(e.rt.slot).some((s) => s.entity !== e && s.entity !== other)) return false;
    if (Math.abs(wrap(body.body.rotation())) > 0.5) return false;
    placeUpright(game, other, body, game.localToWorld(body, { x: 0, y: Math.min(p.y, TOP - 0.45) }), turn);
    return true;
  },

  poke(game, e, _part, p) {
    if (onSwitch(game, e, p)) flip(game, e);
    else e.state.press = 0.6;
    return true;
  },

  // Hit hard on the switch: it flips. (The pattern for any switch: hit() plus where the switch is.)
  hit(game, e, part, at, speed) {
    // Only on the lower left of the front, below the slot: bread dropping in lands on the slot floor.
    const q = game.worldToLocal(e.parts[0], at);
    if (part !== e.parts[0] || speed < SWITCH_HIT || q.x > -0.25 || q.y < SLOT_FLOOR + 0.05 || game.time - (e.rt.hitAt ?? -1) < 0.3) return;
    e.rt.hitAt = game.time;
    flip(game, e);
  },

  // The switch: on or off. Else the lever down (it starts pressed; switched on, it latches and
  // heats once the machine runs) or up again.
  buildPoke(game, e, _part, p) {
    if (onSwitch(game, e, p)) { flip(game, e); return; }
    const [body, lever] = e.parts, s = e.state, down = !(s.press > 0);
    s.press = down ? 0.6 : 0;
    lever.body.setTranslation(game.localToWorld(body, { x: LEVER_X, y: down ? LEVER_BOTTOM : LEVER_TOP }), true);
    lever.body.setRotation(body.body.rotation(), true);
    game.world.propagateModifiedBodyPositionsToColliders();
    sfx('click', { ...body.body.translation(), pitch: 0.8 });
  },

  emitters(game, e) {
    const body = e.parts[0];
    if (body.T < AMBIENT + 5) return [];
    const p = game.localToWorld(body, { x: 0, y: -0.2 });
    return [{ x: p.x, y: p.y, T: body.T, r: 2.2, part: body }];
  },

  render(game, e) {
    (e.rt.switch as Sprite).texture = tex(e.state.on ? 'toaster_switch_on' : 'toaster_switch_off');
    // Glow red while hot.
    const k = Math.min(1, Math.max(0, (e.parts[0].T - 60) / 200));
    const g = Math.round(255 - 45 * k), b = Math.round(255 - 70 * k);
    (e.parts[0].view.children[0] as any).tint = (255 << 16) | (g << 8) | b;
  },
});

/**
 * What the heating wires do to whatever is in the slot:
 *   metal (scissors) shorts them: sparks, a bang, the switch trips off and everything pops
 *   other burnable things (dominoes, cardboard, string) scorch, smoke, and finally catch fire
 *   bread toasts by the heat alone (bread.ts) and smokes once it gets dark
 */
function inSlot(game: Game, e: Entity, dt: number) {
  const s = e.state;
  s.smoke = (s.smoke ?? 0) - dt;
  const puff = s.smoke <= 0;
  if (puff) s.smoke = 0.35;
  for (const { entity, part } of game.inSensor(e.rt.slot)) {
    if (entity === e) continue;
    const m = entity.def.material, t = part.body.translation();
    if (m.metal) {
      game.fx('sparks', t.x, t.y - 0.2);
      game.fx('bang', t.x, t.y - 0.2);
      sfx('short', t);
      s.on = false;
      s.latched = false;
      eject(game, e, 1.6);
      return;
    }
    if (entity.def.kind === 'bread') { if (puff && entity.state.toast > 2.5) game.fx('smoke', t.x, t.y - 0.4); continue; }
    if (!m.flammable) continue;
    entity.state.scorch = Math.min(1, (entity.state.scorch ?? 0) + dt / 7);
    if (puff && entity.state.scorch > 0.5) game.fx('smoke', t.x, t.y - 0.4);
    if (entity.state.scorch >= 1) part.T = Math.max(part.T, m.flammable.ignite + 10);
  }
}

function eject(game: Game, e: Entity, strength = 1) {
  const body = e.parts[0];
  const up = game.localToWorld(body, { x: 0, y: -1 });
  const t = body.body.translation();
  const dir = { x: up.x - t.x, y: up.y - t.y };
  sfx('pop', t);
  for (const { entity, part } of game.inSensor(e.rt.slot)) {
    if (entity === e) continue;
    // Straighten it first: a slice that tilted in the wide slot would jam against the walls.
    part.body.setRotation(body.body.rotation(), true);
    part.body.setAngvel(0, true);
    const m = part.body.mass();
    part.body.applyImpulse({ x: dir.x * m * 9 * strength, y: dir.y * m * 9 * strength }, true);
  }
}

/**
 * Whether a tap at p (world) is meant for the switch: the lower left quarter of the toaster, and
 * SWITCH_OFF beside it (left and below), so it is hit at any zoom; the lever is far right.
 * No point (a poke from a test or the console): the lever.
 */
function onSwitch(game: Game, e: Entity, p: Vec | undefined) {
  if (!p) return false;
  const q = game.worldToLocal(e.parts[0], p);
  return q.x < 0 && q.x > -W / 2 - SWITCH_OFF && q.y > SLOT_FLOOR && q.y < H / 2 + SWITCH_OFF;
}

function flip(game: Game, e: Entity) {
  e.state.on = !e.state.on;
  sfx('switch', { ...e.parts[0].body.translation(), pitch: e.state.on ? 1.15 : 0.85 });
  void game;
}
