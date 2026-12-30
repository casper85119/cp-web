# TASK-010 — Demo 0.1 Geometry Viewer

Version: 1.0.0 Frozen — Pending Human Approval
Baseline: `9a35bccfb3251907a7cfaddbaed1c031bcc8d342`
Risk: L2; coordinate, numeric projection, geometry and lifecycle review at L3.
Repository: casper85119/cp-web. Workflow V3. This document is the sole detailed task specification. No implementation before human approval.

## Required reading
Read AGENTS.md and this entire document; relevant PRD, ARCHITECTURE, OBJECT_MODEL_SPEC sections on object/layer visibility, selection, world projection, collection and dependency boundaries; NUMERICAL_SPEC in full. Inspect workspace manifests, lockfile, root test/lint/typecheck configuration, web Vite configuration, deployment workflow, public core APIs and relevant tests. Historical task specs only as needed. Stop on baseline mismatch, material contract conflict or failed required environment checks. Preserve approved spec bytes at docs/tasks/TASK-010.md.

## User Decisions
| ID | Approved behavior |
|---|---|
| VIEW-D01 B | Basic toolbar, left Object List, center canvas, right read-only Property Viewer |
| VIEW-D02 C | Switch between illustrative IC Package and Shape Gallery |
| VIEW-D03 A | Single selection from Object List only; no canvas hit testing |
| VIEW-D04 A | All formal data read-only |
| VIEW-D05 A | Cursor-centered wheel zoom, middle-button same-direction pan, Zoom Fit |
| VIEW-D06 B | Fixed world origin, X/Y axes and adaptive grid |
| VIEW-D07 B | Outline/Board stroke only; Lead/Land translucent fill and outline |
| VIEW-D08 B | Land selection highlights all effectively visible layers; layer selection highlights only that layer |
| VIEW-D09 A | Hidden items selectable in list, properties visible, no hidden geometry/highlight; Locked highlights normally |
| VIEW-D10 A | Switching sample clears selection and fits new sample |

## Technical Decisions
### TD-V01 — Workspace and dependencies
Create private @cp-web/renderer-2d workspace, public TS entry, consistent with existing workspaces. PixiJS v8 only as new third-party runtime dependency (transitive dependencies permitted); verify exact stable version and compatibility with Node 24, TS6, Vite8 before installation, pin exact version and commit lockfile. No other new third-party direct dependency without approval. Renderer may depend on geometry-core, domain-model, shared; never application-core or apps. Web composes public APIs and owns sample/selection state. No core changes unless separately approved. Preserve GitHub Pages base and existing CI. Update root test/typecheck/lint and workspace boundary checks to include new workspace and web pure logic; avoid importing browser-only Pixi initialization in Node tests. Use existing tooling.

### TD-V02 — Samples and read-only projection
Build two deterministic immutable ObjectCollections with existing factories and valid fixed UUID v4 IDs; no casts to bypass provenance, no mutable duplicate business model. Primary unit mm, existing default environment settings; no unit editing. IC Package is illustrative, not a manufacturer-certified footprint: body Outline, Board outline, paired Lead/Land pins on both sides (at least 8 numbered pins), Top and Soldermask_Top layers, matching Lead/Land pin strings allowed. Shape Gallery includes all four shapes, both Oblong axes, all four DShape directions, cardinal and noncardinal rotations, all object kinds, all eight layer types across sample data, at least one Land with nonzero parent rotation and secondary local offset/rotation, hidden parent with visible child, visible parent with hidden child, and locked visible item. Use meaningful nonoverlapping gallery arrangement where practical. No artificial extra geometry presented as formal object. Web projects standard worldComponents/shapeWorldBounds and Land getPadstackLayerWorldComponents/getPadstackLayerWorldBounds via public APIs; effective visibility via existing API. Render only effectively visible geometry. Bounds for fit union visible individual shapes/layers, not whole Land bounds containing hidden layers. Projection includes stable object/layer IDs, kind/type, ordered world components and Decimal bounds; no Pixi objects in formal data. Projection failures surface explicit error; do not silently omit failed visible geometry or substitute local geometry. Hidden geometry need not be projected. Build candidate scene before replacing previous valid scene; on failure show error and clearly identify previous scene or clear it, never mismatch selection/sample labels.

### TD-V03 — UI and selection
Desktop-first layout, dark canvas, functional toolbar with sample selector and Zoom Fit, left list grouped Outline/Lead/Land/Board, Land children in formal layer order, right property viewer, status bar with mm and cursor world coordinates (when in viewport) and scale in px/mm. No fake editable controls or inactive future tools. List includes hidden/locked items, effective visibility/lock indicators and primary layer marker. Single selection by object ID or object+layer ID, not name/index; clicking group header does not select geometry. Initial selection none; sample change clears selection and fits; selecting does not move camera. Standard object properties: type/name/ID, own visible/locked, pin number only Lead, shape kind/parameters, world position and rotation. Land: name/ID/pin, own flags, world transform, primary layer identity, layer count; no invented overall shape/size. Layer: type/ID, parent identity, own and effective flags, primary marker, shape parameters, local position/rotation explicitly labeled; optionally world transform clearly separated. No Layer Name or Pin Name. Display formal decimal values via strings, no Number roundtrip or forced four-place truncation; cursor display may round for readability. Highlight overlay above normal geometry, only visible selected targets, no formal state change. Keyboard-accessible list/buttons, clear selected state, usable desktop layout at 1280x720 and 1920x1080; no mobile editing commitment.

### TD-V04 — Geometry and numeric boundary
World X right/Y up, positive rotation CCW. CSS pixel coordinates: sx=ox+s*x, sy=oy-s*y; inverse x=(sx-ox)/s, y=(oy-sy)/s. s positive finite px/mm. Device pixel ratio only affects backing buffer, not pointer math. Use existing shared checked Decimal-to-Number projection API at renderer boundary; inspect actual signature. No direct Number parsing of formal inputs. Check finite projected coordinates/radii/bounds and derived arithmetic; reject invalid or collapsed nonzero geometry where detected (e.g. nonzero line endpoints become identical, positive radius becomes zero, nonzero bounds extent collapses). Do not claim detection of all finite precision loss. For display, use Line/Arc world components, preserve signed sweep, reflect Y exactly once, handle full 360-degree circle explicitly. Use Pixi path operations or bounded display-only tessellation; if tessellated, target <=0.5 CSS px sagitta for supported demo scale, cap segments and report inability rather than unbounded work. No shape-specific rederivation of formal geometry, no mutation, no new product tolerance. Close shape paths for fill; avoid unintended connecting segments or missing arcs. Normal stroke/highlight visually stable in CSS pixels across zoom. Deterministic paint order Board, Outline, Lead, Land; within kind collection order, within Land layer order; highlight overlay last. Distinct object/layer colors, translucent fills, axes/grid behind geometry. Palette and exact opacity are demo presentation decisions.

### TD-V05 — Camera, grid and events
Pure testable camera helpers. Wheel zoom anchored at pointer relative to canvas CSS bounding rect; normalize deltaMode, use bounded positive scale factor (e.g. exp(-0.0015*deltaPixels)), clamp scale to [0.01,100000] px/mm, preserve anchor using actual clamped scale. Prevent page scroll only for handled canvas wheel. Middle-button pointer capture, same-direction delta, suppress browser autoscroll in canvas; release on pointerup/cancel/lost capture/blur/unmount; no left/right pan or selection. Zoom Fit centers union of visible bounds with 24 CSS px padding each side when viewport permits, reduce padding for tiny positive viewport, clamp scale; empty scene resets to origin centered at 40 px/mm; zero viewport defers fit until measurable. If scale limits prevent full fit, report limitation, no claim of full fit. Initial and sample-switch fit after positive viewport; resize preserves world point at viewport center and scale, except pending fit. Grid anchored to world zero, choose smallest 1/2/5*10^n interval giving >=40 CSS px (normally <=100 px); draw visible range only, bound line count (max 512 per axis, coarsen as needed), guard nonfinite/unsafe iteration and extreme offsets. Axes and origin shown when in view. Grid and highlight do not affect fit. No snapping, no coordinate input, no formal changes.

### TD-V06 — Browser lifecycle and diagnostics
Use PixiJS v8 async initialization, browser-only adapter; WebGL supported browser target, explicit initialization error if unavailable. React owns host, adapter owns canvas/resources/listeners. Handle StrictMode mount/unmount, stale async init and sample switches, ResizeObserver, device pixel ratio, zero dimensions, cleanup of ticker/graphics/canvas/listeners/observer/application; no duplicate canvas or ongoing render loop after disposal. Prefer render-on-change or bounded rendering, no per-frame formal projection. No blanket exception swallowing. Visible loading/error states. No backend, remote assets or network-dependent sample data. Preserve static deployment.

### TD-V07 — Verification and documentation
Keep all 360 baseline tests effective. Add Node Vitest pure camera, projection, arc/path and scene/selection tests, workspace dependency/type checks; use fake drawing sink or pure command data for deterministic geometry tests. Browser acceptance is separate: actual Chromium/WebGL smoke test at desktop sizes, record browser/version, screenshots or equivalent evidence, console errors, sample switch, wheel/middle pan/fit/resize, hidden/locked highlight, arcs and StrictMode lifecycle. If Codex lacks browser/WebGL capability, explicitly mark browser checks pending; human browser verification before final acceptance, no fabricated screenshots or PASS. Do not add Playwright dependency in this task. Run npm ci, npm run verify, git diff --check; CI on exact PR head/merge candidate. Update PRD (proposed 0.13.0), ARCHITECTURE (proposed 0.12.0 Draft) with actual renderer boundary and status; preserve OBJECT_MODEL_SPEC 1.0.0 and NUMERICAL_SPEC 0.4.1 unchanged, NRV-009D-01 remains pending. AGENTS only if necessary to reflect new workspace/browser checks, preserve V3. No historical rewrite. PR evidence grouped by AC, baseline/head, test and browser results, deviations/limitations. Independent review and human merge remain pending.

## Acceptance Criteria
- AC-010-01: Approved spec bytes retained; baseline and required reading verified; exact PixiJS version and compatibility recorded.
- AC-010-02: Workspace dependency direction and public entry enforced; no unauthorized dependencies or core changes.
- AC-010-03: Both deterministic samples built through formal factories and valid collections; IC paired pins and multi-layer pads.
- AC-010-04: Gallery covers four shapes, both axes, four DShape directions, all kinds and eight layer types, parent/child transforms and flag cases.
- AC-010-05: Web uses existing world projections; visible-only per-layer fit bounds; no duplicate geometry math or local fallback.
- AC-010-06: Desktop layout, working toolbar, two samples, status and read-only property viewer.
- AC-010-07: List includes all objects/layers, correct hierarchy/order, stable ID selection, primary and effective flags.
- AC-010-08: Standard, Land and layer properties correctly scoped and labeled, exact formal decimal strings, no invented fields.
- AC-010-09: Only list selection; initial none, sample switch clears and fits, no selection-induced camera change.
- AC-010-10: Land/Layer highlight rules, hidden never drawn/highlighted, locked visible normal highlight.
- AC-010-11: Outline/Board stroke only, Lead/Land translucent fill and stroke, deterministic order and highlight overlay.
- AC-010-12: Line/Arc projection verified with independent expected coordinates, full circle, positive/negative sweep, noncardinal rotations, both axes and all directions.
- AC-010-13: Checked Number conversion and derived arithmetic; invalid/collapsed projection tests; explicit error without silent fallback.
- AC-010-14: World/screen forward/inverse including Y sign, CSS pixel/DPR separation, known (1,1) case.
- AC-010-15: Wheel anchor invariant before/after zoom including clamps, finite bounds, delta normalization.
- AC-010-16: Middle pan same direction, capture/release/cancel/blur, no left/right pan or canvas selection.
- AC-010-17: Fit visible bounds including rotated arcs, hidden exclusion, padding, empty/tiny/zero viewport and clamp limitation.
- AC-010-18: Resize preserves center/scale, deferred initial fit, sample switch fit.
- AC-010-19: Adaptive world-aligned grid, bounded lines, origin/axes, no fit influence.
- AC-010-20: All view/selection/sample operations preserve formal snapshot identity and values; no mutation APIs exposed in UI.
- AC-010-21: Browser adapter handles async init, failure, stale mount, cleanup, StrictMode and resize without duplicate canvas/listeners.
- AC-010-22: Node tests cover pure logic without WebGL requirement; baseline 360 retained; type/lint/workspace checks include new code.
- AC-010-23: Actual browser evidence for both samples and interactions, correct visual arcs/fill/highlight, no uncaught console errors; explicitly pending if unavailable.
- AC-010-24: npm ci, npm run verify, git diff --check and PR CI pass; static Pages base retained.
- AC-010-25: Documentation and concise V3 PR evidence complete; numerical limitations and NRV preserved.
- AC-010-26: Independent review, human browser acceptance and merge, main CI/deployment confirmation; pending until actually completed.

## Deferred scope
Canvas hit testing, multi-selection, editing/creation/deletion, drag/resize/rotation, visibility/lock writes, snapping, Dimension, Constraint, Undo/Redo, transaction/store, file import/export, 3D, backend, mobile-specific interaction, production performance targets, formal rendering tolerance, historical ID reuse and NRV. Demo display parameters are not product tolerances. Numerical Robustness Validation must still precede Constraint Engine. No claim that a successful demo validates formal numerical robustness.
