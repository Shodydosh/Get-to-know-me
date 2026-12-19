#!/usr/bin/env node
/**
 * Create a work folder from docs/work-template.
 *
 *   npm run new-work -- <slug> [--title "FREECHILD"] [--year 2026]
 *                              [--clip <video>] [--start <sec>] [--duration <sec>]
 *                              [--stills <folder>] [--breakdown <folder>] [--cover <image>]
 *
 * --clip       sh0d's own render or edit. Trimmed to ≤ 10 s, audio stripped, 1280 px wide,
 *              encoded to clip.mp4 (H.264) + clip.webm (VP9), each ≤ 3 MB.
 * --stills     every jpg/png/webp/tif in the folder, resized to ≤ 2560 px, JPG ≤ 500 KB.
 * --breakdown  pairs named <n>_plate.* + <n>_final.* (or _before / _after), and / or videos:
 *              first 60 s of each, audio stripped, MP4 + WebM, each ≤ 8 MB, plus a poster frame.
 * --cover      16:9 image, ≥ 2560 px wide. Default: the first still, else a frame of the clip.
 *
 * Source files are only read, never moved or deleted. Without a clip the `clip` line is left
 * out; without any image the cover is a dark placeholder. The work starts as `draft: true`.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { basename, extname, join, resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '..');
const TEMPLATE = join(ROOT, 'docs', 'work-template');
const WORKS = join(ROOT, 'src', 'content', 'works');
const MAX_CLIP = 3 * 1024 * 1024;
const MAX_STILL = 500 * 1024;
const MAX_BREAKDOWN_VIDEO = 8 * 1024 * 1024;
const BREAKDOWN_SECONDS = 60;
const VIDEO = /\.(mp4|mov|webm|mkv|avi|m4v)$/i;
const IMAGE = /\.(jpe?g|png|webp|tiff?)$/i;

// ---------- args ----------
const argv = process.argv.slice(2);
const opts = {};
const positional = [];
for (let i = 0; i < argv.length; i++) {
  const a = argv[i];
  if (a.startsWith('--')) opts[a.slice(2)] = argv[++i];
  else positional.push(a);
}
const slug = positional[0];
if (!slug || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) {
  fail('Give a slug in kebab-case, e.g. `npm run new-work -- freechild --title "FREECHILD"`.');
}
const dir = join(WORKS, slug);
if (existsSync(dir)) fail(`src/content/works/${slug}/ already exists. Pick another slug or edit that folder.`);

const title = opts.title ?? slug.replace(/-/g, ' ').toUpperCase();
const year = Number(opts.year ?? new Date().getFullYear());
const notes = [];

// ---------- helpers ----------
function fail(msg) {
  console.error(`\n✖ ${msg}\n`);
  process.exit(1);
}
function run(cmd, args) {
  const r = spawnSync(cmd, args, { encoding: 'utf8' });
  if (r.error) fail(`${cmd} is not available: ${r.error.message}`);
  if (r.status !== 0) fail(`${cmd} failed:\n${r.stderr.split('\n').slice(-6).join('\n')}`);
  return r.stdout;
}
const ffmpeg = (...args) => run('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...args]);
const size = (f) => statSync(f).size;
const capitalize = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const kb = (n) => `${Math.round(n / 1024)} KB`;
function source(p, kind) {
  const full = resolve(p);
  if (!existsSync(full)) fail(`${kind} not found: ${full}`);
  return full;
}
function duration(file) {
  const out = run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file]);
  return Number.parseFloat(out) || 0;
}
function imageWidth(file) {
  const out = run('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width', '-of', 'csv=p=0', file]);
  return Number.parseInt(out, 10) || 0;
}

/** Resize to ≤ maxEdge on the long side and save as JPG under the byte budget. */
function toJpg(src, out, maxEdge, budget) {
  const scale = `scale='if(gt(iw,ih),min(${maxEdge},iw),-2)':'if(gt(iw,ih),-2,min(${maxEdge},ih))'`;
  for (const q of [2, 3, 4, 5, 6, 8, 10]) {
    ffmpeg('-i', src, '-vf', scale, '-frames:v', '1', '-q:v', String(q), out);
    if (!budget || size(out) <= budget) return;
  }
  notes.push(`${basename(out)} is still ${kb(size(out))} at the lowest quality step`);
}

/** Encode H.264 + VP9, lowering quality step by step until each file fits the budget. */
function encode(base, mp4, webm, budget) {
  for (const crf of [23, 26, 29, 32, 35]) {
    ffmpeg(...base, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-preset', 'slow', '-crf', String(crf), '-movflags', '+faststart', mp4);
    if (size(mp4) <= budget) break;
  }
  for (const crf of [34, 38, 42, 46, 50]) {
    ffmpeg(...base, '-c:v', 'libvpx-vp9', '-b:v', '0', '-crf', String(crf), '-row-mt', '1', webm);
    if (size(webm) <= budget) break;
  }
  return size(mp4) <= budget && size(webm) <= budget;
}

const breakdownLabel = (key, n) => capitalize(key.replace(/^\d+[_-]?/, '').replace(/[_-]+/g, ' ').trim()) || `Breakdown ${n}`;

// ---------- folder + copy ----------
mkdirSync(join(dir, 'stills'), { recursive: true });
mkdirSync(join(dir, 'breakdown'), { recursive: true });

// clip
let hasClip = false;
let clipSource;
if (opts.clip) {
  clipSource = source(opts.clip, 'Clip');
  const start = Number(opts.start ?? 0);
  const total = duration(clipSource);
  const len = Math.min(Number(opts.duration ?? 10), 10, Math.max(total - start, 0.5));
  const base = ['-ss', String(start), '-t', len.toFixed(2), '-i', clipSource, '-an', '-vf', 'scale=1280:-2'];
  const mp4 = join(dir, 'clip.mp4');
  const webm = join(dir, 'clip.webm');
  if (!encode(base, mp4, webm, MAX_CLIP)) notes.push('clip is over 3 MB even at the lowest quality step; trim it shorter with --duration');
  console.log(`✓ clip ${len.toFixed(1)} s → clip.mp4 ${kb(size(mp4))}, clip.webm ${kb(size(webm))}`);
  hasClip = true;
} else {
  notes.push('no --clip given: the work has no clip, so its cover is shown instead');
}

// stills
const stills = [];
let firstStillSource;
if (opts.stills) {
  const folder = source(opts.stills, 'Stills folder');
  const files = readdirSync(folder).filter((f) => IMAGE.test(f)).sort();
  if (files[0]) firstStillSource = join(folder, files[0]);
  files.forEach((f, i) => {
    const out = join(dir, 'stills', `${String(i + 1).padStart(2, '0')}.jpg`);
    toJpg(join(folder, f), out, 2560, MAX_STILL);
    stills.push(out);
  });
  console.log(`✓ ${stills.length} stills`);
}

// breakdown pairs
const breakdown = [];
const breakdownVideos = [];
if (opts.breakdown) {
  const folder = source(opts.breakdown, 'Breakdown folder');
  const files = readdirSync(folder).filter((f) => IMAGE.test(f));
  const pairs = new Map();
  for (const f of files) {
    const m = basename(f, extname(f)).match(/^(.*?)[_-]?(plate|before|final|after)$/i);
    if (!m) continue;
    const key = m[1];
    const side = /plate|before/i.test(m[2]) ? 'before' : 'after';
    pairs.set(key, { ...pairs.get(key), [side]: f });
  }
  let n = 0;
  for (const [key, pair] of [...pairs].sort(([a], [b]) => a.localeCompare(b))) {
    if (!pair.before || !pair.after) {
      notes.push(`breakdown "${key}" has no matching ${pair.before ? 'final' : 'plate'} image; skipped`);
      continue;
    }
    n++;
    const id = String(n).padStart(2, '0');
    toJpg(join(folder, pair.before), join(dir, 'breakdown', `${id}_plate.jpg`), 2560, MAX_STILL);
    toJpg(join(folder, pair.after), join(dir, 'breakdown', `${id}_final.jpg`), 2560, MAX_STILL);
    breakdown.push({ id, label: breakdownLabel(key, n) });
  }
  for (const [i, f] of readdirSync(folder).filter((f) => VIDEO.test(f)).sort().entries()) {
    const src = join(folder, f);
    const id = `video_${String(i + 1).padStart(2, '0')}`;
    const total = duration(src);
    const len = Math.min(total, BREAKDOWN_SECONDS);
    const out = (ext) => join(dir, 'breakdown', `${id}${ext}`);
    if (total > BREAKDOWN_SECONDS) notes.push(`${f} is ${Math.round(total)} s long; only the first ${BREAKDOWN_SECONDS} s are used`);
    const base = ['-t', len.toFixed(2), '-i', src, '-an', '-vf', "scale='min(1280,iw)':-2"];
    if (!encode(base, out('.mp4'), out('.webm'), MAX_BREAKDOWN_VIDEO)) notes.push(`${f} is over 8 MB even at the lowest quality step; use a shorter cut`);
    ffmpeg('-ss', (len / 2).toFixed(2), '-i', src, '-frames:v', '1', '-q:v', '3', out('_poster.jpg'));
    breakdownVideos.push({ id, label: breakdownLabel(basename(f, extname(f)), i + 1) });
    console.log(`✓ breakdown video ${len.toFixed(1)} s → ${id}.mp4 ${kb(size(out('.mp4')))}, ${id}.webm ${kb(size(out('.webm')))}`);
  }
  console.log(`✓ ${breakdown.length} breakdown pairs`);
}

// cover
const cover = join(dir, 'cover.jpg');
if (opts.cover) toJpg(source(opts.cover, 'Cover'), cover, 3840, 0);
else if (firstStillSource) toJpg(firstStillSource, cover, 3840, 0);
else if (clipSource) ffmpeg('-ss', String(Number(opts.start ?? 0) + 1), '-i', clipSource, '-frames:v', '1', '-q:v', '2', cover);
else {
  ffmpeg('-f', 'lavfi', '-i', 'color=c=0x141416:s=2560x1440', '-frames:v', '1', '-q:v', '4', cover);
  notes.push('no cover, stills or clip: cover.jpg is a dark placeholder');
}
const coverW = imageWidth(cover);
if (coverW && coverW < 2560) notes.push(`cover is ${coverW} px wide; the site wants ≥ 2560 px`);

// ---------- markdown ----------
const fill = (s) => s.replaceAll('{{TITLE}}', title.replaceAll('"', '\\"')).replaceAll('{{YEAR}}', String(year));
let en = fill(readFileSync(join(TEMPLATE, 'index.md'), 'utf8'));
let vi = fill(readFileSync(join(TEMPLATE, 'index.vi.md'), 'utf8'));
if (breakdown.length) {
  const lines = breakdown
    .map((b) => `  - { before: ./breakdown/${b.id}_plate.jpg, after: ./breakdown/${b.id}_final.jpg, label: "${b.label}" }`)
    .join('\n');
  en = en.replace('breakdown: []', `breakdown:\n${lines}`);
}
if (breakdownVideos.length) {
  const lines = breakdownVideos
    .map((b) => `  - { video: ./breakdown/${b.id}.mp4, poster: ./breakdown/${b.id}_poster.jpg, label: "${b.label}" }`)
    .join('\n');
  en = en.replace('breakdown_videos: []', `breakdown_videos:\n${lines}`);
}
if (!hasClip) en = en.replace(/^clip: .*\n/m, '# No clip yet: add `clip: ./clip.mp4` once clip.mp4 and clip.webm are here.\n');
writeFileSync(join(dir, 'index.md'), en);
writeFileSync(join(dir, 'index.vi.md'), vi);

console.log(`\n✓ created src/content/works/${slug}/ (draft: true)`);
for (const n of notes) console.log(`  ! ${n}`);
console.log(`\nNext: fill in index.md + index.vi.md, set draft: false, then npm run build.\n`);
