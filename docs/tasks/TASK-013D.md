# TASK-013D — Pin Number Input Validation

- Version: 0.1.0
- Status: Candidate — 待 Owner 人工規格審查，尚未 Frozen
- Workflow: Development Workflow V3.3（Owner Approved）
- Risk: L3 — Domain Validation / 正式資料契約變更
- Repository: casper85119/cp-web
- Implementation baseline: `2a0bacaefd106239695f5d806083d50ee2eee6dc`
- Development branch: `task-013d-pin-number-input-validation`
- Spec branch: `spec/task-013d`
- Repository path: `docs/tasks/TASK-013D.md`

## 1. 目標與背景

TASK-013C 已結案。Owner 在人工驗收時提出 Pin Number 僅允許英文、數字、符號。現行 OBJECT_MODEL_SPEC.md §5 允許 Unicode 與內部空白，domain-model/src/object/names.ts 的 validatePinNumber 共用 validateText。本任務正式收緊 Pin Number 字元契約，不是修正歷史實作錯誤。適用 Lead、Land，不適用 Object Name 或 Layer；不新增 CRUD、匯入、API、Undo/Redo、Renderer 功能或通用驗證框架。

## 2. Owner 決策（已確認）

- PNV-D01 A：禁止所有空白；僅允許 ASCII 0x21–0x7E，空字串例外。
- PNV-D02 A：提交時驗證並顯示錯誤；非法 Draft 保留供修正，不修改正式資料。不在鍵盤、貼上或 IME 階段過濾字元。
- 其餘技術決策委託 ChatGPT；本文件仍須 Owner 核准才可 Frozen。

## 3. 正式需求

### R1 — 字元契約

僅接受 primitive string。空字串合法；非空字串的每一個 code unit 必須在 U+0021 至 U+007E（含端點）。允許 A–Z、a–z、0–9 及全部 ASCII 可列印非空白標點（含引號、反斜線、斜線、尖括號、反引號）。拒絕所有空白（含內部半形空格、Tab、CR/LF、NBSP）、控制字元、DEL、非 ASCII、全形、Unicode combining marks、emoji、孤立 surrogate。拒絕非字串、null、undefined、boxed string；既有 factory 對省略或自有 undefined 的預設空字串契約不變。不得 trim、normalize、轉大小寫、轉數字、替換或截斷。無新增產品長度上限；既有 Renderer 資源限制與恢復契約不變。

### R2 — 正式資料入口

集中修改 domain-model 的 validatePinNumber(value: unknown): void；不改 validateObjectName、共用 Name 規則或公開 API。沿用 TypeError 格式錯誤、既有 RangeError 重複/鎖定契約及操作驗證順序。Lead / Land factory、setter、集合候選與現有 command 入口均須維持正式驗證；盤點所有呼叫點，證明不存在繞過路徑。不得放寬來源驗證、不可變性、集合原子性或新增替代入口。Land 腳號仍屬整個 Land，Layer 不新增腳號。非空腳號同類唯一、跨類可同值、空值不參與唯一性；大小寫與前導零精確保留。Locked / Visible / Effective State 契約不變。

### R3 — Property Editor 與 accepted state

保留既有文字 Draft；鍵盤、貼上、IME 可暫時輸入非法文字，Enter / Blur 依既有規則最多提交一次，IME composition 中 Enter 不提交。提交非法值時顯示可理解的 Pin Number 格式診斷（英文、數字、ASCII 標點、不得空白；空值允許），保留可修正 Draft；Escape 回復 accepted 值，真正切換 Selection / Sample 依 TASK-013 原契約處理，不新增全域阻擋。修正後合法提交正常同步。拒絕不得改 collection、accepted frame、Pin Label、Selection、Anchor、Camera、既有 Dirty 或產生新 Dirty；已 Dirty 仍保持 Dirty。合法同值不新增 Dirty；實質修改正常 Dirty。既有 Quick Controls、Filter、label-only recovery、fatal、not-ready、generation、stale callback 及獨立 Draft/操作原子性保持不變。不新增 optimistic state，不以 UI 驗證替代 Core。

### R4 — 相容性與文件

前置盤點現有 sample、fixture、正式資料入口及可能的持久化/匯入資料。若發現實際既有正式資料（非刻意測試 fixture）含非法腳號，停止並回報範圍及遷移選項，等待 Owner 裁決；不得靜默清洗、丟棄或 grandfather。測試 fixture 可按新契約更新，但須保留原測試目的與覆蓋。若存在尚未確認的持久化相容性問題亦停止回報。本任務不實作資料遷移。更新 OBJECT_MODEL_SPEC.md §5 及相關現行測試矩陣、PRD；ARCHITECTURE 僅必要更新。明確記錄 TASK-013D 取代舊 Unicode/內部空白允許條款，不修改歷史 Frozen Spec；歷史驗收記錄不得改寫。Object Name Unicode 仍合法。

## 4. 委託技術決策與理由

- PNV-TD01：單一 validator，以明確 ASCII 範圍或等價逐字檢查實作；避免 regex `$` 對尾端換行的特殊行為，確保整串檢查。
- PNV-TD02：保留現有 API、factory/setter/command 驗證路徑及共享 Name helper；降低影響面。
- PNV-TD03：不做輸入過濾或自動修正，避免腳號被靜默改寫。
- PNV-TD04：沿用 Exception 與既有優先順序；不引入錯誤框架。必要時改善既有錯誤文字。
- PNV-TD05：沿用 editor Draft 與 Core/Renderer acceptance；不新增提交機制。
- PNV-TD06：不新增長度限制；保留極長合法 ASCII 的 renderer reject/recovery 測試。
- PNV-TD07：現行規格明確 supersede 歷史條款，保留歷史證據。
- PNV-TD08：測試以完整 ASCII 範圍與代表性非法字元、各正式入口及真實 UI 回歸為主；既有 Unicode label 測試若是正式腳號入口，改用合法 ASCII 保留長度、位置、合併、大小寫及前導零測試目的，另增 Unicode 拒絕案例。純 Renderer 通用文字能力測試不因本任務而移除。

## 5. Acceptance Criteria

| ID | 驗收條件 |
|---|---|
| AC01 | 空字串、所有 94 個 ASCII 0x21–0x7E 字元（逐一及組合）、A01、001、A/1、GND_1、VCC+ 合法且原樣保留。 |
| AC02 | 前/中/後空格、純空白、Tab、CR、LF（含尾端 LF）、NUL、DEL、NBSP、中文、全形、Ω、combining mark、emoji、孤立 surrogate 均 TypeError；混合合法與非法亦拒絕。 |
| AC03 | number、boolean、null、undefined、object、array、boxed string 等 validator 非字串拒絕；factory 既有省略/undefined 預設空值不退化。 |
| AC04 | Lead/Land 建立與更新均遵守相同字元規則；合法同值、不可變性、來源驗證及 Locked 契約維持。 |
| AC05 | 集合/command 非法候選不提交；同類重複拒絕、跨類相同允許、多空值合法、A1/a1 與 01/1 不同；不改既有 Exception 契約。 |
| AC06 | Object Name 仍接受 Unicode、內部空白及原有合法字元；原有 Name 非法格式仍拒絕。 |
| AC07 | 真實 Chromium：Lead 與 Land 的 Pin Number 可輸入非法 Draft，Enter/Blur 拒絕且有診斷；貼上或等價真實瀏覽器輸入路徑及 IME composition 契約不退化；未實測實體 IME 須揭露。 |
| AC08 | 非法提交保留 accepted collection/frame/label、Selection、Anchor、Camera、Dirty；既有 clean/dirty 兩情境均驗證；Escape、修正再提交、真實選取變更依原契約。 |
| AC09 | 合法腳號即時更新 accepted property 與 Canvas Label；空值不繪製；Land 單一 label、可見性、合併及精確比對不退化。 |
| AC10 | Filter、Quick Controls、Draft Blur、極長合法 ASCII 的資源拒絕與 label-only recovery、fatal/not-ready/generation 契約維持；不重構 Renderer。 |
| AC11 | 盤點正式資料與測試 fixture；無未處理相容性問題；更新現行規格並保留歷史 Frozen Spec。 |
| AC12 | 新增/調整針對性 Core、command、editor 與 browser 回歸；不弱化無關斷言；npm ci、npm run verify、Pages Python tests、git diff --check 通過。無新增依賴、CI 或發布設定變更。 |

## 6. 前置驗證與實作交付

必讀 AGENTS.md、PRD.md、ARCHITECTURE.md、OBJECT_MODEL_SPEC.md、NUMERICAL_SPEC.md、本 Frozen Spec、TASK-013、013A、013B、013C；查閱 009A–009F 相關契約、docs/pages.md、domain-model/object/names.ts、application-core 實際 factory/setter/collection/command、web property/editor/PropertyEditor/scene、相關 sample、unit/integration/browser 測試。僅調查受影響範圍。若需要變更產品決策、公開 API、安全契約或處理既有非法正式資料，停止回報。

核對 Node/npm、GitHub/npm Registry（git ls-remote --heads origin、npm ping、npm view vitest version）、clean worktree、main baseline、遠端分支及 pinned Spec SHA-256。任一必要前置失敗即停止，不自行修改環境或認證。從指定 baseline 建立 development branch，納入完全相同 bytes 的 Frozen Spec。執行 npm ci、npm run verify、`python3 -B -m unittest discover -s .github/pages`、git diff --check；使用既有真實 Chromium 測試方式執行受影響 property、pins、pins-recovery、quick-controls、filter 及新增測試。不得以 mock 冒充真實瀏覽器；若環境受限，列出未驗證項目，不宣稱通過。

PR 提供精簡 baseline/head、修改範圍、AC 對應證據、正式入口與相容性盤點摘要、測試結果及限制。ChatGPT 採 L3/E3 審查受影響資料契約，核實 CI、Preview exact head/base、Readiness；Owner 人工驗收後才 Merge。Merge 後核實 main CI、Publisher、Production、Preview Cleanup。保留既有發布安全防護；不自行 Merge、手動部署、修改 Settings 或歷史 Frozen Spec。分支清理依 Owner 最新指示暫緩。

## 7. Frozen Spec Gate

本 Candidate 未授權開發。Owner 核准後，ChatGPT 核對 baseline、遠端分支與原始 SHA-256，建立專用 spec branch 並上傳原文、回讀核對，記錄 pinned commit。GitHub 直接交付為預設；附件僅在 GitHub 讀取受阻時備援，仍須核對 hash 與必要安全前置條件。不得直接 Merge spec branch 或修改已核准 bytes。
