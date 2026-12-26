// Wheelbarrow: a red tin tray on one wheel at the front, two wooden handles at the back and a leg
// under them. What drops into the tray stays in it and is carried along, also when it is picked up
// (a let-go above the tray drops straight in). It rolls freely when pushed, the leg skidding along:
// a toy train or a rolling ball running into it, a toppling domino, wind; something landing on its
// handles (a book, a toppling domino) sends it off forwards. Tipped forward past its sloped
// front (its wheel running off the end of a shelf, or a tap, which lifts the handles) it dumps its
// load out over the front. The wheel squeaks as it turns. A tap while building turns it round.
// Tin: the magnet pulls it.
import RAPIER from '@dimforge/rapier2d-deterministic-compat';
import { clearBelow } from '../assists';
import { rigidGroup, settle } from '../build';
import { Entity, Game, OBJ_GROUPS, Part, Vec, motorVelocity, register } from '../game';
import { hum, sfx } from '../sound';
import { partView } from '../view';

/** Part-local (facing right): the tray's corners, the handle, the leg, the wheel's hub and radius. */
const BACK_RIM: Vec = { x: -0.5, y: -0.2 }, BACK_FLOOR: Vec = { x: -0.35, y: 0.2 }, FRONT_FLOOR: Vec = { x: 0.35, y: 0.2 }, FRONT_RIM: Vec = { x: 0.8, y: -0.08 };
const HANDLE: [Vec, Vec] = [{ x: -0.52, y: 0.03 }, { x: -1.15, y: -0.06 }], LEG: [Vec, Vec] = [{ x: -0.33, y: 0.22 }, { x: -0.42, y: 0.57 }];
const HUB: Vec = { x: 0.5, y: 0.4 }, WHEEL_R = 0.2;
/** Something coming onto the handles faster than LAND (units/s) sends it rolling at up to KICK units/s. */
const LAND = 0.1, KICK = 3;
/** A tap lifts the handles: it turns about its wheel at TIP_W rad/s until it leans TIP forward. */
const TIP_W = 4, TIP = 0.8;
/** The wheel freewheels with this much rolling resistance (a motor's factor). */
const ROLL = 2;

/** Things carried while it is held, joined to the tray where they lie. */
interface Carried { part: Part; joint: RAPIER.ImpulseJoint }

register({
  kind: 'wheelbarrow',
  gives: ['carry', 'roll', 'push', 'metal'],
  takes: ['push', 'roll', 'wind', 'weight', 'metal'],
  upright: true,
  // The tray, both ways round.
  holds: { x: 0, y: 0, hx: 0.65, hy: 0.21 },
  material: { metal: true, heatRate: 0.4, sound: 'metal' },

  create(game, e, x, y) {
    e.state.dir ??= 1;
    const body = game.addPart(e, x, y, 0, [], partView('wheelbarrow', 2.05, 0.85, -0.175, 0.175));
    body.body.setAngularDamping(0.3);
    const wheel = game.addPart(e, x + HUB.x * e.state.dir, y + HUB.y, 0,
      [RAPIER.ColliderDesc.ball(WHEEL_R).setDensity(1).setFriction(1.5).setCollisionGroups(OBJ_GROUPS)], partView('wheelbarrow_wheel', WHEEL_R * 2, WHEEL_R * 2), 'wheel');
    wheel.view.zIndex = 1;
    e.view.sortableChildren = true;
    // Behind what it carries, so a marble in the tray shows.
    e.view.zIndex = -1;
    shape(game, e);
    e.rt.turned = 0;
  },

  update(game, e, dt) {
    const [body, wheel] = e.parts;
    if (body.removed || wheel.removed) return;
    const held = !!game.held && e.parts.includes(game.held);
    if (held) { e.rt.wasHeld = true; return; }
    if (e.rt.wasHeld) { e.rt.wasHeld = false; dropCarry(game, e); }
    const b = body.body, d = e.state.dir;
    // Lifting the handles (a tap): it turns forward about its wheel until it leans far enough to dump.
    if (game.time < (e.rt.tipUntil ?? -1) && b.rotation() * d >= TIP) { e.rt.tipUntil = -1; b.setAngvel(0, true); }
    if (game.time < (e.rt.tipUntil ?? -1)) {
      const hub = wheel.body.translation(), c = b.translation(), w = d * TIP_W;
      b.setAngvel(w, true);
      b.setLinvel({ x: -w * (c.y - hub.y), y: w * (c.x - hub.x) }, true);
    }
    // Something new landing on the handles or running into them (a book, a toppling domino) sends it off forwards.
    const on = new Set<Part>();
    const handle = (e.rt.cols as RAPIER.Collider[])[3];
    game.world.contactPairsWith(handle, (o) => {
      let touch = false;
      game.world.contactPair(handle, o, (m) => { for (let k = 0; k < m.numContacts(); k++) if (m.contactDist(k) < 0.02) touch = true; });
      const i = touch && !o.isSensor() ? game.info(o) : null;
      if (i && i.entity !== e && i.part.body.isDynamic() && i.part !== game.held) on.add(i.part);
    });
    for (const q of on) {
      const v = q.body.linvel(), u = b.linvel();
      if ((e.rt.onHandles as Set<Part> | undefined)?.has(q) || Math.hypot(v.x - u.x, v.y - u.y) < LAND) continue;
      const m = q.body.mass(), own = e.parts.reduce((s, r) => s + r.body.mass(), 0), kick = Math.min(KICK, 1 + 3 * m / (m + own));
      for (const r of e.parts) r.body.setLinvel({ x: r.body.linvel().x + d * kick, y: r.body.linvel().y }, true);
      game.resetMotion(body);
    }
    e.rt.onHandles = on;
    // The wheel squeaks every half turn, the roll of it rumbles.
    const spin = wheel.body.angvel() - b.angvel();
    e.rt.turned += Math.abs(spin) * dt;
    if (Math.abs(spin) > 2) hum(`barrow:${e.id}`, 'roll', { ...wheel.body.translation(), strength: Math.min(0.4, Math.abs(spin) * 0.03) });
    if (e.rt.turned > Math.PI) {
      e.rt.turned = 0;
      sfx('squeak', { ...wheel.body.translation(), strength: 0.25, pitch: 1.3 + game.random() * 0.3 });
    }
  },

  // Picked up: what is in the tray comes along.
  grabbed(game, e) {
    dropCarry(game, e);
    const p = e.parts[0];
    e.rt.carry = contents(game, e).map((q): Carried => {
      const local = game.worldToLocal(p, q.body.translation());
      return { part: q, joint: game.joint(RAPIER.JointData.fixed(local, q.body.rotation() - p.body.rotation(), { x: 0, y: 0 }, 0), p.body, q.body) };
    });
  },

  // Let go while building: it settles with what is in it.
  released(game, e) {
    settle(game, rigidGroup(game, e));
    dropCarry(game, e);
    game.refresh();
    return true;
  },

  // A tap lifts its handles: it tips forward over its wheel and dumps what is in the tray.
  poke(game, e) {
    e.rt.tipUntil = game.time + 0.6;
    sfx('squeak', { ...e.parts[1].body.translation(), strength: 0.4, pitch: 1.2 });
    return true;
  },

  // A tap while building turns it round, with what is in it.
  buildPoke(game, e) {
    // (Taking hold of it for the tap joined what is in it to the tray.)
    dropCarry(game, e);
    const p = e.parts[0], c = p.body.translation(), inside = contents(game, e);
    e.state.dir = -e.state.dir;
    for (const q of inside) { const t = q.body.translation(); q.body.setTranslation({ x: 2 * c.x - t.x, y: t.y }, true); }
    shape(game, e);
    settle(game, rigidGroup(game, e));
    sfx('metal', { ...c, strength: 0.3 });
  },

  catchRelease(game, e, other) {
    const p = e.parts[0], q = other.parts[0];
    if (!q || other.parts.length !== 1 || other.def.appliance || other.def.kind === 'stroke' || game.held === p || Math.cos(p.body.rotation()) < 0.8) return false;
    const d = e.state.dir, l = game.worldToLocal(p, q.body.translation()), w = halfWidth(q);
    const lo = Math.min(BACK_FLOOR.x * d, FRONT_FLOOR.x * d), hi = Math.max(BACK_FLOOR.x * d, FRONT_FLOOR.x * d);
    if (w > FRONT_FLOOR.x || l.x < Math.min(BACK_RIM.x * d, FRONT_RIM.x * d) || l.x > Math.max(BACK_RIM.x * d, FRONT_RIM.x * d) || l.y > BACK_RIM.y || l.y < BACK_RIM.y - 3) return false;
    if (!clearBelow(game, other, e, q.body.translation(), game.localToWorld(p, { x: l.x, y: BACK_RIM.y }).y)) return false;
    // Over the tray: straight down into it.
    q.body.setTranslation(game.localToWorld(p, { x: Math.max(lo + w, Math.min(hi - w, l.x)), y: l.y }), true);
    q.body.setLinvel({ x: p.body.linvel().x, y: Math.max(0, q.body.linvel().y) }, true);
    game.world.propagateModifiedBodyPositionsToColliders();
    return false;
  },

  render(game, e) {
    if (!e.parts[0].removed) e.parts[0].view.scale.x = e.state.dir;
    void game;
  },
});

/** A thin bar from a to b (part-local), mirrored for dir. */
function bar(a: Vec, b: Vec, dir: number, r: number, density: number, friction: number) {
  const ax = a.x * dir, bx = b.x * dir, len = Math.hypot(bx - ax, b.y - a.y);
  return RAPIER.ColliderDesc.cuboid(len / 2, r).setTranslation((ax + bx) / 2, (a.y + b.y) / 2).setRotation(Math.atan2(b.y - a.y, bx - ax))
    .setDensity(density).setFriction(friction).setRestitution(0.1).setFrictionCombineRule(RAPIER.CoefficientCombineRule.Min).setCollisionGroups(OBJ_GROUPS);
}

/** (Re)builds the tray, handle and leg for the way it faces, and puts the wheel on its hub. */
function shape(game: Game, e: Entity) {
  const [body, wheel] = e.parts, d = e.state.dir;
  for (const c of (e.rt.cols ?? []) as RAPIER.Collider[]) game.world.removeCollider(c, true);
  // A slippery leg: pushed, it skids along while the wheel rolls.
  e.rt.cols = [bar(BACK_RIM, BACK_FLOOR, d, 0.03, 6, 0.6), bar(BACK_FLOOR, FRONT_FLOOR, d, 0.03, 6, 0.6), bar(FRONT_FLOOR, FRONT_RIM, d, 0.03, 6, 0.6),
    bar(HANDLE[0], HANDLE[1], d, 0.04, 2, 0.6), bar(LEG[0], LEG[1], d, 0.03, 2, 0.02)].map((c) => game.world.createCollider(c, body.body));
  if (e.rt.axle) game.world.removeImpulseJoint(e.rt.axle, true);
  const hub = game.localToWorld(body, { x: HUB.x * d, y: HUB.y });
  wheel.body.setTranslation(hub, true);
  game.world.propagateModifiedBodyPositionsToColliders();
  e.rt.axle = game.joint(RAPIER.JointData.revolute({ x: HUB.x * d, y: HUB.y }, { x: 0, y: 0 }), body.body, wheel.body);
  motorVelocity(e.rt.axle, 0, ROLL);
}

/** What lies in the tray (loose things, not string). */
function contents(game: Game, e: Entity): Part[] {
  const p = e.parts[0], d = e.state.dir, out: Part[] = [];
  for (const { entity, part } of game.inBox(p.body.translation(), { x: 1, y: 0.8 })) {
    if (entity === e || part.tag === 'rope' || entity.def.kind === 'stroke' || !part.body.isDynamic() || out.includes(part) || part === game.held) continue;
    const l = game.worldToLocal(p, part.body.translation()), x = l.x * d;
    // Between the walls, which lean out towards the rim.
    const k = (FLOOR_Y - l.y) / (FLOOR_Y - BACK_RIM.y);
    if (l.y < FLOOR_Y && l.y > BACK_RIM.y - 0.15 && x > BACK_FLOOR.x + (BACK_RIM.x - BACK_FLOOR.x) * k && x < FRONT_FLOOR.x + (FRONT_RIM.x - FRONT_FLOOR.x) * k) out.push(part);
  }
  return out;
}
const FLOOR_Y = BACK_FLOOR.y;

function dropCarry(game: Game, e: Entity) {
  for (const c of (e.rt.carry ?? []) as Carried[]) if (!c.part.removed && game.world.getImpulseJoint(c.joint.handle)) game.world.removeImpulseJoint(c.joint, true);
  e.rt.carry = [];
}

/** How far part `q`'s solid colliders reach sideways from its centre (roughly: their bounding radius). */
function halfWidth(q: Part) {
  const x0 = q.body.translation().x;
  let w = 0;
  for (let i = 0; i < q.body.numColliders(); i++) {
    const c = q.body.collider(i), s = c.shape as any;
    if (c.isSensor()) continue;
    w = Math.max(w, Math.abs(c.translation().x - x0) + (s.radius ?? Math.hypot(s.halfExtents?.x ?? 0, s.halfExtents?.y ?? 0)));
  }
  return w;
}
