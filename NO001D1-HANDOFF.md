# MONBLO!! No.001-D1
Base 67aa2afcc8a1f219cfdeaf2825842c9f8bcb6540. No new gameplay or PRO features. Preserve 9x16 reverse gravity, 7 weapons, guard timing and scoring.
- Board GL failure starts Canvas fallback, overlays same board rectangle; locked cells retain color and outlines.
- Sword repeat delay, per-pointer ownership, cancel/reset, opposing direction exclusion, enlarged shield; handle is inert.
- BGM state recovery, boss transitions, cancellation of queued notes, settings/pause/background cleanup and independent SE.
- Steel-blue/gold Western fantasy theme, brighter existing boss images (2D shader mesh, not skeletal 3D).
- Test: npm test; npm run build; then iOS sync and TestFlight. Real iPhone sound, multitouch, layout, silent switch, and actual GPU performance are not validated by these code tests.
