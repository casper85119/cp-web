# TASK-INFRA-001 — PR Preview Deployment

Status: Frozen specification candidate — pending Product Owner approval
Workflow: Development Workflow V3.1 (C; B fallback)
Risk: L2, L3 for security, publication consistency and migration
Implementation Baseline: `ac51636bba03cbc29da625d1227d35d2332603f4`
Baseline tests: 420 / 24 files. TASK-012 PR #20 remains open; do not merge it in this task.

## 1. Objective and authority

Provide GitHub Pages previews before merge, preserving production and other previews. Repository `casper85119/cp-web`. No external hosting, product runtime dependency, core contract change, or unrelated refactoring. Codex implements in a separate branch from baseline; human merges. ChatGPT may upload only the approved spec to `spec/task-infra-001`. No manual deployment, repository settings changes, main writes, force push or remote branch deletion by agents without explicit authorization. Automated publication to the dedicated output branch and automated preview directory cleanup are authorized only after human activation of the reviewed workflow. V3.2 is proposed until integration acceptance. Existing numerical robustness gate remains.

## 2. User decisions (confirmed)

- INFRA-D01 A: dedicated gh-pages output branch stores complete site; Actions deploy whole site.
- INFRA-D02 B: full CI success before publishing new content.
- INFRA-D03 A: retain last successful preview on failure; mark stale, not accepted for new revision.
- INFRA-D04 A: automatically remove preview on PR close/merge.
- INFRA-D05 A: trusted same-repository development branches only; no forks.
- INFRA-D06 A: visible Preview, PR number, short commit SHA; PR full SHA and URL.
- INFRA-D07 A: main CI success before production update.
- INFRA-D08 A: human acceptance of latest version before merge for visible product behavior.

## 3. Technical decisions

### TD-INFRA-01 — CI and privilege boundary
Preserve npm ci, typecheck:test, lint, test, build in order and existing coverage. Read-only PR jobs, no secrets, no persisted checkout credentials, no publishing token. Build preview with validated PR number and explicit base; build exact PR head, not an unidentified synthetic merge. Also retain merge-result CI verification against current main; both results must succeed for the same head/base pair before preview eligibility. Record head, base, tested merge SHA, built SHA, run ID and attempt. For main build exact tested main SHA. Upload immutable static artifact only after all required checks succeed. Pin privileged actions to reviewed immutable SHAs. Do not execute PR code, package scripts, artifact scripts or untrusted shell interpolation in privileged publisher. No pull_request_target checkout/build of PR code. No shared writable caches across trust boundaries.

### TD-INFRA-02 — Trusted publisher and eligibility
Publisher workflow and scripts originate from trusted main, not PR. Trigger on CI completion, PR lifecycle reconciliation (trusted metadata only), and authorized manual recovery. Verify event, repository ID, workflow identity/path, run/attempt, successful required jobs, artifact identity and current GitHub API PR state/head/base; do not trust artifact metadata alone. Reject fork, wrong base, closed PR, unauthorized source branch, ambiguous run, stale head/base, failed/cancelled run. Same-repo alone is not sufficient: document owner-controlled branch creation/write access and explicit allowed task branch policy; if trust cannot be established, do not publish. No fork previews. Restrict publisher job permissions to necessary contents/actions/PR/pages/id-token scopes; only deployment job has Pages OIDC permission. Never expose credentials to static site. Manual recovery uses same gates, not bypass. Verify existing PR #20 via new CI after integration with main.

### TD-INFRA-03 — Build paths and identity
Production `/cp-web/`; preview `/cp-web/previews/pr-<positive integer>/`. Default existing local dev/build behavior preserved. Use validated build-time configuration, no arbitrary paths or external origins. Display visible preview badge with PR number and at least 8 SHA characters, and expose full SHA in static version metadata. Production version metadata identifies main SHA. Include tested base/merge identity and artifact digest in publication manifest; distinguish built head from tested merge. Preview code is exact head; when base changes, require updated branch and fresh checks before acceptance. No application runtime network dependency for badge. Check JS/CSS/assets/dynamic imports and trailing slash behavior.

### TD-INFRA-04 — Whole-site snapshot
Keep Pages Source GitHub Actions. gh-pages stores generated static files only, root production plus reserved `previews/pr-N/` directories and publisher-owned manifest. No merge back into main. Bootstrap only from successful current main CI; never publish preview-only root. Production replacement preserves previews; preview replacement preserves root and siblings; cleanup deletes only exact PR directory. Reject artifact collisions with reserved metadata or directories. Stage in temporary directory, validate before commit, ordinary fast-forward push only. Deploy complete immutable snapshot via official Pages actions. Track desired snapshot separately from last confirmed deployed snapshot; a pushed branch is not proof of live deployment. On failure retain last successful live state where platform permits; report uncertainty, retry same validated snapshot or reconcile. Do not claim atomic CDN visibility.

### TD-INFRA-05 — Reconciliation and concurrency
One writer/deployer at a time, no cancellation of active publication. GitHub concurrency may discard pending runs; do not treat it as FIFO. Every publisher run reconciles all open eligible PRs, latest main, and closed preview directories against current API state and available verified artifacts, not merely the triggering event. Periodic bounded reconciliation or explicit recovery handles missed events; document cadence and cost. Recheck current head/base/main before publication; if changed, skip stale candidate and reconcile. No older run may replace a newer accepted version; compare actual refs and manifest, not timestamps alone. Handle push conflicts by refetch/reconcile, never force. If refs change during external deployment, mark stale and reconcile; cannot guarantee instantaneous cross-system atomicity. Preserve last good content on failed/missing artifact. Cleanup and reopen races require live PR state checks. No deletion outside exact validated preview path.

### TD-INFRA-06 — Artifact safety
Treat downloaded archives as untrusted data. Validate archive entries before extraction: reject absolute paths, traversal, symlinks/hardlinks, special files, duplicate/conflicting normalized paths, reserved names and unreasonable file count/size. Extract in isolated staging, verify resolved containment and expected index/assets/version metadata. Use standard installed tooling, no new runtime dependency. Verify digest and provenance; artifact-supplied metadata is cross-checked against API. Never source or execute artifact contents. Do not allow artifact to alter publisher scripts, root production or other preview directories. Same-origin static JavaScript is inherently trusted with production origin; no authentication/secrets/sensitive storage assumed. Reassess origin isolation before adding such features.

### TD-INFRA-07 — Status and acceptance identity
Maintain one bot-owned PR comment (or equivalent trusted check plus comment) with URL, current head/base, last deployed head, CI and deployment state, full SHA, stale/pending/failure status and run link. Do not overwrite human comments. Only report ready after successful deployment and HTTP verification of version metadata; if CDN lag, report pending and retry boundedly. New PR head or changed base invalidates readiness immediately in PR status, even if old site remains accessible. Static badge always identifies actual built version; it cannot by itself know live PR state. PR status is authoritative for freshness; provide link from preview to PR and clear instruction to compare SHA. No claim that stale page automatically updates without deployment. If comment update fails, report failure and recover; do not silently claim ready. Closed PR status reflects cleanup outcome.

### TD-INFRA-08 — Recovery and migration
Read existing CI/deploy/Vite/package scripts, AGENTS and ARCHITECTURE. Preflight Pages source, environment protection, Actions token permissions, output branch existence, branch rules, artifact retention and quota. If inaccessible, document exact owner checks; do not weaken protection. Existing gh-pages unexpected content is a blocker, not overwrite authorization. Retire old deploy path when activating new one; no competing writers. Provide explicit owner bootstrap/recovery instructions, including how to run CI on main and reconcile PR #20 after merging infrastructure and integrating main into PR #20 without force push. No deployment of unreviewed infrastructure before merge. Preserve existing live production until successful new production snapshot. Document rollback using reviewed workflow and last verified snapshot; no bypass of CI or arbitrary branch deployment. Real deployment is post-merge integration acceptance, not claimed by local tests.

### TD-INFRA-09 — Tests and evidence
Use existing Vitest/Node or standard-library scripts for deterministic publisher policy tests, temporary directories and mocked API metadata; no production hooks or external runtime dependency. Cover path safety, provenance, stale refs, fork, CI failure, archive rejection, preservation, close/reopen, concurrency reconciliation, missing artifacts, deploy failure, retry and status identity. Validate workflow syntax and permissions; record actual commands and limitations. Preserve 420 baseline tests. Real GitHub integration after activation: main production, PR #20 preview, another authorized test preview or controlled fixture proving coexistence, update/failure/cleanup/recovery and HTTP version checks. Any live test PR or deliberate failure requires owner authorization; distinguish simulated from live evidence. Do not claim all integration checks passed before activation.

### TD-INFRA-10 — Documentation and V3.2
Update AGENTS and ARCHITECTURE, record V3.1 spec delivery and V3.2 activation condition, owner setup, permissions, output branch lifecycle, CI gate, recovery, status meaning and acceptance checklist. Visible behavior requires human acceptance tied to current head/base and deployed version, plus independent review and CI. Documentation-only change may reuse prior functional evidence only after independent proof of unchanged behavior and current identity/CI verification. Pure docs need no browser interaction. New code or base changes invalidate affected acceptance. Human merge remains mandatory; no auto merge. After merge verify main CI, deployment and production metadata. V3.2 activates only after owner confirms real integration acceptance. Keep existing five-product-task quality tracking; infra tracked separately.

## 4. Acceptance criteria

| ID | Required result |
|---|---|
| AC01 | Baseline and approved spec hashes match; separate task branch; PR #20 untouched during implementation. |
| AC02 | Existing 420 tests retained; npm ci and npm run verify pass. |
| AC03 | PR and main CI preserve all required checks; failed/cancelled checks cannot publish new content. |
| AC04 | PR build exact head, merge CI current base/head; metadata distinguishes both; main exact tested SHA. |
| AC05 | PR jobs read-only, no secrets/persisted credentials or privileged PR code execution. |
| AC06 | Publisher trusted main only; least privilege; privileged action pins reviewed. |
| AC07 | Reject forks, untrusted branches, wrong repository/workflow/event/base and closed PR. |
| AC08 | Reject wrong run/attempt/artifact, failed CI, stale head/base/main and ambiguous provenance. |
| AC09 | Reject traversal, links, special files, conflicting paths, reserved paths and oversized archives before publication. |
| AC10 | Production base and URL unchanged; preview base and assets load correctly. |
| AC11 | Visible PR/short SHA and full metadata match built artifact; production SHA available. |
| AC12 | Bootstrap successful main before any preview; no competing legacy deploy workflow. |
| AC13 | Production update preserves all preview directories and metadata. |
| AC14 | Preview update preserves production and other previews byte-for-byte outside publisher metadata. |
| AC15 | Failed new CI retains last good preview, reports stale; never marks new revision accepted. |
| AC16 | Close/merge removes only target preview; reopen uses current eligibility. |
| AC17 | Concurrent updates reconcile all targets; pending-run cancellation does not lose desired updates. |
| AC18 | Older runs cannot overwrite newer accepted content; ref changes trigger stale/reconcile behavior. |
| AC19 | Ordinary push only; conflicts safely retry/reconcile; no destructive branch operations. |
| AC20 | Failed preparation leaves prior snapshot unchanged; deployment failure not reported as success. |
| AC21 | Manual recovery obeys identical CI/provenance gates; missing artifact produces actionable failure. |
| AC22 | One bot-owned status comment, full SHA, URL, run, current/deployed identity and stale state. |
| AC23 | Ready only after deployment success and HTTP metadata check; CDN delay handled explicitly. |
| AC24 | Owner setup, bootstrap, rollback and recovery documented; no unauthorized settings changes. |
| AC25 | Local deterministic policy and filesystem tests cover success/failure/races; workflow syntax validated. |
| AC26 | Actual post-merge main CI and production deployment succeed, live SHA verified. |
| AC27 | Actual PR #20 updated from new main without force push, frozen spec unchanged, CI and preview verified. |
| AC28 | Coexistence, update, failed CI retention, cleanup and recovery verified with authorized live tests or explicitly identified remaining live checks; simulations alone not claimed live. |
| AC29 | Human acceptance of PR #20 latest preview recorded before its merge; subsequent main deployment verified. |
| AC30 | AGENTS/ARCHITECTURE consistent; V3.2 activation only after real integration acceptance; no core/runtime dependency changes. |
| AC31 | Concise PR evidence maps ACs, distinguishes pre-merge and post-merge checks, reports blockers and limitations; independent review and human merge. |

## 5. Delivery and staged completion

Required reading: AGENTS.md, ARCHITECTURE.md deployment sections, CI/deploy workflows, root and web package manifests, lockfile, Vite config, App entry/status UI, relevant tests, TASK-012 spec only for integration constraints. Verify baseline and frozen spec SHA-256/Git blob before development. Use V3.1 C pinned spec commit, B fallback. Do not edit frozen text/status. PR includes exact spec. Pre-merge review covers implementation and deterministic evidence; owner explicitly authorizes activation by merging infrastructure PR. Post-merge verify real production and preview, then activate V3.2 after owner acceptance. TASK-012 stays open until preview acceptance. If environment restrictions block safe implementation, stop and report, not bypass. No new external hosting, auth, backend, spatial index, product features or constraint work.
