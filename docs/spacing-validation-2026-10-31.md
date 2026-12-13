# Spacing validation — 2026-10-31

The approved 20 desktop spacing roles are stored in `desktop/window-shell.json`. `scripts/icon.mjs` generates their CSS variables in `src/window-shell.css`. Shared styles apply them to cards, fields, action groups, captions, content rows, tables and dialogs. Radix Select reads the 4px trigger clearance from the same local contract.

Panel padding is independent of the 16px section gap. Settings dividers sit inside that gap, nested notices no longer add an extra margin to a parent's gap, and text table cells retain 12px at both outer edges. Narrow layouts reflow while retaining the approved card insets. The icon-only preview-close control keeps its own 36px target instead of inheriting text-button padding.

## Verification

- Type checking, ESLint, Prettier, 20 Vitest tests and 12 Node tests passed; the production `pnpm build` passed.
- .NET 10 native build passed with no warnings or errors. All 15 native domain tests and the router contract suite passed.
- `node scripts/native-smoke.mjs` passed its read-only Windows integration checks. No network configuration was applied.
- Used the current Electron source host with `--ui-qa --user-data-dir=<isolated .runtime/ui-spacing-20261031> --ui-qa-size=1180x780 --ui-qa-theme=dark`. This mode disables the native service and network/configuration operations.
- Inspected the native window in both themes at display scale 2, renderer DPR 2 and WebContents zoom 1.
- Measured card inset 24px; heading → form 16px; input → adjacent action 12px; field → feedback 8px; button icon gap 4px; button/field inline insets 12px; checkbox → label 12px; complete field groups 16px; settings sections 16px; dropdown clearance 4px; all text table-header inline insets 12px.
- CSS viewports 920×680 and 620×760 passed page and main-container overflow checks. This is renderer coverage, not validation at other native Windows DPI settings.

Native context and geometry records remain in ignored `.runtime/ui-spacing-20261031`. The QA application exited normally. The daily profile, native command boundaries, installer and installed application were not modified.
