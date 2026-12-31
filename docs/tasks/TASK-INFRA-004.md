# TASK-INFRA-004 — Publisher Result Classification

- Version: 0.1.0
- Status: Candidate — 待 Owner 人工規格審查，尚未 Frozen
- Risk: L3（發布安全契約）
- Workflow: Development Workflow V3.3
- Repository: casper85119/cp-web
- Implementation baseline: `e92f1920516adbe2c71ab9d73f99828f22270ee8`
- 預定 Repository 路徑：`docs/tasks/TASK-INFRA-004.md`

## 1. 目標與範圍

以最小修改修復正常 CI 等待被 Publisher 判為 Failure，以及 PR Closed Event 的 Publisher Artifact 身分驗證異常。保留真正失敗告警及所有既有安全契約。完成後回歸 TASK-013B 產品開發。

不重構 Publisher、不新增套件、權限、Repository Variables、輪詢機制或事件；不修改 EDA 產品程式、CI Gate、Preview Authorization Policy 或通知設定。不重新審查已結案任務。

## 2. 已知證據與前置驗證

- Reconcile #54/#56（#56 run 52881525217）：prepare 成功，report 因 `FAILED=["25"]` 失敗；後續 CI 完成可恢復。現有 provenance 將正常等待與其他錯誤混入例外處理，需明確區分。
- #58（run 52887424722，pull_request_target closed）：prepare 成功，Target 0 unavailable；deploy 在 publish.py Artifact Metadata 複合驗證失敗，實際 checkout 為 main `e92f1920…`，Artifact 18297482720 的 workflow_run.head_sha 為 PR head `076cb97780b41032473ac5ce784195f643c61a2d`；report 失敗。#59（52887578348）後續成功。Run Head 與 Trusted Execution SHA 混用為高度支持的根因，尚未完成事件契約驗證。
- #54 直接日誌、#56 完整 CI 時序、Publisher YAML 實際契約尚未完整核實。無須重建全部歷史；不得宣稱未核實事項已證實。

Codex 開發前必讀 AGENTS.md、docs/pages.md、相關 .github/pages/ 與 .github/workflows/ 實際檔案及本規格；核對 baseline、Frozen Spec 原文與 SHA-256（由正式交付提供），從指定 main baseline 建立開發分支。確認現有分類、事件身分來源、prepare/deploy/report outputs 及 guard。以現有程式與針對性測試驗證兩項根因；歷史日誌不可取得不單獨構成阻擋。若 baseline/spec 不符、必要身分無法可信驗證、需放寬安全契約或根因與規格重大衝突，停止並回報，不自行改規格或降級防護。

## 3. Owner 已確認決策

- INFRA-D01 A：正常 Pending 不觸發 Failure，保留 Pending/Stale，不授予 Ready，等待後續 CI。
- INFRA-D02 A：Production Pending 時允許獨立 Cleanup，保留可信任舊 Production 並通過全部安全驗證。
- INFRA-D03 A：保留 Closed Event，嚴格區分 Workflow Run Identity 與 Trusted Execution Identity；無法可信驗證時 Fail-closed。

## 4. 正式需求

### R1 — 最小 Target Classification

對已授權的目標區分 Pending、Failure、Success。以明確控制流程或型別辨識正常等待，不以廣泛捕捉 ValueError、錯誤訊息比對或預設 Pending 實作。

| 條件 | 結果 |
|---|---|
| API 正常且完整，尚無符合既有身分條件的 CI | Pending |
| 最新符合條件 CI 處於明確合法的未完成等待狀態 | Pending |
| 最新符合條件 CI 完成但 conclusion 非 success | Failure |
| CI 歷史不完整、歧義、身分驗證異常、未知狀態或 API 錯誤 | Failure |
| 成功 CI 的必要 Artifact 缺失、過期、內容或 provenance 不符 | Failure |
| 候選通過既有完整驗證 | Success（僅候選接受，非 Ready） |

正常的其他不匹配歷史 Run 不等於身分異常；不得將應驗證的資料缺失或矛盾當作單純無匹配 CI。不得 fallback 至舊成功 CI 以繞過最新 CI。未授權目標沿用既有拒絕及 Stale 契約。僅需最小必要分類與可辨識診斷，不要求完整 Reason Code 框架。

### R2 — Workflow 與 Readiness

所有必要全域步驟成功且無 Target Failure 時，全部 Pending 或 Success/Pending 混合均正常結束；任一真正 Failure 或必要全域步驟失敗時 Workflow 必須失敗。不得因其他目標成功或後續 Run 成功掩蓋本輪失敗。保留既有多目標獨立處理、重試與恢復；不得吞掉 prepare/deploy/report、API、snapshot、refs、push 或 HTTP 驗證錯誤。Pending 不得授予新 Ready、確認未驗證版本或放行 Merge Gate；既有 Pending/Stale 與 readiness invalidation 契約不變。僅在既有完整發布及 HTTP 確認成立後才可授予 Ready。沿用既有 CI 完成事件及排程恢復，不新增輪詢。

### R3 — Production Pending 與 Cleanup

最新 main CI Pending 時，不發布未驗證的新 Production。允許以既有可信任且已確認的 Production 內容建立獨立 Cleanup snapshot，移除經 API 確認已關閉 PR 的 Preview；維持其他站點隔離、內容與 provenance。沒有可信任 Production baseline 時不得以未驗證內容替代；若只是初次正常等待且無可安全發布內容，正常等待，不部署；若 baseline 驗證異常則 Failure。保留既有 unconfirmed cleanup/reopen/競態處理及完整 snapshot、refs、artifact、deploy、HTTP 驗證。Cleanup 真正失敗仍為 Failure。

### R4 — Publisher Artifact Identity

保留 Closed Event，修正 Run Head SHA 與 Trusted main SHA 的錯誤等同假設。從可信任 GitHub metadata 建立當前 Run 身分，核對 Run ID、Attempt、Workflow ID、Event、Repository 及適用的 Head Repository、Run Head SHA；Artifact 必須與當前 Run/Attempt 對應，保留唯一性、名稱、ID、有效期、digest 及既有內容驗證。另獨立核對可信任 main SHA、實際 checkout、current refs、snapshot、manifest 與 provenance，保留既有競態防護。兩種身分均成立才允許部署。

不得以任一 SHA 命中即通過、直接信任 Artifact 自述身分、PR 可控輸入或未驗證 outputs 替代可信任來源。不得移除既有 SHA 檢查而不提供等效或更嚴格的身分驗證；不得將 guard 失敗轉成 Pending。若現有權限不足以可信驗證，停止回報，不自行擴權。具體 API 與最小資料傳遞方式由 Codex 依現有契約決定。

## 5. 不可退化契約

Trusted main workflow；特權 workflow 不執行 PR 不可信程式；固定 Action pins、最小權限、同 repo/open/base main 等 gate、global kill switch、task-pattern 與舊 allowlist 備援；CI exact head、最新 run/attempt、merge parents、CI 定義與 Artifact provenance；gh-pages generated full snapshot、Production/Preview isolation、closed cleanup、HTTP-confirmed readiness、refs race guard。保留 INFRA-003 已接受風險邊界，不重新開放或擴大授權。禁止關閉通知、continue-on-error 或以無條件成功掩蓋異常。

## 6. 驗收與測試

沿用既有測試架構，以最小新增/修改測試覆蓋下列行為（可合併參數化案例）：

- AC01：無匹配 CI、queued/in-progress 正常 Pending；完成非 success 為 Failure。
- AC02：CI 歷史歧義、API/身分異常、未知狀態及成功 CI 缺失/過期/無效 Artifact 均 Failure；不 fallback 舊 CI。
- AC03：全部 Pending、Success+Pending 正常結束；混合 Failure 仍失敗；必要全域步驟失敗仍失敗。
- AC04：Pending 不產生新 Ready 或 Merge 放行；合法後續 CI 可恢復；既有 invalidation 不退化。
- AC05：Production Pending 保留已確認舊 Production，可獨立 Cleanup；無可信任 baseline 不發布；cleanup 失敗與 reopen/race 維持安全行為。
- AC06：合法 Closed Event 的 Run Head 與 trusted main 不同時仍可通過完整 guard；合法既有事件不退化。
- AC07：錯誤 Run/Attempt/Workflow/Event/Repository/Head SHA、Artifact ID/Name/digest、checkout/main/refs/snapshot 不符均拒絕；保留既有安全測試。
- AC08：HTTP 驗證失敗、部署失敗及未確認快照不得被 Pending 掩蓋。
- AC09：更新 docs/pages.md，說明正常等待、真正失敗及既有恢復方式；不改通知政策。
- AC10：`npm run verify` 與 `python3 -B -m unittest discover -s .github/pages` 全數通過；依 AGENTS.md 執行其他必要檢查。不得以刪除或弱化既有測試取得通過。

PR 審查核對實際 CI、Preview/Readiness（適用時）、差異與安全回歸。Owner Merge 後核實 main CI、Publisher、Production version 與 cleanup；真實 closed event 若只能於 Merge 後觀察，明示為待驗證，不宣稱已完成。不得為驗證而故意破壞 Production 或製造特權事件。

## 7. 交付與委託技術決策

預計修改 provenance.py、publish.py、相關 Publisher YAML（僅必要時）、既有 Pages 測試及 docs/pages.md；實際路徑依 Repository。一般內部型別、分類表示、必要診斷、測試組織及可信 metadata 取得方式委託實作者選擇最小方案，PR 簡述理由。不得引入額外框架或擴大任務。

PR 提供：根因確認摘要、實際修改範圍、AC 對應測試、驗證指令結果、未驗證事項與安全契約影響。V3.3 第一輪完整相關變更審查，後續增量審查；重大契約變更或證據不足才擴大。Owner 核准後由 ChatGPT 建立專用 spec branch、上傳核准原文並回讀 SHA-256；Codex 使用 pinned spec commit/hash（或核准的方案 B 附件），PR 包含相同規格。不得修改 main、覆寫 Frozen Spec 或自行 Merge。
