// Toy car: a tin pull-back car. Slide it along the floor (or any surface) and let go: it drives off
// the other way, the further you pulled, the longer. A tap, or the remote control's click (an RC car), winds it a little and sends it forward.
// Wind (a fan, a hair dryer) turns its key and winds it up too, so it drives off downwind. Tin, so
// the magnet pulls it. Driving into a domino row it knocks it over. Launched (trampoline, mousetrap) it does a stunt flip and lands on its wheels.
import RAPIER from '@dimforge/rapier2d-deterministic-compat';
import { Entity, Game, GRAVITY, OBJ_GROUPS, Part, register, motorVelocity, wrap } from '../game';
import { inCone } from '../systems';
import { pushOver } from '../assists';
import { partView, sprite } from '../view';
import { hum, sfx } from '../sound';

const WHEEL_R = 0.14, WHEEL_X = 0.28, WHEEL_Y = 0.1;
/** Top speed (units/s) and the most driving time a pull-back stores (s). */
const SPEED = 3.2, MAX_WIND = 4;
/** Driving seconds per unit pulled back; a pull shorter than MIN_PULL is just moving it. */
const PER_UNIT = 2.2, MIN_PULL = 0.25;
/** A surface this far below the wheels still counts as "on the floor" while pulling back. */
const NEAR = 0.35;
/** Wheel motor strength driving, and rolling resistance coasting. */
const MOTOR = 30, ROLL = 2;
const KEY = { x: -0.04, y: -0.41 };

register({
  kind: 'toycar',
  gives: ['push', 'roll', 'drive'],
  takes: ['wind', 'launch', 'push'],
  remote: true,
  upright: true,
  material: { metal: true, heatRate: 0.5 },

  create(game, e, x, y) {
    e.state.wind ??= 0;
    e.state.dir ??= 1;
    const view = partView('toycar', 1.0, 0.46, 0, -0.11);
    const key = sprite('toycar_key', 0.28, 0.2, KEY.x, KEY.y);
    view.addChild(key);
    e.rt.key = key;
    e.rt.keyScale = key.scale.x;
    e.rt.keyPhase = 0;
    const box = (hx: number, hy: number, cx: number, cy: number, d: number) =>
      RAPIER.ColliderDesc.roundCuboid(hx - 0.04, hy - 0.04, 0.04).setTranslation(cx, cy).setDensity(d).setFriction(0.5).setCollisionGroups(OBJ_GROUPS);
    const body = game.addPart(e, x, y, 0, [box(0.46, 0.12, 0, -0.02, 1.5), box(0.19, 0.1, -0.03, -0.22, 0.5)], view);
    body.body.setAngularDamping(0.3);
    for (const sx of [-1, 1]) {
      const w = game.addPart(e, x + sx * WHEEL_X, y + WHEEL_Y, 0,
        [RAPIER.ColliderDesc.ball(WHEEL_R).setDensity(1).setFriction(1.4).setCollisionGroups(OBJ_GROUPS)],
        partView('toycar_wheel', WHEEL_R * 2, WHEEL_R * 2), 'wheel');
      w.view.zIndex = 1;
      (e.rt.axles ??= []).push(game.joint(RAPIER.JointData.revolute({ x: sx * WHEEL_X, y: WHEEL_Y }, { x: 0, y: 0 }), body.body, w.body));
    }
    e.view.sortableChildren = true;
    e.rt.pull = 0;
  },

  update(game, e, dt) {
    const [body, ...wheels] = e.parts;
    if (body.removed || wheels.some((w) => w.removed)) return;
    const s = e.state;
    const held = !!game.held && e.parts.includes(game.held);
    const x = body.body.translation().x;

    // Pull-back: count sideways travel while it is carried along a surface.
    if (held) {
      if (e.rt.lastX !== undefined && onSurface(game, e, wheels)) e.rt.pull += x - e.rt.lastX;
    } else if (e.rt.wasHeld) {
      const pull = e.rt.pull;
      // Let go in the air, it was carried, not pulled back.
      if (Math.abs(pull) >= MIN_PULL && onSurface(game, e, wheels)) {
        s.dir = pull > 0 ? -1 : 1; s.wind = Math.min(MAX_WIND, Math.abs(pull) * PER_UNIT + 0.4);
        sfx('click', { ...e.parts[0].body.translation(), pitch: 1.6 });
      }
      e.rt.pull = 0;
    }
    e.rt.lastX = x;
    e.rt.wasHeld = held;

    // Wind turns the key: winds it up and sends it off downwind.
    const k = game.localToWorld(body, KEY);
    let blow = 0, gust = 0;
    for (const w of game.winds) { const b = w.strength * inCone(w, k); blow += b; gust += b * w.dx; }
    if (blow > 2 && !held) {
      s.wind = Math.min(MAX_WIND, s.wind + blow * 0.3 * dt);
      if (Math.abs(gust) > blow * 0.3) s.dir = gust > 0 ? 1 : -1;
      e.rt.keyPhase += dt * 12;
    }

    launchFlip(game, e, body, wheels, held, dt);

    // Drive: wheel motors spin while there is wind left; it runs down slowly at the end.
    // Only with a wheel on something: spinning up in the air, the wheels' torque would turn the car.
    const driving = s.wind > 0 && !held && !e.rt.stunt && onSurface(game, e, wheels, 0.05);
    if (driving) {
      e.rt.selfMoving = game.time; // a magnet lets go of it
      hum(`car:${e.id}`, 'fan', { ...e.parts[0].body.translation(), strength: 0.25, pitch: 2 });
      s.wind = Math.max(0, s.wind - dt);
      e.rt.keyPhase -= dt * 8;
    }
    const v = driving ? SPEED * Math.min(1, s.wind / 0.6 + 0.3) : 0;
    // Driving into a domino or a bowling pin, it pushes it over at the top instead of shoving it along
    // by its foot, and stalls against it (driving on, it would push the row's feet together under it).
    const ahead: { entity: Entity; part: Part }[] = [];
    if (driving) game.touching(body, (o) => { if (!ahead.some((a) => a.part === o.part)) ahead.push(o); });
    for (const { entity, part } of ahead) {
      if (!part.removed && pushOver(game, entity, part, s.dir * SPEED)) s.wind = 0;
    }
    for (const j of e.rt.axles as RAPIER.RevoluteImpulseJoint[]) {
      if (v > 0) motorVelocity(j, s.dir * v / WHEEL_R, MOTOR);
      else motorVelocity(j, 0, ROLL); // freewheel, with some rolling resistance
    }
    if (driving) for (const w of wheels) w.body.wakeUp();
  },

  buildPoke(game, e, part, p) { this.poke!(game, e, part, p); },

  poke(game, e) {
    // A tap, or the remote control's click, winds it a little and lets it go: off it drives, nose first.
    e.state.wind = Math.min(MAX_WIND, e.state.wind + 1.2);
    sfx('click', { ...e.parts[0].body.translation(), pitch: 1.6 });
    e.parts[0].body.wakeUp();
    void game;
    return true;
  },

  render(game, e) {
    const body = e.parts[0];
    if (body.removed) return;
    body.view.scale.x = e.state.dir < 0 ? -1 : 1;
    const key = e.rt.key;
    const c = Math.cos(e.rt.keyPhase);
    key.scale.x = e.rt.keyScale * (c >= 0 ? 1 : -1) * Math.max(0.15, Math.abs(c));
    void game;
  },
});

/** Whether any of its parts really touches something else (sensors and near misses aside). */
function landing(game: Game, e: Entity) {
  for (const p of e.parts) for (let i = 0; i < p.body.numColliders(); i++) {
    const c = p.body.collider(i);
    let hit = false;
    game.world.contactPairsWith(c, (o) => {
      game.world.contactPair(c, o, (m) => { for (let k = 0; k < m.numContacts(); k++) if (m.contactDist(k) < 0.02) hit = true; });
      if (hit && game.info(o)?.entity === e) hit = false;
    });
    if (hit) return true;
  }
  return false;
}

/** Whether a wheel is on, or just above, something solid (not the car itself: upside down, its body is below the wheels). */
function onSurface(game: Game, e: Entity, wheels: Part[], near = NEAR) {
  const other = (c: RAPIER.Collider) => game.info(c)?.entity !== e;
  for (const w of wheels) {
    const t = w.body.translation();
    const ray = new RAPIER.Ray({ x: t.x, y: t.y + WHEEL_R + 0.01 }, { x: 0, y: 1 });
    if (game.world.castRay(ray, near, true, RAPIER.QueryFilterFlags.EXCLUDE_SENSORS, undefined, undefined, undefined, other)) return true;
  }
  return false;
}

/**
 * Stunt flip: when something throws it up fast, it turns exactly once (nose first) on the way, timed
 * to land on its wheels at the height it took off from.
 */
function launchFlip(game: Game, e: Entity, body: Part, wheels: Part[], held: boolean, dt: number) {
  const v = body.body.linvel();
  const prev = e.rt.vy ?? v.y;
  e.rt.vy = v.y;
  const a = body.body.rotation();
  if (held) { e.rt.stunt = null; return; }
  if (game.time < (e.rt.rightUntil ?? -1)) body.body.setAngvel(Math.max(-5, Math.min(5, -wrap(a) * 10)), true);
  if (!e.rt.stunt && v.y < -4.5 && v.y - prev < -4) {
    e.rt.stunt = { turn: 2 * Math.PI * (e.state.dir < 0 ? -1 : 1), turned: 0, last: a, y0: body.body.translation().y, t: 0, vx: v.x };
  }
  const st = e.rt.stunt;
  if (!st) return;
  st.t += dt;
  // rotation() wraps around at half a turn: add up the steps instead.
  const da = a - st.last;
  st.turned += wrap(da);
  st.last = a;
  const y = body.body.translation().y;
  // Time left until it is back at take-off height.
  const disc = v.y * v.y + 2 * GRAVITY * (st.y0 - y);
  const left = disc > 0 ? (-v.y + Math.sqrt(disc)) / GRAVITY : 0;
  const rem = st.turn - st.turned;
  if ((v.y > 0 && (left < 0.03 || landing(game, e))) || st.t > 3 || Math.abs(rem) < 0.05) {
    e.rt.stunt = null;
    // Nearly round: stop the spin and settle onto the wheels.
    if (Math.abs(rem) < 1.2) { body.body.setAngvel(0, true); e.rt.rightUntil = game.time + 0.6; }
    // Lands going the way it took off, not knocked sideways by its own wheels hitting first.
    for (const q of e.parts) q.body.setLinvel({ x: st.vx, y: q.body.linvel().y }, true);
    return;
  }
  const w = Math.max(-18, Math.min(18, rem / Math.max(left - 0.08, 0.12)));
  body.body.setAngvel(w, true);
  body.body.setLinvel({ x: st.vx, y: v.y }, true);
  // Carry the wheels round with it, so the axles don't fight the turn.
  const c = body.body.translation();
  for (const q of wheels) {
    const t = q.body.translation(), r = { x: t.x - c.x, y: t.y - c.y };
    q.body.setLinvel({ x: st.vx - w * r.y, y: v.y + w * r.x }, true);
  }
}
