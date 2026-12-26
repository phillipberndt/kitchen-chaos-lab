// Desk fan: switched on (tap it), it blows a wind cone to its left.
// Blows out candles, pushes balloons and light things, fans flames.
import RAPIER from '@dimforge/rapier2d-deterministic-compat';
import { OBJ_GROUPS, register, rot } from '../game';
import { hum, sfx } from '../sound';
import { partView, sprite } from '../view';

register({
  kind: 'fan',
  gives: ['wind'],
  takes: ['switch'],
  appliance: true,
  upright: true,
  material: { heatRate: 0.3 },

  create(game, e, x, y) {
    const box = (hx: number, hy: number, cx: number, cy: number, d: number) =>
      RAPIER.ColliderDesc.cuboid(hx, hy).setTranslation(cx, cy).setDensity(d).setFriction(0.8).setCollisionGroups(OBJ_GROUPS);
    const view = partView('fan_base', 0.8, 0.7);
    const head = sprite('fan_head', 0.6, 1.0, -0.125, -0.35);
    view.addChild(head);
    e.rt.head = head;
    game.addPart(e, x, y, 0, [box(0.4, 0.075, 0, 0.275, 3), box(0.04, 0.3, 0, -0.05, 1), box(0.3, 0.5, -0.125, -0.35, 0.3)], view);
    e.state.on ??= true;
  },

  buildPoke(game, e, part, p) { this.poke!(game, e, part, p); },

  poke(game, e) {
    e.state.on = !e.state.on;
    sfx('click', e.parts[0].body.translation());
    void game;
    return true;
  },

  update(game, e) {
    if (e.state.on) hum(`fan:${e.id}`, 'fan', { ...e.parts[0].body.translation(), strength: 0.55 });
    void game;
  },

  /** Not idle while on (it hums, its head buzzes). */
  idle: (game, e) => !e.state.on,

  winds(game, e) {
    if (!e.state.on) return [];
    const p = e.parts[0];
    const o = game.localToWorld(p, { x: -0.45, y: -0.35 });
    const d = rot(p.body.rotation(), { x: -1, y: 0 });
    return [{ x: o.x, y: o.y, dx: d.x, dy: d.y, len: 5, width: 0.9, strength: 14 }];
  },

  render(game, e) {
    // Buzz the head while running.
    e.rt.head.position.y = -0.35 + (e.state.on ? 0.012 * Math.sin(game.time * 90) : 0);
  },
});
