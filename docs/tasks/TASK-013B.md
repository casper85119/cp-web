# TASK-013B — Object List Quick Controls

- Version: 0.1.0
- Status: Candidate — 待 Owner 人工規格審查，尚未 Frozen
- Workflow: Development Workflow V3.3
- Risk: L2（編輯入口與 UI；保留既有 L3 frame acceptance 安全契約）
- Repository: casper85119/cp-web
- Implementation baseline: `4313b6537a670c56478d0692844e9739d12c87f2`
- Development branch: `task-013b-object-list-quick-controls`
- Spec branch: `spec/task-013b`
- Repository path: `docs/tasks/TASK-013B.md`

## 1. 目標與範圍

將 Object / Layer 自身 Visible、Locked 的操作入口由 Property Editor 移至 Object List。每列可直接操作，不需先選取。沿用既有正式資料、Core Command、Editor coordinator、selection、renderer acceptance 與 Pin Number projection 契約。不得新增正式欄位或改變父子業務規則。

本任務不包含批次控制、全域顯示/鎖定、Canvas Filter Panel（TASK-013C）、CRUD、Drag Move、Undo/Redo、持久化、幾何或發布基礎設施修改。

## 2. Owner 已確認決策

- QC-D01 A：快速控制不改變 Selection；保留原選取集合、順序、selection anchor、Resize Anchor、Property Editor 目標及 Camera。
- QC-D02 A：Layer 圖示顯示 Effective State，並清楚區分父層繼承影響與自身設定。

## 3. 正式需求

### R1 — Object List 操作入口

Outline、Board、Lead、Land 及每個 Layer 列均提供 Visible（眼睛）與 Locked（鎖頭）控制。固定排列於列尾，取代既有 Hidden/Locked 文字提示；保留名稱、階層、Primary 標記及既有選取方式。圖示在正常列中持續可見，不依賴 hover 或選取。使用獨立原生 button 或等效可及性控制，禁止巢狀 button；提供可辨識目標與操作的 accessible name、狀態及提示，支援 Tab、Enter、Space、focus indicator。圖示使用既有資源或簡單 inline SVG，不新增依賴。

快速控制僅作用於被操作列的穩定 Object/Layer ID，即使未選取或處於多選亦同；不觸發列選取、modifier selection、canvas hit 或其他列的批次修改。原列選取操作不變。鍵盤焦點移動不等於 Selection 改變。

### R2 — 自身與有效狀態

| 目標 | Visible | Locked |
|---|---|---|
| Object（含 Land） | 自身值，可切換 | 自身值，可切換，包括解除自身鎖定 |
| Layer，父 Land 可見且未鎖 | 顯示自身值，可切換 | 顯示自身值，可切換 |
| Layer，父 Land 隱藏 | Effective Visible=false，仍可切換自身 Visible | 依鎖定契約 |
| Layer，父 Land 鎖定 | 依可見性契約，仍可切換自身 Visible | Effective Locked=true，禁止切換自身 Locked |

Layer 的 Effective Visible = parent.visible AND layer.visible；Effective Locked = parent.locked OR layer.locked。以既有正式投影為準，不另建業務規則。父層隱藏或鎖定時，圖示呈現有效狀態，使用弱化/繼承標記及文字提示明確表達父層影響、自身值與有效值；不得僅靠顏色辨識。父隱藏時按 Visible 仍切換自身值，即使有效圖示不變，也須讓自身值的變化可辨識（例如持續可見的小型狀態標記及同步 accessible description）。父鎖時 Locked 控制禁用，提示原因與自身值；不得以解鎖父層替代。父層操作不覆寫任何子層自身 flags，恢復父狀態後依原子層設定呈現。Hidden 不限制合法編輯；Locked 不禁止 Visible 操作。

### R3 — Property Editor 與提交

移除單選 Property Editor 中自身 Visible / Locked 的可編輯控制；Layer 的 Effective Visible / Effective Locked 唯讀資訊保留並同步。其餘欄位、鎖定限制、唯讀資訊及多選摘要維持原契約；不得留下第二個可編輯入口。

每次快速操作使用最新 accepted state 解析目標及反轉自身值，經既有 Core Command 與 coordinator 提交一次，不以 DOM 狀態或過期 row snapshot 作為正式值。不得直接修改 collection、renderer 或另建平行提交路徑。成功後同步清單、Property Editor、Canvas、highlight、Hit Test、Box Selection、Zoom Fit 所用幾何及 Pin Number；維持既有各功能的 Visible/Locked 語意，不新增 Locked 對文字顯示的限制。實質修改 sticky Dirty；no-op 不新增 Dirty。相機不自動 Fit；Selection 與 Anchor 不因快速操作重設，隱藏或鎖定選取物件時沿用既有 highlight 規則。

### R4 — Draft、失敗與生命週期

保留 TASK-013 的 Enter/Blur/Escape、IME、generation、target/session、錯誤及 stale callback 契約。快速控制不主動切換選取或清除 Draft；若焦點離開欄位，依既有 Blur 契約處理，合法 Draft 先完成，再依最新 accepted state 判斷快速操作；非法 Draft 不得被當作合法值提交或無故清除。不得因焦點與 click 順序造成重複提交、過期目標操作或繞過鎖定。IME 不新增強制提交行為。Draft 與快速控制是獨立操作，不要求跨操作 rollback；若前一合法 Draft 已接受而後一快速控制拒絕，保留已接受 Draft。

可預期 Core/renderer 準備拒絕時，快速控制回到最新 accepted 值，保留正式資料、frame、Selection、Anchor、Camera、Dirty（已接受的獨立 Draft 除外），以列目標可辨識的既有診斷或最小 UI 訊息呈現原因。不得樂觀更新正式 flags。not-ready/fatal 禁用正式操作；fatal/dispose 沿用既有流程，不宣稱 GPU rollback。樣本切換、卸載、generation 變更不得讓舊 callback 修改新目標；沿用既有手勢取消與資源生命週期契約。

## 4. 委託技術決策

- QC-TD01：重用既有命令與 acceptance；若目前入口綁定單選，僅最小擴充 web coordinator 的明確目標入口，原 Property Editor 其他操作不退化。不得新增 Core API 或正式資料欄位；必要契約衝突須停止回報。
- QC-TD02：以 accepted collection/既有 row projection 衍生自身與有效 flags；不新增獨立持久化 UI flags。每次操作重新核對 generation、目標及可操作性。
- QC-TD03：列選取與兩個控制使用同層獨立互動元素；保留既有 row key、階層及 modifier 語意。避免因 rerender 重掛 renderer 或無故重設 Property Editor。
- QC-TD04：採最小圖示與繼承標記、提示及錯誤呈現；不引入 UI library。具體 CSS、元件拆分及測試組織由實作者決定。
- QC-TD05：沿用既有 Draft lifecycle 與 frame acceptance；只補必要同步接點，不重構 selection reducer、geometry、renderer 或資源管理。

## 5. Acceptance Criteria

| ID | 驗收條件 |
|---|---|
| AC01 | 每種 Object 及 Primary/Secondary Layer 均有兩個列尾控制；名稱、階層、Primary 標記保留；Property Editor 不再提供自身 flags 編輯，Layer Effective 唯讀資訊保留。 |
| AC02 | 未選取、已選取、多選中的列均可單獨操作；不改 Selection、順序、selection anchor、Resize Anchor、Camera 或 Property Editor 目標；正常列選取及 modifier 行為不退化。 |
| AC03 | Object Visible/Locked 正確切換；Hidden 可選取與合法編輯，Locked 可改 Visible/解鎖，其他受限欄位仍禁止。 |
| AC04 | Land 隱藏/恢復保留所有 Layer 自身 Visible；父隱藏時可切換子層自身 Visible，實際仍隱藏，圖示與提示可辨識自身及繼承狀態。 |
| AC05 | Land 鎖定/解鎖保留所有 Layer 自身 Locked；父鎖時子 Locked 禁用、Visible 可改；有效狀態及原因正確。 |
| AC06 | 成功操作同步清單、Property Editor、Canvas、高亮、命中/框選、Fit 幾何及 Pin Number；保留主層隱藏但次層可見等 TASK-013A 行為；實質修改 Dirty，no-op 不新增 Dirty。 |
| AC07 | 合法 Draft Blur 與快速控制順序正確、各最多一次；非法 Draft、Escape、IME、過期 callback 不造成錯誤提交；不因快速操作清除原選取或 Anchor。 |
| AC08 | Core/可預期 frame 拒絕保留 accepted state、畫面與 Dirty，控制回復且有目標診斷；已接受的獨立 Draft 不回滾；not-ready/fatal 禁用，既有 fatal/dispose 契約不變。 |
| AC09 | Sample 切換、取消、卸載及 generation 變更維持既有契約；舊 callback 不得修改新 Sample；無額外 WebGL context 或永久 loop。 |
| AC10 | 真實瀏覽器驗證滑鼠及鍵盤控制、焦點、可及名稱、禁用狀態、父子繼承與非選取目標；無巢狀 button 或誤觸列選取。 |
| AC11 | 既有測試完整保留；新增針對性 coordinator/UI 回歸與必要故障注入；PRD 更新完成行為，ARCH 僅必要責任更新；歷史 Frozen Spec 不變。 |
| AC12 | npm run verify、Pages Python tests、git diff --check 及 AGENTS.md 必要驗證通過；無新增依賴、lockfile、Core 契約或 CI/Publisher 修改。 |

## 6. 前置驗證與交付

必讀 AGENTS.md、PRD.md、ARCHITECTURE.md、OBJECT_MODEL_SPEC.md、NUMERICAL_SPEC.md、docs/tasks/TASK-013.md、TASK-013A.md 及本 Frozen Spec；查閱相關 TASK-010～012A、docs/pages.md、實際 App.tsx、PropertyEditor.tsx、editor.ts、scene.ts、selection、Core 公開入口、renderer acceptance 與既有 property/pins/browser 測試。核對 Node/npm、GitHub/npm Registry、clean worktree、main baseline、遠端分支及核准 Spec SHA-256。若 baseline/spec 不符或需改變既有產品/安全契約，停止回報。

從指定 main baseline 建立開發分支，納入 pinned Frozen Spec 完全相同 bytes。執行 npm ci、npm run verify、`python3 -B -m unittest discover -s .github/pages`、git diff --check。使用既有真實 Chromium 測試方式驗證 AC10 及相關 Draft/Canvas 行為；若環境限制，明確回報未驗證項目，不以 mock 冒充真實瀏覽器。保留基準測試，不刪除或弱化斷言。

PR 提供精簡 Baseline/Head、修改範圍、AC 對應證據、測試結果、瀏覽器證據、限制及未完成項目。ChatGPT 依 V3.3 審查實際 CI、Preview exact head/base、Readiness 及相關差異；Owner 人工驗收後才 Merge。Merge 後核實 main CI、Publisher、Production 版本及 Preview Cleanup。INFRA-004 的正常事件觀察隨本任務進行，不另造事件或重開已結案任務。不得自行 Merge、手動部署、修改 Repository Settings 或歷史 Frozen Spec。

Owner 核准本 Candidate 後，由 ChatGPT 建立專用 spec branch、上傳原文並回讀 SHA-256；Codex 使用 pinned commit/hash（或核准的方案 B 附件）。本 Candidate 尚未授權開發。
