# GitHub Pages 發布手冊

## 啟用前由 Owner 核對

本次方案 C 的規格來自 `63f959a510cd409d8ad83993b8f4935145225d64`，SHA-256 為 `0472d5632d5a18dedf3f77dc4549b1564b6a2138dc23fc0fe43dde393505d342`。方案 B 的[審查證據](reviews/TASK-INFRA-001-ACTIONS-REVIEW.md)來自 `9ea0eb83e0901192f6c7beffe385c4f518a0b25d`，blob 為 `3d6e4df549facf81a7536d657862c8e63ff9f9ca`。

本機查得 Repository ID 1509586505、CI ID 470963538，未見 gh-pages。Pages、Environment、權限、保護規則、rulesets 與 Artifact 清單查詢受 403 限制。逐項確認後才可啟用。

1. 保持 Pages Source 為 GitHub Actions，確認正式網址 https://casper85119.github.io/cp-web/ ，github-pages 環境只接受 main，保留審批。確認沒有外部寫入者、舊部署排程或仍在執行的舊版本。既有 gh-pages 若有不明資料立即停止，先由 Owner 調查，不要覆寫。
2. 保護 main、工作流程與發布腳本，禁止未審查變更、強推及刪除。gh-pages 僅允許受信任發布者建立及一般快轉。確認其他工作流程及有寫入權者無法偽造輸出或 cp-web/verified-pages 狀態。若平台或權限配置不能建立信任，保持停用。
3. 限定受信任者建立及寫入工作分支，審查實際作者與可執行內容。預設 Allowlist 模式下，將已核准的精確分支名稱用空白分隔寫入 Repository Variable `PAGES_TASK_BRANCHES`，例如 `task-012-hit-testing-selection`。只接受同庫、目標 main、符合 `task-[a-z0-9]+(-[a-z0-9]+)*` 的明列名稱。空白清單禁止新增預覽。移除授權會阻擋更新，既有靜態內容仍可能公開，需關閉 PR 並核對清除。切勿放入祕密或敏感資料。
4. 檢查 Actions 允許五項固定 SHA 及複合 Action 的固定相依。獨立審查實際輸入、權限、來源、封存驗證、測試、Node 20/24 相容性及最新安全公告。現有證據不涵蓋完整 dist、遞迴相依或可重現建置。任何必要證據缺失都應保持停用。
5. 檢查 Token 預設唯讀及各 job 明列的權限。prepare 需讀 Actions 與 statuses、寫 contents 和 PR 留言。deploy 需讀內容、PR 及 Actions，另有 Pages 與 OIDC 寫入權。report 需讀內容與 Actions、寫 PR 留言及 statuses。確認 Artifact 保留期足以完成審批與重試、儲存與執行分鐘配額足夠。無須新增 PAT。不可為了部署而放寬保護。

## 首次發布與核對

- Owner 人工合併已審查的基礎設施 PR，原 deploy.yml 隨之退役。保留舊線上版直到新部署成功。完成前述檢查才將 `PAGES_ACTIVATED` 設為 `true`。若尚未具備條件，保留空值，此時 main CI 可執行，發布暫停。
- 在 Actions 選 CI，於 main 執行完整流程。成功後查看 Reconcile Pages。若已完成 CI，可於 main 手動執行 Reconcile Pages。不得選任意分支或自行上傳 ZIP。首次必須有當前 main 的成功 CI 才能建立根目錄。
- 核對正式版 version.json 的 sha 等於當前 main，pr 為字串 0。比對 publication.json 的 sites、檔案摘要、run、attempt、tested、built、artifact 與 digest。Pages 的 build version 來自 GITHUB_SHA。另查發布日誌的整站 Artifact ID、摘要及 gh-pages SHA。只有部署成功、HTTP 回讀全站 manifest 與各版本相符後，才記錄 cp-web/verified-pages 成功狀態。
- Owner 於 PR #20 分支一般合併最新 main，不得強推。重新核對 TASK-012 Frozen Spec 原文與雜湊。等待新 CI 與預覽，檢查 /cp-web/previews/pr-20/、深層資產、尾斜線、WebGL、徽章和 PR 連結。以 bot 留言、實際 Head、Base、version.json 與合併測試身分共同驗收。任何版本改變立即撤銷舊驗收，即使留言或 CDN 尚未更新。
- 另經 Owner 授權才可用第二個測試 PR 或刻意失敗。記錄共存、更新、失敗保留、關閉清除、重開、衝突與恢復的實際 URL、SHA 和 run。PR #20 最新版本須由人驗收、獨立審查及人工合併，之後再查 main CI、部署、正式版與清除。Owner 確認真實整合後才可啟用 V3.2。

## 異常與復原

同一時間只執行一個發布流程，待執行事件可能被取代。CI 完成、PR 事件、人工復原與每六小時的排程均重新掃描全體目標。排程每天約四次，每次消耗 runner 分鐘及隨 PR 數增加的 API 配額。已確認且未變的快照只重查 HTTP。每個靜態包限 32 MiB、1000 個路徑節點，整站限 384 MiB、12000 節點。超限、未知檔案、來源不明或衝突均須檢查日誌，禁止強推。

- Pending、Stale、CI 失敗、留言失敗或部署不明皆不得驗收。缺少 Artifact 時在正確版本重跑全部 CI jobs，再從 main 重跑發布。Base 改變需先同步分支。HTTP 延遲依序等待 5、15、30 秒重試。部署中 refs 改變或留言失敗，重新核對後執行 Reconcile Pages。CDN 不保證同時切換。
- gh-pages 尖端是期望版本。未確認時依 manifest.previous 及受信任成功狀態找出前次已確認快照，再以當前合格候選重建。一般推送衝突會重新取得並重算一次。若仍失敗，檢查保護、並行寫入與 API 配額。不要直接修改或刪除輸出分支。
- 回復時先停用新發布並調查，從最後確認的 manifest 找到對應來源與檔案摘要。由 Owner 透過審查 PR 回復相關來源，重新通過 CI，再用相同受信任流程發布及回讀，核對內容與新 SHA。不得把舊 SHA 偽裝成目前版本，亦不得跳過 CI 直接部署歷史分支。

## 本機證據

執行 npm ci、npm run verify 及 `python3 -B -m unittest discover -s .github/pages`。test_pages.py 使用暫存 Git、ZIP 及模擬 API，涵蓋來源、拒絕、共存、競態、重試與狀態。測試不會呼叫真實部署。工作流程須另檢查 YAML、固定 SHA、權限及事件，真實 runner 與 Pages 行為留待整合驗收。

## Round 1 回歸驗證

- confirmed 的網站與 closed 清單一律取自同一提交。未確認的 desired 只提供待查 PR 編號，清理前再查 API。以原始 Git blob 建樹，對新提交與重用 tip 均逐檔比對上傳目錄。
- preview-status.yml 於 main push 及以 main 為基準的 PR 事件獨立執行，只讀內容、更新原有 bot 留言。它不排入 pages 佇列、不建立 Ready、不寫網站。發布者寫入 Ready 後再次核對。事件派送或 API 故障可能延遲留言，驗收仍須核對即時 Head 和 Base。
- 執行 `python3 -B -m unittest discover -s .github/pages -p test_round1.py` 可重現部署失敗、清理與重開、Git filter、上傳目錄變動、損壞 ZIP、CRC、跨目標重試及版本失效。使用暫存 Git、實際 ZIP 位元組與模擬 GitHub API。

## Preview 授權與切換（TASK-INFRA-002）

兩個 Workflow 都從 Repository Variables 取得設定。只接受 Open PR，Head 與 Base 都須為同庫（ID 1509586505），目標為 main。通過授權後仍須驗證最新 CI、來源、Artifact 與發布版本。

- `PAGES_AUTH_MODE` 未設定、空字串或精確為 `allowlist` 時，沿用上列規則。分支須同時符合舊格式及 `PAGES_TASK_BRANCHES` 中的完整項目。
- `task-pattern` 完全忽略白名單。完整名稱須符合 `task-(?:[0-9]{3}[a-z]?|infra-[0-9]{3})-[a-z0-9]+(?:-[a-z0-9]+)*`，例如 `task-013-property-editor`、`task-012a-box-selection`、`task-infra-002-preview-authorization`。其他命名須另行審查。
- 其他值含空白、大小寫差異均拒絕新預覽與更新，日誌只顯示固定警告。Production 仍依原 CI gate 發布。Open PR 失去資格後保留前次 HTTP-confirmed 內容，下次適用的 invalidation 或 reconciliation 將 Ready 改為 Stale。啟用中的 Publisher 確認關閉或合併後才清除，重開須重新核對資格。

名稱無法證明身分，Publisher 不查 Task ID 存在性、唯一性或人工規格核准。CI 成功仍可能含惡意程式，同源 Preview 可影響 Production 使用者。Owner 須確認可信任寫入者及既有稽核限制，接受擴大授權風險。無法信任所有符合命名的分支時保留 Allowlist，無法建立發布信任時停用。導入登入、敏感資料或外部寫入者前重新評估隔離。

### Owner 操作順序

Variables 是各 Run 的設定快照。修改本身不保證觸發 Workflow，排隊或執行中的 Run 可能沿用舊值。每次切換或回復前，確認 Reconcile Pages 與 Invalidate preview readiness 的舊 Run 已完成或取消且停止。切換期間若有新 Run，先處理並確認停止，再從可信任 main 執行 Reconcile Pages，比對 PR Ready／Stale、publication.json、HTTP version.json 與當前 Head、Base、main。操作有競態，無法保證原子切換或即時撤權。緊急停用時移除 `PAGES_ACTIVATED=true` 的啟用設定，亦須處理排隊及執行中的 Run，另行處理已公開內容。停用期間不保證 cleanup。

1. **Stage A** 由 Owner 以 Allowlist 授權本分支。舊 main 負責發布，核對 CI、獨立 Review、Preview 版本與基本載入後由 Owner Merge。此階段無法驗證新模式。
2. **Stage B** 保持預設模式，核對 main SHA、CI、Production 自動發布、此 PR 清除、Manifest 與 HTTP 版本。確認舊 Run 已停止及上述信任條件成立。
3. **Stage C** 依切換程序由 Owner 一次設定 `PAGES_AUTH_MODE=task-pattern`。保留 `PAGES_ACTIVATED=true` 及備援清單，清單不得含 TASK-013 分支。手動 Reconcile 只供核對。回復時依同一程序改回 `allowlist` 或移除模式，確認精確清單後從 main Reconcile 並核對版本及狀態。
4. **Stage D** 使用正常 TASK-013 PR，確認未列入清單且未逐次改 Variables。記錄 CI 成功後自動發布的 Run、URL、HTTP SHA、Badge、PR Ready 與 Production 未變的證據。有正常修正才驗新版，否則註記未演練。人工驗收及獨立 Review 通過後由 Owner Merge，再查 main CI、Production 自動發布、清除、Manifest 與 HTTP 版本。失敗時調查或回復 Allowlist。Stage B 可完成本次交付，V3.2 須 Stage D 成功且 Owner 確認才結案。mock 測試不算真實整合。

## Publisher 結果判讀（TASK-INFRA-004）

- API 回傳完整且身分可驗證的歷史中，沒有符合目前版本的 CI，或最新符合的 CI 尚在合法等待狀態，該目標為 Pending。即使全部目標都在等待，必要步驟成功即可正常結束。綠色 Publisher 不代表 Preview Ready，也不授予合併資格。只有通過既有發布與 HTTP 回讀的合格目標才能取得 Ready。
- main 等待時沿用已確認的 Production，可獨立清除 API 確認已關閉的 Preview。首次沒有已確認版本時跳過部署，不確認任何快照。驗證失敗的基準不可用來發布。
- CI 完成但未成功、歷史不完整或有歧義、未知狀態、必要 Artifact 缺失或驗證錯誤，都會使本輪失敗。其他目標仍可獨立處理。部署前分別核對當次 Publisher Run 與 Artifact，以及可信 main 和 checkout。PR 關閉時 Run Head 可與 main 不同。refs、快照、部署及 HTTP 錯誤仍會阻擋確認。
- 正常等待由 CI 完成事件或每六小時排程重新核對。真正失敗依「異常與復原」處理，後續成功不改寫先前失敗紀錄。通知政策不變。

## Browser acceptance V3.4

### TD01 來源與重現

依 Owner 提供的 ChatGPT 獨立來源審查，採用 [actions/setup-python v6.3.0](https://github.com/actions/setup-python/commit/ece7cb06caefa5fff74198d8649806c4678c61a1)（Node 24）。審查涵蓋 action.yml、package.json、setup-python.ts、find-python.ts、install-python.ts、utils.ts、cache-save.ts、編譯入口存在性與官方 Python Versions Manifest。Codex 未自行重做該審查。範圍不含完整供應鏈稽核或實際 CI 可用性。僅 browser/static 使用，contents 唯讀，無額外憑證、cache、預發行版或版本替代。

Linux x64、Node 24、CPython 3.12.14。核准的 Python 版本支援 Playwright 1.56.0 及固定 wheel，管理 Chromium Headless Shell 141.0.7390.37（1194）。Ubuntu runner 映像、字型與系統套件會變動，檢查報告的 OS、映像版本與 GPU。SwiftShader 測試不涵蓋實體 GPU、真實 IME、實機觸控或其他瀏覽器。

```bash
set -e
python3.12 -m venv /tmp/cp-browser
source /tmp/cp-browser/bin/activate
python3 -c 'import platform; assert platform.python_version() == "3.12.14"'
python3 -m pip install --only-binary=:all: -r tests/browser-requirements.txt
python3 -m playwright install --with-deps chromium --only-shell
npm ci
npm run verify
python3 -B -m unittest discover -s .github/pages
npm run test:browser
export CP_SHA=$(git rev-parse HEAD)
for CP_PR in 0 31; do
  export CP_PR
  npm run build
  python3 -B .github/pages/site_files.py
  python3 -B tests/browser_runner.py --smoke
done
unset CP_PR CP_SHA
git diff --check
git diff --cached --check
```

系統依賴已備妥時本機可省略 --with-deps。31 為本機示例，驗收代入實際 PR 編號。每次重建 dist，Production 掛載 /cp-web/，Preview 掛載 /cp-web/previews/pr-N/。本機 HTTP 不代表 CDN。摘要取逐檔 SHA-256 對照表按檔名排序、無空白 JSON 的 SHA-256。smoke 使用同一組驗證後的原始檔案，核對測試後磁碟摘要，無攔截或注入。一般問題同根因最多三輪，記錄修正及重測，環境或權限受阻立即停下，不放寬版本或安全檢查。

### 驗收與復原

| AC | 核對位置 |
|---|---|
| 01–04 | tests/browser_runner.py、browser_session.py、.github/pages/test_browser_gate.py Runner。tests/ 下 editor、property、pins、create 各測 DPR 1/2，pins-recovery 測 1→2、材質上限及繪製失敗，quick-controls 與 filter 維持 DPR 1，filter 含觸控模擬。檔名均以 -browser.py 結尾。 |
| 05 | tests/static_server.py、smoke-browser.py、.github/pages/site_files.py。兩種建置各測 DPR 1/2。 |
| 06–09 | .github/workflows/ci.yml、test_browser_gate.py、test_pages.py Policy、test_round1.py 的跨目標測試。 |
| 10–12 | .github/pages/test_pages.py、test_round1.py、test_authorization.py 與 BrowserGate 的歷史快照拒絕案例。 |
| 13–16 | Runner、CI workflow、兩份手冊及完整本機回歸。 |
| 17–19 | 真實 CI、獨立審查、Owner 審閱與合併後查核，最後由 014B 驗證新 Preview。 |

verify 與 browser 測試同一 GITHUB_SHA，PR 為 synthetic merge。static 等兩者成功後測 exact head，main 則三者同 SHA。fork 不發布。核對 browser-evidence 與 smoke-evidence 的 run、attempt、report.json、各項 test.log、server.log、可取得的失敗截圖與兩張 smoke 圖。本機見 browser-evidence/。失敗時盡力上傳，未執行的階段查 Actions 日誌。禁止加入秘密、環境變數傾印或私人資料。診斷不進 static ZIP，Publisher 不執行或信任診斷。

可信 main 只從指定 attempt API 接受完整三個成功 jobs，逐一比對唯一 Tested、Browser tested、Built、Smoke tested 與原有來源條件。缺證據、混合 attempt 或版本不符時停止驗收，排除問題後重跑全部 CI jobs。既有 confirmed 快照只可保留及清理，沿用原 schema、Pending、Stale、kill switch 與上述復原程序。回復須經審查 PR 及完整驗證，禁止直接部署。

BOOT-D01 A 僅限本 PR。舊 main 僅接受兩個 jobs 及相同 CI blob，預期拒絕 Preview。不得偽造 Ready。獨立審查核對 exact head/base/run/attempt，Owner 審閱完整 CI、exact head 無注入 smoke 操作證據及安全限制後另行授權人工 Merge。合併後查 main CI、新 Publisher、HTTP version、manifest 與 cleanup。待正常 014B PR 真實通過新 gate 並取得 exact Preview Ready 才能使用精簡 Demo，否則保留人工驗收並停止交付。

### 安裝失敗診斷（INF-R02）

browser 與 static 於 checkout 身分核對後、setup-node 前初始化 browser-evidence/install。context.log 記錄版本身分及 runner 映像，outcomes.log 記錄 Node、npm、Python、pip、Chromium 步驟結果。npm.log、pip.log、chromium.log 含可取得的工具版本、安裝輸出與原始退出碼，過濾網址及敏感欄位。Action 內部錯誤另查該步驟的 Actions 日誌。安裝失敗仍嘗試上傳診斷，完整安裝紀錄與測試證據均通過才可產生成功標記。checkout 失敗或 runner 中斷可能無法取得檔案。

### Browser CI 的 Ubuntu 版本（INF-R01）

browser 與 static 固定使用 GitHub 託管的 ubuntu-24.04 x64。兩者都需要 Playwright 管理的 Chromium Headless Shell。前兩次 CI 的 ubuntu-latest 已切換至 Ubuntu 26.04.1，固定的 Playwright 1.56.0 套件所附驅動不支援該平台。verify、Publisher 與狀態更新不安裝瀏覽器，沿用原 runner。

24.04 標籤固定發行版，映像修訂、字型與系統套件仍可能更新。從 install/context.log 核對實際 OS 與映像版本。升級前先核對 GitHub runner 支援期限、Python x64 可用性、Playwright 平台支援與對應 Chromium revision。兩個 job 同步調整並重驗乾淨安裝、安裝失敗診斷、WebGL2/SwiftShader、七支腳本及兩種建置的 DPR 1/2 smoke。安裝失敗時保留證據並停止，不切換至系統瀏覽器。
