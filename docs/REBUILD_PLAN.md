# S_Portfolio rebuild plan

Exported Dec 17, 2026 · source of truth: https://claude.ai/artifact/BSEw6247Ehqhb2UT4sZg3X (if this file and the doc differ, the doc wins)

## Overview

The old Create React App developer site gets replaced by a dark, cinematic VFX portfolio built in Astro. Adding a new work takes one chat message. The portfolio-team skill runs the build in 6 phases, fully automatically, from sh0d’s local repo, and Vercel deploys on every push to `main`.

**Locked decisions**

| Area | Decision |
| --- | --- |
| Identity | sh0d, personal VFX / 3D / compositing / motion portfolio |
| Stack | Astro + TypeScript + content collections, plain CSS, no UI libraries |
| Look | Dark cinematic: near-black, Works slider on Home, minimal type, subtle motion |
| Video | Each work has sh0d’s own clip (≤ 10 s MP4 + WebM, muted with no audio track, ≤ 3 MB, in the repo), the main video on Home and its project page. The YouTube link is the original MV by the artist, embedded lower on the project page with credits (facade embed) |
| Languages | English at `/`, Vietnamese at `/vi/`, toggle in the header |
| Contact | Email + Instagram links, no form |
| Hosting | Vercel, auto-deploy from `main` |
| Workspace | Local repo at F:\\4. CODE\\S\_Portfolio on sh0d’s Windows PC, via Claude Code on that PC, or the desktop-app device tools from claude.ai |
| Mode | Full auto: build, QA, commit, push, deploy, then report |

**Done when**

- The live site has Home, Works, at least 1 project page (FREECHILD), About (with the email + Instagram contact), in both EN and VI
- `npm run build` passes, and QA finds no blocker at 320–1920 px
- Lighthouse on mobile: Performance ≥ 90, Accessibility ≥ 95, SEO ≥ 95, CLS < 0.05
- A new work goes live from one chat message in one run

**Roadmap** (each phase closes with a gate):

1. Foundation: Astro, i18n, content schema. Gate: build + preview green
2. Design system: tokens, fonts, styleguide. Gate: slop + contrast pass
3. Pages + components: 5 pages x EN/VI, 10 parts. Gate: 375 / 1440 px approved
4. Content: FREECHILD, About, hero. Gate: live in both languages
5. QA: 11 checks, up to 3 fix rounds. Gate: every check passes
6. Ship: merge, deploy, smoke test. Gate: production Ready

Each phase starts only after the previous gate passes. Phases 1–3 can use placeholder content, so missing inputs only block Phase 4.

## Design reference

The main reference is [rogierdeboeve.com](https://rogierdeboeve.com/), a creative-developer portfolio also built with Astro. sh0d’s site borrows its layout language (an index list over a full-screen visual, small mono HUD labels) and swaps the code-art visuals for his VFX stills and reels.

| What the reference does | What S\_Portfolio takes |
| --- | --- |
| Intro loader with a % counter and Enter / Enter without sound | A short loader (≤ 1.5 s, skipped on repeat visits) with no Enter gate; the site is silent, so muted clips autoplay straight away |
| Home is the work index: project names in a large sans list, with no cards or grid | The typographic index list becomes the \`/works\` page; Home uses the Works slider |
| Hovering a name swaps a full-screen visual behind the list | Hovering a work crossfades its cover (or a short muted loop) full-screen behind the list |
| Full-screen WebGL scene (pixel/voxel dissolve) as the backdrop | WebGL via OGL (\~10 KB), used for the Works slider below |
| Tiny uppercase mono labels in the corners: version tag, name, role, “Available for freelance”, socials, email | Same HUD: `sh0d` + “VFX / 3D Artist” top-left, Work · About · Reel + EN/VI top-right, availability + IG + email bottom-left (on Home, under the slider caption) |
| Atmospheric fog and blue-grey tint over the visual, near-black theme `#1a1a1a` | Grain + vignette overlay on covers; near-black base; accent taken from the cover |
| “View project” button anchored low-centre | Same, plus EN/VI toggle in the HUD |

**What changes in the plan**

- Phase 2 adds a mono label face (e.g. JetBrains Mono or IBM Plex Mono, both with Vietnamese) beside the sans, and a HUD layout grid.
- Phase 3: Home = loader → the Works slider (next section) inside the Rogier-style HUD. The showreel opens full-screen from a “Reel” link in the HUD. `/works` becomes the typographic index list with category filters and a hover preview.
- Phase 4 needs a wide cover (≥ 2560 px) for every work, and sh0d’s own clip (required, ≤ 10 s), encoded by the Content agent: H.264 MP4 and VP9 WebM, 1280 px wide, audio stripped, ≤ 3 MB, stored in the work’s folder as \`clip.mp4\` / \`clip.webm\`.
- QA adds: the slider and the index are keyboard-navigable, and neither blocks LCP.

## Works slider

The Home works slider follows [Cynx — Portfolio 2026](https://cynx.io/) ([work overview](https://www.awwwards.com/inspiration/work-overview-cynx-portfolio-2026), [gallery on scroll](https://www.awwwards.com/inspiration/interactive-gallery-on-scroll-cynx-portfolio-2026)): an infinite horizontal strip driven by scroll, with two views, restyled dark for sh0d.

**Behaviour seen on cynx.io**

| Part | What it does |
| --- | --- |
| Strip | One horizontal row of works, centred vertically; wheel or trackpad scroll moves it sideways with smooth easing, and it loops without end |
| Focus view (default) | The active work shows as a large image in the centre; every other work is a narrow vertical slice on either side, drawn as a dark, liquid-distorted texture |
| Gallery view | A toggle in the bottom-right corner widens every slice into a full image card in the same row, so several works show at once |
| Caption | Bottom-left: work title, then year — categories in a quieter tone |
| Counter | Bottom-right: current index and total (e.g. 1 / 5) next to the view toggle |
| HUD | Name top-left, local time + city, Work / About top-right |

**Spec for S\_Portfolio**

| Item | Decision |
| --- | --- |
| Rendering | WebGL with OGL (\~10 KB) on one full-width canvas; each work is a textured plane with its cover |
| Slice look | Inactive slices = the cover, darkened and run through a slow noise / flow-map distortion; the active one is clean and full-colour |
| Motion | Scroll, drag and arrow keys all move the strip; position is lerped (ease \~0.08 per frame); the nearest work snaps to centre after 300 ms idle |
| Transition | Slice → focus: width and distortion animate together over \~600 ms with one ease-out curve |
| View toggle | Focus (slices) / Gallery (cards); choice kept in the URL (`?view=gallery`) |
| Caption | Title (sans), year + categories (mono, secondary); EN/VI from the work’s files |
| Click | Active work → its project page; a slice → becomes active first |
| Hover video | The centred work plays sh0d’s clip as a video texture, looping and muted; slices stay on the still cover; paused off-screen and under reduced motion |
| Data | Reads the `works` collection (featured first, then `order`) |
| Fallback | No WebGL or reduced motion → CSS scroll-snap row of covers, same caption and counter |
| Mobile | Swipe moves the strip; slices get thinner; gallery view is the default under 640 px |
| Accessibility | Real `<a>` list of works under the canvas for keyboard and screen readers; the canvas is `aria-hidden` |
| Budget | Slider JS ≤ 40 KB gzip; covers lazy-loaded at 1024 px for slices, full size only for the active work |

**Done when:** the slider loops through all works at 60 fps on a mid-range laptop, both views work with mouse, keyboard and touch, and the fallback shows the same works with WebGL off.

## Inputs needed before start

Nothing builds until the repo folder is connected. Everything else can arrive during Phase 1–2, and the team uses placeholders until it does.

**Blocking**

- [ ] Connect the local `S_Portfolio` repo folder at F:\\4. CODE\\S\_Portfolio (approve the access prompt), and allow file deletes there when asked, since git needs them for checkout and merge (claude.ai runs only; Claude Code on the PC opens the folder directly)
- [ ] Confirm Node.js ≥ 22.23 (Astro 7 needs it; the PC has Node 24) and git work on that PC, and that git can push to `sh0dnguyen/S_Portfolio`
- [ ] Run `git config --global --add safe.directory "F:/4. CODE/S_Portfolio"` once: the F: drive records no file owners, so git refuses the repo until then
- [ ] Confirm the Vercel project is linked to the repo (it currently serves get-to-know-me.vercel.app)

**Needed for launch**

- [ ] Contact email
- [ ] Instagram handle for the personal site
- [ ] Showreel YouTube link (can be unlisted)
- [ ] FREECHILD: YouTube link, local folder of stills, before/after pairs, your role, year, credits to show
- [ ] Short bio (2–3 lines, EN or VI; the team writes the other language)
- [ ] CV PDF (the old `cv.pdf` is replaced)
- [ ] Portrait or avatar (optional)

**Nice to have**

- [ ] 3–5 reference sites whose look you like
- [ ] Custom domain, if you want one instead of `*.vercel.app`
- [ ] Next 2–3 works to add after FREECHILD

## Phase 1 — Foundation

The Architect turns the repo into a clean Astro project on branch `astro-rebuild`, with routing, i18n and the content schema in place. Owner: Architect, with the Lead.

1. Create branch `astro-rebuild` from `main`, add a .gitattributes (text=auto eol=lf, binaries -text) and renormalize line endings in a separate commit (needed when a Linux/WSL shell shows files changed only by CRLF or file mode; from the native Windows shell the tree is clean, so the renormalize commit may be empty and is then skipped), and tag the old site `v1-cra` so it can be restored.
2. Remove the old app: `src/` CRA components, `react-scripts`, `@emailjs/browser`, `emailjs-com`, testing-library, `public/manifest.json`, the logo PNGs, and the old `cv.pdf` and profile images.
3. Scaffold Astro (latest) + TypeScript (strict) in place. Add `.nvmrc` (Node 24) and `.gitignore` entries for `dist/`, `.astro/` and `.qa/`.
4. Turn on i18n in `astro.config.mjs`: `defaultLocale: 'en'`, `locales: ['en', 'vi']`, with no prefix for EN.
5. Add the content collection `works` in `src/content/config.ts`, with a zod schema matching the skill’s frontmatter (title, artist, director, client, year, category\[\], role\[\], tools\[\], youtube, cover, clip, featured, order, breakdown\[\], credits\[\], draft).
6. Put all UI strings in `src/i18n/en.json` and `vi.json`, with a `t()` helper. No hard-coded strings in components.
7. Add a `src/lib/youtube.ts` helper that parses the ID from any YouTube URL format and builds the thumbnail URL.
8. Add `vercel.json` only if needed, since Astro static output deploys as-is. Set the site URL in config for the sitemap and OG tags.
9. Add `@astrojs/sitemap` and a `robots.txt`.

**Folder layout**

```
src/
  content/config.ts
  content/works/<slug>/index.md, index.vi.md, cover.jpg, clip.mp4, clip.webm, stills/, breakdown/
  components/  Hud, LangToggle, Loader, WorksSlider, WorksIndex, WorkClip,
               ReelPlayer, LiteYouTube, Filter, BeforeAfter, Credits, Footer
  layouts/     Base.astro, Work.astro
  pages/       index, works/index, works/[slug], about, 404
  pages/vi/    the same set
  i18n/        en.json, vi.json, t.ts
  styles/      tokens.css, global.css
  lib/         youtube.ts, works.ts
public/        cv.pdf, og-default.jpg, favicon.svg
```

**Done when:** `npm run build` passes on an empty `works` collection, `/` and `/vi/` both render, and the Vercel preview deploy of the branch is green.

## Phase 2 — Design system

The Designer locks the dark cinematic look into tokens before any page is built, so every component draws from one source. Owner: Designer. References: tastemaker style-lock, better-colors, better-typography and no-ai-design-slop.

1. Write a one-page style lock covering mood, references, what it is *not* (no glassmorphism, no gradient blobs, no generic SaaS cards), and one accent colour.
2. Put the tokens in `src/styles/tokens.css`:

| Token group | Starting point (Designer may tune) |
| --- | --- |
| Background | near-black `#0b0b0c`, raised surface `#141416` |
| Text | primary `#ededed`, secondary `#9a9a9e`, both ≥ 4.5:1 on background |
| Accent | one colour, used for focus rings, active filter and the current language only |
| Type | one display face + one text face, both with full Vietnamese diacritics; fluid scale from 14 px to 72 px |
| Spacing | 4 px base, steps 4 / 8 / 12 / 16 / 24 / 32 / 48 / 64 / 96 / 128 |
| Grid | 12 columns, max width 1440 px, gutters 16 px mobile / 24 px desktop |
| Radius | 0–4 px (cinematic means sharp edges) |
| Motion | durations 150 / 250 / 400 ms, one ease-out curve, every effect off under `prefers-reduced-motion` |

3. Shortlist fonts with Vietnamese support, for example Inter Tight, Be Vietnam Pro or Manrope for text, and a condensed or editorial face for display. Self-host them as WOFF2 subsets (latin + vietnamese) with `font-display: swap` and matched fallback metrics, so the layout doesn’t shift.
4. Build an internal `/styleguide` page (excluded from the sitemap) that shows the colours, type scale, buttons, links, an index row, a HUD label, a filter chip and the focus state.
5. Define the motion rules: index hover = the work’s cover crossfades in behind the list, page transition = a short crossfade via Astro View Transitions, and nothing autoplays except sh0d’s muted clips (the active slider work and the top of a project page).

**Done when:** the styleguide page passes the AI-slop audit and the contrast checks, and Vietnamese sample text (“Hiệu ứng hình ảnh, dựng 3D”) renders with correct diacritics in every weight.

## Phase 3 — Components and pages

Phase 3 delivers 5 pages per language and 12 components, every one fed from the `works` collection or i18n strings. Owners: Architect builds, Designer styles and screenshots each page.

**Pages**

| Route (EN / VI) | Content | Built from |
| --- | --- | --- |
| `/` · `/vi/` | Loader (first visit) → Works slider, featured first; “Reel” in the HUD opens the showreel full-screen | Loader, Hud, WorksSlider, WorkClip, ReelPlayer |
| `/works` · `/vi/works` | Typographic index of all works, filterable by MV / CG / Compositing / Motion; hover crossfades the cover behind the list | Filter, WorksIndex |
| `/works/<slug>` · `/vi/works/<slug>` | sh0d’s clip (muted autoplay loop, no audio), role + tools + year, description, stills, breakdowns, original MV (YouTube embed) + credits, next / prev | WorkClip, LiteYouTube, BeforeAfter, Credits |
| `/about` · `/vi/about` | Bio, portrait, tools and pipeline (Blender, After Effects, ACEScg/OCIO, EXR), CV download, contact (email + Instagram) | static + i18n |
| `404` | One line + link home, in both languages | static |

**Components**

| Component | Spec |
| --- | --- |
| Hud | Fixed mono labels in the corners (see Design reference): `sh0d` + “VFX / 3D Artist” top-left; Work · About · Reel + LangToggle top-right; availability, Instagram and email bottom-left |
| LangToggle | EN / VI; switches to the same page in the other language, never to home |
| Loader | % counter, ≤ 1.5 s, first visit only (sessionStorage), no Enter gate; never delays the LCP image |
| WorksSlider | Home strip in WebGL (OGL), spec in Works slider; CSS scroll-snap fallback; real `<a>` list under the canvas |
| WorksIndex | `/works` list: titles in large sans, year + categories in mono; hover or focus crossfades the cover full-screen behind the list |
| WorkClip | sh0d’s clip as a muted, looping, inline `<video>` (MP4 + WebM, cover as poster); fixed 16:9 box; paused off-screen and under reduced motion |
| ReelPlayer | Full-screen showreel opened from the HUD “Reel” link; loads YouTube (youtube-nocookie) only on open; Esc or a close button returns to the page |
| LiteYouTube | Thumbnail + play button; loads the iframe (youtube-nocookie) only on click; fixed 16:9 box so nothing shifts |
| Filter | Category chips; works without JS (links to `?cat=`), enhanced with JS; state kept in the URL |
| BeforeAfter | Draggable split slider; keyboard arrows move it; labels “Plate” / “Final” from i18n |
| Credits | Role → name list; @handles link to Instagram |
| Footer | Email, Instagram, © year on inner pages; the HUD covers this on Home |

**SEO and sharing:** per-page `<title>` and description, `hreflang` EN/VI pairs, an OG image per work (its cover), and JSON-LD `CreativeWork` for each project.

**Done when:** every route renders in both languages with placeholder works, there is no client JS except LangToggle, Loader, WorksSlider, WorksIndex, WorkClip, ReelPlayer, Filter, LiteYouTube and BeforeAfter, and the Designer’s screenshots at 375 px and 1440 px are approved by QA.

## Phase 4 — Content

FREECHILD is the first real work and the template every later work copies. The About page and site copy are written alongside it. Owner: Content agent.

1. Create `src/content/works/freechild/` from sh0d’s inputs. Copy the stills from the local folder (never move or delete the originals), resize them to 2560 px max on the long edge, and convert to high-quality JPG at ≤ 500 KB each. Encode sh0d’s clip with ffmpeg: trim to ≤ 10 s, strip the audio track, 1280 px wide, H.264 MP4 + VP9 WebM, ≤ 3 MB each.
2. Write `index.md` (EN) and `index.vi.md` (VI): 2–4 sentences on what sh0d did, in his voice, and no adjectives like “stunning”.
3. Build the before/after pairs from plate and final frames, same size and aligned, each with a short label (for example “Classroom CG extension”).
4. Credit the director and artist exactly as given (`@choan`, `@kev.in.orbit`).
5. Write the About copy in EN and VI: a 2–3 line bio, a tools list, the pipeline (Blender → EXR → After Effects, ACEScg/OCIO), and a CV link.
6. Set the showreel for the full-screen Reel player: its YouTube ID + a poster frame (taken from the YouTube max-res thumbnail if no still is given).
7. Mark guesses (year, role wording, category) in the run report for sh0d to confirm.

**Work template** (copied for every new work)

```yaml
---
title: FREECHILD
year: 2026
category: [MV, CG, Compositing]
role: [3D environment, Compositing]
tools: [Blender, After Effects]
youtube: "https://youtu.be/<id>"
cover: ./cover.jpg
clip: ./clip.mp4
featured: true
order: 10
breakdown:
  - { before: ./breakdown/01_plate.jpg, after: ./breakdown/01_final.jpg, label: "Classroom CG extension" }
credits:
  - { role: Director, name: "@choan" }
  - { role: Artist, name: "@kev.in.orbit" }
---
Short EN description in sh0d's voice.
```

**Done when:** FREECHILD shows on Home (featured), in Works and on its own page in both languages, with the video, stills, at least 1 breakdown and its credits.

## Phase 5 — QA

Nothing merges until every check below passes. QA reports, the owning agent fixes, and QA re-runs, up to 3 rounds per issue before the Lead stops and reports. Screenshots and reports go to `.qa/`.

| Check | Pass criteria | Reference |
| --- | --- | --- |
| Build | `npm run build` exits 0, no TypeScript or schema errors | — |
| EN/VI parity | Every page and every work exists in both languages; no missing i18n keys | localization-design |
| Links and media | No 404 links or images; every YouTube ID resolves | — |
| Viewports | No overflow, clipped text or overlap at 320, 375, 768, 1024, 1440, 1920 px | viewport-audit |
| Layout shift | CLS < 0.05 on every route, on a throttled connection | fix-layout-shift |
| Performance | Lighthouse mobile Performance ≥ 90; LCP < 2.5 s on Home and a project page | animation-performance |
| Accessibility | Lighthouse a11y ≥ 95; keyboard reaches every control; visible focus; slider works with arrows; reduced motion respected | better-accessibility |
| Motion | Every animation has a reason, runs at 60 fps, and uses transform/opacity only | review-animations |
| Design | No AI-slop findings rated major; matches the style lock | audit-ai-design-slop, interface-review |
| SEO | Unique title + description per page, `hreflang` pairs, sitemap, OG image per work | — |
| Content | Credits match what sh0d gave; no placeholder text left; guesses listed in the report | — |

**Screenshot set per run:** Home, Works, the FREECHILD page and the VI Home, each at 375 px and 1440 px.

## Phase 6 — Ship

Shipping merges `astro-rebuild` into `main` with a normal merge commit. Vercel deploys it, and the old site stays one revert away. Owner: Ship agent.

1. Push `astro-rebuild` and check that the Vercel preview URL loads and matches the QA screenshots.
2. In Vercel project settings, set the framework to Astro, build command `npm run build`, output `dist`, and Node 24.x (the old CRA settings would fail).
3. Merge into `main` (no force-push, no history rewrite) and push.
4. Watch the production deploy until it is Ready, then smoke-test `/`, `/vi/`, `/works`, `/works/freechild` and `/about`.
5. Report: what changed, live links, guesses to confirm, and the next work to add.

**Rollback:** if production breaks, revert the merge commit on `main` and push. Vercel redeploys the previous build, and the old CRA site is still tagged `v1-cra`. Instant rollback in the Vercel dashboard also works.

## After launch

After launch, a new work is one chat message, for example: “add \<name>, \<YouTube link>, stills in \<folder>, role \<x>, credits \<y>”. The team creates the folder, builds, QAs that page, pushes, and replies with the live link and any guesses.

**Other commands**

- “feature / unfeature \<work>”, “move \<work> to top”, “hide \<work>” (sets `draft: true`)
- “update showreel \<link>”, “update bio”, “new CV” (attach the PDF)
- “redesign \<section>” runs Improve mode with the design references

**Backlog** (not in the first launch)

- [ ] Custom domain
- [ ] Per-work colour accent pulled from its cover
- [ ] Vercel Web Analytics
- [ ] Case-study layout for bigger projects (process, R&D, node graphs)

**Risks**

| Risk | Effect | Mitigation |
| --- | --- | --- |
| Desktop app offline or folder not connected | Team can’t run | Connect the folder once; the team reports and stops instead of guessing |
| Git can’t delete files until delete permission is granted | Commits leave `.lock` files | Grant delete permission for the repo folder once when asked |
| Vercel still set to CRA build | Production deploy fails | Phase 6 step 2 updates the settings before merging |
| Muted clip autoplay blocked (Low Power Mode, data saver) | Slider and project page show a still | The cover is the poster; a tap plays the clip |
| Large stills committed | Slow repo and site | Content agent caps stills at 500 KB; QA fails anything bigger |
| VI copy sounds machine-translated | Weak first impression in VN | sh0d reviews VI copy on the first launch only |
