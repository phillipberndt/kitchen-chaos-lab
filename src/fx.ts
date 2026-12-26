// Short-lived effects with no physics: smoke, dust and steam puffs, sparks, foam, eraser crumbs and punched paper dots. game.fx(kind, x, y) adds one;
// Game.render() ages and draws them. Foam and spray fly off at a velocity (vx, vy) and slow to a stop.
// A beam (game.effects.beam) is a faint red line from (x, y) to (vx, vy) that fades: a click (clicks.ts).
import { Container, Graphics } from 'pixi.js';

export type FxKind = 'smoke' | 'dust' | 'steam' | 'sparks' | 'bang' | 'foam' | 'spray' | 'crumbs' | 'dots';
type Kind = FxKind | 'beam' | 'beamHit';

interface Fx { kind: Kind; x: number; y: number; vx: number; vy: number; age: number; seed: number; g: Graphics }

const LIFE: Record<Kind, number> = { smoke: 1.6, dust: 1.6, steam: 0.9, sparks: 0.35, bang: 0.4, foam: 0.5, spray: 0.6, crumbs: 0.7, dots: 1.2, beam: 0.6, beamHit: 0.6 };

export class Effects {
  private list: Fx[] = [];
  constructor(private layer: Container) {}

  /** Some effect is still under way. */
  get busy() { return this.list.length > 0; }

  beam(from: { x: number; y: number }, to: { x: number; y: number }, hit: boolean) { this.add(hit ? 'beamHit' : 'beam', from.x, from.y, to.x, to.y); }

  add(kind: Kind, x: number, y: number, vx = 0, vy = 0) {
    const g = new Graphics();
    // Smoke behind the objects, so it doesn't hide the flames it rises from.
    g.zIndex = kind === 'smoke' ? -2 : 50;
    this.layer.addChild(g);
    this.list.push({ kind, x, y, vx, vy, age: 0, seed: Math.random() * 1000, g });
  }

  /** Called once per frame with the frame's duration. */
  update(dt: number) {
    for (const f of this.list) {
      f.age += dt;
      const k = f.age / LIFE[f.kind], g = f.g;
      g.clear();
      if (k >= 1) continue;
      if (f.kind === 'smoke' || f.kind === 'dust' || f.kind === 'steam') {
        // Three blobs drifting up and growing: gray smoke and dust (only smoke sets the detector off), white steam.
        for (let i = 0; i < 3; i++) {
          const x = f.x + Math.sin(f.seed + i * 2 + k * 3) * 0.12, y = f.y - k * 0.9 - i * 0.12;
          g.circle(x, y, 0.08 + k * 0.18 + i * 0.03).fill(f.kind !== 'steam' ? { color: 0x868e96, alpha: 0.45 * (1 - k) } : { color: 0xffffff, alpha: 0.8 * (1 - k) });
        }
      } else if (f.kind === 'foam') {
        // A cream blob with a light-brown one beside it, slowing down, sagging a little and swelling.
        const s = f.age * (1 - k / 2), x = f.x + f.vx * s, y = f.y + f.vy * s + 1.5 * f.age * f.age, r = 0.06 + k * 0.08;
        const alpha = Math.min(1, 2.5 * (1 - k)), a = f.seed;
        // Drawn at unit size and scaled: a circle this small in world units comes out as a diamond.
        g.position.set(x, y); g.scale.set(r);
        g.circle(0, 0, 1).fill({ color: 0xfff4e6, alpha }).stroke({ width: 0.25, color: 0x2b2118, alpha: 0.3 * alpha });
        g.circle(Math.cos(a) * 0.8, Math.sin(a) * 0.8, 0.7).fill({ color: 0xe0b083, alpha });
      } else if (f.kind === 'spray') {
        // Extinguisher powder: a white puff that slows down and swells into a cloud.
        const s = f.age * (1 - k / 2), r = 0.07 + k * 0.2, alpha = 0.85 * (1 - k);
        // Kept above the floor: a jet aimed down spreads along it.
        g.position.set(f.x + f.vx * s, Math.min(-r, f.y + f.vy * s - 0.3 * f.age * f.age)); g.scale.set(r);
        g.circle(0, 0, 1).fill({ color: 0xffffff, alpha }).stroke({ width: 0.15, color: 0xadb5bd, alpha: 0.5 * alpha });
      } else if (f.kind === 'crumbs') {
        // Eraser crumbs: a few pink bits flying off at (vx, vy), spreading, and falling.
        for (let i = 0; i < 4; i++) {
          const a = f.seed + i * 1.7, x = f.x + (f.vx + Math.cos(a) * 0.7) * f.age, y = f.y + (f.vy + Math.sin(a) * 0.5) * f.age + 6 * f.age * f.age;
          g.rect(x - 0.025, y - 0.02, 0.05, 0.04).fill({ color: 0xf783ac, alpha: 1 - k * k });
        }
      } else if (f.kind === 'dots') {
        // Paper dots out of a hole punch: little white discs flying off at (vx, vy), spreading, fluttering down onto the floor.
        // Drawn at 100 times the size and scaled down, so the discs come out round.
        g.scale.set(0.01);
        for (let i = 0; i < 5; i++) {
          const a = f.seed + i * 1.3, s = f.age * (1 - k / 2), x = f.x + (f.vx + Math.cos(a) * 1.2) * s + Math.sin(a + f.age * 9) * 0.03;
          const y = Math.min(-0.03, f.y + (f.vy + Math.sin(a) * 0.8) * s + 2.5 * f.age * f.age);
          g.circle(x * 100, y * 100, 3).fill({ color: 0xfff4e6, alpha: 1 - k * k }).stroke({ width: 1.2, color: 0x2b2118, alpha: 1 - k * k });
        }
      } else if (f.kind === 'beam' || f.kind === 'beamHit') {
        const a = 1 - k;
        g.moveTo(f.x, f.y).lineTo(f.vx, f.vy).stroke({ width: 0.16, color: 0xff6b6b, alpha: 0.35 * a, cap: 'round' });
        g.moveTo(f.x, f.y).lineTo(f.vx, f.vy).stroke({ width: 0.05, color: 0xff6b6b, alpha: 0.8 * a, cap: 'round' });
        if (f.kind === 'beamHit') g.circle(f.vx, f.vy, 0.2 + 0.3 * k).stroke({ width: 0.06, color: 0xff6b6b, alpha: 0.8 * a });
      } else if (f.kind === 'sparks') {
        for (let i = 0; i < 7; i++) {
          const a = f.seed + i * 0.9, r0 = 0.05 + k * 0.4, r1 = r0 + 0.15;
          g.moveTo(f.x + Math.cos(a) * r0, f.y + Math.sin(a) * r0).lineTo(f.x + Math.cos(a) * r1, f.y + Math.sin(a) * r1);
        }
        g.stroke({ width: 0.04, color: 0xffd43b, alpha: 1 - k, cap: 'round' });
      } else {
        g.circle(f.x, f.y, 0.2 + k * 0.6).stroke({ width: 0.08 * (1 - k), color: 0xfff4e6, alpha: 1 - k });
      }
    }
    for (const f of this.list.filter((q) => q.age >= LIFE[q.kind])) f.g.destroy();
    this.list = this.list.filter((q) => q.age < LIFE[q.kind]);
  }

  clear() { for (const f of this.list) f.g.destroy(); this.list = []; }
}
