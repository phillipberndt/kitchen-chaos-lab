// Pixi setup: textures, the camera, and the room backdrop.
import { Application, Assets, Container, Graphics, Sprite, Texture } from 'pixi.js';

/** Screen pixels per world unit at zoom 1. */
export const PX = 100;

const textures = new Map<string, Texture>();

/** URL of every src/sprites/<name>.svg, all loaded at startup: dropping a file in is enough. */
const SPRITE_URLS: Record<string, string> = Object.fromEntries(
  Object.entries(import.meta.glob('./sprites/*.svg', { eager: true, query: '?url', import: 'default' }) as Record<string, string>)
    .map(([path, url]) => [path.slice('./sprites/'.length, -'.svg'.length), url]),
);
export const SPRITES = Object.keys(SPRITE_URLS);
export const spriteUrl = (name: string) => SPRITE_URLS[name];

export async function loadTextures() {
  await Promise.all(SPRITES.map(async (name) => {
    // SVGs rasterize once, at resolution 2: sharp at the zooms played at (a little soft zoomed right in), at under half the memory of 3.
    textures.set(name, await Assets.load({ src: SPRITE_URLS[name], format: 'svg', data: { resolution: 2 } }));
  }));
}

export function tex(name: string): Texture {
  const t = textures.get(name);
  if (!t) throw new Error(`missing sprite ${name}`);
  return t;
}

/** Sprite centered on its part, sized in world units. (ox, oy) shifts it within the part. */
export function sprite(name: string, w: number, h: number, ox = 0, oy = 0): Sprite {
  const s = new Sprite(tex(name));
  s.anchor.set(0.5);
  s.width = w;
  s.height = h;
  s.position.set(ox, oy);
  return s;
}

/**
 * A decal of sprite `name` (an ink mark, a punched hole), w × h, put on `host` (a part's view, or
 * game.decals for the floor) at `local` (part-local, as game.worldToLocal gives it), turned `a`
 * against the part. It keeps its size and handedness whatever the host view's scale (a toy car
 * facing left is mirrored by it). Paint and scorch leave decals alone, a crumpled sheet hides them,
 * and a drawing cut in two hands each to the piece it is on. E.g. decal('punch_hole', 0.07, 0.07,
 * paper.parts[0].view, { x: 0.2, y: 0 }, 0).
 */
export function decal(name: string, w: number, h: number, host: Container, local: { x: number; y: number }, a: number): Sprite {
  const sx = host.scale.x || 1, sy = host.scale.y || 1;
  const s = sprite(name, w, h, local.x / sx, local.y / sy);
  s.scale.set(s.scale.x / sx, s.scale.y / sy);
  s.rotation = Math.sign(sx * sy) * a;
  (s as any).decal = name;
  host.addChild(s);
  return s;
}

/** Container holding one sprite, as used for part views. */
export function partView(name: string, w: number, h: number, ox = 0, oy = 0): Container {
  const c = new Container();
  c.addChild(sprite(name, w, h, ox, oy));
  return c;
}

/** The room: left/right bound where things are placed, `wall` the side walls' inner faces (±). */
export const WORLD = { left: -30, right: 30, top: -20, floor: 0, wall: 34 };

export class Camera {
  zoom = 1;
  x = 0;
  y = -3;
  constructor(public app: Application, public stage: Container) {}

  scale() { return PX * this.zoom; }

  apply() {
    const s = this.scale();
    this.stage.scale.set(s);
    this.stage.position.set(this.app.screen.width / 2 - this.x * s, this.app.screen.height / 2 - this.y * s);
  }

  toWorld(sx: number, sy: number) {
    const s = this.scale();
    return { x: (sx - this.app.screen.width / 2) / s + this.x, y: (sy - this.app.screen.height / 2) / s + this.y };
  }

  /** Zoom by factor f keeping screen point (sx, sy) fixed. */
  zoomAt(f: number, sx: number, sy: number) {
    const before = this.toWorld(sx, sy);
    this.zoom = Math.min(3, Math.max(0.25, this.zoom * f));
    const after = this.toWorld(sx, sy);
    this.x += before.x - after.x;
    this.y += before.y - after.y;
    this.clamp();
  }

  pan(dsx: number, dsy: number) {
    this.x -= dsx / this.scale();
    this.y -= dsy / this.scale();
    this.clamp();
  }

  /** Keeps the view in the room: its edges can reach the side walls but not go past them. */
  clamp() {
    const reach = Math.max(0, WORLD.wall - this.app.screen.width / 2 / this.scale());
    this.x = Math.min(reach, Math.max(-reach, this.x));
    this.y = Math.min(WORLD.floor + 2, Math.max(WORLD.top, this.y));
  }
}

/** Kitchen wall with wallpaper stripes, a skirting board and a tiled floor. */
export function backdrop(): Container {
  const c = new Container();
  const w = WORLD.right - WORLD.left + 20, x0 = WORLD.left - 10, top = WORLD.top - 10;
  const g = new Graphics();
  g.rect(x0, top, w, -top).fill(0xfff4e6);
  for (let x = x0; x < x0 + w; x += 1.2) g.rect(x, top, 0.5, -top).fill({ color: 0xffe8cc, alpha: 0.7 });
  // little flowers on the wallpaper
  for (let x = x0 + 0.6; x < x0 + w; x += 2.4) {
    for (let y = top + 1; y < -1; y += 2.4) {
      const yy = y + ((Math.round(x / 2.4) % 2) * 1.2);
      g.circle(x, yy, 0.09).fill({ color: 0xf783ac, alpha: 0.35 });
    }
  }
  g.rect(x0, -0.35, w, 0.35).fill(0xc08457).rect(x0, -0.35, w, 0.06).fill(0x8d5a3b);
  g.rect(x0, 0, w, 12).fill(0xe9ecef);
  for (let x = x0; x < x0 + w; x += 1) {
    for (let y = 0; y < 12; y += 1) if ((Math.floor(x) + y) % 2 === 0) g.rect(x, y, 1, 1).fill(0xdee2e6);
  }
  g.rect(x0, 0, w, 0.08).fill(0x2b2118);
  c.addChild(g);
  return c;
}
