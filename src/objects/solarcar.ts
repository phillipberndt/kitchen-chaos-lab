// Solar car: a little car with a solar panel on a post. It drives while light falls on its panel
// (lightAt in systems.ts: a lamp, the flashlight, a candle, anything burning), the brighter the
// faster, and stops in the dark or in a shadow (a domino or a book between it and the light).
// A tap turns it round. Plastic: it burns.
import RAPIER from '@dimforge/rapier2d-deterministic-compat';
import { Entity, Game, OBJ_GROUPS, Part, register, motorVelocity } from '../game';
import { lightAt } from '../systems';
import { partView } from '../view';
import { hum, sfx } from '../sound';

const W = 0.9, H = 0.38;
const WHEEL_R = 0.12, WHEEL_X = 0.29, WHEEL_Y = 0.13;
/** The panel's middle (part frame). */
const PANEL = { x: 0, y: -0.15 };
/** Top speed (units/s) at full light; less light than DIM does nothing. */
const SPEED = 2.2, DIM = 0.08;
const MOTOR = 25, ROLL = 8;

register({
  kind: 'solarcar',
  gives: ['push', 'drive'],
  takes: ['light'],
  upright: true,
  material: { flammable: { ignite: 300, burnTime: 6 }, heatRate: 0.4 },

  create(game, e, x, y) {
    e.state.dir ??= 1;
    const body = game.addPart(e, x, y, 0, [
      RAPIER.ColliderDesc.roundCuboid(W / 2 - 0.06, 0.07, 0.04).setTranslation(0, 0.02).setDensity(1.2).setFriction(0.5).setCollisionGroups(OBJ_GROUPS),
      RAPIER.ColliderDesc.roundCuboid(0.22, 0.02, 0.02).setTranslation(-0.01, -0.15).setDensity(0.3).setFriction(0.5).setCollisionGroups(OBJ_GROUPS),
    ], partView('solarcar', W, H, 0, -0.04));
    body.body.setAngularDamping(0.3);
    for (const sx of [-1, 1]) {
      const w = game.addPart(e, x + sx * WHEEL_X, y + WHEEL_Y, 0,
        [RAPIER.ColliderDesc.ball(WHEEL_R).setDensity(1).setFriction(1.4).setCollisionGroups(OBJ_GROUPS)],
        partView('toycar_wheel', WHEEL_R * 2, WHEEL_R * 2), 'wheel');
      w.view.zIndex = 1;
      (e.rt.axles ??= []).push(game.joint(RAPIER.JointData.revolute({ x: sx * WHEEL_X, y: WHEEL_Y }, { x: 0, y: 0 }), body.body, w.body));
    }
    e.view.sortableChildren = true;
  },

  update(game, e) {
    const [body, ...wheels] = e.parts;
    if (body.removed || wheels.some((w) => w.removed)) return;
    const held = !!game.held && e.parts.includes(game.held);
    // On the panel, or on the body: a beam low along the floor counts too.
    const light = Math.max(lightAt(game, game.localToWorld(body, PANEL), e), lightAt(game, body.body.translation(), e));
    const driving = light > DIM && !held && onWheels(game, e, wheels);
    const v = driving ? SPEED * Math.min(1, 0.4 + light) : 0;
    if (driving) {
      hum(`solar:${e.id}`, 'fan', { ...body.body.translation(), strength: 0.15 + 0.15 * Math.min(1, light), pitch: 2.6 });
      for (const w of wheels) w.body.wakeUp();
    }
    for (const j of e.rt.axles as RAPIER.RevoluteImpulseJoint[]) {
      if (v > 0) motorVelocity(j, e.state.dir * Math.round(v / WHEEL_R * 4) / 4, MOTOR);
      else motorVelocity(j, 0, ROLL);
    }
  },

  buildPoke(game, e, part, p) { this.poke!(game, e, part, p); },

  poke(game, e) {
    e.state.dir = -e.state.dir;
    sfx('click', { ...e.parts[0].body.translation(), pitch: 1.7 });
    e.parts[0].body.wakeUp();
    void game;
    return true;
  },

  render(game, e) {
    const body = e.parts[0];
    if (!body.removed) body.view.scale.x = e.state.dir < 0 ? -1 : 1;
    void game;
  },
});

/** Whether a wheel is on something solid (not the car itself). */
function onWheels(game: Game, e: Entity, wheels: Part[]) {
  const other = (c: RAPIER.Collider) => game.info(c)?.entity !== e;
  for (const w of wheels) {
    const t = w.body.translation();
    const ray = new RAPIER.Ray({ x: t.x, y: t.y + WHEEL_R + 0.01 }, { x: 0, y: 1 });
    if (game.world.castRay(ray, 0.05, true, RAPIER.QueryFilterFlags.EXCLUDE_SENSORS, undefined, undefined, undefined, other)) return true;
  }
  return false;
}
