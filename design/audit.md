# Design Audit — 绿松石群岛 UI (Pass 1 Baseline)

- **Target**: `http://localhost:8080/` (`1280×720` desktop captures across Title, Roam HUD, Landmark Popover, Cove Teleport, Settings Modal, Gallery Modal)
- **Anchor**: `./design/context.md`

| # | Area | Confirmed Issue | Sev | Concrete Fix | Effort |
|---|---|---|---|---|---|
| 1 | layout / hierarchy | Center horizon compass (`left: 50%`) physically overlaps top-right `.hud-right` (`[午后 清晨 黄昏]` covers right 116px of compass including `北` & pointer) at `1280px`; redundant `T` icon button sits right next to `[午后 清晨 黄昏]`. | **HIGH** | Convert `.hud-top` to a collision-proof 3-column CSS Grid (`1fr auto 1fr`), remove redundant `T` icon chip (keep `T` hotkey + 3-way segmented mood pill), streamline top-right bar to `<380px` width. | S |
| 2 | flow / framing | Teleporting to `金沙海湾栈道` places chase camera inside tall meadow grass on the southern slope, obscuring the pier, sailboat, and sea. | **HIGH** | Reposition `SCENIC_SPOTS.cove` onto the clear golden sandy beach (`x: 4.5, z: 92.5`, `grassMask = 0`) with elevated overlook pitch (`0.14`) framing pier, palms, sailboat & turquoise bay cleanly. | S |
| 3 | a11y / contrast | Title Screen eyebrow (`STUDIO GHIBLI STYLE`) and subtitle (`风吹野花草海...`) sit directly over bright `#F2EFE2` clouds with low contrast. | **HIGH** | Add a soft sky-matching slate radial scrim behind the upper title block plus crisp dark-ink text shadows & subtle frosted tagline ribbon so contrast exceeds 4.5:1 without feeling heavy. | S |
| 4 | a11y / contrast | Horizon compass (`rgba(..., 0.32)`) and Region Arrival Banner read faint against bright midday clouds. | **MED** | Deepen compass glass backing (`rgba(16, 34, 46, 0.58)`), brighten ivory/gold cardinal markers with tick notches, and back `.region-toast` with a soft elliptical dark-ink mist halo. | S |
| 5 | clarity / a11y | Top-left crest carries noisy tutorial subtext (`点击右上角可直切天色与观景点`); buttons lack styled `:focus-visible` rings for keyboard navigation. | **MED** | Simplify `.hud-crest` to a sleek single-line height-matched badge; add crisp golden `:focus-visible` focus outlines on all interactive controls. | S |
| 6 | polish / utility | No 1-click ambient audio mute button in HUD; clicking renders in Gallery does not open full-bleed Lightbox view. | **LOW** | Add compact audio mute toggle (`M` key + speaker icon) and interactive full-frame Gallery Lightbox modal. | S |

- **Accessibility Scope Note**: Visual contrast, hit targets (`≥36px`), and keyboard focus states are verified in browser captures; full WCAG screen-reader/assistive-tech audit remains a manual follow-up.
- **Verdict**: **3 HIGH + 2 MED issues blocking release** — resolve items 1–6 in `design-prototype` pass, then re-verify via `design-qa`.
