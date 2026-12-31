# TASK-013A — Pin Number Visualization

- Status: Candidate — 待人工規格審查，不得據此開始開發
- Workflow: V3.2 / Frozen Spec Delivery 方案 C
- Risk: L2；數值、Frame Acceptance、資源生命週期 L3
- Implementation Baseline: `bc70fca6a68e71dba59530ce9dcb69b270c706f3`
- Development branch: `task-013a-pin-number-visualization`
- Spec branch: `spec/task-013a`
- Repository path: `docs/tasks/TASK-013A.md`

## 1. 目標與必要閱讀
在既有 2D Canvas 顯示 Lead / Land 的正式 Pin Number，不新增 Text Entity。開發前完整閱讀 AGENTS.md、NUMERICAL_SPEC.md、OBJECT_MODEL_SPEC.md、本文件；查閱 PRD.md、ARCHITECTURE.md、docs/tasks/TASK-010.md、TASK-011.md、TASK-012.md、TASK-012A.md、TASK-013.md（同目錄）相關契約、docs/pages.md、實際 scene/editor/App/PropertyEditor/selection、renderer-2d index/browser/camera/hit/events、shared Decimal 與 Core 公開入口、相關測試及 manifests。若基準或契約不符，停止並回報。

## 2. User Decisions（8/8 已確認）
| ID | 核准結果 |
|---|---|
| PIN-D01 | C：Land 使用 Primary Layer World Bounds 中心；Lead 使用自身 World Bounds 中心 |
| PIN-D02 | A：每個 Land 一個 Label，非逐層 |
| PIN-D03 | A：Lead Visible；Land 任一 Effective Visible Layer 即可顯示；Locked 不影響 |
| PIN-D04 | B：固定螢幕字級 |
| PIN-D05 | A：文字保持水平 |
| PIN-D06 | C：相同內容且相同位置合併，不同文字仍繪製 |
| PIN-D07 | A：Toolbar 全域視圖開關，預設開啟 |
| PIN-D08 | A：完整顯示，允許超出物件 Bound |

## 3. Technical Decisions
- PIN-TD01：Label 是 accepted collection 的衍生顯示資料，不新增正式 Entity、持久化欄位、ID 或 Pin Number 操作。只處理 Lead/Land 非空正式字串。Outline/Board、Layer 不獨立產生 Label。
- PIN-TD02：Lead 重用 shapeWorldBounds；Land 以 primaryLayerId 呼叫 getPadstackLayerWorldBounds，禁止用第一個陣列項目、可見層聯集、局部 Bounds 或 Transform Position 替代。任一有效可見層即符合顯示資格，主層隱藏時仍使用其正式世界 Bounds。父隱藏或全層隱藏不產生 Label。Locked 不影響。可重用同一候選中已計算的正式 Bounds。
- PIN-TD03：中心為兩軸 min/max 的中點，以 shared Decimal 契約計算，避免不必要的中間溢位；遵守既有 P40 與 checked renderer conversion，不引入容差或放寬數值防護。不得從 tessellation、Pixi bounds 或 Number 邊界反推正式中心。中點是衍生值，不回寫正式資料。極端值測試應包含正負座標、非直角旋轉、非對稱 DShape、偏移次層與數值轉換失敗。
- PIN-TD04：僅在候選 Label 的完整字串（case-sensitive，保留前導零、Unicode）與兩軸 Decimal 中心精確相等時合併。先判定顯示資格再合併；不依 screen pixel、容差、字串轉數字或 glyph 外觀合併。依既有正常 Paint Order 決定穩定順序（Land 後 Lead），重複群組保留最後一個；不同位置或內容均保留，即使畫面重疊。不得修改正式唯一性或選取身分。可用無碰撞的 canonical tuple key，避免分隔符碰撞與不必要 O(n²) 掃描。
- PIN-TD05：固定 12 CSS px，水平、中心對齊，使用可讀的淺色文字與深色細描邊，沿用系統 sans-serif 字型。DPR 僅影響解析度，不改 CSS 尺寸。以文字 layout box 中心對齊，不要求每個 glyph 的光學中心完全一致。不依 Zoom、物件尺寸或旋轉改字級。
- PIN-TD06：既有 PixiJS Text 能力及獨立 Label Container，置於幾何與選取高亮上方，框選 overlay 仍在最上方。Label 不接收指標事件。維持 Board→Outline→Land→Lead 的幾何順序及 highlight 語意。不得新增 DOM label overlay 或 WebGL context。
- PIN-TD07：Label 不加入 Item/path/geometry bounds；Hit Test、Box Selection、Zoom Fit 僅依原幾何。點擊超出物件的文字按該點原幾何規則判定，不視為 Label 所屬物件命中。文字不影響選框起點分類。
- PIN-TD08：web scene 從同一 accepted/candidate collection 產生 geometry 與 immutable label projection；renderer-2d 只接收衍生資料，不依賴 application-core。可最小擴充既有內部 mount/accept/prepare 介面與測試，不另建交易或繞過 acceptance。使用當前 camera/viewport/DPR 準備完整 frame；可預期的中心計算、Number 轉換及文字資源準備失敗在修改 live frame 前拒絕，保留正式資料、相機、選取、Dirty、既有文字及幾何。暫存資源失敗須清理。真正 Pixi/GPU 繪製故障沿用 fatal/dispose，不宣稱 GPU rollback。成功後發布同一候選；Draft 不得直接更新 Label。
- PIN-TD09：Toolbar accessible checkbox `Show Pin Numbers`，初始 true，純 Editor View State；不 dispatch Core、不改 collection/Dirty/selection/camera/anchor。切換使用同一 accepted scene 及當前 camera 的 prepare/accept，成功才發布開關值；拒絕恢復原值並顯示診斷，fatal 沿用既有流程。未 ready/fatal 禁用。開關不直接提交 Draft；一般 DOM Blur 仍依 TASK-013 處理。開關操作本身不造成正式修改，Blur 合法提交可能造成 Dirty，兩者分開驗證。
- PIN-TD10：同一 Editor 工作階段切換 Sample 保留開關；重新載入頁面或新 Editor 預設 true，不使用 localStorage。取消 Sample 切換保留全部原狀（已依 TASK-013 接受的 Draft 提交除外）。關閉時不準備或繪製 Label，不因隱藏主層的 Label-only 數值問題拒絕正常幾何編輯；重新開啟從最新 accepted collection 重新投影，失敗保留關閉狀態。關閉時仍須遵守所有原有 Core/geometry 驗證。不得用關閉開關掩蓋已發生的正式錯誤。
- PIN-TD11：文字資源與 accepted frame 同步，重用相同文字/樣式資源或安全替換；不得在每次 Pan/Zoom 無限制累積 Text/texture。清空、隱藏、合併、切換 Sample、dispose、初始化取消及 fatal 均須釋放不再使用的 view-owned 資源，不銷毀其他 view 的共享資源。保留既有 context/observer/abort/epoch 防護。
- PIN-TD12：Zoom、Pan、Fit、Resize、DPR 變更沿用事件驅動重繪，更新 Label screen center。不得新增永久 ticker 或 requestAnimationFrame loop；既有 capture layout watcher 保留。Label/開關造成 frame 變更時沿用手勢取消與 stale callback 防護。
- PIN-TD13：完整合法字串原樣顯示，不 trim、截斷、省略、換行、縮小或依 zoom 隱藏。允許超出物件 Bound、不同 Label 重疊、主層隱藏時文字位於空白處。Canvas viewport 自然裁切不算截斷。若合法極長字串超出實際 renderer 資源能力，明確診斷並依 TD08/10 拒絕，不新增正式字串長度限制，不靜默截斷或改字串。字型缺字及平台 glyph 差異屬顯示限制，不承諾所有 Unicode glyph 可用。
- PIN-TD14：保留 TASK-013 Draft、Enter/Blur/Escape、IME、選取切換、鎖定、錯誤及 sticky Dirty 契約。合法 Pin 更新、清空、位置、旋轉、Resize、Layer Visible、Layer Type、樣本切換等均以最新 accepted scene 同步；合法 no-op 不引入額外正式提交。不得新增 batch、drag move 或 Core API。

## 4. Acceptance Criteria
| ID | 驗收條件 |
|---|---|
| AC-01 | Lead 非空 Pin 顯示一次，空值、Outline、Board 無 Label |
| AC-02 | Land 非空 Pin 只顯示一次，Layer 無獨立 Label |
| AC-03 | Lead 旋轉及非對稱形狀以正式 World Bounds 中心定位 |
| AC-04 | Land 依 primaryLayerId 定位，偏移次層與重排不改基準 |
| AC-05 | 主層隱藏但次層可見仍定位於主層 Bounds |
| AC-06 | 父隱藏或全層隱藏移除 Label，恢復可見重建 |
| AC-07 | Locked 與 effectiveLocked 不影響 Label |
| AC-08 | Zoom In/Out 固定 12 CSS px，Pan/Resize/Fit 正確跟隨中心 |
| AC-09 | 旋轉後文字保持水平；DPR 1/2 CSS 大小一致 |
| AC-10 | 完整字串、前導零、大小寫、Unicode 及內部空格保留 |
| AC-11 | 長文字超出 Bound 仍完整，不縮小、不省略、不換行 |
| AC-12 | 相同內容與精確 Decimal 中心合併一次，穩定順序 |
| AC-13 | 不同內容同中心、相同內容不同中心均保留 |
| AC-14 | 僅 Number/pixel 相同的不同 Decimal 中心不得合併 |
| AC-15 | 隱藏其中一個重複來源後另一個仍正確顯示 |
| AC-16 | Toolbar 預設開啟，可鍵盤操作，關閉/重開正確 |
| AC-17 | 開關本身不改正式資料、Dirty、選取、Anchor、Camera |
| AC-18 | Sample 切換保留開關，新 Editor 預設開啟 |
| AC-19 | 關閉期間合法編輯，重開使用最新正式值 |
| AC-20 | Draft 未提交、非法、Escape 或 Core 拒絕時文字不變 |
| AC-21 | 合法 Pin 提交、清空及幾何修改同步文字與正式狀態 |
| AC-22 | 既有唯一性、鎖定、no-op、Dirty 與 Sample 確認契約不變 |
| AC-23 | Label 不改點選、Alt、Shift/Ctrl、框選或手勢起點判定 |
| AC-24 | Label 不改 Zoom Fit Bounds 或正常幾何 Paint Order |
| AC-25 | 數值投影或可預期文字準備失敗保留 accepted frame/state |
| AC-26 | 關閉時跳過 Label-only 投影；重新開啟失敗保持關閉 |
| AC-27 | 極端合法字串的資源限制有明確診斷，不改 Core 字串契約 |
| AC-28 | 重複更新、Zoom/Pan、切換及卸載無 view-owned 資源累積 |
| AC-29 | fatal/not-ready/stale callback/gesture cancellation 保持既有契約 |
| AC-30 | 無新依賴、WebGL context、永久 loop、Core 或發布邏輯修改 |
| AC-31 | 基準 Product/Pages tests 全部保留通過，新增實質斷言回歸測試 |
| AC-32 | 真實 Chromium WebGL DPR 1/2 驗證文字、互動、編輯、開關及生命週期 |
| AC-33 | PRD 更新實際完成行為，ARCH 僅必要責任更新，歷史 Frozen Spec 不變 |

## 5. 驗證策略與範圍限制
以 Node/Vitest 驗證純投影、精確合併、可見性、camera projection、coordinator acceptance/rejection、開關與 Draft 邊界；使用故障注入驗證可預期準備失敗及 fatal 區別。真實 Chromium WebGL 驗證 DPR 1/2、字級、中心、完整長字串、重疊、樣本切換、Property Editor、點選框選及資源生命週期，提供實際測量或可重現證據，不以 mock 取代瀏覽器。測試資源數量需區分 view-owned 與 Pixi 共享 cache，不宣稱完整 GPU 記憶體稽核。先記錄 baseline 測試數，不刪除或弱化既有測試。禁止新增依賴或 lockfile 修改、正式 Text、字型設定 UI、碰撞避讓、3D、Object/Layer CRUD、Drag Move、Undo/Redo、Save/Load、Dimension、Constraint。NRV 仍須先於 Constraint Engine。重大契約衝突停止並回報。

## 6. 交付
前置驗證 Node/npm、GitHub/npm Registry、clean worktree、main baseline、遠端分支、核准 Frozen Spec SHA-256；從固定 Spec Commit 取得原文，PR 保留完全一致 bytes。執行 npm ci、npm run verify、python3 -B -m unittest discover -s .github/pages、git diff --check。PR 精簡提供 Baseline/Head、AC 對應測試、實際瀏覽器證據、限制及未完成項目。不得自行 Merge、手動部署、變更 Repository Settings 或歷史 Frozen Spec。

## 7. TASK-INFRA-003 Stage D（獨立整合驗收）
Owner 已確認兩份 Actions Policy Active、接受 SEC-R01～05；保持 PAGES_ACTIVATED=true、PAGES_AUTH_MODE=task-pattern 及 fallback allowlist，不加入本任務分支。不得修改 Policy、CI/Publisher、權限或 Actions pins。由 ChatGPT 獨立核對實際 workflow run/event/jobs/annotations、CI、manifest、version.json、readiness 及 Owner 驗收；Codex 回報可取得的證據與限制。

| ID | 整合驗收 |
|---|---|
| INFRA-AC01 | PR opened 不再出現政策限制 Startup Failure |
| INFRA-AC02 | Reconcile Pages pull_request_target opened 正常啟動並有預期 Job 結果 |
| INFRA-AC03 | 自然發生 synchronize 時兩份適用 Workflow 正常啟動、舊 readiness 失效 |
| INFRA-AC04 | CI Gate 與 workflow_run 自動 Preview 正常 |
| INFRA-AC05 | Exact Head/Base、Artifact、Preview version 與 Ready 一致 |
| INFRA-AC06 | Merge/closed 後兩份 pull_request_target 正常啟動 |
| INFRA-AC07 | main CI、Production 自動部署及 Preview Cleanup 正常 |
| INFRA-AC08 | Owner 確認不再收到本次政策限制所致 Startup Failure 郵件 |

依各 Workflow 實際訂閱事件驗證，不要求未訂閱事件產生 run；正常條件性 skip 與 startup failure 分開記錄。不得為測試製造 commit、PR、手動部署或重跑舊失敗 run。若無自然 synchronize，AC03 延至下一正常 Task，INFRA-003 不宣稱完整結案。若出現新失敗，保留原始證據並區分 Policy、CI、Publisher、其他原因；不得擅自放寬安全契約。產品審查與 Infrastructure 裁決分開，任何影響安全或正式發布的問題須於合併前人工裁決。
