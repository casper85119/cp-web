# TASK-INFRA-001 — Official Actions review evidence
Date: 2026-12-30
Status: scoped source review; conditional implementation evidence, not exhaustive supply-chain audit or deployment approval.
Baseline: ac51636bba03cbc29da625d1227d35d2332603f4
Frozen spec: 63f959a510cd409d8ad83993b8f4935145225d64 (unchanged).

## Verified upstream references
GitHub commit lookup of official major refs and fixed-commit action.yml reads succeeded.
| Action | Ref observed | Immutable commit |
|---|---|---|
| actions/checkout | v6 | d23441a48e516b6c34aea4fa41551a30e30af803 |
| actions/setup-node | v6 | 249970729cb0ef3589644e2896645e5dc5ba9c38 |
| actions/upload-artifact | v4 | ea165f8d65b6e75b540449e92b4886f43607fa02 |
| actions/upload-pages-artifact | v4 | 7b1f4a764d45c48632c6b24a0339c27f5614fb0b |
| actions/deploy-pages | v4 | d6db90164ac5ed86f2b6aed7e0febac5b3c0c03e |

Use exact commits, not moving tags. These are observed refs, not a claim of newest patch or absence of advisories. Checkout/setup-node v6 preserve baseline major versions. Upload-artifact v4 is also the exact nested dependency of selected Pages upload v4.

## Source evidence and restrictions
Source links are https://github.com/actions/<repository>/blob/<commit>/<path> using the table above.
- checkout: action.yml, src/main.ts (0684c6f5e202d1aa4952fc83b791bbc903a9dbd3), selected sections of src/git-source-provider.ts (452d44e5e3790a33d8734bc3a824c09a14f4761e), src/input-helper.ts (f62ddc63ce752b87fe3b6259ad8399819db4f87b), src/git-auth-helper.ts (e67db148a2f47c508d5d072ed410ee7056f1760e). Node24 dist/index.js main/post. Source configures auth and removes it when persistCredentials false; input helper invokes fork guard on customized checkout. Set persist-credentials false, no unsafe checkout opt-in, no submodules/LFS, explicit trusted main SHA for publisher; never checkout PR code in privileged context. Separate narrowly scoped push credentials only for trusted push operation.
- setup-node: action.yml, selected src/main.ts (4afbd293850aaf5f795d61e71fde6ddfe8a08244), src/cache-restore.ts (af12ad83c205c6a94ec01c302e2e4e7b4fd08280). Node24 setup and cache-save entries. Automatic npm caching can occur even without explicit cache input. Use in low-privilege CI only; avoid in publisher, or disable automatic caching and omit cache input. No custom mirrors or registry credentials. Keep .nvmrc and existing verify commands.
- upload-artifact: action.yml, src/upload/upload-artifact.ts (6c06d5355f583a8d22c281cb9bf2da0661dd5ceb), src/shared/upload-artifact.ts (379a39ef72275e61c20b42db8ba331d00a09d1c3), src/shared/search.ts (e573f83a39210907de3132ce44ba025a29bc2c80). Node20 dist/upload/index.js. Source follows symlinks and can overwrite artifacts if requested; case collisions are logged rather than rejected. Validate staging tree before upload; reject links, special files and collisions. Use fixed path, unique run/attempt names, overwrite false, if-no-files-found error, no hidden files unless explicitly reviewed. Record artifact ID/digest; independently verify run provenance and safe extraction.
- upload-pages-artifact: full action.yml reviewed. v4 uses fixed nested upload-artifact ea165f8d65b6e75b540449e92b4886f43607fa02. Earlier v3 at 56afc609e74202658d3ffba0e8f6dda462b719fa used mutable @v4; do not use that candidate. Linux tar dereferences symbolic and hard links, excludes .git/.github and dotfiles. Validate clean publisher-owned tree before archiving; no links, no reserved collisions, no required dotfiles silently omitted. Fixed path/name; only trusted complete snapshot.
- deploy-pages: action.yml, src/index.js (de5af69322054323d18e1a5bf3a2a2bc5cba5870), selected src/internal/deployment.js (89b9e3f542ce73c0a855a9fe9b5e88dcf59bf382), src/internal/api-client.js (8faeb19eb0f59bdc28260d73c20588dd743be7ca), selected src/internal/context.js (82c62dbee76915f9eb1663c9248e5e72f6b4fde3). Node20 dist/index.js. Gets OIDC token, selects artifact by unique name in current workflow run, creates deployment and polls status. Build version is GITHUB_SHA, not PR head or gh-pages snapshot SHA. Use pages:write and id-token:write only in deploy job, github-pages environment, preview false, unique trusted artifact. Independently verify HTTP metadata after deploy; no Ready based solely on action output. Do not log credentials or enable unnecessary debug logging.

## Scope and remaining gates
This review covers action definitions and selected first-party source paths, not complete bundled dist code, transitive npm dependency audit, reproducible builds, current security advisory checks or live runner compatibility. Node20 action runtime compatibility must be checked. No guarantee of vulnerability absence. Do not represent this as exhaustive approval. Before privileged deployment approval, independently review remaining runtime/advisory risks and actual workflow inputs, permissions, provenance, archive validation and tests. If required evidence cannot be obtained, keep affected gate blocked. Owner settings and Stage B remain pending. No changes to frozen requirements.
