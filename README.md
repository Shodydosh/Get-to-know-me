# S_Portfolio

sh0d's VFX / 3D portfolio. Astro 7, TypeScript, plain CSS, WebGL slider (OGL). English at `/`, Vietnamese at `/vi/`. Deployed on Vercel from `main`.

The old Create React App site is tagged `v1-cra`.

## Run

Node 24 (`.nvmrc`).

```sh
npm install
npm run dev      # http://localhost:4321
npm run build    # static site in dist/
npm run check    # types + content schema
```

## Add a work

Easiest: copy `inbox/_MAU/`, drop the files in, fill `thong-tin.txt` and tell Claude `add <name>` (see `inbox/README.md`). By hand:

```sh
npm run new-work -- freechild --title "FREECHILD" --year 2026 \
  --clip "F:/path/to/render.mp4" --start 12 \
  --stills "F:/path/to/stills" --breakdown "F:/path/to/breakdown"
```

This copies `docs/work-template/` into `src/content/works/<slug>/` as a draft, encodes the clip (≤ 10 s, audio stripped, MP4 + WebM, ≤ 3 MB), resizes the stills (≤ 2560 px, ≤ 500 KB), pairs `<n>_plate` / `<n>_final` breakdown images and picks a cover. Every flag except the slug is optional: without a clip the cover is shown instead, and without any image the cover is a dark placeholder. Source files are only read. Then fill in `index.md` + `index.vi.md` and set `draft: false`.

Each work folder holds:

```
index.md        EN frontmatter + description
index.vi.md     VI title / summary / description
cover.jpg       16:9, ≥ 2560 px wide
clip.mp4        sh0d's own clip: ≤ 10 s, no audio, 1280 px, ≤ 3 MB
clip.webm       same clip, VP9
stills/*.jpg    ≤ 500 KB each
breakdown/*.jpg before / after pairs
```

The frontmatter schema lives in `src/content.config.ts`. Site-wide links (email, Instagram, showreel) are in `src/site.ts`.

The plan and the agent team that maintains the site are in `docs/`.
