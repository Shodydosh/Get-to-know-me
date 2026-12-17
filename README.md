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

One folder per work in `src/content/works/<slug>/`:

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
