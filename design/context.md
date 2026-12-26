# Product Design Context — 绿松石群岛 (Studio Ghibli 3D Open Island)

- **Product**: Desktop-only 3D Studio Ghibli anime open-island roaming web experience (`Three.js` + offline Blender 4.5 assets + 4K 360° raymarched mountain panorama).
- **Target User**: Desktop player / visual art enthusiast opening the scene via browser (`1280×720` to `2560×1440`) to freely roam, switch lighting moods (Afternoon / Morning / Sunset), inspect viewpoints, and capture clean anime postcards.
- **Core Goal**: Keep the hand-painted 3D world as the **unobstructed hero (>90% open viewport)** while providing effortless, zero-friction, Studio Ghibli film-grade controls for roaming, sky/mountain relighting, viewpoint jumping, audio control, and screenshot capture.
- **Visual Direction**:
  - **Studio Ghibli Film Editorial + Breath of the Wild Minimal HUD**
  - Warm watercolor parchment (`#FAF4E6` / `#F1E7D0`), antique brass gold hairline trim (`#C99D56`), cool slate-teal glass (`rgba(16, 34, 46, 0.56)`), poetic Chinese serif display typography (`Songti SC` / `STZhongsong` / `Noto Serif SC`), crisp inline SVG iconography.
  - Zero photo noise, zero bulky SaaS cards covering the 3D hero, zero harsh stark-white `<kbd>` pills.
- **Success Criteria (Design QA Gate)**:
  1. **Zero layout collision** across top-left crest, center horizon compass, and top-right toolbar at `1280×720` (and narrower `1024px` fallback).
  2. **Strong contrast legibility** of Title Screen typography, Compass ticks, and Region Arrival Banner even directly over bright `#F2EFE2`/`#FFFFFF` cumulonimbus clouds.
  3. **Clean scenic framing** on Title Screen and every quick-jump Landmark viewpoint (zero tall grass obstructing camera at Golden Cove).
  4. **Clear single-primary hierarchy** (zero redundant duplicate controls in top bar), visible `:focus-visible` keyboard focus rings, and crisp parchment modal/lightbox polish.
  5. **0 console errors, 0 HTTP 404s**, all automated tests passing.
