# TASK-012 — Hit Testing & Selection Foundation

Status: Frozen specification candidate — pending Product Owner approval
Workflow: Development Workflow V3.1 (C; B fallback)
Risk: L3
Implementation baseline: ac51636bba03cbc29da625d1227d35d2332603f4
Repository: casper85119/cp-web
Baseline: 420 tests / 24 files

## Objective and authority
Implement desktop mouse hit testing and immutable multi-selection in the existing viewer. Selection is UI state, not formal geometry or an edit transaction. Preserve TASK-010/011 behavior except explicitly superseded single-selection rules. Read AGENTS.md, PRD.md, ARCHITECTURE.md, OBJECT_MODEL_SPEC.md, NUMERICAL_SPEC.md (locate their actual repository paths), docs/tasks/TASK-010.md, docs/tasks/TASK-011.md, relevant web/renderer sources, tests and manifests at baseline. Stop on material conflict or baseline/spec integrity failure. Do not alter this approved file.

## User decisions
| ID | Approved | Rule |
|---|---|---|
| HIT-D01 | A | Board/Outline contour only |
| HIT-D02 | A | Lead/Land contour and filled interior |
| HIT-D03 | B | Inclusive 5 CSS px from contour centerline |
| HIT-D04 | A | Last normally painted eligible item wins |
| HIT-D05 | C | Land hit selects parent; Alt selects actual layer |
| HIT-D06 | A | No cycling; repeated hit same winner |
| HIT-D07 | A | Locked participates normally; hidden excluded from canvas |
| HIT-D08 | A | Unmodified blank click clears selection, subject to D17 |
| HIT-D09 | A | Interior and contour tolerance hits have equal eligibility |
| HIT-D10 | A | Alt on standard object selects that object normally |
| HIT-D11 | C | Multi-selection foundation and actual add/subtract UI; supersedes earlier provisional B |
| HIT-D12 | A | Shift add, Ctrl subtract; neither toggles |
| HIT-D13 | B | Same Land parent and child targets mutually exclusive; latest added target wins |
| HIT-D14 | A | Alt combines with Shift or Ctrl |
| HIT-D15 | A | Subtract exact target only; no implicit parent expansion or child removal |
| HIT-D16 | A | Multi-selection count and type summary only |
| HIT-D17 | A | Modified add/subtract blank click is no-op |
| HIT-D18 | A | Object List uses same replace/add/subtract policy |

## Technical decisions and contracts
### TD-HIT-01 — Ownership
Renderer-2d owns pure screen-space hit testing and browser gesture handling. Web owns selection policy, immutable collection, latest identity validation and UI. Use existing public package boundaries; renderer must not depend on application-core or web. No new dependencies/workspaces or formal core API changes. Reason: reuse existing accepted projection and avoid formal geometry contamination.

### TD-HIT-02 — Accepted frame
Reuse actual normal draw commands/vertices, including arc tessellation and closed contour. Keep identity and fill eligibility associated with each normal path. Ignore grid, axes, origin, highlight overlays. Reverse actual normal paint order (Board, Outline, Lead, Land; existing collection/layer order); first eligible hit wins. No shape-specific reconstruction, separate Z-order, Pixi per-object event graph or GPU picking. Cache only latest successfully painted frame; invalidate on disposal, fatal error, stale scene/camera/viewport/DPR. Failed preparation must retain prior accepted frame and pixels. Hit testing cannot use an unaccepted candidate. Reason: display consistency.

### TD-HIT-03 — Geometry
Use CSS pixels relative to actual canvas rect, not device pixels. Inclusive 5 px distance to centerline, independent of zoom/DPR; not stroke width or product tolerance. Broad phase screen vertex bounds expanded by tolerance, then robust point-to-segment distance including closing edge, then filled polygon interior where eligible. Boundary counts as hit. Handle repeated vertices, zero-length segments, short segments, full circles, rotated shapes, finite extreme coordinates and overflow; do not silently convert numerical failure into miss. Use safe scaled arithmetic or explicit rejection when not representable. No Decimal changes or formal geometry fallback. Linear reverse scan with early exit; no spatial index. Reason: bounded complexity and visual agreement.

### TD-HIT-04 — Gesture
Desktop primary mouse left down/up, same pointer, valid current frame, release inside canvas. Maximum excursion from start <=4 CSS px (inclusive); crossing threshold permanently cancels gesture even if returning. Cancel on pointercancel, lost capture, blur, unmount, middle pan, conflicting button, camera/scene/viewport/DPR change. Use pointer capture where appropriate, clean up on all exits; do not interfere with existing middle pan/wheel. No selection on right/middle or touch/pen. Read modifiers at valid release; Shift+Ctrl or any Meta is no-op. Alt only selects layer granularity, not priority or filtering. No browser-wide shortcut suppression. Document OS interception limitation. Reason: predictable click and future drag separation.

### TD-HIT-05 — Result and policy
Distinguish hit, valid miss and invalid/stale/cancelled event. Verify generation/frame and latest exact target existence/effective visibility before applying canvas selection. Stale layer hit must not fall back to Land. Ordinary click replaces collection with target; Alt maps Land hit to layer, standard unchanged. Shift adds; Ctrl subtracts. Valid blank replace clears; valid blank add/subtract no-op. No cycling or penetration. Selection-only operations do not call formal edit dispatch or modify collection/dirty/camera. Reason: selection and data mutation separate.

### TD-HIT-06 — Collection
Web owns immutable ordered unique Target collection, empty initially. Identity uses discriminated object vs layer target, object ID plus layer ID for child; never concatenate ambiguous namespaces. Replace yields singleton; Add existing exact target no-op; adding Land removes selected children of that Land; adding layer removes selected parent but preserves sibling layers; append new target, preserve unrelated order. Subtract exact target only; Clear empties. No parent+child coexistence; no implicit expansion. Preserve same collection instance for semantic no-op, no redraw/publication. No arbitrary public mutation. Reason: future batch operations without double targeting.

### TD-HIT-07 — UI
Object List shares same selection operations, direct row target, Alt irrelevant, Shift+Ctrl/Meta no-op, no range selection; group headings nonselectable. Preserve keyboard accessibility, keyboard activation replaces selection unless supported modifier explicitly supplied. Hidden/locked rows remain selectable. Row selected state represents explicit target only; parent selection highlights all effectively visible children, child selection only itself. Multi-highlight union without duplicate overlays; normal paint priority unaffected. Property Viewer empty/single retains existing behavior; multi shows total explicit targets and counts by Object Type and Layer category, no common values or last-selected property. Provide concise visible shortcut hint. No auto-scroll/camera fit required. Reason: shared selection semantics and no premature batch editor.

### TD-HIT-08 — Reconciliation and acceptance
Reconcile every selected target after formal candidate mutation. Existing target retained regardless of visibility/lock; missing object drops it and descendants; missing layer with existing Land falls back to parent, removing any selected siblings of that Land (parent wins), deduplicate and preserve unrelated order; place fallback at earliest affected target position. No auto-selection on create. Reorder/type/rename retain IDs. Confirmed sample switch clears; cancelled switch preserves all. Preserve TASK-011 synchronous prepare/accept/publish boundary, subscriber isolation, fatal vs predictable failure, no-op and dirty rules. Prepare full multi-highlight before accepting candidate; rejection preserves old collection, selection, frame, camera, dirty. Selection-only predictable failure preserves prior accepted selection and frame with diagnostic; fatal renderer failure follows existing fatal path. No false success or stale callbacks. Reason: maintain atomic accepted snapshot.

### TD-HIT-09 — Lifecycle and tests
Reuse AbortSignal/epoch and existing renderer instance; no extra canvas, duplicate listeners, continuous loop or remount for selection. Pure Node-testable geometry and selection reducers; browser adapter tests exercise real canvas pointer events and actual rendering. Preserve baseline 420 tests (adapt single-selection assertions to equivalent collection behavior, do not remove coverage). Update PRD/ARCHITECTURE versions and implemented/deferred status; preserve NRV-009D-01 and formal specs. No production test hooks. Reason: regression protection and V3 quality monitoring.

## Acceptance criteria
- AC01: baseline and approved spec hash verified; required docs read; no new workspace/dependency or core contract changes.
- AC02: all four shapes including both Oblong axes, all DShape directions, cardinal/noncardinal rotations hit using actual paths.
- AC03: Board/Outline interior away from contour misses; Lead/Land interior hits.
- AC04: contour distances below, equal to, above 5 CSS px verified including corners and closing segments.
- AC05: same CSS tolerance at different zoom and DPR, pan and canvas offset correct.
- AC06: overlapping types, same-type collection order, same-Land layer order; topmost wins even tolerance vs interior.
- AC07: highlight/grid/axes do not affect hit or priority; repeated clicks never cycle.
- AC08: hidden parent/child excluded, locked participates unchanged; list can select hidden/locked.
- AC09: default Land vs Alt layer; Alt standard unchanged; no penetration.
- AC10: ordinary hit replaces selection; ordinary/Alt blank clears.
- AC11: Shift add, Ctrl subtract exact identity; repeated add and absent subtract no-op.
- AC12: Alt+Shift and Alt+Ctrl layer operations; modified blank no-op; Shift+Ctrl and Meta no-op.
- AC13: parent to child add, child to parent add, sibling add, unrelated selections preserved; no parent-child coexistence.
- AC14: subtract parent when only children selected and subtract child when parent selected both no-op.
- AC15: Object List shares policy, direct layer target, group heading nonselectable, keyboard accessible.
- AC16: immutable unique collection, independent ID namespaces, no-op reference identity and no redraw/publication.
- AC17: explicit row state and correct multi-highlight union, no duplicate overlays, hidden not highlighted.
- AC18: zero/single/multi property modes, accurate explicit target count/type summary.
- AC19: selection leaves formal collection, dirty and camera unchanged, including previously dirty state.
- AC20: click threshold inclusive 4 px, excursion cancellation, release outside, pointercancel/lost capture/blur, non-left input.
- AC21: middle pan and wheel preserved, camera/scene/viewport/DPR changes cancel pending click.
- AC22: stale generation/frame/target ignored; invalid numerical result not treated as blank; no stale layer fallback.
- AC23: repeated vertices, zero/short segments, extreme finite values and nonfinite rejection tested; no silent false hit/miss on numerical failure.
- AC24: successful edit retains/reconciles multi-selection, layer deletion fallback parent wins and deduplicates, object deletion removes related targets only.
- AC25: formal candidate rejection preserves collection, full selection, camera, dirty and pixels; accepted candidate uses matching frame.
- AC26: selection-only rejection preserves prior selection/frame; fatal errors follow TASK-011 recovery; subscriber exceptions isolated.
- AC27: same canvas/context/listeners for selection and edits; fit latest bounds, resize/DPR and sample switching regressions covered.
- AC28: dirty sample cancel preserves selection; confirmed switch clears; failed sample recoverable; stale callbacks ignored.
- AC29: real Chromium/WebGL browser evidence for actual pointer events, modifier combinations, overlapping targets, multi-highlight and UI synchronization; screenshot/equivalent pixel assertions and unexpected pageerror assertion; no production debug hooks.
- AC30: npm ci, npm run verify, git diff --check pass; baseline coverage retained; report test counts, browser environment, limitations and reproducible commands.
- AC31: PRD/ARCHITECTURE consistent, formal specs unchanged, NRV retained; concise PR evidence, independent review, human acceptance and merge, main CI/deploy closure.

## Deferred / limits
Box selection, hover, component/edge selection, cycling, Select All, touch/pen, macOS Meta mapping, batch property edit/delete/move, drag, snap, transactions, undo/redo, persistence, spatial indexing and formal numerical tolerance. TASK-013/014/015 must separately define multi-selection editing behavior; no batch formal operations implied here. OS/browser may intercept Alt combinations. Screen tessellation is display approximation only. Physical GPU and large-scene performance not guaranteed. NRV-009D-01 and numerical robustness validation remain prerequisites before Constraint Engine.

## Delivery
After Product Owner approval only, ChatGPT may create spec/task-012 from baseline and commit only docs/tasks/TASK-012.md. Read back exact bytes, verify SHA-256 and Git blob, pin spec commit. Codex uses separate implementation branch from baseline, fetches pinned spec commit and copies exact file, verifies SHA-256 before development; stop on mismatch. Include identical spec in PR. No overwrite/force push/main write/automatic merge by ChatGPT; user merges. If C fails, stop/report and use approved exact attachment via B. Record transmission integrity and V3 quality indicators. No implementation until approved prompt.
