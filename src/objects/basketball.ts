// Basketball and hoop.
//
// Basketball: a big, heavy-ish, bouncy ball: it bounces high and rolls on, and shoves what it runs
// into. Rubber: it burns.
//
// Hoop: a backboard with a rim and a net, seen from the front; it hangs on the wall where it is let
// go (no tack needed; drag it to move it), like the smoke detector. The backboard is on the wall,
// behind what flies past; the rim is solid, so a ball can rattle on it or bounce off. What drops
// into the rim from above is caught by the net, which lets it through slowly, swish. Something
// through the net sends a click (clicks.ts) to the nearest appliance within 5 units, switching it
// like a tap. Hidden guide: a ball coming down close by the rim drifts in.
import RAPIER from '@dimforge/rapier2d-deterministic-compat';
import { Container, Sprite } from 'pixi.js';
import { click, nearestAppliance } from '../clicks';
import { Entity, G_OBJ, G_STATIC, Game, GRAVITY, groups, OBJ_GROUPS, Part, register, STEP } from '../game';
import { sfx } from '../sound';
import { partView, sprite } from '../view';

// --- basketball ------------------------------------------------------------------------------------

const BALL_R = 0.42;

register({
  kind: 'basketball',
  gives: ['roll', 'push', 'bounce', 'weight'],
  takes: ['launch', 'push', 'slope', 'lever'],
  material: { floats: true, flammable: { ignite: 350, burnTime: 8 }, heatRate: 0.3, sound: 'thud' },
  create(game, e, x, y) {
    const c = RAPIER.ColliderDesc.ball(BALL_R).setDensity(2.2).setFriction(0.8).setRestitution(0.85)
      .setRestitutionCombineRule(RAPIER.CoefficientCombineRule.Max).setCollisionGroups(OBJ_GROUPS);
    game.addPart(e, x, y, 0, [c], partView('basketball', 2 * BALL_R, 2 * BALL_R)).body.setAngularDamping(0.2);
  },
});

// --- hoop ------------------------------------------------------------------------------------------

/** Part frame: the rim's middle. Its ends (solid) at ±RIM; the net hangs NET deep below it. */
const RIM = 0.75, RIM_R = 0.06, NET = 0.75;
/** In the net, things sink at NET_V at most (units/s), and are drawn to the middle at PULL per second. */
const NET_V = 1.6, PULL = 5;
/** The guide: something within GUIDE_X of the rim's middle and GUIDE_Y above it drifts in at GUIDE per second... */
const GUIDE_X = 3, GUIDE_Y = 2.5, GUIDE = 8;
/** ... when it would come down within MISS of the rim's middle otherwise. */
const MISS = RIM + 0.7;
const RANGE = 5;

register({
  kind: 'hoop',
  gives: ['switch', 'catch'],
  takes: ['roll', 'launch', 'bounce'],
  upright: true,
  material: { heatRate: 0.2, sound: 'metal' },

  create(game, e, x, y) {
    const view = partView('hoop_board', 1.9, 1.2, 0, -0.46);
    const p = game.addPart(e, x, y, 0, [
      // The backboard is on the wall: it only meets the floor (carried) and fingers.
      RAPIER.ColliderDesc.cuboid(0.92, 0.57).setTranslation(0, -0.46).setDensity(1).setCollisionGroups(groups(G_OBJ, G_STATIC)),
      ...[-1, 1].map((s) => RAPIER.ColliderDesc.ball(RIM_R).setTranslation(s * RIM, 0).setDensity(1).setFriction(0.5).setRestitution(0.4).setCollisionGroups(OBJ_GROUPS)),
    ], view);
    p.body.setBodyType(RAPIER.RigidBodyType.Fixed, true);
    e.view.zIndex = -1;
    // The rim and the net hang in front of what drops through them: their own container, above the objects.
    const front = new Container();
    const net = sprite('hoop_net', 2 * RIM - 0.02, NET);
    net.anchor.set(0.5, 0);
    net.y = 0.02;
    front.addChild(net, sprite('hoop_rim', 2 * RIM + 0.16, 0.14));
    front.zIndex = 1;
    game.layer.addChild(front);
    e.view.on('destroyed', () => front.destroy({ children: true }));
    e.rt.front = front;
    e.rt.net = net;
    e.rt.zone = game.world.createCollider(RAPIER.ColliderDesc.cuboid(RIM - RIM_R, NET / 2).setTranslation(0, NET / 2).setSensor(true), p.body);
    e.rt.caught = new Map<Part, boolean>();
    e.state.baskets ??= 0;
  },

  // Let go anywhere, it stays there, on the wall.
  released() { return true; },

  update(game, e, dt) {
    const p = e.parts[0];
    if (p.removed) return;
    const held = game.held === p;
    if (held !== p.body.isDynamic()) p.body.setBodyType(held ? RAPIER.RigidBodyType.Dynamic : RAPIER.RigidBodyType.Fixed, true);
    if (held) { p.body.setRotation(0, true); p.body.setAngvel(0, true); return; }
    const o = p.body.translation();
    guide(game, e, dt);
    // The net: what came in through the rim sinks slowly through it, to the middle.
    const caught: Map<Part, boolean> = e.rt.caught, now = new Set<Part>();
    for (const { entity, part } of game.inSensor(e.rt.zone)) {
      if (entity === e || part.tag === 'rope' || !part.body.isDynamic() || game.held === part) continue;
      now.add(part);
      const t = part.body.translation(), v = part.body.linvel();
      if (!caught.has(part)) {
        const through = t.y < o.y + 0.25 && v.y > -0.5;
        caught.set(part, through);
        if (through) { sfx('swish', { x: t.x, y: t.y, strength: Math.min(1, 0.4 + v.y / 8) }); e.rt.swishAt = game.time; }
      }
      if (!caught.get(part)) continue;
      part.body.setLinvel({ x: (o.x - t.x) * PULL, y: Math.min(NET_V, Math.max(0.6, v.y)) }, true);
      part.body.setAngvel(part.body.angvel() * 0.9, true);
      game.resetMotion(part);
    }
    for (const [part, through] of caught) {
      if (now.has(part)) continue;
      caught.delete(part);
      if (!through || part.removed || part.body.translation().y < o.y + NET * 0.6) continue;
      // Through the net: a basket.
      e.state.baskets++;
      const at = { x: o.x, y: o.y + NET };
      click(game, e, at, nearestAppliance(game, e, at, RANGE));
    }
    e.rt.full = now.size > 0 && [...now].some((q) => caught.get(q));
  },

  /** Not idle while the net sways after a swish. */
  idle: (game, e) => game.time - (e.rt.swishAt ?? -9) >= 1.2,

  render(game, e) {
    const v = e.parts[0].view, front = e.rt.front as Container, net = e.rt.net as Sprite;
    front.position.copyFrom(v.position);
    front.rotation = v.rotation;
    // The net stretches round what is in it, and sways a moment after.
    const k = Math.max(0, 1 - (game.time - (e.rt.swishAt ?? -9)) / 1.2);
    net.height = NET * (e.rt.full ? 1.25 : 1 + 0.08 * k * Math.sin(game.time * 25));
    net.rotation = 0.04 * k * Math.sin(game.time * 17);
  },
});

/**
 * Hidden guide: something flying towards the rim from above, that would come down close by it,
 * drifts sideways so it comes down through the middle.
 */
function guide(game: Game, e: Entity, dt: number) {
  const o = e.parts[0].body.translation();
  for (const { entity, part } of game.inBox({ x: o.x, y: o.y - GUIDE_Y / 2 }, { x: GUIDE_X, y: GUIDE_Y / 2 })) {
    if (entity === e || entity.def.kind === 'stroke' || part.tag === 'rope' || !part.body.isDynamic() || game.held === part) continue;
    const t = part.body.translation(), v = part.body.linvel(), g = GRAVITY * part.body.gravityScale();
    const dx = t.x - o.x, dy = o.y - t.y, d = v.y * v.y + 2 * g * dy;
    if (dy < 0.05 || dy > GUIDE_Y || d < 0 || g <= 0) continue;
    // In flight only: not what rests or rolls on something (a shelf above the hoop).
    let on = false;
    game.touching(part, () => { on = true; });
    if (on) continue;
    // When it gets down to the rim, and where it would be then.
    const when = (-v.y + Math.sqrt(d)) / g, miss = dx + v.x * when;
    if (when < STEP || Math.abs(miss) > MISS) continue;
    const want = -dx / when;
    part.body.setLinvel({ x: v.x + (want - v.x) * Math.min(1, GUIDE * dt), y: v.y }, true);
    game.resetMotion(part);
  }
}
