/**
 * Home Works slider: an infinite horizontal strip in WebGL (OGL).
 * Focus view: the active work is large and clean, the rest are thin, dark, liquid slices.
 * Gallery view: every work is a full card in the same row.
 * Scroll, drag, swipe and arrow keys move it; it snaps to the nearest work after 300 ms idle.
 */
import { Renderer, Camera, Transform, Plane, Program, Mesh, Texture } from 'ogl';
import { workTransitionName, type SliderItem } from '../lib/slider';

type View = 'focus' | 'gallery';

const vertex = /* glsl */ `
  attribute vec3 position;
  attribute vec2 uv;
  uniform mat4 modelViewMatrix;
  uniform mat4 projectionMatrix;
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const fragment = /* glsl */ `
  precision highp float;
  uniform sampler2D tMap;
  uniform sampler2D tVideo;
  uniform vec2 uPlane;   // plane size, px
  uniform vec2 uImage;   // texture size, px
  uniform vec2 uVideo;
  uniform float uActive; // 1 = active and clean, 0 = slice
  uniform float uVideoMix;
  uniform float uTime;
  uniform float uVelocity;
  uniform sampler2D tGlyphs; // glyph atlas: GLYPH_COUNT cells in one row (density ramp, then edges)
  uniform float uCell;       // ASCII cell size, px
  uniform vec2 uMouse;       // pointer on this card, px from its bottom-left
  uniform float uHover;      // 0..1, ASCII lens strength under the pointer
  varying vec2 vUv;

  uniform float uGlyphs;  // cells in the atlas
  uniform float uDensity; // the first uDensity cells go light → dense coverage; then | \ - / for edges
  const vec3 CRIMSON = vec3(0.855, 0.0, 0.216);

  vec2 coverUv(vec2 uv, vec2 plane, vec2 image) {
    vec2 ratio = vec2(
      min((plane.x / plane.y) / (image.x / image.y), 1.0),
      min((plane.y / plane.x) / (image.y / image.x), 1.0)
    );
    return vec2(uv.x * ratio.x + (1.0 - ratio.x) * 0.5, uv.y * ratio.y + (1.0 - ratio.y) * 0.5);
  }

  // cheap value noise
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
  }
  float fbm(vec2 p) {
    float f = 0.5 * noise(p);
    p = p * 2.03 + 17.1;
    f += 0.25 * noise(p);
    p = p * 2.01 + 31.7;
    f += 0.125 * noise(p);
    return f / 0.875;
  }
  // Domain-warped fBm (after Inigo Quilez, "warp"): curling, ink-like fronts instead of blobs.
  float warped(vec2 p, float t) {
    vec2 q = vec2(fbm(p + vec2(0.0, t * 0.12)), fbm(p + vec2(5.2, 1.3) - t * 0.09));
    return fbm(p + 1.7 * q);
  }
  // 4 x 4 ordered dither threshold in [0, 1)
  float bayer2(vec2 a) { a = floor(a); return fract(a.x / 2.0 + a.y * a.y * 0.75); }
  float bayer4(vec2 a) { return bayer2(0.5 * a) * 0.25 + bayer2(a); }

  void main() {
    float slice = 1.0 - uActive;
    vec2 uv = vUv;
    // Slow flow-map distortion on slices, plus a touch of shear while the strip moves.
    float n = noise(vec2(uv.x * 3.0, uv.y * 4.0 + uTime * 0.12));
    float n2 = noise(vec2(uv.y * 5.0 - uTime * 0.08, uv.x * 2.0));
    uv += slice * 0.045 * vec2(n - 0.5, n2 - 0.5);

    vec3 color = texture2D(tMap, coverUv(uv, uPlane, uImage)).rgb;
    if (uVideoMix > 0.001) {
      vec3 v = texture2D(tVideo, coverUv(uv, uPlane, uVideo)).rgb;
      color = mix(color, v, uVideoMix);
    }

    float grey = dot(color, vec3(0.299, 0.587, 0.114));
    color = mix(color, vec3(grey), slice * 0.55);
    color *= mix(1.0, 0.32, slice);

    // ASCII layer (refs: TRACE, ASCII Art Archive, AIBK; dissolve after the noise-threshold
    // technique, fronts from domain-warped fBm). One field, "depth", says how far a cell is
    // inside the ASCII: 0 = clean image, 1 = dense glyphs on charcoal. Across the soft band
    // between, cells switch on by an ordered-dither threshold and use lighter glyphs, with the
    // image still showing behind them, so the border feathers while every glyph stays crisp.
    vec2 px = vUv * uPlane;
    // Mixed glyph sizes: 24 px blocks keep one big glyph or split into 12 px, which may split
    // again into 6 px. Each block re-rolls its size on its own staggered clock (slices faster).
    float cs = 2.0 * uCell + uCell; // 24 at uCell = 8
    vec2 b0 = floor(px / cs);
    float clock = uTime * mix(0.22, 0.9, slice);
    if (hash(b0 + floor(clock + hash(b0 + 4.1) * 7.0) * 0.61) > 0.2) {
      cs *= 0.5;
      vec2 b1 = floor(px / cs);
      if (hash(b1 + 9.3 + floor(clock * 1.3 + hash(b1 + 2.2) * 7.0) * 0.37) > 0.62) cs *= 0.5;
    }
    vec2 cell = floor(px / cs);
    vec2 cellUv = (cell + 0.5) * cs / uPlane;
    vec2 cid = cell + cs * 13.7; // hash key, distinct across sizes
    vec2 aspect = vec2(uPlane.x / uPlane.y, 1.0);
    float wf = warped(cellUv * aspect * 2.4, uTime);

    // Moving: leading edge first, along the warped front.
    float amount = slice * 1.4 + abs(uVelocity) * 3.2;
    float lead = uVelocity >= 0.0 ? cellUv.x : 1.0 - cellUv.x;
    float thr = 0.1 + 0.6 * wf + 0.3 * lead;
    float depth = (amount - thr) / 0.28;

    // Pointer: an ink-drop lens; its radius breathes with the warp.
    if (uHover > 0.01) {
      float r = 170.0 * uHover * (0.62 + 0.75 * warped(cellUv * aspect * 5.5 + 3.0, uTime * 1.6));
      float ld = length((cell + 0.5) * cs - uMouse);
      depth = max(depth, (r - ld) / (r * 0.55));
    }

    // Idle: a scan sweeps the card every 7 s and leaves a phosphor trail that thins out.
    float sy = fract(uTime / 7.0) * 1.8 - 0.4;
    float behind = (sy - cellUv.y) * uPlane.y / 12.0; // 12 px rows behind the leading edge
    float trail = behind < 0.0 ? 0.0 : (behind < 2.0 ? 1.2 : 1.0 - (behind - 2.0) / 14.0 + (wf - 0.5) * 0.5);
    depth = max(depth, uActive * trail);

    float z = clamp(depth, 0.0, 1.0);
    float on = step(bayer4(cid) * 0.92 + 0.04, z) * step(0.001, z);

    // Slices: each column runs up or down at a speed that changes in bursts, and now and then a
    // stretch of a column slips a few rows (sampled from elsewhere), like a bad scanline.
    float colEpoch = floor(uTime * (0.25 + 0.6 * hash(vec2(cell.x, cs))) + hash(vec2(cell.x, 5.0)) * 9.0);
    vec2 cep = vec2(cell.x + cs, colEpoch);
    float slip = slice * step(0.82, hash(cep + 1.7)) * step(abs(cellUv.y - hash(cep + 2.9)), 0.18);
    cellUv.y = fract(cellUv.y + slip * (hash(cep + 4.3) - 0.5) * 0.6);

    if (on > 0.5) {
      vec2 o = cs / uPlane;
      vec3 src = texture2D(tMap, coverUv(cellUv, uPlane, uImage)).rgb;
      vec3 srcR = texture2D(tMap, coverUv(cellUv + vec2(o.x, 0.0), uPlane, uImage)).rgb;
      vec3 srcU = texture2D(tMap, coverUv(cellUv + vec2(0.0, o.y), uPlane, uImage)).rgb;
      if (uVideoMix > 0.001) {
        src = mix(src, texture2D(tVideo, coverUv(cellUv, uPlane, uVideo)).rgb, uVideoMix);
        srcR = mix(srcR, texture2D(tVideo, coverUv(cellUv + vec2(o.x, 0.0), uPlane, uVideo)).rgb, uVideoMix);
        srcU = mix(srcU, texture2D(tVideo, coverUv(cellUv + vec2(0.0, o.y), uPlane, uVideo)).rgb, uVideoMix);
      }
      vec3 W = vec3(0.299, 0.587, 0.114);
      float lum = dot(src, W);
      // Lighter glyphs toward the border, full density inside.
      float dens = clamp(lum * (1.15 + 0.6 * uActive), 0.0, 0.999) * mix(0.45, 1.0, smoothstep(0.0, 0.8, z));
      // Pick around the matching coverage, jittered per cell, so equal tones still vary.
      float jit = (hash(cid * 0.73 + 11.0) - 0.5) * 5.0;
      float idx = floor(dens * uDensity + jit);
      idx = clamp(idx, mix(1.0, uDensity * 0.12, z) * uActive + (1.0 - uActive), uDensity - 1.0);
      if (dens < 0.02 && uActive < 0.5) idx = 0.0;

      // Strong edges inside the ASCII get a line glyph along the edge (| \ - /).
      vec2 grad = vec2(dot(srcR, W) - lum, dot(srcU, W) - lum);
      if (z > 0.6 && length(grad) > 0.07 && lum > 0.08) {
        float ang = mod(atan(grad.y, grad.x) + 0.3927, 3.14159265);
        idx = uDensity + floor(ang / 0.7854);
      }

      // Border cells decode, each at its own pace.
      float band = 1.0 - smoothstep(0.25, 0.7, z);
      float tick = floor(uTime * (6.0 + 12.0 * hash(cid + 0.5)));
      if (band > 0.05 && hash(cid + tick * 0.13) < band * 0.75) idx = 1.0 + floor(hash(cid * 1.31 + tick) * (uDensity - 1.0));

      // Slices: every glyph flickers on its own random clock.
      float ft = floor(uTime * (1.5 + 9.0 * hash(cid + 0.3)));
      if (slice > 0.5 && hash(cid + ft * 0.71) < 0.3) idx = 1.0 + floor(hash(cid * 2.13 + ft) * (uDensity - 1.0));

      vec2 g = fract(px / cs);
      float mask = texture2D(tGlyphs, vec2((idx + g.x) / uGlyphs, 1.0 - g.y)).r;
      // ...and a few drop out for a beat.
      mask *= 1.0 - slice * step(hash(cid * 0.91 + floor(uTime * (2.0 + 4.0 * hash(cid + 8.0)))), 0.07);

      // Rain heads on slices: direction and speed re-rolled each column epoch.
      float dir = hash(cep + 0.4) > 0.5 ? 1.0 : -1.0;
      float spd = 0.15 + 1.1 * hash(cep + 6.6);
      float head = fract(dir * cellUv.y * 3.0 + uTime * spd + hash(cep + 3.3));
      float pulse = smoothstep(0.78, 1.0, head) * slice;
      float tip = step(0.975, head) * slice;
      vec3 ink = mix(src * 1.35 + 0.06, mix(vec3(0.95), src * 1.6 + 0.1, 0.25) * (0.75 + 0.5 * lum), uActive);
      ink *= (1.0 + pulse * 1.6 + band * 0.35 * uActive) * mix(1.0, 0.75, slice);
      ink = mix(ink, vec3(0.95), tip * 0.8);
      float red = band * step(hash(cid + tick * 0.37), 0.07) + step(0.996, hash(cid + floor(uTime * 4.0)))
        + tip * step(0.7, hash(cep + 9.1));
      ink = mix(ink, CRIMSON * 1.2, clamp(red, 0.0, 1.0));
      // Behind the glyphs: the image near the border, charcoal deeper in.
      vec3 bg = mix(color, vec3(0.09), smoothstep(0.35, 0.95, z)) * uActive;
      color = mix(bg, ink, mask);
    }

    // The scan's leading edge: one crisp crimson pixel row.
    if (uActive > 0.5 && abs(vUv.y - sy) * uPlane.y < 0.5) color = CRIMSON;
    gl_FragColor = vec4(color, 1.0);
  }
`;

// Candidate glyphs for the tone ramp (about 70, after Paul Bourke's ramp); the atlas measures
// each one in the site's mono font and sorts them by ink coverage, so the ramp is right for
// whatever font actually loads. Edge glyphs go after the ramp.
const RAMP = ` .'\`^",:;Il!i><~+_-?][}{1)(|/tfjrxnuvczXYUJCLQ0OZmwqpdbkhao*#MW&8%B@$`;
const EDGES = '|\\-/';
const RAMP_COUNT = [...RAMP].length;
const GLYPH_COUNT = RAMP_COUNT + EDGES.length;

/** Glyph atlas: one row of 32 px cells, the ramp sorted light → dense, then the edges. */
function glyphAtlas(): HTMLCanvasElement {
  const size = 32;
  const family = getComputedStyle(document.documentElement).getPropertyValue('--mono').trim() || 'monospace';
  const font = `500 ${size * 0.82}px ${family}`;

  // Measure coverage on a scratch canvas.
  const m = document.createElement('canvas');
  m.width = size;
  m.height = size;
  const mc = m.getContext('2d', { willReadFrequently: true })!;
  mc.font = font;
  mc.textAlign = 'center';
  mc.textBaseline = 'middle';
  const coverage = (ch: string) => {
    mc.fillStyle = '#000';
    mc.fillRect(0, 0, size, size);
    mc.fillStyle = '#fff';
    mc.fillText(ch, size / 2, size / 2 + 1);
    const d = mc.getImageData(0, 0, size, size).data;
    let sum = 0;
    for (let i = 0; i < d.length; i += 4) sum += d[i]!;
    return sum;
  };
  const ramp = [...new Set(RAMP)].map((ch) => ({ ch, c: coverage(ch) })).sort((a, b) => a.c - b.c).map((g) => g.ch);
  while (ramp.length < RAMP_COUNT) ramp.push(ramp[ramp.length - 1]!); // keep the count fixed
  const glyphs = [...ramp, ...EDGES];

  const c = document.createElement('canvas');
  c.width = size * GLYPH_COUNT;
  c.height = size;
  // Software canvas: uploading a GPU-backed canvas to WebGL forces a slow readback.
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.fillStyle = '#fff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = font;
  glyphs.forEach((ch, i) => ctx.fillText(ch, i * size + size / 2, size / 2 + 1));
  return c;
}

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const smooth = (t: number) => t * t * (3 - 2 * t);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const pad = (n: number) => String(n).padStart(2, '0');

/**
 * Compile + link the shaders on the driver's worker threads (KHR_parallel_shader_compile) and
 * wait for them across frames. OGL's own synchronous link of the same sources is then a cache
 * hit (~1 ms instead of a ~100–700 ms main-thread stall on phones).
 */
async function prewarmProgram(gl: WebGLRenderingContext | WebGL2RenderingContext, vs: string, fs: string) {
  const ext = gl.getExtension('KHR_parallel_shader_compile');
  if (!ext) return;
  const prog = gl.createProgram();
  const shaders = [
    [gl.VERTEX_SHADER, vs],
    [gl.FRAGMENT_SHADER, fs],
  ].map(([type, src]) => {
    const sh = gl.createShader(type as number)!;
    gl.shaderSource(sh, src as string);
    gl.compileShader(sh);
    gl.attachShader(prog, sh);
    return sh;
  });
  gl.linkProgram(prog);
  const t0 = performance.now();
  while (!gl.getProgramParameter(prog, ext.COMPLETION_STATUS_KHR) && performance.now() - t0 < 4000) {
    await new Promise((r) => requestAnimationFrame(r));
  }
  shaders.forEach((sh) => gl.deleteShader(sh));
  gl.deleteProgram(prog);
}

export async function mountSlider(root: HTMLElement, items: SliderItem[]) {
  const stage = root.querySelector<HTMLElement>('[data-stage]')!;
  const strip = root.querySelector<HTMLElement>('[data-strip]')!;
  const captionTitle = root.querySelector<HTMLElement>('[data-caption-title]')!;
  const captionMeta = root.querySelector<HTMLElement>('[data-caption-meta]')!;
  const caption = root.querySelector<HTMLElement>('[data-caption]')!;
  const counter = root.querySelector<HTMLElement>('[data-counter]')!;
  const views = root.querySelector<HTMLElement>('[data-views]')!;
  const n = items.length;

  // Cards are axis-aligned rectangles, so MSAA buys nothing; a 1.5 DPR cap keeps the fill
// rate sane on phones (the clip is 1280 px wide anyway).
  const renderer = new Renderer({ dpr: Math.min(devicePixelRatio, 1.5), alpha: false, antialias: false });
  const gl = renderer.gl;
  gl.clearColor(23 / 255, 23 / 255, 23 / 255, 1);
  stage.prepend(gl.canvas);

  const camera = new Camera(gl, { left: -1, right: 1, top: 1, bottom: -1, near: 0.1, far: 10 });
  camera.position.z = 1;
  const scene = new Transform();
  const geometry = new Plane(gl, { widthSegments: 1, heightSegments: 1 });

  // One shared video element plays sh0d's clip on the active work.
  const video = document.createElement('video');
  video.muted = true;
  video.loop = true;
  video.playsInline = true;
  video.preload = 'auto';
  video.crossOrigin = 'anonymous';
  const videoTexture = new Texture(gl, { generateMipmaps: false });
  let videoFor = -1;
  let videoReady = false;
  video.addEventListener('playing', () => (videoReady = true));
  // Upload a video frame only when the decoder has a new one (30 fps clip, 60+ Hz render loop).
  let videoFrameNew = true;
  const rvfc = 'requestVideoFrameCallback' in HTMLVideoElement.prototype;
  if (rvfc) {
    const onFrame = () => {
      videoFrameNew = true;
      video.requestVideoFrameCallback(onFrame);
    };
    video.requestVideoFrameCallback(onFrame);
  }

  const canWebm = video.canPlayType('video/webm; codecs="vp9"') !== '';

  // Enough copies of the list to fill the widest view, so the loop never shows a gap.
  const copies = Math.max(1, Math.ceil(14 / n));
  const N = n * copies;

  interface Card {
    mesh: Mesh;
    item: number;
    active: number;
    plane: number[];
    videoMix: number;
  }

  // Decoded images wait here and go to the GPU one per frame, so start-up never stacks
  // several texture uploads into one long frame.
  const uploads: (() => void)[] = [];
  // Decoded off the main thread and already flipped (OGL textures default to flipY, which
  // WebGL ignores for ImageBitmap), so the upload is a plain copy. Falls back to <img>.
  const loadTexture = (src: string, tex: Texture) => {
    const viaImg = () => {
      const img = new Image();
      img.decoding = 'async';
      img.crossOrigin = 'anonymous';
      img.src = src;
      img.decode().then(
        () => uploads.push(() => (tex.image = img)),
        () => {},
      );
    };
    if (!('createImageBitmap' in window)) return viaImg();
    fetch(src)
      .then((r) => (r.ok ? r.blob() : Promise.reject(r.status)))
      .then((b) => createImageBitmap(b, { imageOrientation: 'flipY', premultiplyAlpha: 'none' }))
      .then((bmp) => uploads.push(() => (tex.image = bmp as unknown as HTMLImageElement)), viaImg);
  };

  const textures = items.map((it) => {
    const tex = new Texture(gl, { generateMipmaps: false });
    loadTexture(it.small, tex);
    return { tex, large: false, w: it.w, h: it.h };
  });

  // One shader program for every card (one compile); per-card values are set just before each draw.
  await prewarmProgram(gl, vertex, fragment);
  const program = new Program(gl, {
    vertex,
    fragment,
    uniforms: {
      tMap: { value: textures[0]!.tex },
      tVideo: { value: videoTexture },
      uPlane: { value: [1, 1] },
      uImage: { value: [1, 1] },
      uVideo: { value: [1280, 720] },
      uActive: { value: 0 },
      uVideoMix: { value: 0 },
      uTime: { value: 0 },
      uVelocity: { value: 0 },
      // Filled in on the first idle frame (drawing glyphs is not free on slow phones).
      tGlyphs: { value: new Texture(gl, { generateMipmaps: false }) },
      uCell: { value: 8 },
      uMouse: { value: [0, 0] },
      uGlyphs: { value: GLYPH_COUNT },
      uDensity: { value: RAMP_COUNT },
      uHover: { value: 0 },
    },
  });
  const u = program.uniforms;

  const cards: Card[] = Array.from({ length: N }, (_, i) => {
    const item = i % n;
    const mesh = new Mesh(gl, { geometry, program });
    const card: Card = { mesh, item, active: 0, plane: [1, 1], videoMix: 0 };
    mesh.onBeforeRender(() => {
      const t = textures[item]!;
      u.tMap!.value = t.tex;
      u.uImage!.value = [t.w, t.h];
      u.uPlane!.value = card.plane;
      u.uActive!.value = card.active;
      u.uVideoMix!.value = card.videoMix;
      const lens = card.active > 0.5 ? hover * card.active : 0;
      u.uHover!.value = lens;
      if (lens > 0) u.uMouse!.value = mouse;
    });
    mesh.setParent(scene);
    return card;
  });

  // ---------------- state ----------------
  const url = new URL(location.href);
  const narrow = () => innerWidth < 640;
  let view: View = (url.searchParams.get('view') as View) || (narrow() ? 'gallery' : 'focus');
  if (view !== 'focus' && view !== 'gallery') view = 'focus';
  let viewMix = view === 'gallery' ? 1 : 0; // animated 0 = focus, 1 = gallery
  let viewFrom = viewMix;
  let viewStart = 0;

  let current = 0; // position, in cards
  let target = 0;
  let speed = 0; // cards per frame (spring state)
  let shaderVel = 0; // smoothed speed for the ASCII / smear effect
  let dragVel = 0; // cards per frame while dragging, for the throw on release
  let hover = 0; // ASCII lens under the pointer on the active card
  let hoverTarget = 0;
  const mouse: [number, number] = [0, 0];
  let lastInput = 0;
  let activeIndex = -1;
  let width = 0;
  let height = 0;
  let running = true;

  const layout = () => {
    const isNarrow = narrow();
    // The active card is taller than the clip (≈ 4 : 3 on desktop, portrait on phones);
    // the shader crops the cover / clip to fill it.
    const activeW = Math.min(width * (isNarrow ? 0.86 : 0.58), height * 1.45);
    // Taller windows get a taller card (4 : 3 on wide screens, up to ≈ 4 : 5 on square-ish ones).
    const tall = Math.min(Math.max((height / width) * 0.95, 0.8), 1.25);
    const rowH = isNarrow ? Math.min(height * 0.58, activeW * 1.3) : Math.min(height * 0.68, activeW * tall);
    // Sit a little above centre so the caption (bottom left) never covers the card.
    const y = isNarrow ? height * 0.03 : height * 0.02;
    const sliceW = Math.max(isNarrow ? 10 : 18, width * (isNarrow ? 0.02 : 0.03));
    const gap = isNarrow ? 6 : 10;
    const galleryW = isNarrow ? width * 0.72 : Math.min(width * 0.27, 520);
    const galleryH = galleryW * (9 / 16);
    return { activeW, rowH, sliceW, gap, galleryW, galleryH, y };
  };
  let L = layout();

  const resize = () => {
    width = stage.clientWidth;
    height = stage.clientHeight;
    renderer.setSize(width, height);
    camera.left = -width / 2;
    camera.right = width / 2;
    camera.top = height / 2;
    camera.bottom = -height / 2;
    camera.orthographic();
    L = layout();
  };

  /** Signed distance in cards from the centre, wrapped to [-N/2, N/2). */
  const offset = (i: number, pos: number) => {
    let d = (((i - pos) % N) + N) % N;
    if (d >= N / 2) d -= N;
    return d;
  };

  /** Centre x and width for a card at distance d, in px. */
  const place = (d: number) => {
    const a = Math.abs(d);
    const s = Math.sign(d);
    // focus
    const first = L.activeW / 2 + L.gap + L.sliceW / 2;
    const fx = a < 1 ? a * first : first + (a - 1) * (L.sliceW + L.gap);
    const fw = a < 1 ? mix(L.activeW, L.sliceW, smooth(a)) : L.sliceW;
    // gallery
    const gx = a * (L.galleryW + L.gap * 2);
    const gw = L.galleryW;
    const v = smooth(viewMix);
    return {
      x: s * mix(fx, gx, v),
      w: mix(fw, gw, v),
      h: mix(L.rowH, L.galleryH, v),
    };
  };

  const setActive = (index: number) => {
    if (index === activeIndex) return;
    const first = activeIndex === -1;
    activeIndex = index;
    const it = items[index]!;
    const write = () => {
      captionTitle.textContent = it.title;
      captionMeta.textContent = `${it.year} · ${it.cats}`;
      caption.style.opacity = '1';
    };
    // The server already rendered the first caption: no fade on mount, which would
    // leave it hidden while shaders compile and the timer waits behind them.
    if (first) write();
    else {
      caption.style.opacity = '0';
      setTimeout(write, 120);
    }
    counter.textContent = pad(index + 1);

    // Upgrade the active cover to full size once.
    const t = textures[index]!;
    if (!t.large) {
      t.large = true;
      loadTexture(it.large, t.tex);
    }

    // Swap the clip after the strip settles a little.
    videoReady = false;
    videoFor = index;
    video.pause();
    video.src = canWebm && it.webm ? it.webm : it.mp4;
    videoTexture.image = video;
    video.play().catch(() => {});
  };

  // ---------------- input ----------------
  // The "drag or scroll" hint goes away after the first real interaction, for the session.
  const touched = () => {
    if (root.classList.contains('is-touched')) return;
    root.classList.add('is-touched');
    try {
      sessionStorage.setItem('sh0d:touched', '1');
    } catch {}
  };
  try {
    if (sessionStorage.getItem('sh0d:touched')) root.classList.add('is-touched');
  } catch {}

  const nudge = (delta: number) => {
    target += delta;
    lastInput = performance.now();
    touched();
  };

  stage.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      const unit = e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? height : 1;
      nudge(clamp((d * unit) / (view === 'gallery' ? L.galleryW : 420), -0.6, 0.6));
    },
    { passive: false },
  );

  let dragX: number | null = null;
  let dragMoved = 0;
  stage.addEventListener('pointerdown', (e) => {
    dragX = e.clientX;
    dragMoved = 0;
    stage.setPointerCapture(e.pointerId);
  });
  stage.addEventListener('pointermove', (e) => {
    if (dragX === null) {
      // Pointer over the centred card opens it; anywhere else drags.
      const h = hit(e);
      const onActive = Boolean(h && Math.abs(h.d) < 0.5);
      stage.style.cursor = onActive ? 'pointer' : 'grab';
      hoverTarget = onActive && view === 'focus' && e.pointerType === 'mouse' ? 1 : 0;
      if (onActive && h) {
        const p = place(h.d);
        const rect = stage.getBoundingClientRect();
        mouse[0] = e.clientX - rect.left - width / 2 - (p.x - p.w / 2);
        mouse[1] = rect.top + height / 2 - e.clientY - L.y + p.h / 2;
      }
      return;
    }
    stage.style.cursor = 'grabbing';
    const dx = e.clientX - dragX;
    dragX = e.clientX;
    dragMoved += Math.abs(dx);
    const unit = view === 'gallery' ? L.galleryW + L.gap * 2 : L.sliceW + L.gap + 60;
    const step = -dx / unit;
    dragVel = mix(dragVel, step, 0.4);
    nudge(step);
  });
  const endDrag = (e: PointerEvent) => {
    if (dragX === null) return;
    dragX = null;
    if (dragMoved < 6) click(e);
    // Throw: carry the drag speed on, then snap (capped at ~1.5 cards).
    else target += clamp(dragVel * 14, -1.5, 1.5);
    dragVel = 0;
  };
  stage.addEventListener('pointerup', (e) => {
    stage.style.cursor = '';
    endDrag(e);
  });
  stage.addEventListener('pointercancel', () => (dragX = null));
  stage.addEventListener('pointerleave', () => (hoverTarget = 0));

  /** The card under the pointer, with its distance from the centre in slots. */
  const hit = (e: PointerEvent) => {
    const rect = stage.getBoundingClientRect();
    const px = e.clientX - rect.left - width / 2;
    const py = rect.top + height / 2 - e.clientY;
    for (let i = 0; i < N; i++) {
      const d = offset(i, current);
      const p = place(d);
      if (Math.abs(px - p.x) <= p.w / 2 && Math.abs(py - L.y) <= p.h / 2) return { i, d };
    }
    return null;
  };

  const click = (e: PointerEvent) => {
    const h = hit(e);
    if (!h) return;
    if (Math.abs(h.d) < 0.5) location.href = items[h.i % n]!.href;
    else nudge(h.d);
  };

  // Cross-document view transition: the caption title morphs into the project's
  // heading, which carries the same view-transition-name.
  addEventListener('pageswap', (e: Event) => {
    const ev = e as Event & { viewTransition?: unknown; activation?: { entry?: { url?: string } } };
    const to = ev.activation?.entry?.url;
    if (!ev.viewTransition || !to) return;
    const it = items[activeIndex];
    if (it && new URL(to).pathname === new URL(it.href, location.href).pathname) {
      captionTitle.style.viewTransitionName = workTransitionName(it.href);
    }
  });

  // Arrow keys anywhere on Home (except in form fields and the reel dialog).
  addEventListener('keydown', (e) => {
    if (e.target instanceof Element && e.target.closest('input, textarea, select, dialog[open]')) return;
    if (e.key === 'ArrowRight') {
      target = Math.round(target) + 1;
      lastInput = performance.now();
      touched();
    } else if (e.key === 'ArrowLeft') {
      target = Math.round(target) - 1;
      lastInput = performance.now();
      touched();
    }
  });

  // Tabbing through the hidden link list moves the strip to that work.
  strip.addEventListener('focusin', (e) => {
    const li = (e.target as HTMLElement).closest<HTMLElement>('[data-i]');
    if (!li) return;
    const index = Number(li.dataset.i);
    const now = Math.round(current);
    const base = now - (((now % n) + n) % n);
    let next = base + index;
    if (next - current > n / 2) next -= n;
    if (current - next > n / 2) next += n;
    target = next;
    lastInput = performance.now();
  });

  // View toggle, kept in ?view=
  views.hidden = false;
  const setView = (next: View, animate = true) => {
    view = next;
    viewFrom = viewMix;
    viewStart = animate ? performance.now() : 0;
    if (!animate) viewMix = next === 'gallery' ? 1 : 0;
    views.querySelectorAll<HTMLButtonElement>('[data-set-view]').forEach((b) => {
      b.setAttribute('aria-pressed', String(b.dataset.setView === next));
    });
    root.dataset.view = next;
    if (!animate) return; // initial state: leave the URL alone
    const u = new URL(location.href);
    if (next === 'gallery') u.searchParams.set('view', 'gallery');
    else u.searchParams.delete('view');
    history.replaceState(null, '', u);
  };
  views.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-set-view]');
    if (b) setView(b.dataset.setView as View);
  });
  setView(view, false);

  // ---------------- loop ----------------
  let last = performance.now();
  uploads.push(() => (u.tGlyphs!.value.image = glyphAtlas()));

  const frame = (now: number) => {
    if (!running) return;
    uploads.shift()?.();
    const dt = Math.min((now - last) / 16.667, 4);
    last = now;

    // Snap to the nearest card after 220 ms idle; the spring makes the move itself smooth.
    if (now - lastInput > 220 && dragX === null) target = Math.round(target);
    // Damped spring (fixed 1-frame steps, so a slow frame never overshoots). Tighter while
    // dragging so the strip stays under the finger, softer otherwise for a calm settle.
    const k = dragX === null ? 0.022 : 0.14;
    const c = 2 * Math.sqrt(k) * 1.05; // just over critical: no bounce
    for (let left = dt; left > 0; left -= 1) {
      const h = Math.min(1, left);
      speed += ((target - current) * k - speed * c) * h;
      current += speed * h;
    }
    if (Math.abs(target - current) < 1e-4 && Math.abs(speed) < 1e-4) {
      current = target;
      speed = 0;
    }
    shaderVel = mix(shaderVel, speed, 1 - Math.pow(0.82, dt));
    // The lens hides while the strip moves and grows back once it settles.
    const lensGoal = dragX === null && Math.abs(speed) < 0.01 ? hoverTarget : 0;
    hover = mix(hover, lensGoal, 1 - Math.pow(0.86, dt));
    const velocity = clamp(shaderVel, -1, 1);

    if (viewStart) {
      const p = clamp((now - viewStart) / 600, 0, 1);
      const eased = 1 - Math.pow(1 - p, 3);
      viewMix = mix(viewFrom, view === 'gallery' ? 1 : 0, eased);
      if (p >= 1) viewStart = 0;
    }

    const nearest = ((Math.round(current) % n) + n) % n;
    setActive(nearest);

    if (videoReady && video.readyState >= 2 && (!rvfc || videoFrameNew)) {
      videoTexture.needsUpdate = true;
      videoFrameNew = false;
    }

    for (let i = 0; i < N; i++) {
      const card = cards[i]!;
      const d = offset(i, current);
      const p = place(d);
      card.mesh.position.x = p.x;
      card.mesh.position.y = L.y;
      card.mesh.scale.set(p.w, p.h, 1);
      card.mesh.visible = Math.abs(p.x) - p.w / 2 < width / 2 + 20;
      card.active = Math.max(viewMix, 1 - clamp(Math.abs(d) * 2, 0, 1));
      card.plane = [p.w, p.h];
      const isVideo = card.item === videoFor && Math.abs(d) < 0.5 && videoReady;
      card.videoMix = mix(card.videoMix, isVideo ? 1 : 0, 1 - Math.pow(0.88, dt));
    }
    u.uTime!.value = now / 1000;
    u.uVelocity!.value = velocity;
    if (videoReady) u.uVideo!.value = [video.videoWidth || 1280, video.videoHeight || 720];

    renderer.render({ scene, camera });
    requestAnimationFrame(frame);
  };

  // Pause when the tab is hidden.
  document.addEventListener('visibilitychange', () => {
    running = !document.hidden;
    if (running) {
      last = performance.now();
      requestAnimationFrame(frame);
      video.play().catch(() => {});
    } else {
      video.pause();
    }
  });

  new ResizeObserver(resize).observe(stage);
  resize();
  root.classList.add('is-gl');
  requestAnimationFrame(frame);
}
