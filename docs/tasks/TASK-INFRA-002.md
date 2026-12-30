# TASK-INFRA-002 — Preview Authorization Simplification

- Version: 0.1.0
- Status: Candidate — 待人工規格審查，不得據此開始開發
- Repository: casper85119/cp-web
- Implementation Baseline: `cda3d4d541b2454bea0606072c5a830ed9da71ff`
- Development Branch: `task-infra-002-preview-authorization`
- Spec Branch（核准後）: `spec/task-infra-002`
- Repository Spec Path: `docs/tasks/TASK-INFRA-002.md`
- Workflow: V3.1 / 方案 C，方案 B 備援
- Risk: L2；授權、安全、發布一致性採 L3
- Baseline: 439 Product Tests / 26 Files；24 Pages Python Tests；main CI #48 成功

## 1. 目標與範圍

取消每個 Task 手動設定 Preview 分支白名單的需求，保留 Allowlist 備援、人工規格審查、獨立 PR Review、人工功能驗收及 Owner Merge。僅調整 Preview 授權政策、必要 Workflow 設定、回歸測試與操作文件。不得變更產品功能、Core API、正式數值規格、CI 定義、Artifact 格式或發布架構。

TASK-INFRA-001 的安全契約及已核准規格仍有效；僅本文件明確變更的逐分支授權政策例外。正常發布生命週期已由 PR #22 驗證，並不代表完整安全稽核或所有失敗情境已驗證。

## 2. 必讀文件與前置檢查

閱讀 AGENTS.md、PRD.md、ARCHITECTURE.md、docs/pages.md、docs/tasks/TASK-INFRA-001.md、docs/reviews/TASK-INFRA-001-ACTIONS-REVIEW.md（若 baseline 無此檔，回報並使用已核准 evidence commit `9ea0eb83e0901192f6c7beffe385c4f518a0b25d` 的同路徑文件）、本 Frozen Spec、.github/workflows/ci.yml、deploy.yml、preview-status.yml、.github/pages 下全部 Publisher 與測試、根 package.json。確認 Node/npm、GitHub/npm Registry 連線、乾淨 Working Tree、遠端 main 與 baseline、指定分支及 Frozen Spec SHA-256。任一必要檢查失敗即停止，不得修改環境或替換規格。無需重新取得未變更的第三方 Actions 原始碼作為本任務開發前置條件；既有安全稽核限制仍保留，新增或變更 Action 不在範圍內。

## 3. User Decisions（已確認）

- AUTH-D01 A：保留 Allowlist，新增 Task Pattern 模式。
- AUTH-D02 A：產品、補充及 Infrastructure Task 皆可自動授權。
- AUTH-D03 A：Infrastructure Merge 後一次性啟用，使用 TASK-013 真實整合驗證，不另建測試 PR。
- V3.2 方案 B：接受由逐分支人工白名單擴大為合法命名的同庫工作分支授權。名稱不是身分或人工核准證明；人工規格審查仍為流程義務，不是 Publisher 已驗證的授權證據。

## 4. Technical Decisions

### AUTH-T01 — 共用授權入口

沿用 `.github/pages/provenance.py` 的 `trusted(pr)`，以小型純判斷 helper 或同等最小實作解析模式與名稱；不得建立第二套獨立政策。保留 Open PR、head/base Repository ID 1509586505、base ref main 等原有條件。`target()`、`reconcile()`、`watch()`、`check_refs()`、`guard()`、`notify()`、`invalidate()`、`report()` 皆沿用共用判斷；不得繞過既有檢查。`trusted` 對合法結構回傳明確真假，既有 malformed API response 拒絕/錯誤契約不放寬。

### AUTH-T02 — 模式與環境設定

Repository Variable `PAGES_AUTH_MODE` 經兩個 Workflow 一致傳入 Python（建議同名環境變數）；保留 `ALLOWED` 對應 `PAGES_TASK_BRANCHES`。未設定或空字串等同 `allowlist`；精確字串 `allowlist`、`task-pattern` 有效。其他值（含空白、大小寫差異、前後空白）拒絕所有新 Preview 授權，不做 trim 或 case folding。非法模式提供安全診斷，不得因此阻止 Production 或 closed PR cleanup。不得輸出不可信設定值為 Workflow command。

### AUTH-T03 — Allowlist 相容

完全保留既有 `re.fullmatch(r'task-[a-z0-9]+(?:-[a-z0-9]+)*', branch)` 與 `branch in ALLOWED.split()` 的交集。空白清單拒絕；不改成 substring、glob 或新嚴格 regex。未設定模式的現有部署無需遷移即可運作。

### AUTH-T04 — Task Pattern

使用 `re.fullmatch(r'task-(?:[0-9]{3}[a-z]?|infra-[0-9]{3})-[a-z0-9]+(?:-[a-z0-9]+)*', branch)`。允許三位 ASCII 數字產品 Task、至多一個小寫 ASCII 補充字母、infra 三位數字 Task，後接至少一段小寫 ASCII 字母/數字 slug。禁止斜線、空段、大小寫差異、Unicode 數字、額外補充字母、前後空白及部分匹配。此模式完全忽略 ALLOWED，不得以白名單補救不合法名稱。不驗證 Task ID 存在、唯一性或規格核准；不自動授權 spec/evidence/main/gh-pages。未來命名超出規則須另行審查。

### AUTH-T05 — 發布與 Readiness 一致性

`.github/workflows/deploy.yml` 的 Workflow-level env 及 `.github/workflows/preview-status.yml` 的 invalidate env 傳入相同模式與白名單。Prepare、Deploy、Report、Invalidate 使用同一 `trusted()`。保留 `watch()` 對 PR head/ref/base/eligibility 的 fingerprint，`check_refs()` 重新查詢 refs 並驗證 CI identity，`guard()` 及 `report()` 原有重查不可移除。失去資格不得產生新 Ready；已有 Ready 在下一次適用的 invalidation/reconciliation 時標為 Stale。不得承諾 Variable 修改本身立即觸發 Workflow。

### AUTH-T06 — 設定快照與切換

Repository Variables 為 Workflow Run 設定快照，不保證排隊或執行中的 Run 讀到最新設定。不得宣稱即時撤權或無競態。Owner 切換模式前確認舊 Publisher 與 invalidator Run 已完成或取消且不再執行；切換後由可信任 main Reconcile，核對 Readiness、Manifest、實際版本。若有新 Run 在切換期間啟動，先處理該 Run 再核對，不將此操作程序描述為原子保證。不新增 PAT、管理權限、即時讀取 Variables API 或新觸發器。保留 PAGES_ACTIVATED 全域開關及既有語義；緊急停用亦須處理已排隊/執行 Run，停用不等於刪除已公開內容。

### AUTH-T07 — Production 與 Cleanup 獨立

Preview 模式不得成為 Production target 或 closed PR cleanup 的額外 gate。保留 `target(main, None)`、`reconcile()` 的 closed PR 移除及 pending_cleanup、reopen、既有 snapshot/confirmed baseline 邏輯。失去授權的 Open PR 不更新 Preview，保留前次 HTTP-confirmed 靜態內容並標為 Stale；不因模式切換自動下架。關閉或合併後即使不再授權，仍依既有啟用中的 Publisher 清除；全域停用時不承諾 cleanup。不得刪除未確認為 closed 的 PR 內容。

### AUTH-T08 — 安全契約

保留可信任 main checkout、repository/workflow identity、CI 最新成功 run/attempt、tested merge parents、exact head/base、CI definition blob、behind_by、Artifact ID/digest/ZIP/path/size、version.json、snapshot fast-forward、concurrency、HTTP manifest/version 驗證、status/report、failure retention、所有固定 Action SHA、既有 job permissions、github-pages environment 及 PAGES_ACTIVATED gate。不得執行 PR 來源的發布腳本、增加寫入權限、放寬 Ruleset、使用 PAT 或改變 Pages Source。CI 成功不代表程式碼無惡意；同源 Preview 可影響 Production 使用者安全。Owner 必須確認可信任寫入者及既有安全限制，接受擴大授權的剩餘風險；若無法建立信任，保持 Allowlist 或停用。導入登入、敏感資料、外部寫入者前重新評估隔離。既有安全稽核未完成部分不得標為通過。

### AUTH-T09 — 修改邊界

預期修改 provenance.py、deploy.yml、preview-status.yml、既有 Pages 測試或新增專用測試、docs/pages.md、必要的 publish.py 最小調整及本 Task Spec。PRD/ARCHITECTURE 僅在既有流程描述需要同步時最小更新並說明。不得修改 ci.yml、snapshot/site_files 契約、產品程式、依賴、lockfile、歷史 Frozen Spec、Actions pins 或權限。超出範圍需停止並請求規格裁決，不自行重構。

### AUTH-T10 — 測試與交付

使用既有 Python unittest/mock 基礎，測試真實共用判斷及呼叫路徑，不只測 regex。驗證 Workflow env 一致、原有 gate/permissions/pins 無偏差；保留全部既有測試。測試不得寫入真實 GitHub、刻意建立失敗 PR 或部署。文件以繁體中文＋英文技術名詞，程式/API/CLI 保留英文。PR 精簡回報各 AC 證據、測試數量、限制、變更範圍、Frozen Spec hash。Codex 不得 Merge、Force Push、修改 main、Settings 或手動部署。

## 5. Acceptance Criteria（28 項）

### A — 模式
- AC01：未設定及空字串模式與原 Allowlist 行為一致。
- AC02：allowlist 僅接受既有合法命名且精確列出的分支；空清單拒絕。
- AC03：task-pattern 在 ALLOWED 缺失、空白或包含無關分支時結果一致；不合法名稱不因列入 ALLOWED 而通過。
- AC04：非法模式（含大小寫、空白、未知值）拒絕 Preview，安全診斷，不影響 Production/cleanup。
- AC05：PAGES_ACTIVATED、Repository ID、可信任 main 與 Workflow gate 保持不變。

### B — 資格
- AC06：task-013-property-editor 等合法產品名稱通過名稱判斷。
- AC07：task-012a-box-selection 等合法補充名稱通過。
- AC08：task-infra-002-preview-authorization 等合法 Infrastructure 名稱通過。
- AC09：task-test、task-013、spec/task-013、feature/x、main、gh-pages、Unicode 數字、額外字母、空段、斜線、尾換行等拒絕；Allowlist 舊合法名稱仍相容。
- AC10：Fork 或 head/base repo 缺失/錯誤不得授權，即使命名合法。
- AC11：非 main base 不得授權。
- AC12：非 Open PR 不得新增或更新 Preview。

### C — 安全回歸
- AC13：最新 CI pending/failed 或來源不符時不發布新版。
- AC14：Head/Base/merge parents/CI definition/behind_by 不符拒絕。
- AC15：Artifact ID、digest、來源、ZIP/path/size/version 檢查保留。
- AC16：同一設定快照下 PR 資格或 refs 變更時 fingerprint/guard 拒絕過期候選；文件說明 Variable 快照限制。
- AC17：兩個 Workflow 傳入一致設定；reconcile/target/watch/guard/notify/invalidate/report 共用政策；不合資格不得授予新 Ready。
- AC18：Actions pins、permissions、可信任 checkout、concurrency、HTTP verification 不變；無新權限或依賴。

### D — Lifecycle
- AC19：Production 在各模式（含非法模式）均依原 CI gate 運作。
- AC20：closed/merged PR 在失去授權後仍可清除；保留 reopen/pending cleanup 行為。
- AC21：Open PR 授權失效不更新，前次成功版本保留，下一次適用 reconciliation/invalidation 標為 Stale。
- AC22：切回 Allowlist 恢復精確白名單限制；文件包含安全切換、重新 Reconcile、核對與回復程序。
- AC23：CI/部署/HTTP 失敗保留原有 confirmed baseline、報告及恢復契約，不將未確認 snapshot 當成功版本。

### E — 交付
- AC24：439 項既有 Product Tests / 26 Files 全部保留並通過。
- AC25：24 項既有 Pages Python Tests 全部保留並通過。
- AC26：新增可重現的模式、名稱、PR 資格、呼叫路徑及 lifecycle 回歸測試；執行下列完整驗證。
- AC27：PR 中 Frozen Spec 原始 bytes 與核准 SHA-256 一致，無歷史規格變更。
- AC28：docs/pages.md 更新模式、設定、風險、遷移、回復、真實整合驗證；無無關產品或基礎設施變更。

## 6. Verification

```bash
npm ci
npm run verify
python3 -B -m unittest discover -s .github/pages
git diff --check
```

交付前重新驗證 Frozen Spec SHA-256；回報實際測試數量與限制。無產品 UI 修改，不要求額外本機 WebGL 測試；Infrastructure PR 的既有 Preview 仍由 Owner 核對版本及基本載入。獨立 Review 核對實際 diff、CI 原始 Log、授權與安全回歸。不得將 mock 測試當成真實 GitHub 整合成功。

## 7. Stage A–D 遷移及結案 Gate

### Stage A — 開發與審查（V3.1）
Owner 使用現行 Allowlist 授權 `task-infra-002-preview-authorization`，保持新模式未設定/allowlist。核准後由 ChatGPT 建立專用 Spec Branch、上傳 Frozen Spec、回讀及 hash 驗證；Codex 從 baseline 開發並建立獨立 PR。CI、獨立 Review、Preview 版本及基本載入驗收通過後由 Owner Merge。此時不能宣稱 task-pattern 已真實驗證：可信任 Publisher 仍來自舊 main。

### Stage B — 合併與相容性
核對 main SHA、CI、Production 自動發布、Infrastructure Preview cleanup、Manifest/HTTP version，保持 Allowlist 預設。核對沒有待處理舊 Publisher/invalidator Run。既有安全稽核限制與可信任寫入者由 Owner 確認；未接受/解決必要風險則不啟用自動模式。

### Stage C — 一次性啟用
Owner 設定 `PAGES_AUTH_MODE=task-pattern`，保留 `PAGES_ACTIVATED=true` 及 `PAGES_TASK_BRANCHES` 作備援（不得包含下一個 TASK-013 分支）。依 AUTH-T06 安全切換，必要時從 main 手動 Reconcile 作設定核對；此手動執行不算下一階段自動發布證據。V3.2 此時為試行，不宣稱整合已完成。回復：停止/處理舊 Run，設定 allowlist 或移除新模式，核對精確白名單，從 main Reconcile，核對 Ready/Manifest/版本；若信任失效則停用並處理已公開內容。

### Stage D — TASK-013 真實整合
使用正常 TASK-013 PR，不額外建立測試 PR、不刻意製造 CI 失敗。確認其分支不在 ALLOWED，無逐次 Variable 修改；CI 成功後 Publisher 自動觸發、HTTP-confirmed Preview SHA/Badge/PR Ready 正確、Production 不變。若有正常 PR 修正，核對新版自動發布；若無修正，不強制製造 Commit，記錄更新情境未實際演練。人工驗收及獨立 Review 通過後 Owner Merge，核對 main CI、Production 自動發布、Preview cleanup、Manifest 與 HTTP 版本。若失敗，停止宣稱 V3.2 通過，調查或回復 Allowlist。TASK-INFRA-002 程式交付可於 Stage B 完成，V3.2 整合結案須 Stage D 成功及 Owner 確認；未演練情境仍列限制。

## 8. Deferred / Out of Scope

可信任 Frozen Spec 授權服務、PR Label 授權、獨立 Preview Origin、Authentication、即時 Variable 撤權、額外安全權限、完整供應鏈稽核、刻意失敗 CI/額外 PR、產品功能及 NRV/Constraint Engine 均不在本任務。保留 V3 每五個產品 Task 品質評估及繁體中文文件策略。不得將本 Candidate 視為 Frozen Spec 或開發授權；待人工核准後才執行方案 C。
