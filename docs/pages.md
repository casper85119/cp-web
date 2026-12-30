# GitHub Pages 發布手冊

## 啟用前由 Owner 核對

本次方案 C 的規格來自 `63f959a510cd409d8ad83993b8f4935145225d64`，SHA-256 為 `0472d5632d5a18dedf3f77dc4549b1564b6a2138dc23fc0fe43dde393505d342`。方案 B 的[審查證據](reviews/TASK-INFRA-001-ACTIONS-REVIEW.md)來自 `9ea0eb83e0901192f6c7beffe385c4f518a0b25d`，blob 為 `3d6e4df549facf81a7536d657862c8e63ff9f9ca`。

本機查得 Repository ID 1509586505、CI ID 470963538，未見 gh-pages。Pages、Environment、權限、保護規則、rulesets 與 Artifact 清單查詢受 403 限制。逐項確認後才可啟用。

1. 保持 Pages Source 為 GitHub Actions，確認正式網址 https://casper85119.github.io/cp-web/ ，github-pages 環境只接受 main，保留審批。確認沒有外部寫入者、舊部署排程或仍在執行的舊版本。既有 gh-pages 若有不明資料立即停止，先由 Owner 調查，不要覆寫。
2. 保護 main、工作流程與發布腳本，禁止未審查變更、強推及刪除。gh-pages 僅允許受信任發布者建立及一般快轉。確認其他工作流程及有寫入權者無法偽造輸出或 cp-web/verified-pages 狀態。若平台或權限配置不能建立信任，保持停用。
3. 限定受信任者建立及寫入工作分支，審查實際作者與可執行內容。將已核准的精確分支名稱用空白分隔寫入 Repository Variable `PAGES_TASK_BRANCHES`，例如 `task-012-hit-testing-selection`。只接受同庫、目標 main、符合 `task-[a-z0-9]+(-[a-z0-9]+)*` 的明列名稱。空白清單禁止新增預覽。移除授權會阻擋更新，既有靜態內容仍可能公開，需關閉 PR 並核對清除。切勿放入祕密或敏感資料。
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
