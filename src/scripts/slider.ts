/**
 * Home Works slider: an infinite horizontal strip in WebGL (OGL).
 * Focus view: the active work is large and clean, the rest are thin, dark, liquid slices.
 * Gallery view: the sequence turned upright as the centre column of a grid that scrolls up / down,
 * with the columns beside it continuing the sequence and alternate columns staggered by half a
 * card (brick pattern), seen through a convex fisheye: the centre card is the largest (1.65x) and
 * cards shrink and crowd toward the rim. Columns never move sideways.
 * Scroll, drag, swipe and arrow keys move it (sideways in focus, up / down in the gallery); it
 * snaps after 220 ms idle.
 *
 * Every card is a "slot" s of one endless sequence (work = s mod n). A slot has a focus place
 * (distance s - current along the strip) and a gallery place (row s of the centre column), and the view
 * switch simply morphs each slot between the two. Meshes come from a small pool, one per slot
 * in range; textures are one per work, shared by every repeat.
 */
import { Renderer, Camera, Transform, Plane, Program, Mesh, Texture } from 'ogl';
import { workTransitionName, type SliderItem } from '../lib/slider';

type View = 'focus' | 'gallery';

const vertex = /* glsl */ `
  attribute vec3 position;
  attribute vec2 uv;
  uniform mat4 modelViewMatrix;
  uniform mat4 projectionMatrix;
  uniform float uHalfW;  // half the stage width, px
  uniform float uRowY;   // centre line of the strip (focus) or of the card (gallery), px
  uniform float uBend;   // how much taller the strip gets at the screen edges
  varying vec2 vUv;
  void main() {
    vUv = uv;
    // Curved strip (concave screen): the further from the centre, the taller.
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    float t = clamp(mv.x / uHalfW, -1.4, 1.4);
    mv.y = uRowY + (mv.y - uRowY) * (1.0 + uBend * t * t);
    gl_Position = projectionMatrix * mv;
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
  uniform float uCell;       // dot-matrix pitch, px (pixel blocks are 2 x 2 dots)
  uniform vec2 uMouse;       // pointer on this card, px from its bottom-left
  uniform float uHover;      // 0..1, pixel lens strength under the pointer
  uniform float uScale;      // card size vs the focus card: keeps the edge warp light on small cards
  uniform float uAlpha;      // card fade (repeats fade through the focus <-> gallery morph)
  uniform float uVertical;   // 0 = the strip moves sideways (focus), 1 = up / down (gallery)
  varying vec2 vUv;

  // The palette, 60 / 30 / 10: near-black ground, grey + white dots, one red-orange accent.
  const vec3 C_BG = vec3(0.047);   // #0C0C0C
  const vec3 C_MID = vec3(0.533);  // #888888
  const vec3 C_HI = vec3(0.973);   // #F8F8F8
  const vec3 ACCENT = vec3(1.0, 0.118, 0.0); // #FF1E00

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

  vec3 sampleSrc(vec2 uv) {
    vec3 c = texture2D(tMap, coverUv(uv, uPlane, uImage)).rgb;
    if (uVideoMix > 0.001) c = mix(c, texture2D(tVideo, coverUv(uv, uPlane, uVideo)).rgb, uVideoMix);
    return c;
  }
  float luma(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }

  // Closed slice: a fine, dim dot grid (1 px every 3 px) with a hint of the image's colour,
  // drifting slowly like a flow map, so slices read as texture and the open work is the image.
  vec3 closedLook(vec2 px) {
    vec2 dc = floor(px / 3.0);
    vec2 dUv = (dc + 0.5) * 3.0 / uPlane;
    dUv += 0.03 * vec2(noise(vec2(dUv.x * 3.0, dUv.y * 4.0 + uTime * 0.12)) - 0.5,
                       noise(vec2(dUv.y * 5.0 - uTime * 0.08, dUv.x * 2.0)) - 0.5);
    vec3 sc = sampleSrc(dUv);
    float lum = luma(sc);
    vec2 g = fract(px / 3.0) * 3.0;
    float inDot = step(g.x, 1.0) * step(g.y, 1.0);
    float on = step(bayer4(dc) * 0.9 + 0.05, lum * 1.3 + 0.1);
    vec3 ink = mix(vec3(0.45), sc * 1.3 + 0.08, 0.45) * (0.6 + 0.55 * lum);
    return mix(C_BG, ink, on * inDot);
  }

  // Open work: the clean image, which breaks down only with motion (the hover lens is a plain mosaic):
  // clean -> pixel blocks -> a dithered dot matrix on near-black (refs: dot-matrix posters,
  // 1-bit dithered renders). Fronts come from domain-warped fBm, per block so they stay square.
  vec3 openLook(vec2 uv, vec2 px, vec2 aspect) {
    vec3 color = sampleSrc(uv);
    float B = uCell * 2.0;
    vec2 blk = floor(px / B);
    vec2 blkUv = (blk + 0.5) * B / uPlane;
    float amount = min(abs(uVelocity) * 2.0, 0.75);
    float depth = -1.0;
    // The fronts only exist above amount 0.1: at rest, skip the costly warped fBm entirely.
    if (amount > 0.1) {
      float wf = warped(blkUv * aspect * 2.4, uTime);
      // The edge moving first breaks first: left / right in focus, top / bottom in the gallery.
      float lead = mix(uVelocity >= 0.0 ? blkUv.x : 1.0 - blkUv.x, uVelocity >= 0.0 ? 1.0 - blkUv.y : blkUv.y, uVertical);
      depth = min((amount - (0.1 + 0.6 * wf + 0.3 * lead)) / 0.28, 0.55);
    }
    // Hover lens: a clean square mosaic only (sh0d found the dotted, noisy lens ugly), no dots,
    // no noise on the edge, no tint. 66 px radius with a soft round edge; blocks grow from 3 px
    // at the rim to 12 px at the core, crossfading between aligned grids (3 / 6 / 12 px) so the
    // size change reads as smooth. Skipped entirely at rest and outside the radius.
    if (uHover > 0.01) {
      const float R = 66.0;
      float ld = length(px - uMouse);
      if (ld < R) {
        float c = 1.0 - ld / R;
        float lvl = 2.0 * smoothstep(0.0, 1.0, c);
        float sA = 3.0 * exp2(floor(lvl));
        vec3 mA = sampleSrc((floor(px / sA) + 0.5) * sA / uPlane);
        vec3 mB = sampleSrc((floor(px / (sA * 2.0)) + 0.5) * sA * 2.0 / uPlane);
        vec3 mosaic = mix(mA, mB, smoothstep(0.0, 1.0, fract(lvl)));
        color = mix(color, mosaic, uHover * smoothstep(0.0, 0.45, c));
      }
    }
    float z = clamp(depth, 0.0, 1.0);
    if (z < 0.001) return color;

    // 1. Pixelate: blocks switch on by ordered dither across the outer band.
    if (bayer4(blk) * 0.3 < z) {
      color = sampleSrc(blkUv);
      // Pixel sort while moving: some 2 px rows smear into sorted streaks behind the motion.
      // Sideways streaks only: none while the gallery moves up / down.
      float sp = clamp(abs(uVelocity) * 4.0, 0.0, 1.0) * (1.0 - uVertical);
      float row = floor(px.y / 2.0);
      if (sp > 0.05 && z < 0.75 && hash(vec2(row, 9.1)) < 0.05 * sp) {
        float L = 30.0 + 80.0 * hash(vec2(row, 3.3)) * sp;
        float dir = uVelocity >= 0.0 ? -1.0 : 1.0;
        float off = hash(vec2(row, 5.7)) * L;
        float x = px.x * dir + off;
        float f = fract(x / L);
        float xs = (floor(x / L) * L - off + L * f * f * f) * dir;
        vec3 sc = sampleSrc(vec2(xs, (row + 0.5) * 2.0) / uPlane);
        if (luma(sc) > 0.12) color = mix(sc, vec3(luma(sc)), 0.5) * (0.75 + 0.35 * f);
      }
    }
    // 2. Dot matrix: square dots on a fixed grid, tone by ordered dither, palette colours only.
    vec2 dc = floor(px / uCell);
    float dz = (z - 0.3) / 0.45;
    if (dz > 0.0 && bayer4(dc + 2.0) * 0.94 + 0.03 < dz) {
      float l = luma(sampleSrc((dc + 0.5) * uCell / uPlane)) * 1.7;
      vec2 g = fract(px / uCell) * uCell;
      float inDot = step(g.x, uCell - 2.0) * step(g.y, uCell - 2.0);
      float on = step(bayer4(dc) * 0.92 + 0.06, l) * step(0.12, l); // shadows stay clean black
      // Dim dots over a darkened copy of the image: the breakdown reads as texture on the
      // work, not as a bright patch on black.
      vec3 ink = (l > 0.55 ? C_HI : C_MID) * 0.55;
      // Accent only on a few dots at the breaking edge.
      ink = mix(ink, ACCENT * 0.8, step(dz, 0.5) * step(hash(dc + floor(uTime * 3.0) * 0.17), 0.04));
      vec3 ground = mix(C_BG, color, 0.35);
      color = mix(ground, ink, on * inDot);
    }
    return color;
  }

  void main() {
    vec2 aspect = vec2(uPlane.x / uPlane.y, 1.0);
    float sp = clamp(abs(uVelocity) * 4.0, 0.0, 1.0);
    float open = smoothstep(0.0, 1.0, uActive);

    // Edge warp, on every card: near the left / right edges the image refracts and stretches
    // toward the edge, and the edge itself ripples. Both grow while the strip moves.
    float W = min(uPlane.x * 0.5, 70.0 * uScale);
    float ex = min(vUv.x, 1.0 - vUv.x) * uPlane.x;  // px to the nearest side edge
    float side = vUv.x < 0.5 ? -1.0 : 1.0;
    float e = 1.0 - smoothstep(0.0, W, ex);
    e *= e;
    float wn = noise(vec2(vUv.y * uPlane.y / (70.0 * uScale) + side * 9.0, uTime * 0.35));
    vec2 uv = vUv;
    uv.x -= side * e * (6.0 + 12.0 * sp) * uScale * (0.5 + wn) / uPlane.x;
    uv.y += e * (wn - 0.5) * (6.0 + 8.0 * sp) * uScale / uPlane.y;
    // Ripple: the edge is cut along a slowly moving noise line, a few px deep.
    float rip = noise(vec2(vUv.y * uPlane.y / (46.0 * uScale) + side * 3.0, uTime * 0.5 - side)) * (1.5 + 3.0 * sp) * uScale;
    float alpha = smoothstep(rip, rip + 1.2, ex);

    vec2 px = uv * uPlane;
    // Closed <-> open is a continuous crossfade, so a card coming into focus fades up from
    // the dot grid instead of switching at a threshold.
    vec3 color;
    if (open < 0.001) color = closedLook(px);
    else if (open > 0.999) color = openLook(uv, px, aspect);
    else color = mix(closedLook(px), openLook(uv, px, aspect), open);

    alpha *= uAlpha;
    gl_FragColor = vec4(color * alpha, alpha);
  }
`;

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
  const captionMetaRow = captionMeta.parentElement!;
  let captionShown = -1;
  const counter = root.querySelector<HTMLElement>('[data-counter]')!;
  const views = root.querySelector<HTMLElement>('[data-views]')!;
  const n = items.length;

  // Cards are axis-aligned rectangles, so MSAA buys nothing; a 1.5 DPR cap keeps the fill
// rate sane on phones (the clip is 1280 px wide anyway).
  const renderer = new Renderer({ dpr: Math.min(devicePixelRatio, 1.5), alpha: true, premultipliedAlpha: true, antialias: false });
  const gl = renderer.gl;
  // Transparent: the page background shows between the cards.
  gl.clearColor(0, 0, 0, 0);
  stage.prepend(gl.canvas);

  const camera = new Camera(gl, { left: -1, right: 1, top: 1, bottom: -1, near: 0.1, far: 10 });
  camera.position.z = 1;
  const scene = new Transform();
  const geometry = new Plane(gl, { widthSegments: 32, heightSegments: 1 });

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

  interface Card {
    mesh: Mesh;
    slot: number; // the sequence slot this mesh shows (NaN = none yet)
    item: number;
    active: number;
    plane: number[];
    videoMix: number;
    scale: number;
    cell: number;
    alpha: number;
    rowY: number;
    tag: { el: HTMLSpanElement; shown: number };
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
    // Premultiplied output (the canvas is premultipliedAlpha): rippled edges blend onto the page.
    transparent: true,
    depthTest: false,
    depthWrite: false,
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
      uCell: { value: 5 },
      uMouse: { value: [0, 0] },
      uHover: { value: 0 },
      uScale: { value: 1 },
      uAlpha: { value: 1 },
      uVertical: { value: 0 },
      uHalfW: { value: 1 },
      uRowY: { value: 0 },
      uBend: { value: 0.2 },
    },
  });
  const u = program.uniforms;

  // Small vertical name tags on the closed slices, so each one says what it is. DOM, not
  // WebGL, so the text stays crisp; each frame only moves them (transform + opacity).
  const tagLayer = document.createElement('div');
  tagLayer.className = 'slice-tags';
  tagLayer.setAttribute('aria-hidden', 'true');
  stage.append(tagLayer);

  // Mesh pool: slot s uses pool[s mod pool.length]; the pool is kept larger than the range of
  // slots drawn in a frame, so a mesh (and its smoothed state) stays with its slot.
  const pool: Card[] = [];
  const makeCard = () => {
    const mesh = new Mesh(gl, { geometry, program });
    const el = document.createElement('span');
    el.className = 'slice-tag mono';
    el.style.opacity = '0';
    tagLayer.append(el);
    const card: Card = { mesh, slot: NaN, item: 0, active: 0, plane: [1, 1], videoMix: 0, scale: 1, cell: 5, alpha: 1, rowY: 0, tag: { el, shown: 0 } };
    mesh.visible = false;
    mesh.onBeforeRender(() => {
      const t = textures[card.item]!;
      u.tMap!.value = t.tex;
      u.uImage!.value = [t.w, t.h];
      u.uPlane!.value = card.plane;
      u.uActive!.value = card.active;
      u.uVideoMix!.value = card.videoMix;
      u.uScale!.value = card.scale;
      u.uCell!.value = card.cell;
      u.uAlpha!.value = card.alpha;
      u.uRowY!.value = card.rowY;
      const lens = card.active > 0.5 && view === 'focus' ? hover * card.active : 0;
      u.uHover!.value = lens;
      if (lens > 0) u.uMouse!.value = mouse;
    });
    mesh.setParent(scene);
    return card;
  };
  const ensurePool = (size: number) => {
    if (pool.length >= size) return;
    while (pool.length < size) pool.push(makeCard());
    pool.forEach((c) => (c.slot = NaN)); // the mapping changed: every mesh re-binds
  };
  // Gallery-only cards for the columns beside the centre one.
  const extras: Card[] = [];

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
  let shaderVel = 0; // smoothed speed for the dither / pixel-sort effect
  let dragVel = 0; // cards per frame while dragging, for the throw on release
  let hover = 0; // pixel lens under the pointer on the active card
  let hoverTarget = 0;
  let lastMove = 0; // last pointer move over the open card (the lens follows it at full rate)
  const mouse: [number, number] = [0, 0];
  let lastInput = 0;
  let activeIndex = -1;
  let activeSlot = 0;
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
    // Gallery: a flat brick grid of 16 : 9 cards that scrolls up / down, mapped through a
    // fisheye: screen pos = B * sin(u) * n / u, size = A * cos(u) * base, where n is the flat position
    // over the sphere radius and u = |n|. Gaps shrink with the cards, so nothing overlaps;
    // cards past u = pi/2 are behind the sphere and culled.
    const A = 1.65; // centre card vs base size
    const U_ROW = 0.62; // fisheye angle one row from the centre: lower = a flatter, calmer ball
    const Bx = (width / 2) * 1.08; // the screen edge falls where cards are ~0.6x
    let galleryW: number;
    let galleryH: number;
    let rowStep: number;
    let By: number;
    if (isNarrow) {
      // Phones: the centre card is ~62 % of the screen width.
      galleryW = (width * 0.62) / A;
      galleryH = galleryW * (9 / 16);
      rowStep = galleryH + gap;
      By = (A * rowStep) / U_ROW;
    } else {
      By = height * 0.38; // the sphere's vertical radius: clears the HUD and the caption
      rowStep = (By * U_ROW) / A;
      galleryH = rowStep - gap;
      galleryW = Math.min(galleryH * (16 / 9), width * 0.26);
      galleryH = galleryW * (9 / 16);
    }
    const pitchX = galleryW + gap;
    const Ax = Bx / A;
    const Ay = By / A;
    // Drag / wheel unit: one row as it moves through the middle of the sphere.
    const rowUnit = A * rowStep * 0.85;
    const grows = Math.ceil((Ay * (Math.PI / 2)) / rowStep) + 1; // rows each side, up to the rim
    const gcols = Math.ceil((Ax * (Math.PI / 2)) / pitchX) + 1; // columns each side, up to the rim
    // Slots drawn each side of the centre: enough for the focus slices and the gallery's centre column.
    const firstX = activeW / 2 + gap + sliceW / 2;
    const reachF = Math.ceil((width / 2 - firstX) / (sliceW + gap)) + 3;
    const reach = Math.max(reachF, grows + 1);
    return { activeW, rowH, sliceW, gap, galleryW, galleryH, y, rowUnit, rowStep, grows, reach, A, Bx, By, Ax, Ay, pitchX, gcols };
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
    u.uHalfW!.value = width / 2;
    u.uBend!.value = narrow() ? 0.1 : 0.2;
    L = layout();
    ensurePool(2 * L.reach + 6);
    tagLayer.style.setProperty('--tag-max', `${Math.max(0, L.rowH - 24)}px`);
  };

  const mod = (a: number, b: number) => ((a % b) + b) % b;
  /** The work index of a sequence slot. */
  const itemOf = (s: number) => mod(s, n);
  /** Nearest resting position: one work (focus) or one row (gallery) dead centre. */
  const snap = (t: number) => Math.round(t);

  // Gallery grid: the centre column (col 0) is the sequence itself, slot s in row s, so it walks
  // through the works in order as it scrolls; the columns beside it continue the sequence
  // `stride` works on per column, so no card shows the same work as its neighbours (n > 3).
  const stride = n > 3 ? Math.max(2, Math.floor(n / 2)) : Math.min(2, n - 1);
  const gridItem = (col: number, row: number) => mod(row + col * stride, n);

  /** Gallery place of grid cell (col, row): brick stagger, then the convex fisheye. */
  const gplace = (col: number, row: number) => {
    // Columns stay put; rows scroll up / down with `current`. Odd columns sit half a card lower.
    const fx = col * L.pitchX;
    const fy = -(row - current) * L.rowStep - (mod(col, 2) ? L.rowStep / 2 : 0);
    const nx = fx / L.Ax;
    const ny = fy / L.Ay;
    const uu = Math.hypot(nx, ny);
    if (uu >= Math.PI / 2 - 0.02) return { x: 0, y: L.y, k: 0, fade: 0 };
    const f = uu < 1e-4 ? 1 : Math.sin(uu) / uu;
    const k = L.A * Math.cos(uu);
    // Cards near the rim fade out before they get speck-small.
    return { x: L.Bx * f * nx, y: L.y + L.By * f * ny, k, fade: smooth(clamp((k - 0.22) / 0.18, 0, 1)) };
  };

  /** Centre (x, y), size and fade of slot s, morphed between the focus strip and the gallery. */
  const place = (s: number) => {
    const d = s - current;
    const a = Math.abs(d);
    // focus
    const first = L.activeW / 2 + L.gap + L.sliceW / 2;
    const fx = Math.sign(d) * (a < 1 ? a * first : first + (a - 1) * (L.sliceW + L.gap));
    const fw = a < 1 ? mix(L.activeW, L.sliceW, smooth(a)) : L.sliceW;
    // gallery: the centre column
    const g = gplace(0, s);
    const v = smooth(viewMix);
    let m = v;
    let alpha = mix(1, g.fade, v);
    // Repeats farther than ~2 slots fade out and back in at their new place instead of flying
    // across the screen, so the morph stays calm.
    if (a > 2.5 && v > 0 && v < 1) {
      m = v < 0.5 ? 0 : 1;
      alpha = Math.abs(2 * v - 1) * (v < 0.5 ? 1 : g.fade);
    }
    return {
      d,
      item: itemOf(s),
      alpha,
      k: g.k,
      x: mix(fx, g.x, m),
      y: mix(L.y, g.y, m),
      w: mix(fw, L.galleryW * g.k, m),
      h: mix(L.rowH, L.galleryH * g.k, m),
      gm: m,
    };
  };
  type Placed = ReturnType<typeof place>;
  let drawn: Placed[] = [];

  const setActive = (index: number) => {
    if (index === activeIndex) return;
    const first = activeIndex === -1;
    activeIndex = index;
    const it = items[index]!;
    // The index flips halfway between two cards, where the caption is hidden (see the
    // loop: it follows how far the centred card has opened), so the text swaps unseen.
    if (!first) {
      captionTitle.textContent = it.title;
      captionMeta.textContent = `${it.year} · ${it.cats}`;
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
      // Gallery: either axis scrolls the grid up / down, a row per L.rowUnit px.
      nudge(clamp((d * unit) / (view === 'gallery' ? L.rowUnit : 420), -0.6, 0.6));
    },
    { passive: false },
  );

  let dragX: number | null = null;
  let dragY = 0;
  let dragMoved = 0;
  stage.addEventListener('pointerdown', (e) => {
    dragX = e.clientX;
    dragY = e.clientY;
    dragMoved = 0;
    stage.setPointerCapture(e.pointerId);
  });
  stage.addEventListener('pointermove', (e) => {
    if (dragX === null) {
      // Pointer over the centred card opens it; anywhere else drags.
      // Focus: the centred card opens, anywhere else drags. Gallery: every card opens.
      const h = hit(e);
      const onActive = Boolean(h && Math.abs(h.d) < 0.5);
      stage.style.cursor = h && (onActive || view === 'gallery') ? 'pointer' : 'grab';
      hoverTarget = onActive && view === 'focus' && e.pointerType === 'mouse' ? 1 : 0;
      if (onActive && h) {
        const rect = stage.getBoundingClientRect();
        lastMove = performance.now();
        mouse[0] = e.clientX - rect.left - width / 2 - (h.x - h.w / 2);
        mouse[1] = rect.top + height / 2 - e.clientY - h.y + h.h / 2;
      }
      return;
    }
    stage.style.cursor = 'grabbing';
    const dx = e.clientX - dragX;
    const dy = e.clientY - dragY;
    dragX = e.clientX;
    dragY = e.clientY;
    dragMoved += Math.hypot(dx, dy);
    // Focus drags sideways; the gallery drags up / down.
    const step = view === 'gallery' ? -dy / L.rowUnit : -dx / (L.sliceW + L.gap + 60);
    dragVel = mix(dragVel, step, 0.4);
    nudge(step);
  });
  const endDrag = (e: PointerEvent) => {
    if (dragX === null) return;
    dragX = null;
    if (dragMoved < 6) click(e);
    // Throw: carry the drag speed on, then snap (capped at ~1.5 cards / rows).
    else target += clamp(dragVel * 14, -1.5, 1.5);
    dragVel = 0;
  };
  stage.addEventListener('pointerup', (e) => {
    stage.style.cursor = '';
    endDrag(e);
  });
  stage.addEventListener('pointercancel', () => (dragX = null));
  stage.addEventListener('pointerleave', () => (hoverTarget = 0));

  /** The card under the pointer (as drawn last frame), with its slot and distance. */
  const hit = (e: PointerEvent) => {
    const rect = stage.getBoundingClientRect();
    const px = e.clientX - rect.left - width / 2;
    const py = rect.top + height / 2 - e.clientY;
    for (const p of drawn) {
      if (Math.abs(px - p.x) <= p.w / 2 && Math.abs(py - p.y) <= p.h / 2) return p;
    }
    return null;
  };

  const click = (e: PointerEvent) => {
    const h = hit(e);
    if (!h) return;
    if (Math.abs(h.d) < 0.5 || view === 'gallery') location.href = items[h.item]!.href;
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
    // Gallery: up / down step a row (left / right too); focus: left / right step a work.
    const g = view === 'gallery';
    const step =
      e.key === 'ArrowRight' || (g && e.key === 'ArrowDown') ? 1 : e.key === 'ArrowLeft' || (g && e.key === 'ArrowUp') ? -1 : 0;
    if (!step) return;
    if (g && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) e.preventDefault();
    target = snap(target) + step;
    lastInput = performance.now();
    touched();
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
    target = snap(target);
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
  let lastRender = 0;
  // Adaptive resolution: if frames run long while moving, lower the DPR (down to 1).
  let dpr = renderer.dpr;
  let slowAcc = 0;
  let slowN = 0;

  const frame = (now: number) => {
    if (!running) return;
    uploads.shift()?.();
    const dt = Math.min((now - last) / 16.667, 4);
    last = now;

    // Snap to the nearest card (row in the gallery) after 220 ms idle; the spring makes the
    // move itself smooth.
    if (now - lastInput > 220 && dragX === null) target = snap(target);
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

    // The gallery keeps its centred row a little past halfway, so a slow scroll never makes the
    // caption flick between two works.
    if (view !== 'gallery' || Math.abs(current - activeSlot) > 0.6 || Math.abs(target - current) < 0.05) activeSlot = Math.round(current);
    setActive(itemOf(activeSlot));

    // Caption follows the centred card opening: as its vertical name tag fades, the
    // horizontal title rises in, then the info line; closing plays it backwards.
    const open = 1 - clamp(Math.abs(current - Math.round(current)) * 2, 0, 1);
    const vis = Math.max(viewMix, smooth(clamp((open - 0.45) / 0.4, 0, 1)));
    const q = Math.round(vis * 50) / 50;
    const metaVis = Math.round(Math.max(viewMix, smooth(clamp((open - 0.65) / 0.35, 0, 1))) * 50) / 50;
    if (q * 100 + metaVis !== captionShown) {
      captionShown = q * 100 + metaVis;
      captionTitle.style.opacity = String(q);
      captionTitle.style.transform = `translate3d(0, ${((1 - q) * 10).toFixed(1)}px, 0)`;
      captionMetaRow.style.opacity = String(metaVis);
      captionMetaRow.style.transform = `translate3d(0, ${((1 - metaVis) * 6).toFixed(1)}px, 0)`;
    }

    if (videoReady && video.readyState >= 2 && (!rvfc || videoFrameNew)) {
      videoTexture.needsUpdate = true;
      videoFrameNew = false;
    }

    const v = smooth(viewMix);
    // Focus: the concave strip. Gallery: a slight convex foreshortening of each card instead.
    u.uBend!.value = mix(narrow() ? 0.1 : 0.2, -0.06, v);
    u.uVertical!.value = v;
    pool.forEach((c) => (c.mesh.visible = false));
    extras.forEach((c) => (c.mesh.visible = false));
    drawn = [];
    const show = (card: Card, p: Placed) => {
      const on = p.alpha > 0.01 && p.w > 2 && Math.abs(p.x) - p.w / 2 < width / 2 + 20 && Math.abs(p.y - L.y) - p.h / 2 < height / 2 + 20;
      card.mesh.visible = on;
      if (!on) return false;
      drawn.push(p);
      card.mesh.position.set(p.x, p.y, 0);
      card.mesh.renderOrder = Math.abs(p.d) < 0.5 ? 1 : 0; // the centred card stays on top in the morph
      card.mesh.scale.set(p.w, p.h, 1);
      card.plane = [p.w, p.h];
      card.alpha = p.alpha;
      card.rowY = mix(L.y, p.y, p.gm);
      // Edge warp and breakdown grid follow each card's size in the gallery.
      card.scale = mix(1, 0.5 * p.k, p.gm);
      card.cell = p.gm > 0.5 ? (p.k > 1.2 ? 4 : 3) : 5;
      return true;
    };
    const s0 = Math.floor(current) - L.reach;
    for (let s = s0; s <= s0 + 2 * L.reach + 1; s++) {
      const p = place(s);
      const card = pool[mod(s, pool.length)]!;
      if (card.slot !== s) {
        card.slot = s;
        card.item = p.item;
        card.videoMix = 0;
        card.tag.el.textContent = `${pad(card.item + 1)} ${items[card.item]!.title}`;
      }
      const tag = card.tag;
      if (!show(card, p)) {
        if (tag.shown !== 0) {
          tag.el.style.opacity = '0';
          tag.shown = 0;
        }
        continue;
      }
      card.active = Math.max(viewMix, 1 - clamp(Math.abs(p.d) * 2, 0, 1));
      const isVideo = card.item === videoFor && Math.abs(p.d) < 0.5 && videoReady;
      card.videoMix = mix(card.videoMix, isVideo ? 1 : 0, 1 - Math.pow(0.88, dt));

      // Name tag: top of the slice, centred on it; fades out as the slice opens.
      const o = 0.5 * clamp(1 - card.active * 2.5, 0, 1) * clamp(1 - viewMix * 3, 0, 1);
      const q = Math.round(o * 20) / 20;
      if (q !== tag.shown) {
        tag.el.style.opacity = String(q);
        tag.shown = q;
      }
      if (q > 0) {
        const tx = width / 2 + p.x - 6; // 12 px line box
        const ty = height / 2 - p.y - p.h / 2 + 10;
        tag.el.style.transform = `translate3d(${tx.toFixed(1)}px, ${ty.toFixed(1)}px, 0)`;
      }
    }
    // The columns beside the centre one (gallery only; they fade in with the view).
    if (viewMix > 0.5) {
      const r0 = Math.round(current);
      const need = 2 * L.gcols * (2 * L.grows + 3);
      while (extras.length < need) extras.push(makeCard());
      const fade = smooth(clamp((viewMix - 0.5) * 2, 0, 1));
      let e = 0;
      for (let col = -L.gcols; col <= L.gcols; col++) {
        if (col === 0) continue;
        for (let row = r0 - L.grows - 1; row <= r0 + L.grows + 1; row++) {
          const g = gplace(col, row);
          const card = extras[e++]!;
          if (g.fade <= 0) continue;
          const item = gridItem(col, row);
          card.item = item;
          card.active = 1;
          card.videoMix = 0;
          show(card, { d: 99, item, alpha: fade * g.fade, k: g.k, x: g.x, y: g.y, w: L.galleryW * g.k, h: L.galleryH * g.k, gm: 1 });
        }
      }
    }
    u.uTime!.value = now / 1000;
    u.uVelocity!.value = velocity;
    if (videoReady) u.uVideo!.value = [video.videoWidth || 1280, video.videoHeight || 720];

    // At rest (nothing moving, no lens or view change) the only motion is the slow slice
    // drift and the 25 fps clip, so ~30 fps is enough and halves the GPU load.
    const settled =
      dragX === null && speed === 0 && !viewStart && Math.abs(hover - hoverTarget) < 0.01 &&
      Math.abs(velocity) < 0.002 && !(hover > 0.01 && now - lastMove < 250);
    if (!settled || now - lastRender > 30) {
      renderer.render({ scene, camera });
      lastRender = now;
    }
    if (!settled) {
      slowAcc += dt;
      if (++slowN === 90) {
        if (slowAcc / slowN > 1.35 && dpr > 1) {
          dpr = Math.max(1, dpr - 0.25);
          renderer.dpr = dpr;
          resize();
        }
        slowAcc = 0;
        slowN = 0;
      }
    }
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
