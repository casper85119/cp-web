# TASK-INFRA-005 — Automated Browser Acceptance Foundation

Candidate v0.1.1｜L3｜2026-12-31｜待 Owner 差異核准（BOOT-D01 A 已核准）
Repository: casper85119/cp-web
Implementation Baseline: `e52620edcd32f6aca1f039dc845451dc6992b313`
Development branch: `task-infra-005-browser-acceptance`
Spec branch: `spec/task-infra-005`；交付路徑 `docs/tasks/TASK-INFRA-005.md`

## 1. 目的與授權
落實 V3.4 WF-D01～05 全 A 與 Required Reading Integrity Check。將既有七支 Python Playwright 測試整合為強制 CI，增加正式建置黑箱 smoke，可信 Publisher 驗證完整 CI 身分。維持產品行為、既有數值與資料契約、人工 Merge、最小權限、kill switch、INFRA-004 Pending/Stale/cleanup。禁止 Auto Merge、API Agent、排程變更、產品功能修改、直接部署、修改 repository variables/branch protection、放寬既有安全契約。明確授權僅新增測試用 Python Playwright 與其固定相依及對應 Chromium；不新增產品 runtime 依賴，不升級既有 npm 依賴。

## 2. Bootstrap 裁決（BOOT-D01，Owner 已核准 A）
現行 provenance.identity 要求恰好 verify/static 兩 jobs，PR head 與 tested merge 的 ci.yml blob 必須等於可信 main。新增 browser job 必然無法由舊 main 發布本 PR Preview。禁止修改舊 gate、偽造 Ready、使用其他分支或手動部署繞過。
Owner 已核准本任務一次性例外：以 exact PR head 的未注入正式 build smoke、完整 browser CI、獨立 Review 及 Owner 審閱 CI 證據代替本基礎設施 PR 的 Preview Demo；Owner 明確授權後才人工 Merge。不得稱 Preview Ready。合併後驗證 main CI、新 Publisher、HTTP 正式版本與 cleanup，再以正常 TASK-014B PR 驗證新 gate 的真實 Preview 路徑。INFRA-005 可在 main 驗證及負向測試通過後結案；精簡 Demo 的首次使用須待 014B exact Preview 新 gate 真實通過，若未通過保留原人工驗收並停止交付。未經另行授權不得建立刻意失敗的遠端 PR。此例外不適用後續產品 PR。

## 3. 技術決策與實作
- TD01：沿用 Python Playwright，固定 Python 版本、Playwright 精確版本及傳遞相依（可重現 lock/requirements），使用該版本管理的 Chromium revision；記錄實際版本、runner OS、WebGL renderer。選擇相容版本並說明，不使用 latest 或任意系統 Chromium 作為 CI fallback。必要安裝命令可重現，失敗即停止。現有 Actions 保持固定 SHA；新增 Action 須固定 SHA 並審查來源。Ubuntu runner image 變動限制如實揭露。
- TD02：統一 runner（例如 tests/browser_runner.py）及單一根目錄命令 npm run test:browser；以明列清單執行 editor/property/pins/pins-recovery/quick-controls/filter/create-browser.py，不可因 glob 空集合成功。允許指定單支供診斷，但正式 CI 必須全套。管理 Vite localhost server 啟停、readiness、獨立 context、有限 timeout、finally 清理程序、非零退出。禁止 Python -O 或忽略 assert。保留各測試的原有 DPR、觸控模擬、故障注入與 assertion；統一 browser launch/base URL，不任意重寫測試。先逐一核對完整原始碼與 baseline 測試清單，建立 AC 對應表。
- TD03：真實 Chromium headless、WebGL2/SwiftShader，DPR1/2 至少覆蓋既有要求及新 smoke；不以 DOM mock 替代 GPU。若軟體 renderer/解析度/能力不符，明確失敗；保留 recovery 測試所需的預期錯誤，其他 pageerror 或必要資源失敗不得忽略。白箱 route 注入僅限測試，檢查注入匹配且觀察點存在，禁止注入進 dist 或產品 API。禁止以固定 sleep 取代可觀察 readiness；必要時間等待須說明。
- TD04：新增未注入的 production smoke，使用實際 static job 建置且經 site_files.py 驗證的同一 dist，依事件及 CP_PR/CP_SHA 選擇唯一對應路徑：PR 為 exact head 的 `/cp-web/previews/pr-N/`，main push/dispatch 為 exact main 的 `/cp-web/`（本機 HTTP mount 模擬，不稱 CDN）。不得將同一 dist 視為兩種建置。核對 version.json pr/sha、PR 徽章存在且身分正確或 production 無徽章、JS/CSS/資產載入、Canvas/WebGL 可用、Object List、Add Object 建立/取消、Zoom Fit、基本選取及無非預期錯誤；DPR1/2。不得修改 response、替換模組或注入測試 hook；允許正常 DOM/Canvas 觀察。驗證前後 dist 檔案摘要一致，成功後才上傳同一 dist。開發期間須分別建置兩種模式並各自執行 smoke，保存各自 CP_PR/CP_SHA、路徑、摘要及 DPR 結果；PR 與合併後 main 的真實 CI 分別提供對應模式證據。
- TD05：保留 CI workflow ID/path、verify 與 static 原有檢查及身分步驟。新增 browser job，checkout 與 verify 相同 GITHUB_SHA（PR synthetic merge；main push/dispatch 為 main），輸出唯一成功 step `Browser tested <SHA>`，該步須在全套測試及證據上傳成功後。static needs verify/browser，checkout exact head CP_SHA，保留 npm ci/typecheck/lint/test/build/site_files，新增 smoke，成功 step `Smoke tested <SHA>` 及既有 `Built <SHA>`；兩者均須成功才上傳 static artifact。所有 job 具有限 timeout（建議 browser/static 30 分鐘，依實測合理調整），contents: read，persist-credentials false，無 secrets/寫入權、無 privileged PR code、無 pull_request_target。保留 fork 不發布契約。CI 不允許 continue-on-error 或 skip 必要測試。
- TD06：可信 main provenance.identity 必須以 GitHub API 指定 run/attempt 查 jobs，嚴格核對 total_count、實際陣列長度、唯一名稱集合恰為 verify/browser/static、completed/success、run_id/attempt/head_sha；核對唯一成功 Tested/Built/Browser tested/Smoke tested step，browser tested 等於 verify tested，smoke tested 等於 built=head；PR tested parents 精確 [base,head]、behind_by=0、head/tested ci.yml blob 等於可信 main。保留原 latest/history/sequence/attempt、repo/workflow/path/event/ref/authorization、artifact digest/ZIP/site validation、guard/recheck/HTTP/cleanup。禁止從 PR 報告或觸發 payload 授予 Ready。缺失、重複、錯誤或 skipped/cancelled 皆 fail-closed；合法等待仍 Pending。部分重跑造成 attempt 混合須拒絕，指引重跑完整 CI。
- TD07：CI evidence 獨立於發布 ZIP，含七支腳本及 smoke 清單、每項結果/耗時、工具版本、DPR/GPU、head/base/tested/built SHA、run/attempt、失敗 traceback、可取得的 screenshot/server logs。成功證據缺失阻止成功 marker；失敗時 best-effort 上傳診斷且保持失敗。不得含 secrets、敏感資料或將診斷檔發布到 Pages。Publisher 以可信 API job/step 及既有 artifact provenance 判定，不執行或信任診斷內容。保留現有 manifest schema，若需新增欄位先證明相容且不破壞既有 confirmed snapshot；既有快照僅作保留/cleanup，不可用舊證據授予新 Ready。
- TD08：同步 AGENTS.md、docs/pages.md 與必要測試說明，記錄 V3.4 自主修復、三輪限制、bootstrap、命令、工具安裝、證據與回復。不得改 PRD 或核心規格。保留原 CI verify 順序與 npm run verify 契約；browser 為獨立必要指令。一般錯誤同根因最多三輪修復；不弱化測試、改安全設定或掩蓋失敗。

## 4. 驗收條件
| ID | 必須通過的條件 |
|---|---|
| AC01 | 七支 baseline scripts 全部明列、執行且非空；保留既有 assertions/故障注入，差異有契約依據 |
| AC02 | 固定 Python/Playwright/Chromium 與相依，可乾淨安裝；版本及 GPU 記錄 |
| AC03 | runner 正常啟停 server、readiness、timeout、失敗非零及清理；缺 script/空清單/啟動失敗負向測試 |
| AC04 | 真實 WebGL2、既有 DPR 覆蓋、smoke DPR1/2，非預期 pageerror 失敗 |
| AC05 | 正式 dist 無注入；每次 static 僅測試事件對應的實際發布 dist，路徑、version、徽章、資產及基本操作正確，測試前後摘要一致；開發期間兩種獨立建置均通過 DPR1/2 smoke |
| AC06 | verify/browser/static 身分正確，static 依賴前兩者，任何必要失敗不得產生合格 static artifact |
| AC07 | GitHub API 正向三 jobs 及 exact marker 驗證，main 與 PR tested/built 契約均覆蓋 |
| AC08 | 缺 browser、額外/重複 job、count/list 不符、skipped/cancelled/failure、錯 run/attempt/head、缺/重複/錯 marker 均拒絕 |
| AC09 | 錯 base/merge parents、behind、CI blob、repo/workflow/event/ref、舊 run、混合 attempt 均拒絕 |
| AC10 | artifact digest、ZIP、site version、guard race、HTTP、snapshot/cleanup 原契約及測試保留 |
| AC11 | 合法 Pending 正常；真正 failure 告警；其他目標及已關閉 PR cleanup 獨立處理 |
| AC12 | 無 browser 證據的歷史快照不得授予新 Ready；不破壞已確認 production 保留及 rollback |
| AC13 | evidence 完整、失敗診斷、非發布 ZIP、無秘密；缺成功證據不產生成功 marker |
| AC14 | 權限、pinned actions、trusted main、kill switch 不變；無 privileged PR execution |
| AC15 | 既有 npm verify、36 項 Pages baseline 測試及新增測試全部通過；不可降低覆蓋 |
| AC16 | AGENTS/pages 手冊同步，命令與故障復原可重現，未覆蓋實體 GPU/IME/觸控/其他瀏覽器明示 |
| AC17 | PR 真實 CI 全套成功，獨立 Review 核對 exact head/base/run/attempt；舊 gate 拒絕本 PR 預覽如實記錄，不偽造 Ready |
| AC18 | Owner 核准 BOOT-D01 且審閱證據後人工 Merge；main 新 CI/Publisher/HTTP version/manifest/cleanup 通過才結案 |
| AC19 | 014B 首次正常 PR 真實新 gate Ready 後才使用精簡 Demo；若失敗不得交付，依正式復原流程處理 |

## 5. Required Reading（指定 baseline）
完整閱讀 AGENTS.md、docs/pages.md、package.json、package-lock.json、.nvmrc、apps/web/package.json、apps/web/vite.config.ts；.github/workflows/ci.yml、deploy.yml、preview-status.yml；.github/pages/provenance.py、publish.py、site_files.py、snapshot.py、test_authorization.py、test_pages.py、test_round1.py；tests/editor-browser.py、property-browser.py、pins-browser.py、pins-recovery-browser.py、quick-controls-browser.py、filter-browser.py、create-browser.py。讀 apps/web/src/App.tsx 與 packages/renderer-2d/src/browser.ts 的測試觀察點及受影響契約。若需變更產品或數值契約停止，不屬本任務授權。V3.4 政策已納入本規格，不要求 repo 不存在的外部文件。上述相對路徑中簡寫以其前綴目錄為準。

## 6. 開發前與交付
核對 Node24/npm、Python、git ls-remote --heads origin、npm ping --registry=https://registry.npmjs.org/、npm view vitest version、Python package/browser 下載可用性；不得改 DNS/proxy/認證。核對 baseline、遠端分支、pinned spec SHA256、原始 bytes；從 baseline 建立分支，不合併 spec branch。npm ci、npm run verify、python3 -B -m unittest discover -s .github/pages、npm run test:browser、正式 build smoke、git diff --check 及 staged check 全通過才推送與 PR。PR 附 AC→測試位置、版本、七支測試與兩種獨立建置 smoke 結果（各自 CP_PR/CP_SHA、路徑、摘要、DPR），CI run/attempt、SHA、bootstrap 限制、Self-Recovery 紀錄。CI 尚未完成如實回報；不得自行 Merge/部署/清理分支。獨立 Review 後 Owner 審閱三項：完整 CI 證據、正式 build smoke 操作證據、bootstrap/安全限制；不要求 Owner 重跑七支測試。若必要證據不足增加驗收或停止。
