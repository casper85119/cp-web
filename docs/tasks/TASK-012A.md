# TASK-012A — Paint Order Adjustment & Box Selection

Status: Specification candidate — pending Product Owner approval
Workflow: Development Workflow V3.1 (C; B fallback)
Risk: L2 overall; L3 gesture lifecycle, numerical predicates and selection acceptance
Repository: casper85119/cp-web
Implementation baseline: bd8b2b0d78c3f1df335acdfb46ea9bce055c54a7
Baseline: 431 product tests / 25 files; 24 Pages Python tests
Proposed implementation branch: task-012a-box-selection

## Objective and authority
Implement the approved paint-order change and desktop mouse box selection on top of TASK-012. Preserve all existing behavior except explicit supersessions. TASK-012 is closed; do not edit historical frozen specifications. Read AGENTS.md, PRD.md, ARCHITECTURE.md, OBJECT_MODEL_SPEC.md, NUMERICAL_SPEC.md (locate actual paths), docs/tasks/TASK-010.md, TASK-011.md, TASK-012.md, TASK-INFRA-001.md, docs/pages.md, relevant renderer/web sources, tests and manifests. Stop on material conflict or baseline/spec integrity failure. No implementation before approval and delivery prompt.

## User decisions
| ID | Approved | Rule |
|---|---|---|
| BOX-D01 | Confirmed | Normal paint order Board, Outline, Land, Lead; reverse for point hit |
| BOX-D02 | C | Left-to-right Window; right-to-left Crossing |
| BOX-D03 | B | Blank start only; object-start drag reserved for future move |
| BOX-D04 | B | Window Land requires all effectively visible layers contained |
| BOX-D05 | A | Crossing Land requires any effectively visible layer intersecting or contained |
| BOX-D06 | A | Alt independently tests layers; standard objects remain eligible |
| BOX-D07 | A | All eligible spatial matches, regardless of occlusion |
| BOX-D08 | A | Outline/Board crossing uses contour only |
| BOX-D09 | A | Rectangle only during drag; commit selection on release |
| BOX-D10 | B | Modifiers sampled at pointer up |
| BOX-D11 | B | Capture outside canvas; clamp endpoint to viewport |
| BOX-D12 | A | Escape cancels gesture and retains prior selection |

## Technical decisions (delegated; subject to candidate review)
### TD-BOX-01 — Paint order
Use a single normal paint ordering source: Board, Outline, Land, Lead. Preserve collection order within type and layer order within Land. Point hit reverses actual normal commands, not a separate priority table. Highlight overlays remain last and excluded from hit testing. Alt does not penetrate Lead or other upper targets. Supersede the old type order in TASK-010/012 only; update current PRD and architecture, not historical specs.

### TD-BOX-02 — Accepted frame and ownership
Renderer owns screen-space spatial predicates, normal paths and pointer gestures; web owns target mapping, selection policy, latest identity/effective visibility validation and state acceptance. Reuse accepted frame's actual tessellated closed paths, including closing segment, not independently reconstructed shape geometry. Ignore highlights, axes, grid and rectangle overlay. No clipping of object geometry to viewport for containment. All effectively visible paths eligible even if occluded; no GPU picking, new dependency, workspace, formal core API or spatial index. Preserve package dependency direction. Reason: consistent display geometry and existing ownership.

### TD-BOX-03 — Spatial predicates
Rectangle is normalized from start and clamped endpoint in CSS pixels. Window requires every vertex of the complete closed path inside/on the rectangle; convex rectangle implies every segment contained. Crossing for contour-only paths requires at least one vertex inside/on rectangle or segment intersecting/touching any rectangle edge. Include closing segment, repeated vertices, zero-length segments and collinear overlap. For filled paths additionally accept rectangle inside polygon (e.g. rectangle corner inside/on polygon), including no edge intersection. Board/Outline interior alone is not a hit. Bounding boxes may reject only provable misses; no bounding-box-only positive for Crossing. Boundary inclusive, no point-hit 5 CSS px tolerance or stroke-width expansion. Screen tessellation is display approximation, not formal geometry tolerance. Use finite checked/scaled arithmetic; if reliable predicate cannot be computed, return invalid for entire gesture, never partial success or silent miss. Test extreme finite and nonfinite input. Reason: robust visual agreement.

### TD-BOX-04 — Target aggregation
For normal Land Window require nonempty set of effectively visible layers and every such path contained; Crossing any such path matches. Hidden parent/child excluded, all-hidden Land never matches. Alt tests each effectively visible layer independently; standard objects unchanged. Locked participates normally. Return all matches irrespective of paint priority; deduplicate by qualified identity. Deterministic candidate order follows first normal paint occurrence of each matching target (parent position is first effectively visible path); no parent and child in same gesture candidate. Preserve existing formal collection/layer order within types. Web revalidates every target against latest accepted state; any stale/invalid target cancels entire operation, no fallback or partial filtering. Reason: stable multi-target semantics.

### TD-BOX-05 — Gesture state machine
Desktop primary mouse only. Left down inside ready canvas captures pointer and records accepted frame, viewport origin/size/DPR, start and start hit classification using existing point hit (including 5 CSS px). Invalid start cancels. Track maximum excursion including coalesced events; <=4 CSS px inclusive remains pending click. First excursion >4 permanently transitions blank-start to box; object-start cancels click and reserves gesture for future move (no move now). Never revert to click. On release also evaluate excursion if no move event delivered. Existing valid click uses release hit, release inside canvas and existing modifier rules. Box direction uses final clamped endpoint X relative to start X; positive Window, negative Crossing. Zero width or height cancels without changing selection, including return to start. No minimum area beyond threshold and nonzero dimensions. Clamp to [0,width] and [0,height], including outside release; do not auto-pan. Use same pointer, valid left-only button sequence, current accepted frame and unchanged canvas origin/size/DPR. No selection on right/middle/touch/pen. Preserve middle pan and wheel zoom. Reason: future move separation and consistent gesture classification.

### TD-BOX-06 — Overlay and lifecycle
Show transient rectangle only after box activation: Window solid blue outline/translucent fill; Crossing dashed green outline/translucent fill; distinguish by line style as well as color. No live candidate highlights, property updates or formal state changes. Overlay separate from normal accepted geometry, pointer-transparent, no additional canvas/context or continuous render loop. Clean on valid release before publishing, Escape, pointercancel, lost capture, blur, conflicting button, unmount, sample/scene/selection acceptance, camera/viewport/DPR or canvas origin change, fatal error. Cancel before wheel/pan/fit/resize changes; preserve their normal behavior. Escape handled only while gesture active; no global shortcut suppression. Release capture safely after clearing gesture state; stale callbacks ignored. No stale overlay or click after cancellation. Predictable invalid spatial result retains old accepted selection/frame and reports diagnostic via existing recoverable path; fatal renderer failures follow TASK-011. Reason: lifecycle isolation.

### TD-BOX-07 — Batch selection policy
Sample modifiers at valid pointer up. Meta or Shift+Ctrl is no-op. No modifier Replace; Shift Add; Ctrl Subtract; Alt changes granularity only. Replace with unique ordered candidate targets; Add preserves unrelated prior order, removes same-Land parent when adding child, removes selected children when adding parent, retains sibling layers, appends newly selected targets in deterministic order. Existing exact target is no-op. Subtract removes exact qualified targets only, no implicit parent/child expansion. Empty valid Replace clears; empty Add/Subtract no-op. Preserve original immutable selection instance on semantic no-op, no selection publication or highlight redraw (overlay cleanup still required). Use shared single/batch policy; no repeated simulated clicks or intermediate publications. Reason: atomic selection and future batch compatibility.

### TD-BOX-08 — Acceptance and UI
Use TASK-011/012 prepare/accept/publish boundary once for complete selection candidate. Selection does not dispatch formal edits, alter collection, dirty or camera. Validate current frame/targets before acceptance; predictable rejection retains previous selection, geometry, camera and accepted normal frame; fatal errors remain distinct. Preserve subscriber isolation and reconciliation after formal edits. Object List explicit selection, highlight union and zero/single/multi Property Viewer remain synchronized. Update visible shortcut hint with Window/Crossing, modifiers and blank-start restriction. No auto-scroll or fit. Reason: preserve existing state contract.

### TD-BOX-09 — Tests and documentation
Pure Node-testable predicates and batch policy, real browser pointer/capture/overlay tests with actual WebGL and screenshot or equivalent pixel assertions; assert no unexpected pageerror. Preserve 431 product and 24 Pages baseline coverage; update old paint-order expectations only where superseded. Test DPR 1/2 and zoom/pan/canvas offsets. Report browser environment, commands and limitations. Update PRD/ARCHITECTURE versions and deferred status, retain NRV-009D-01 and numerical prerequisites. No production debug hooks. Reason: regression protection.

## Acceptance criteria
- AC01: Verify baseline, frozen spec SHA-256, required reading; no new dependencies/workspaces/core API changes.
- AC02: Normal order Board/Outline/Land/Lead, reverse point hit, same-type/layer order retained; Lead wins overlap even with Alt; highlight does not change priority.
- AC03: Window contains all vertices including boundary; rejects partial containment for all four shape types, rotations and both Oblong axes/all DShape directions.
- AC04: Crossing handles contained paths, edge crossings without inside vertices, touching corners/edges, collinear overlap, closing segments, repeated/zero-length vertices.
- AC05: Filled polygon contains rectangle with no edge crossing => hit; contour-only Board/Outline same case => miss.
- AC06: Bounding-box false positives rejected (circle/rotated shape); no 5px box tolerance; extreme finite/nonfinite invalid cases do not silently yield false results.
- AC07: Land Window all visible layers, Crossing any; hidden layers ignored, all-hidden Land excluded, locked participates.
- AC08: Alt independently selects multiple layers and standard objects; no parent/child coexistence; occluded objects all eligible.
- AC09: Deterministic qualified identity ordering and deduplication; independent ID namespaces retained.
- AC10: Replace/Add/Subtract and Alt combinations, exact subtraction, empty results, repeated add and absent subtract no-op; Shift+Ctrl/Meta no-op.
- AC11: Parent-to-child and child-to-parent batch transitions preserve unrelated selections and siblings where appropriate.
- AC12: Immutable selection, semantic no-op retains identity, single acceptance/publication for changed batch; no formal edits/dirty/camera changes.
- AC13: Click threshold <=4 inclusive, maximum excursion/coalesced samples, release-only excursion; object-start drag never box or click after threshold.
- AC14: Blank-start drag activates box, direction uses final endpoint; return to start/zero area cancels; direction reversal updates overlay.
- AC15: Release modifiers determine policy even if changed during gesture.
- AC16: Pointer capture outside canvas, clamped endpoints, valid outside release; no auto-pan.
- AC17: Overlay only during drag, correct direction styling, no candidate highlight or property update; overlay never participates in spatial predicates.
- AC18: Escape, blur, pointercancel, lost capture, conflicting button, unmount cancel and retain prior selection; no subsequent click.
- AC19: Zoom/pan/fit/resize/DPR/origin/scene/accepted selection changes invalidate gesture; no stale results; existing camera operations remain functional.
- AC20: Invalid/stale frame or target rejects entire candidate, no partial selection or accidental clear.
- AC21: Predictable selection preparation failure retains prior accepted state; fatal errors and subscriber isolation preserve TASK-011 contracts.
- AC22: Object List, multi-highlight and Property Viewer synchronized after batch; hidden/locked behavior and list selection unchanged.
- AC23: Existing formal edit reconciliation, sample switch, dirty cancellation, same canvas/context/listener lifecycle preserved.
- AC24: Real Chromium/WebGL evidence for Window/Crossing, overlap, modifiers, parent/child, outside release, Escape, click/pan/zoom and DPR 1/2; actual pointer events and pixel evidence, no unexpected pageerror.
- AC25: npm ci, npm run verify, python3 -B -m unittest discover -s .github/pages, git diff --check pass; baseline coverage retained; concise PR evidence.
- AC26: Current PRD/ARCHITECTURE consistent; historical specs unchanged; NRV retained; no unrelated infrastructure changes.

## Delivery and PR Preview integration gates (Owner/ChatGPT, not Codex implementation)
- After explicit approval only, ChatGPT creates spec/task-012a from baseline and commits only docs/tasks/TASK-012A.md; verify exact SHA-256, blob and pinned commit by readback. No overwrite/force push/main write/automatic merge. If C fails, stop/report and use exact approved attachment via B.
- Owner authorizes exact implementation branch task-012a-box-selection in PAGES_TASK_BRANCHES before PR CI; retain other authorized names only if still needed. PAGES_ACTIVATED already enabled according to prior deployment evidence; do not change settings automatically. No new PAT or weakened protection. Existing security review limitations remain open; Owner must resolve/accept activation risk explicitly under existing release policy; successful runtime is not a security audit.
- Codex uses separate implementation branch from verified baseline, fetches pinned spec commit, copies exact file, verifies SHA-256 before development; include identical spec in PR. No infrastructure changes or manual publication. Stop on integrity mismatch.
- Before merge, independently verify latest PR head/base, CI merge-tested and exact-head-built artifact identity, automatic Reconcile Pages run, publication manifest and live version.json, Preview badge/link, root production remains baseline, deep assets and actual WebGL. Owner performs product acceptance on exact preview head. Any head/base change invalidates acceptance; re-review/retest relevant changes. If automatic publication fails, inspect actual logs; manual reconcile is recovery, not proof of automatic trigger. No merge before review and acceptance.
- After Owner merge, verify main CI, automatic production deployment, live root version and preview removal. Record observed results and remaining untested infrastructure cases. Do not claim full INFRA Stage B or V3.2 activation solely from one successful preview; Owner separately approves activation after evaluating outstanding evidence. No intentional failed CI or extra test PR without separate authorization.
- Track V3 quality indicators and C delivery integrity; distinguish product tests from infrastructure integration evidence.

## Deferred / limits
Object movement (TASK-015), property editing (TASK-013), create/delete (TASK-014), live candidate highlight, auto-pan, touch/pen, hover, cycling, Select All, component selection, batch formal edits, spatial indexing, persistence, undo/redo, constraints and formal numerical tolerance. Screen paths are approximations; no guarantee of physical GPU or large-scene performance. OS/browser may intercept Alt. No new security-hardening task in this scope. Numerical Robustness Validation remains prerequisite before Constraint Engine.
