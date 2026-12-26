// Match: strike it on a matchbox (matchbox.ts) or hold it in a flame and it lights. A lit match
// is a small hand-held flame: it lights candles and string, pops balloons and burns for 10 s,
// then goes out for good. Wind or a tap blows it out (it can be relit until it has burnt down).
// While carried it passes through other objects.
import { Sprite } from 'pixi.js';
import { Entity, Game, OBJ_GROUPS, register } from '../game';
import RAPIER from '@dimforge/rapier2d-deterministic-compat';
import { sfx } from '../sound';
import { heatAt } from '../systems';
import { partView, tex } from '../view';

const HEAD = { x: 0.36, y: 0 }, BURN_TIME = 10;

register({
  kind: 'match',
  gives: ['fire', 'heat'],
  takes: ['wind', 'fire'],
  dispensable: false, // comes out of a matchbox
  material: { heatRate: 1.5, sound: 'wood' },

  create(game, e, x, y) {
    const stick = RAPIER.ColliderDesc.cuboid(0.33, 0.04).setTranslation(-0.04, 0).setDensity(0.8).setFriction(0.6).setCollisionGroups(OBJ_GROUPS);
    const head = RAPIER.ColliderDesc.ball(0.065).setTranslation(HEAD.x, HEAD.y).setDensity(1).setFriction(0.6).setCollisionGroups(OBJ_GROUPS);
    const view = partView('match', 0.8, 0.18);
    const flame = new Sprite(tex('flame'));
    flame.anchor.set(0.5, 0.85);
    flame.position.set(HEAD.x, HEAD.y);
    (flame as any).isFlame = true;
    view.addChild(flame);
    e.rt.flame = flame;
    const p = game.addPart(e, x, y, 0, [stick, head], view);
    p.body.setAngularDamping(0.5);
    e.state.lit ??= false;
    e.state.left ??= BURN_TIME;
    e.state.spent ??= false;
  },

  update(game, e, dt) {
    const p = e.parts[0], s = e.state, h = game.localToWorld(p, HEAD);
    // Carried, it passes through other objects, so its flame goes where the finger puts it
    // instead of the stick knocking the candle over first. (Striking uses a sensor, so it still works.)
    if (game.held === p) game.ghost(e);
    if (s.lit) {
      s.left -= dt;
      if (s.left <= 0) { s.lit = false; s.spent = true; game.fx('smoke', h.x, h.y - 0.1); sfx('puff', { ...h, strength: 0.5 }); }
      else if (game.windAt(h) > 3) out(game, e);
    } else if (!s.spent && !(game.time < (e.rt.fresh ?? -1)) && heatAt(game, h.x, h.y, p) > 180) light(game, e);
  },

  emitters(game, e) {
    if (!e.state.lit) return [];
    const h = game.localToWorld(e.parts[0], HEAD);
    return [{ x: h.x, y: h.y, T: 900, r: 0.9, part: e.parts[0] }];
  },

  lights(game, e) {
    if (!e.state.lit) return [];
    const h = game.localToWorld(e.parts[0], HEAD);
    return [{ x: h.x, y: h.y, strength: 0.4, r: 1.5, from: e }];
  },

  buildPoke(game, e, part, p) { this.poke!(game, e, part, p); },

  poke(game, e) {
    if (!e.state.lit) return false;
    out(game, e);
    return true;
  },

  render(game, e) {
    const fl = e.rt.flame as Sprite, s = e.state;
    fl.visible = s.lit;
    // Smaller as it burns down; always pointing up.
    const k = 0.6 + 0.4 * Math.max(0, s.left) / BURN_TIME;
    fl.width = 0.24 * k;
    fl.height = 0.36 * k * (1 + 0.15 * Math.sin(game.time * 23 + e.id));
    fl.rotation = -e.parts[0].body.rotation();
    const sp = e.parts[0].view.children[0] as Sprite, want = s.spent ? 'match_spent' : 'match';
    if (e.rt.tex !== want) { sp.texture = tex(want); e.rt.tex = want; }
  },
});

/** `struck`: rubbed on the box (scratch, then whoosh), else lit by a flame (whoosh). */
export function light(game: Game, e: Entity, struck = false) {
  if (e.state.lit || e.state.spent) return;
  e.state.lit = true;
  const h = game.localToWorld(e.parts[0], HEAD);
  sfx(struck ? 'strike' : 'whoosh', { ...h, strength: 0.8 });
  game.fx('sparks', h.x, h.y);
}

function out(game: Game, e: Entity) {
  e.state.lit = false;
  const h = game.localToWorld(e.parts[0], HEAD);
  game.fx('smoke', h.x, h.y - 0.1);
  sfx('puff', { ...h, strength: 0.7 });
}
