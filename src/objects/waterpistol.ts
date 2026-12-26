// Water pistol: an orange plastic toy pistol with a clear tank on top. A tap squirts a thin fast jet
// of water out of its nozzle the way it points, for a moment; so does something running into its
// trigger or its back (a marble rolling into its grip). The jet is real water: it pushes
// light things over and fills what it lands in. Its tank (it shows how much is left) holds a few
// squirts; water around it (lying in a puddle, under the kitchen tap) fills it up
// again. Stands on its grip and pump; a tap while building turns it round. Plastic: it floats, burns.
import RAPIER from '@dimforge/rapier2d-deterministic-compat';
import { Container, Sprite } from 'pixi.js';
import { Entity, Game, OBJ_GROUPS, register, rot, Vec } from '../game';
import { WATER } from '../fluid/pool';
import { sfx } from '../sound';
import { sprite } from '../view';

const W = 0.9, H = 0.55;
/** Where the jet leaves the nozzle (part-local, facing +x); the tank's water (middle, size). */
const MUZZLE = { x: 0.43, y: -0.03 }, TANK = { x: -0.15, y: -0.18, w: 0.36, h: 0.1 };
/** Water particles a full tank holds; per squirt, for SQUIRT s at RATE a second, at JET_V units/s. */
export const FULL = 200;
const SQUIRT = 0.4, RATE = 100, JET_V = 8;
/** Something running into its trigger, or its back behind REAR (the grip, the tank's end), from the side with more than PUSH impulse in a step pulls the trigger (it is too light to stop a marble, so no hit()). */
const TRIGGER = 5, REAR = -0.2, PUSH = 0.03;
/** Around it (facing +x): water in here goes into the tank, REFILL particles a step at most, once it has not squirted for DRY s. */
const AROUND = { x: -0.04, y: -0.04, hx: 0.48, hy: 0.32 }, REFILL = 3, DRY = 0.3;

const local = (e: Entity, v: Vec) => ({ x: v.x * e.state.dir, y: v.y });

register({
  kind: 'waterpistol',
  gives: ['water', 'push'],
  takes: ['push', 'roll', 'water'],
  material: { flammable: { ignite: 380, burnTime: 6 }, heatRate: 0.4, sound: 'soft' },

  create(game, e, x, y) {
    e.state.dir ??= 1;
    e.state.water ??= FULL;
    e.state.squirt ??= 0;
    const view = new Container();
    e.rt.water = sprite('waterpistol_water', TANK.w, TANK.h, TANK.x, TANK.y);
    view.addChild(sprite('waterpistol', W, H), e.rt.water);
    game.addPart(e, x, y, 0, [], view);
    shape(game, e);
    e.rt.flow = 0;
  },

  buildPoke(game, e) {
    e.state.dir = -e.state.dir;
    shape(game, e);
    sfx('click', e.parts[0].body.translation());
  },

  poke(game, e) { pull(game, e); return true; },

  update(game, e, dt) {
    const p = e.parts[0], s = e.state;
    if (p.removed) return;
    if (s.squirt <= 0 && pushedBack(game, e)) pull(game, e);
    if (s.squirt <= 0) {
      if (s.water < FULL && game.time - (e.rt.last ?? -1) > DRY) s.water += game.fluid.remove(WATER, p, { ...AROUND, x: AROUND.x * s.dir }, Math.min(REFILL, FULL - s.water));
      return;
    }
    s.squirt -= dt;
    e.rt.last = game.time;
    const d = rot(p.body.rotation(), { x: s.dir, y: 0 }), o = game.localToWorld(p, local(e, MUZZLE)), v = p.body.linvel();
    for (e.rt.flow += RATE * dt; e.rt.flow >= 1 && s.water > 0; e.rt.flow--) {
      const k = (game.random() - 0.5) * 0.04;
      game.fluid.emit(WATER, o.x + d.x * 0.08 - d.y * k, o.y + d.y * 0.08 + d.x * k, v.x + d.x * JET_V, v.y + d.y * JET_V);
      s.water--;
    }
    if (s.water <= 0) s.squirt = 0;
  },

  render(game, e) {
    const v = e.parts[0].view, w = e.rt.water as Sprite, k = e.state.water / FULL;
    v.scale.x = Math.abs(v.scale.x) * e.state.dir;
    w.visible = k > 0;
    w.height = TANK.h * k;
    w.y = TANK.y + TANK.h / 2 - w.height / 2;
    void game;
  },
});

/** The trigger: a squirt, or with an empty tank only a click. */
function pull(game: Game, e: Entity) {
  const s = e.state, at = game.localToWorld(e.parts[0], local(e, MUZZLE));
  if (s.squirt > 0) return;
  if (s.water <= 0) { sfx('click', at); sfx('puff', { ...at, strength: 0.2, pitch: 1.6 }); return; }
  s.squirt = SQUIRT;
  e.rt.flow = 0;
  sfx('pssht', { ...at, strength: 0.6, pitch: 1.4 });
}

/** Whether something (not the room) runs into its trigger, or into its back (behind REAR), from the side. */
function pushedBack(game: Game, e: Entity) {
  const p = e.parts[0], b = p.body;
  let push = false;
  for (let i = 0; i < b.numColliders() && !push; i++) {
    const c = b.collider(i);
    game.world.contactPairsWith(c, (o) => {
      if (push || !o.parent()?.isDynamic()) return;
      game.world.contactPair(c, o, (m) => {
        let j = 0;
        for (let k = 0; k < m.numContacts(); k++) j += m.contactImpulse(k);
        const q = m.numSolverContacts() > 0 ? m.solverContactPoint(0) : null;
        if (!q || j < PUSH || Math.abs(rot(-b.rotation(), m.normal()).x) < 0.3) return;
        if (i === TRIGGER || game.worldToLocal(p, q).x * e.state.dir < REAR) push = true;
      });
    });
  }
  return push;
}

/** Colliders for its facing: barrel, nozzle, tank, grip, pump and trigger. */
function shape(game: Game, e: Entity) {
  const b = e.parts[0].body;
  while (b.numColliders()) game.world.removeCollider(b.collider(0), true);
  const box = (hx: number, hy: number, x: number, y: number) => {
    const c = local(e, { x, y });
    game.world.createCollider(RAPIER.ColliderDesc.roundCuboid(hx - 0.02, hy - 0.02, 0.02).setTranslation(c.x, c.y)
      .setDensity(0.6).setFriction(0.6).setRestitution(0.2).setCollisionGroups(OBJ_GROUPS), b);
  };
  box(0.38, 0.07, -0.04, -0.03);
  box(0.045, 0.035, 0.385, -0.03);
  box(0.21, 0.08, -0.15, -0.18);
  box(0.09, 0.11, -0.33, 0.14);
  box(0.1, 0.11, 0.2, 0.14);
  box(0.04, 0.055, -0.16, 0.095);
}
