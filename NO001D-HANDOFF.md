# MONBLO!! No.001-D — TestFlight feedback
Base: 3808e34dc9dac13824832eed3898d1a4b811972c. No game balance, mode, store or scoring changes.
- Fixed missing locked cells in WebGL; brighter fixed cells and board in both renderers.
- NEXT is three colored tetromino previews with accessible labels. Sword blade launches upward, crossguard tips move left/right, handle inert; shield enlarged.
- Katakana Western-fantasy Japanese weapon, special and boss names; English names retained. No Japanese-themed visual changes introduced.
- BGM voice path decoupled from SE, resume retry and missed-note backlog bound. Actual iPhone sound and touch feel must be verified.

## QA
Run npm test and npm run build; cap sync ios before TestFlight. In WebGL and Canvas, check locked pieces, 7 shapes, 3 NEXT previews, sword grip inert, up launch, side movement, shield tap/hold, no stuck movement after app switch. Verify BGM with SE off, BGM off/on, mute, restart, background/resume, silent mode and real iPhone audio. Switch JA/EN; check small screens, no truncation. No build or publication from this patch.
