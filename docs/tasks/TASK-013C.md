# TASK-013C — Canvas Filter Panel

- Version: 0.1.0
- Status: Candidate — 待 Owner 人工規格審查，尚未 Frozen
- Workflow: Development Workflow V3.3
- Risk: L2（UI / View；保留既有 L3 Renderer Acceptance 契約）
- Repository: casper85119/cp-web
- Implementation baseline: `9a5e1244b0c5ab104e20bbb0796aacf317d5ad0d`
- Development branch: `task-013c-canvas-filter-panel`
- Spec branch: `spec/task-013c`
- Repository path: `docs/tasks/TASK-013C.md`

## 1. 目標與範圍

於 Canvas 右下角建立可擴充的 Filter Panel，將 TASK-013A 的 Show Pin Numbers 從 Toolbar 遷移至面板。Filter 為暫時性 View 設定，不是 Object / Layer 的正式 Visible 或 Locked 屬性。

本次只提供 Show Pin Numbers；不實作 Show Dimensions、Grid / Origin / Axes 開關、Object Type / Layer Type Filter、批次 Visible / Locked、持久化、CRUD、Drag Move 或 Undo/Redo。不修改 Core、幾何、發布基礎設施或歷史 Frozen Spec。

## 2. Owner 決策

- FLT-D01 A：Hover 自動展開／收合。游標位於圖示或面板時保持展開，離開兩者後自動收合；提供鍵盤及觸控操作入口。不提供桌面點擊固定模式。
- 沿用 TASK-013A 全部 Pin Number 投影及 View 設定契約，以及 TASK-013、013B 的編輯、Selection 與父子狀態契約。

## 3. 正式需求

### R1 — 面板與版面

Canvas 右下角固定 Filter Icon，預設收合；展開顯示 FILTER 標題及 Show Pin Numbers checkbox。採 Canvas 容器內 DOM Overlay，位置隨容器調整，不改變 Canvas 繪圖尺寸、座標轉換或 Camera，不遮擋既有必要控制。面板與圖示在合理支援的 viewport 內可操作；必要時限制面板尺寸並允許內部捲動。移除 Toolbar 舊 Show Pin Numbers 入口，不提供重複控制。面板結構可增加未來選項，但不顯示未實作的 placeholder 或建立通用 Filter Engine。

### R2 — 展開、收合與可及性

桌面 pointer hover 進入圖示或面板即展開；兩者之間移動不得因間隙造成意外收合。離開整個互動區且焦點不在區內時自動收合；焦點在面板內時保持可操作。桌面點擊不建立固定狀態。鍵盤可透過 Tab 聚焦圖示，Enter / Space 開啟，Tab 到 checkbox 並操作；焦點離開且無 hover 時收合。Escape 收合並在需要時將焦點還給圖示；不得因焦點或尚未離開的 hover 立即重開，下一次明確開啟操作或重新進入才可展開。觸控以點擊圖示開啟／收合，點擊外部收合；不依賴模擬 hover。外部點擊不吞掉原本合法操作。提供原生 button、checkbox、可辨識名稱、aria-expanded、適當關聯及 focus indicator；收合內容不得留在 Tab 順序。不得將普通面板錯標為 modal 或 menu。

### R3 — Show Pin Numbers 契約

沿用既有 editor.setShowPins() 與 accepted view state，checkbox 反映已接受狀態，不另建正式旗標或 optimistic state。預設 true，切換 Sample 保留，頁面重載重設；開關不修改 collection、不新增 Dirty，不改變 Selection、Resize Anchor、Camera、Zoom Fit 或 Hit Test。Pin Number 的位置、合併、可見性、繪製順序、文字尺寸及 TASK-013A 的特殊恢復路徑均保持不變。開關失敗時保留原 accepted state / frame 並呈現既有診斷；不得因一般 disabled 判斷破壞 TASK-013A 已允許的 label-only recovery。not-ready / fatal 依原契約限制操作。

### R4 — 事件隔離與生命週期

面板自身 pointer、click、wheel、鍵盤操作不得觸發 Canvas pick、框選、平移、縮放或其他畫布手勢；不得全域攔截 Canvas 正常操作。從 Canvas 開始的既有手勢仍依原 capture / cancel / release 契約完成，不因 Overlay 出現而卡住。面板 hover 本身不得提交 Draft 或改變 Selection；實際焦點移動造成的 Blur 依 TASK-013 原契約處理，合法 Draft 最多提交一次，非法 Draft 不被誤提交或清除。若合法 Draft 被接受而 View 開關失敗，不回滾獨立已接受的 Draft。面板開關不產生 Dirty；既有 Draft 實質修改仍正常產生 Dirty。

Sample 切換保留 accepted Show Pin Numbers；面板展開狀態為暫時 UI，成功切換 Sample 後重設收合（下一次正常互動可展開），取消切換不強制重設。卸載、generation 變更及 fatal 不得留下 stale callback、事件監聽器或額外 Renderer / WebGL context。既有 Canvas、Object List、Property Editor 及 Quick Controls 功能不退化。

## 4. 委託技術決策

- FLT-TD01：獨立 React 元件與局部 CSS Overlay；不新增依賴，維持 Canvas 尺寸及 Renderer 生命週期。
- FLT-TD02：直接讀取既有 accepted Show Pin Numbers 並呼叫 editor.setShowPins()；不改 Core 或建立第二套 View state。
- FLT-TD03：以互動區邊界、焦點及輸入方式管理暫時展開狀態；必要的外部事件監聽須清理。不使用全域無條件 preventDefault / stopPropagation。
- FLT-TD04：保留既有 Draft、Renderer acceptance、label-only recovery、fatal 及 generation 契約；若需變更契約，停止回報。
- FLT-TD05：原生可及控制、Escape 與觸控 fallback；不新增固定模式。具體間距、圖示及色彩由 Codex 依現有介面決定。
- FLT-TD06：僅建立可擴充 UI 容器，不抽象化未確認的篩選業務規則；文件只更新實際完成範圍。

## 5. Acceptance Criteria

| ID | 驗收條件 |
|---|---|
| AC01 | Canvas 右下角 Filter Icon 預設收合；展開只顯示 Show Pin Numbers，Toolbar 舊入口移除，無重複或未實作控制。 |
| AC02 | Hover 進入展開、圖示與面板間移動不中斷、離開且無內部焦點收合；桌面點擊不固定。 |
| AC03 | Tab / Enter / Space 可操作，焦點與 accessible name / expanded 正確，Escape 收合且不立即重開，收合內容不在 Tab 順序。 |
| AC04 | 真實瀏覽器觸控模擬驗證點擊開關與外部收合，不依賴 hover，不吞掉外部合法操作。 |
| AC05 | Show Pin Numbers 預設 true、切換 Sample 保留、重載重設；checkbox 與 accepted state 一致。 |
| AC06 | Pin Number 顯示／隱藏即時反映，既有投影、合併、主層隱藏情境及 label-only recovery 不退化。 |
| AC07 | 純 View 操作不修改 collection / Dirty / Selection / Anchor / Camera / Fit / Hit Test；既有 Quick Controls 不受影響。 |
| AC08 | 面板事件不觸發 Canvas pick、框選、平移、縮放；既有 Canvas 手勢及 capture 結束正常。 |
| AC09 | Hover 不提交 Draft；合法 Blur 最多一次，非法 Draft 保留，獨立已接受 Draft 不因 View 拒絕回滾。 |
| AC10 | 可預期拒絕保留 accepted state / frame、診斷及 checkbox；not-ready / fatal / recovery 依既有契約。 |
| AC11 | Sample 成功切換重設展開狀態，取消不強制重設；卸載及 generation 變更無 stale callback / listener / 額外 WebGL context；Overlay 不改 Canvas 尺寸。 |
| AC12 | 新增針對性 UI / browser 回歸，既有測試保留；PRD 更新，ARCH 僅必要更新；npm run verify、Pages Python tests、git diff --check 通過，無新增依賴或 CI / Core 修改。 |

## 6. 前置驗證與交付

必讀 AGENTS.md、PRD.md、ARCHITECTURE.md、OBJECT_MODEL_SPEC.md、NUMERICAL_SPEC.md、docs/tasks/TASK-013.md、TASK-013A.md、TASK-013B.md 及本 Frozen Spec；查閱相關 TASK-010～012A、docs/pages.md、App.tsx、App.css、editor.ts、scene.ts、Property Editor、renderer-2d 手勢及既有 browser / pins / property 測試。核對 Node/npm、GitHub/npm Registry、clean worktree、main baseline、遠端分支及核准 Spec SHA-256。若 baseline / spec 不符或需要變更產品、安全契約，停止回報。

從指定 baseline 建立開發分支，納入 pinned Frozen Spec 完全相同 bytes。執行 npm ci、npm run verify、`python3 -B -m unittest discover -s .github/pages`、git diff --check。使用既有真實 Chromium 測試方式驗證滑鼠、鍵盤、觸控模擬、Canvas 事件、Draft 與 View 行為；若環境限制，明確回報未驗證項目，不以 mock 冒充真實瀏覽器。不得刪除或弱化既有斷言；遷移舊 Toolbar selector 時保留原行為覆蓋。

PR 提供精簡 Baseline / Head、修改範圍、AC 對應證據、測試結果、瀏覽器證據、限制及未完成項目。ChatGPT 依 V3.3 核實 CI、Preview exact head/base、Readiness，Owner 人工驗收後才 Merge。Merge 後核實 main CI、Publisher、Production 及 Preview Cleanup。不自行 Merge、手動部署、修改 Repository Settings 或歷史 Frozen Spec。

Owner 核准 Candidate 後，由 ChatGPT 建立專用 spec branch、上傳原文並回讀 SHA-256；Codex 使用 pinned commit/hash（或核准方案 B 附件）。本 Candidate 尚未授權開發。
