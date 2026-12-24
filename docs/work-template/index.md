---
# ─── Work template (EN) ───────────────────────────────────────────────
# Copied to src/content/works/<slug>/index.md by `npm run new-work`.
# Required: title, year, category, role, cover. Everything else is optional.
# Keep `draft: true` until the real clip, cover and copy are in; then set it to false.

title: "{{TITLE}}"
year: {{YEAR}}
category: [MV]                   # one or more of: MV, CG, Compositing, Motion, Artwork
role: [Compositing]              # what sh0d did, e.g. 3D environment, Compositing, Lighting
tools: [Blender, After Effects]

# artist: "@handle"              # the music artist; @handles link to Instagram
# director: "@handle"
# client: ""
# youtube: "https://youtu.be/<id>"   # the artist's ORIGINAL music video, not sh0d's upload

cover: ./cover.jpg               # 16:9, ≥ 2560 px wide
# coverSquare: ./stills/01.jpg   # only if the title fills the art: a square version, so it is never cropped
# focus: [0.5, 0.5]              # point the Home slider keeps when it crops the art (x, y from the top left)
clip: ./clip.mp4                 # remove the line if no clip exists; sh0d's own clip: ≤ 10 s, no audio, 1280 px, ≤ 3 MB (+ clip.webm)

featured: false                  # true = first in the Home slider
order: 100                       # lower = earlier
draft: true                      # true = hidden from the site

summary: ""                      # one sentence for search results and link previews

# Before / after pairs from ./breakdown/, same size and aligned.
breakdown: []
#  - { before: ./breakdown/01_plate.jpg, after: ./breakdown/01_final.jpg, label: "Classroom CG extension" }

# Breakdown videos from ./breakdown/ (≤ 60 s, no audio), instead of or next to the pairs.
breakdown_videos: []
#  - { video: ./breakdown/video_01.mp4, poster: ./breakdown/video_01_poster.jpg, label: "Layers" }

# Credits shown under the original MV, exactly as given.
credits: []
#  - { role: Director, name: "@handle" }
---
2–4 sentences on what sh0d did on this project, in his own voice. What the shot needed, what he built, how. No adjectives like "stunning".
