// Drawing the particles. Water is one surface, comic style (flat light blue, dark outline): soft
// white blobs are added up into the filter's texture and a threshold shader turns that into fill
// plus outline. Sand is grains: plain dots in three sand shades, no outline (at their size an
// outline would be all there is of them).
import { Container, Filter, GlProgram, Particle, ParticleContainer, Rectangle, Texture, defaultFilterVert } from 'pixi.js';
import { Pool, SAND } from './pool';
import { SAND_R, SPACING } from './pbf';

const FRAG = `
in vec2 vTextureCoord;
out vec4 finalColor;
uniform sampler2D uTexture;
uniform highp vec4 uInputSize; // highp: the vertex shader's precision
uniform float uThreshold;
uniform float uEdge;
uniform vec3 uFill;
uniform vec3 uLine;
uniform float uAlpha;
void main(void) {
  float a = texture(uTexture, vTextureCoord).a;
  if (a < uThreshold) { finalColor = vec4(0.0); return; }
  vec2 o = uInputSize.zw * uEdge;
  float m = min(min(texture(uTexture, vTextureCoord + vec2(o.x, 0.0)).a, texture(uTexture, vTextureCoord - vec2(o.x, 0.0)).a),
                min(texture(uTexture, vTextureCoord + vec2(0.0, o.y)).a, texture(uTexture, vTextureCoord - vec2(0.0, o.y)).a));
  if (m < uThreshold) { finalColor = vec4(uLine, 1.0); return; }
  finalColor = vec4(uFill * uAlpha, uAlpha);
}`;

const rgb = (c: number) => new Float32Array([((c >> 16) & 255) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255]);

function canvasTexture(size: number, draw: (g: CanvasRenderingContext2D, s: number) => void) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  draw(cv.getContext('2d')!, size);
  return Texture.from(cv);
}

/** Blob: white, alpha falling off smoothly to 0 at its edge. */
const blobTexture = () => canvasTexture(64, (g, s) => {
  const grad = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  for (let k = 0; k <= 8; k++) { const r = k / 8, a = (1 - r * r) ** 2; grad.addColorStop(r, `rgba(255,255,255,${a})`); }
  g.fillStyle = grad;
  g.fillRect(0, 0, s, s);
});
const disc = (colour: string) => canvasTexture(32, (g, s) => { g.fillStyle = colour; g.beginPath(); g.arc(s / 2, s / 2, s / 2 - 1, 0, Math.PI * 2); g.fill(); });
/** Grain shades, tints of a white disc (per grain, from its spawn number). */
const SAND_TINTS = [0xffd43b, 0xf0c44a, 0xe0b354];

/** Particle containers kept in sync with a Pool, one particle object per slot, reused. */
class Layer {
  readonly c: ParticleContainer;
  private parts: Particle[] = [];
  constructor(private texture: Texture, private size: number, bounds: Rectangle, private tints?: number[]) {
    this.c = new ParticleContainer({ texture, dynamicProperties: { position: true, vertex: true, color: true } });
    this.c.boundsArea = bounds;
  }
  /** Shows the pool's particles that `want` accepts. */
  sync(pool: Pool, want: (k: number) => boolean) {
    let m = 0;
    const s0 = this.size / this.texture.width;
    for (let i = 0; i < pool.n; i++) {
      if (!want(pool.kind[i])) continue;
      let p = this.parts[m];
      if (!p) { p = this.parts[m] = new Particle({ texture: this.texture, anchorX: 0.5, anchorY: 0.5 }); }
      p.x = pool.x[i]; p.y = pool.y[i];
      const l = pool.life[i], s = s0 * (0.4 + 0.6 * l);
      p.scaleX = s; p.scaleY = s;
      p.alpha = l;
      if (this.tints) p.tint = this.tints[pool.born[i] % this.tints.length];
      m++;
    }
    const ch = this.c.particleChildren;
    if (ch.length !== m) { ch.length = 0; for (let k = 0; k < m; k++) ch.push(this.parts[k]); }
    this.c.update();
  }
}

export class FluidView {
  readonly root = new Container();
  private blob: Layer; private sand: Layer;
  private filter: Filter;

  /** `bounds`: world rectangle the fluid can be in (ParticleContainers don't measure themselves). */
  constructor(bounds: Rectangle) {
    this.blob = new Layer(blobTexture(), SPACING * 3.2, bounds);
    this.blob.c.blendMode = 'add';
    this.filter = new Filter({
      glProgram: GlProgram.from({ vertex: defaultFilterVert, fragment: FRAG, name: 'kcl-water' }),
      resources: {
        waterUniforms: {
          uThreshold: { value: 0.45, type: 'f32' }, uEdge: { value: 3, type: 'f32' },
          uFill: { value: rgb(0x74c0fc), type: 'vec3<f32>' }, uLine: { value: rgb(0x2b2118), type: 'vec3<f32>' },
          uAlpha: { value: 0.85, type: 'f32' },
        },
      },
    });
    this.blob.c.filters = [this.filter];
    this.sand = new Layer(disc('#ffffff'), SAND_R * 2.3, bounds, SAND_TINTS);
    this.root.addChild(this.blob.c, this.sand.c);
  }

  /** Once a frame. `scale`: CSS pixels per world unit; `res`: the renderer's resolution. The outline is as thick as the sprites' (7/200 units). */
  update(pool: Pool, scale: number, res: number) {
    this.blob.sync(pool, (k) => k !== SAND);
    this.sand.sync(pool, (k) => k === SAND);
    this.filter.resolution = res;
    this.filter.resources.waterUniforms.uniforms.uEdge = Math.max(1, (7 / 200) * scale * res);
  }
}
