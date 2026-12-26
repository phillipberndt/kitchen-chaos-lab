// Coat hanger: a light wire triangle with a hook on top. Let go with its hook at something to hang
// on (a string, a plunger stuck on, a driven nail, a board, another hanger's bar, anything fixed in
// place) it hangs there by the hook and swings; a tack through the hook hangs it too, and the
// pulley's hook takes it by its hook. Things hang on its bar: a string end let go on it ties on, a
// bucket let go with its bail at the bar hangs there by the bail (bucket.ts), a clothes peg let go
// on the bar clips on (clothespeg.ts). A tap or a knock sets a hanging one swinging. Metal: the
// magnet pulls it, it clinks.
import RAPIER from '@dimforge/rapier2d-deterministic-compat';
import { fixedInPlace } from '../build';
import { Entity, G_OBJ, Game, OBJ_GROUPS, Vec, groups, register } from '../game';
import { sfx } from '../sound';
import { sprite } from '../view';
import { Container } from 'pixi.js';

/** Part-local: where it rests on what it hangs on (inside the top of its hook), the neck, the bar's ends. */
export const HOOK: Vec = { x: 0, y: -0.39 };
const NECK: Vec = { x: 0, y: -0.16 }, BAR_Y = 0.27, BAR_X = 0.62, WIRE = 0.035;
/** Let go with its hook this close to something to hang on, it hangs there. */
const HANG_R = 0.35;

/** Hung by the hook on part `part` of entity `e`, at (lx, ly) on it. */
interface Hung { e: number; part: number; lx: number; ly: number }

register({
  kind: 'coathanger',
  gives: ['swing', 'metal', 'carry'],
  takes: ['string', 'pin', 'metal', 'push'],
  hangAt: HOOK,
  material: { metal: true, heatRate: 1 },

  create(game, e, x, y) {
    e.state.hung ??= null;
    const view = new Container();
    view.addChild(sprite('coathanger', 1.4, 0.88, 0, -0.08));
    const wire = (a: Vec, b: Vec) => {
      const len = Math.hypot(b.x - a.x, b.y - a.y);
      return RAPIER.ColliderDesc.capsule(len / 2, WIRE).setTranslation((a.x + b.x) / 2, (a.y + b.y) / 2)
        .setRotation(Math.atan2(b.y - a.y, b.x - a.x) - Math.PI / 2).setDensity(0.7).setFriction(0.5).setRestitution(0.2).setCollisionGroups(OBJ_GROUPS);
    };
    const l = { x: -BAR_X, y: BAR_Y }, r = { x: BAR_X, y: BAR_Y };
    const p = game.addPart(e, x, y, 0, [
      wire(NECK, l), wire(NECK, r), wire(l, r),
      // The hook: for a finger, a tack or a string end; it meets nothing, so it hangs on a string
      // without catching on it.
      RAPIER.ColliderDesc.ball(0.12).setTranslation(HOOK.x, HOOK.y + 0.05).setDensity(0).setCollisionGroups(groups(G_OBJ, 0)),
    ], view);
    p.body.setAngularDamping(1);
  },

  restoreLinks(game, e) { if (e.state.hung && !hangOn(game, e, e.state.hung)) e.state.hung = null; },

  update(game, e) {
    const p = e.parts[0];
    if (game.held === p) { e.rt.wasHeld = true; return; }
    if (e.rt.wasHeld) {
      e.rt.wasHeld = false;
      if (!attached(game, e)) hangNear(game, e);
    }
    const h = e.state.hung as Hung | null, on = h && game.entities.get(h.e)?.parts[h.part];
    if (h && (!on || on.removed)) unhang(game, e);
  },

  grabbed(game, e) { unhang(game, e); },

  // Hung on a board that is cut: it hangs on the piece there.
  strokeCut(game, e, old, pieceOf) {
    const h = e.state.hung as Hung | null;
    if (h?.e !== old.id) return;
    unhang(game, e);
    const q = pieceOf({ x: h.lx, y: h.ly }), n: Hung | null = q && { ...h, e: q.id, part: 0 };
    if (n && hangOn(game, e, n)) e.state.hung = n;
  },

  // Let go while building: it hangs where its hook is (on the pulley's hook it already does).
  released(game, e) { return !attached(game, e) && hangNear(game, e); },

  // A tap while building: taking hold of it took it off what it hangs on, so it hangs there again.
  buildPoke(game, e) { if (!attached(game, e)) hangNear(game, e); },

  poke(game, e, part, at) {
    // (Taking hold of it for the tap took it off what it hangs on.)
    if (!attached(game, e) && !hangNear(game, e)) return false;
    // Hanging: a push sets it swinging.
    const b = part.body;
    b.applyImpulse({ x: Math.sign(b.translation().x - at.x || 1) * b.mass() * 2.5, y: 0 }, true);
    sfx('metal', { ...at, strength: 0.25, pitch: 1.8 });
    return true;
  },
});

/** It hangs on something: by its own hook, a tack, the pulley's hook. */
function attached(game: Game, e: Entity) {
  if (e.state.hung) return true;
  let found = false;
  game.world.impulseJoints.forEachJointHandleAttachedToRigidBody(e.parts[0].body.handle, (h) => {
    const j = game.world.getImpulseJoint(h);
    if (!j) return;
    const o = j.body1().handle === e.parts[0].body.handle ? j.body2() : j.body1();
    // Not what hangs on it (a string tied on below, a bucket, a peg): what it hangs from is above the hook.
    const t = o.handle === game.ground.handle ? null : o.translation(), hook = game.localToWorld(e.parts[0], HOOK);
    if (!t || t.y < hook.y + 0.1 || (o.userData as { entity?: Entity } | undefined)?.entity?.def.kind === 'pulley') found = true;
  });
  return found || game.pins.some((q) => q.entity === e);
}

/** Let go with its hook at something to hang on: it hangs there. */
function hangNear(game: Game, e: Entity): boolean {
  const p = e.parts[0], at = game.localToWorld(p, HOOK);
  const n = game.nearest(at, (o, q) => o !== e && (q.tag === 'rope' || o.def.kind === 'coathanger' || fixedInPlace(game, o, [q])));
  if (!n || n.dist > HANG_R) return false;
  // Moved so the hook rests on it.
  const t = p.body.translation();
  p.body.setTranslation({ x: t.x + n.point.x - at.x, y: t.y + n.point.y - at.y + 0.02 }, true);
  p.body.setLinvel(n.part.body.linvel(), true);
  p.body.setAngvel(0, true);
  game.resetMotion(p);
  game.world.propagateModifiedBodyPositionsToColliders();
  const l = game.worldToLocal(n.part, n.point), h: Hung = { e: n.entity.id, part: n.entity.parts.indexOf(n.part), lx: l.x, ly: l.y };
  if (!hangOn(game, e, h)) return false;
  e.state.hung = h;
  sfx('metal', { ...n.point, strength: 0.35, pitch: 1.9 });
  return true;
}

function hangOn(game: Game, e: Entity, h: Hung): boolean {
  const o = game.entities.get(h.e)?.parts[h.part], p = e.parts[0];
  if (!o || o.removed || p.removed) return false;
  e.rt.hangJoint = game.joint(RAPIER.JointData.revolute(HOOK, { x: h.lx, y: h.ly }), p.body, o.body);
  return true;
}

function unhang(game: Game, e: Entity) {
  const j = e.rt.hangJoint as RAPIER.ImpulseJoint | undefined;
  if (j && game.world.getImpulseJoint(j.handle)) game.world.removeImpulseJoint(j, true);
  e.rt.hangJoint = undefined;
  e.state.hung = null;
}
