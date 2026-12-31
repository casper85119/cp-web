# TASK-014B — Object Delete
Version: 0.1.0 | Candidate (Owner approved) | Risk: L3
Baseline: 4b1cbdddc975a7f7e41995476432a443dd60c58c
Development branch: task-014b-object-delete
Spec branch: spec/task-014b

## 1. Scope and decisions
DEL-D01 A: Toolbar Delete Object and Delete key share one command. DEL-D02 B: atomic multi-object deletion. DEL-D03 B: immediate deletion without confirmation. DEL-D04 B: selected Layer resolves to entire parent Land. DEL-D05 A: disable Delete with accessible reason when blocked.
No independent Layer deletion, undo/redo, dimension cascade, generic transaction framework, batch property editing, drag move, dependencies, CI workflow or publisher changes. No persistence changes.

## 2. Product behavior
Resolve every current qualified selection target against accepted collection, including hidden targets. Validate layer membership before mapping to parent Land. Deduplicate object IDs in first occurrence order; invalid/stale target rejects whole operation. All four object kinds supported. Land deletion removes all layers. Any locked object or any locked layer of a target Land (even hidden) blocks entire batch. Hidden alone does not block. Empty selection disabled. Show actual deduplicated object count and accessible blocking reason, including parent Land implication for layer selection. No confirmation or automatic selection of neighbors.
Toolbar and keyboard use same command. Ignore Delete in input, textarea, select, contenteditable, IME composition/keyCode229, modal, modified/repeated/defaultPrevented events, active conflicting gesture, not-ready/fatal/busy state. Do not intercept Backspace or normal text editing. Preserve existing focus/gesture behavior and clean up listeners. No stale callback after unmount/sample switch.
Successful delete preserves survivor references/order, camera/viewport/context, Show Pin Numbers and sample; reconciles selection, property panel, geometry, hit/box targets and labels in same accepted frame; releases unused resources. Empty collection valid, Zoom Fit and Add Object remain usable. Sticky dirty=true only on successful substantive deletion; preserve existing sample switch confirmation. No automatic Fit.

## 3. Delegated technical decisions
TD-DEL-01 resolve and deduplicate qualified targets as above.
TD-DEL-02 Web Editor dedicated removeMany command; no new public Core API.
TD-DEL-03 sequential existing removeCollectionObject calls on private immutable candidate only; never sequential dispatch. Existing Core validation authoritative, no UI bypass.
TD-DEL-04 one complete projection, renderer acceptance and formal commit per successful batch; no intermediate publication.
TD-DEL-05 UI eligibility mirrors Core lock rules; revalidate on execution.
TD-DEL-06 guard current generation, selection identity, collection, renderer epoch, busy and readiness; reject stale intent, never retarget.
TD-DEL-07 finish property draft using existing lifecycle, revalidate original intent after draft/blur; legal independent draft commit remains accepted, rejected draft follows existing rules. Do not delete new selection.
TD-DEL-08 reuse reconciliation, labels, sticky dirty and rejection/fatal paths. On candidate/Core/projection/recoverable renderer rejection preserve pre-delete accepted collection, selection, camera, dirty and frame; fatal follows existing disposal, no claim of GPU rollback.
TD-DEL-09 append delete to explicit browser runner cases, retain seven existing scripts/assertions and evidence checks. DPR1/2 real Chromium WebGL2; no production test hooks.
TD-DEL-10 update PRD and relevant implementation documentation only; preserve formal Core/numerical rules and historical frozen specs.
TD-DEL-11 display deduplicated count.
TD-DEL-12 independent accepted property draft not rolled back on deletion failure.
TD-DEL-13 invalid target rejects entire batch.
TD-DEL-14 synchronize runner/evidence/docs and tests for eight cases; retain exact CI workflow blob, publisher security, pinned tools and existing smoke. Add deletion smoke coverage if needed without weakening existing checks.

## 4. Acceptance matrix
Each AC requires independent expected values; unit/editor tests assert identity/order/commit count and clean/dirty failure state, browser tests assert actual DOM/geometry/labels/keyboard. 
| AC | Expected | Evidence |
|---|---|---|
|01|Toolbar deletes|browser|
|02|Delete key same command|browser|
|03|No selection disabled|browser|
|04|All four kinds|unit+browser|
|05|Layer maps to parent Land|unit+browser|
|06|Sibling layers deduplicated|unit+browser|
|07|Mixed kinds atomic batch|editor+browser|
|08|No confirmation|browser|
|09|Hidden deletable|editor+browser|
|10|Locked object blocked|editor+browser|
|11|Any locked Land layer blocks, including hidden|editor+browser|
|12|Mixed locked/unlocked entire batch rejected|editor+browser|
|13|Accessible blocked reason and actual count|browser|
|14|Survivor order/reference unchanged|editor|
|15|Last object/empty collection, Add and Fit usable|editor+browser|
|16|Exactly one projection/accept/commit for successful batch|editor|
|17|Later Core rejection no partial commit|editor|
|18|Projection rejection preserves accepted state|editor|
|19|Recoverable renderer rejection and fatal/epoch behavior|editor+browser|
|20|Selection/property/highlight/hit/box synchronized|editor+browser|
|21|Pin labels removed, unused resources released; Show Pins off/on|editor+browser|
|22|Camera/viewport/context preserved|browser|
|23|Sticky dirty and sample switch confirmation|editor+browser|
|24|Text/select/contenteditable/IME/modal protection|browser|
|25|Repeat/modifier/reentry/stale target/generation/epoch/gesture protection|editor+browser|
|26|Draft finish and revalidation; independent accepted draft retained|editor+browser|
|27|Real Chromium DPR1/2 WebGL2, GPU/version evidence|browser|
|28|All original seven scripts and assertions retained and pass|regression|
|29|Full verify, Pages tests, eight browser cases, exact build smoke and CI|CI|
|30|Exact normal Preview Ready, owner demo, manual merge and postmerge verification; INFRA-005 AC19|review+owner|
Failure tests must cover clean and already dirty states, no partial formal state or intermediate frame. Preserve label-only recovery, selection, quick controls, filter, creation and numerical contracts. No weakening tests or replacing real browser with mocks. Report physical GPU/IME/touch/other-browser limitations.

## 5. Owner demo (only after exact Ready)
DEMO-01 single Lead toolbar delete immediately.
DEMO-02 mixed multi-selection Delete key removes all once.
DEMO-03 selected Layer deletes entire Land.
DEMO-04 mixed selection containing locked object disables Delete and preserves all.
DEMO-05 delete to empty then Add Object, canvas remains usable.
Additional uncovered/high-risk manual checks only with rationale.

## 6. Required reading and preflight
Read AGENTS.md, this spec, OBJECT_MODEL_SPEC.md (especially §§15–19), NUMERICAL_SPEC.md, relevant PRD.md and ARCHITECTURE.md contracts. Historical docs/tasks/TASK-009F.md, TASK-011.md, TASK-012.md, TASK-012A.md, TASK-013.md, TASK-013A.md, TASK-013B.md, TASK-013C.md, TASK-013D.md, TASK-014A.md, TASK-INFRA-005.md. Earlier 009B/C/D contracts consolidated in OBJECT_MODEL_SPEC, do not require absent historical files. Read apps/web/src/{editor.ts,App.tsx,selection.ts,property.ts,PropertyEditor.tsx,scene.ts,samples.ts,App.css}, packages/application-core/src/object-collection.ts, packages/renderer-2d/src/browser.ts, package.json, package-lock.json, apps/web/package.json, tests/{browser_runner.py,check_evidence.py,browser_session.py,smoke-browser.py,editor-browser.py,property-browser.py,pins-browser.py,pins-recovery-browser.py,quick-controls-browser.py,filter-browser.py,create-browser.py}, .github/workflows/ci.yml, .github/pages/provenance.py, docs/pages.md. Inspect relevant existing tests/configuration.
Verify original pinned spec bytes/hash or approved blob, origin/main exact baseline, remote branches no conflict, node -v (24.x), npm -v, git ls-remote --heads origin, npm ping --registry=https://registry.npmjs.org/, npm view vitest version. Stop on identity/spec/authority/environment conflict; no DNS/proxy/auth changes. Create development branch from baseline and include identical spec bytes, do not merge spec branch.

## 7. Delivery
V3.4 self-recovery max three rounds per root cause, record actual failures/fixes/results; no weakened gates. Run npm ci, npm run verify, python3 -B -m unittest discover -s .github/pages, npm run test:browser (all eight), exact unmodified production and preview build smoke per INFRA-005, git diff --check and git diff --cached --check. Preserve CI workflow byte identity and publisher authorization. Push designated branch and open main PR only after local required checks pass. Report exact head/base, spec identity, AC-to-test mapping, counts, browser/GPU/DPR, build digest evidence, CI run/attempt, recovery and limitations. Require verify/browser/static success and exact Preview Ready via trusted publisher; no bootstrap exception for this task. ChatGPT independent review, owner demo, final readiness, owner manual merge, main CI/publisher/production version/manifest/cleanup before closure. Do not self-merge/deploy or delete branches. AC30 remains pending until actual owner/postmerge evidence.
