# S_Portfolio

sh0d's personal VFX / 3D portfolio. It's being rebuilt from the old Create React App site into Astro (dark cinematic, EN + VI, Vercel).

## Where things are
- **Team:** `docs/agents/portfolio-team/SKILL.md` holds a 6-agent team (Lead, Architect, Designer, Content, QA, Ship) with modes REBUILD / ADD WORK / IMPROVE / SHIP. Design and QA references are in `references/`.
  - **Install (one-time):** copy the folder to `.claude/skills/portfolio-team/` so Claude Code loads it as a skill, e.g. `xcopy /E /I "docs\agents\portfolio-team" ".claude\skills\portfolio-team"` (PowerShell: `Copy-Item docs/agents/portfolio-team .claude/skills/ -Recurse`). After that, edit the copy in `docs/agents/` and re-copy.
  - The same skill also exists on sh0d's claude.ai account. If the two differ, the newer one wins; ask sh0d.
- **QA agent:** `.claude/agents/portfolio-qa.md` is a read-only pre-merge reviewer (build, content, EN/VI parity, links, Lighthouse, 375 px, design direction). Run it before merging any branch into `main`; it reports, the team fixes.
- **Dev team:** `docs/agents/DEV_TEAM.md`. The main session is the Lead; builders in `.claude/agents/` are `portfolio-ui` (pages, layout, CSS), `portfolio-motion` (slider, shaders, transitions, perf) and `portfolio-content` (works, media, copy). Each takes one task: edit, verify, commit, push to `astro-rebuild`; never `main`. Route sh0d's tasks there by the files they touch; run builders one at a time unless isolated in worktrees.
- **Plan:** `docs/REBUILD_PLAN.md` has the phases, specs and pass criteria. The live version is the Claude Doc https://claude.ai/artifact/BSEw6247Ehqhb2UT4sZg3X, and the doc wins if they differ.

## Rules
- The team runs in full auto (build → QA → commit → push → Vercel). Only start it when sh0d asks ("rebuild portfolio", "add <work>…").
- Never force-push or rewrite `main`. Old site is tagged `v1-cra` (created in Phase 1).
- Line endings: this is a Windows clone. From a Linux/WSL shell, run git as `git -c core.autocrlf=true -c core.fileMode=false …` until `.gitattributes` lands. Never commit diffs that only change line endings or file modes.
- Each work = `src/content/works/<slug>/` with `index.md` + `index.vi.md`, `cover.jpg`, `clip.mp4`/`clip.webm` (sh0d's own ≤ 10 s clip, no audio, ≤ 3 MB), `stills/` and `breakdown/`. The `youtube` field is the artist's original MV, not sh0d's upload.
- No EXRs, raw renders or full-length video in git.
