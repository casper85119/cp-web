# TASK-013 — Property Editor

- Status: Candidate — 待人工規格審查，不得據此開始開發
- Workflow: V3.2 / Frozen Spec Delivery 方案 C
- Risk: L2；正式資料、數值與事件生命週期 L3
- Baseline: `a1514caaede4b09ce2c9ec9a87f99fff2ce8f950`
- Development branch: `task-013-property-editor`
- Spec branch: `spec/task-013`
- Repository path: `docs/tasks/TASK-013.md`

## 1. 目標及必要閱讀
將唯讀 Property Viewer 升級為單選 Property Editor，重用 TASK-011 正式編輯流程，保留 TASK-012/012A 選取、框選、相機及畫布契約。開發前閱讀 AGENTS.md、PRD.md、ARCHITECTURE.md、NUMERICAL_SPEC.md、OBJECT_MODEL_SPEC.md、docs/tasks/TASK-011.md、TASK-012.md、TASK-012A.md（同目錄）、docs/pages.md、本文件，以及實際 web editor/scene/selection/samples、application-core 公開操作、shared 數值入口及相關測試。若基準或契約不符，停止並回報，不自行改產品規格。

## 2. User Decisions
| ID | 核准結果 A |
|---|---|
| PROP-D01 | Enter 或 Blur 提交；Escape 取消 |
| PROP-D02 | 非法 Draft 保留並顯示欄位錯誤；Escape 恢復正式值 |
| PROP-D03 | 切換選取前嘗試提交；失敗捨棄 Draft，仍允許切換 |
| PROP-D04 | 每欄獨立提交，其餘參數沿用最新正式值 |
| PROP-D05 | 3×3 Local Anchor，預設中心 |
| PROP-D06 | 選取改變時 Anchor 恢復中心 |
| PROP-D07 | 完整正式精度顯示；新輸入受四位限制 |
| PROP-D08 | 多選唯讀統計 |
| PROP-D09 | Header 顯示 Modified / Unsaved |
| PROP-D10 | Land 未鎖但子層鎖定時，整體幾何欄位仍可輸入，由 Core 拒絕 |

## 3. 欄位及操作
保留既有英文介面及工作區。右側標題 Property Editor，分 General、World/Local Transform、Shape、Resize Anchor。單選才提供編輯；無選取保留提示，多選保留原統計。ID 等唯讀值可檢視。不得以名稱或列索引定位。

| 目標 | 可編輯 | 唯讀 |
|---|---|---|
| Outline / Board | Object Name, Visible, Locked, World X/Y/Rotation, Shape Parameters | Object Type, ID, Shape Type, 固定方向 |
| Lead | 同上及 Pin Number | 同上 |
| Land | Object Name, Pin Number, Visible, Locked, World X/Y/Rotation | Object Type, ID, Primary Layer, Layer Count |
| Primary Layer | Layer Type, Visible, Locked, Local Rotation, Shape Parameters | Layer ID, Parent Name/ID, Primary, Effective Visible/Locked, Local X/Y=0, Shape Type, 固定方向 |
| Secondary Layer | 同 Primary 並可編輯 Local X/Y | 同 Primary 但 X/Y 可編輯 |

Land 無整體 Shape/Resize；Layer 無獨立 Name/Pin Number。Rectangle/Oblong/DShape 為 Width/Height，Circle 為 Radius；DShape Direction 及 Oblong 長軸不可改。Layer Type 選項依既有八種類型，排除同 Land 其他層已使用者，保留自身；不交換、不改 ID 或 Primary 身分。Name/Pin Number 保留原始字串，不 trim、不轉數字；空 Pin 合法，重複規則由 Core 決定。Visible/Locked/Layer Type 選擇變更即單次提交，失敗顯示原因且控制項回到正式值。

## 4. Technical Decisions
- PROP-T01：獨立 Property Editor component，欄位描述及操作映射集中，避免 App.tsx 重複分支；沿用現有依賴，不引入表單框架。
- PROP-T02：文字/數值 Draft 與 Accepted State 分離。每次只編輯一個欄位；焦點移轉先結束原 Draft。未提交文字不影響清單、畫布、正式值或 Dirty。
- PROP-T03：所有正式寫入透過 editor.dispatch({kind:'update',id,operation}) 及現有 CollectionObjectOperation。禁止直接修改正式資料、任意 Patch、外部 Entity 替換或繞過 renderer acceptance。
- PROP-T04：使用 shared 既有 Decimal/UI 解析入口；若需 UI adapter，僅在 web 實作。文字輸入接受可選正負號、整數或小數（小數點兩側有數字），ASCII 數字；拒絕空白、指數、逗號、NaN、Infinity、超過 environment.decimalPlaces 的小數位。Position 可負或零；尺寸正值及其他幾何限制由 Core 驗證。Rotation 使用度，採同一輸入位數限制及 Core 正規化。不得 Number/parseFloat 中轉、截斷或自動捨入。輸入資源防護沿用 shared 契約，不新增產品尺寸上下限。
- PROP-T05：提交時從最新 accepted collection 依 ID 解析目標、確認同一工作階段與選取；構造完整 Point/Parameters，未編輯欄位直接沿用原 DecimalValue，DShape direction 原樣保留。不得從顯示字串重建其他參數。
- PROP-T06：完整正式 Decimal 字串顯示，不強制補零。既有值可含超過四位或指數表示；未修改 Draft 不解析、不 dispatch、不設定 Dirty。修改後的新字串依 T04 驗證；合法數值同值由 Core no-op。不得新增正式尾零 metadata；Dimension 顯示契約不變。
- PROP-T07：Draft 綁定 generation、目標 Object/Layer ID、欄位及唯一編輯 session。選取真正變更前結束舊 Draft，不能依賴 DOM Blur 必然先於 canvas/list selection。可在 web coordinator 增加最小同步 UI lifecycle 接點；不得改既有 selection reducer 語意。過期 callback 不得提交至新目標；同一選取 no-op 不重設 Anchor。樣本切換先處理 Draft 再依最新 Dirty 詢問捨棄，取消保留工作階段及已接受修改；失敗 Draft 在取消切換時仍可修正，實際切換才清除。fatal/unmount 不提交殘留 Draft。
- PROP-T08：Enter/Blur 同一 Draft 最多一次有效提交；Escape 恢復最新正式值、清除欄位錯誤，後續 Blur 不提交已取消內容。IME composition 期間 Enter 不提交；不攔截一般文字編輯快捷鍵。非法 Draft 留在原目標可修正；切換選取前依 D03 結束並清除。選取未真正改變時保留非法 Draft。禁止重入或過期提交；錯誤與目標綁定，不污染新欄位。
- PROP-T09：Locked Object 禁止 Name/Pin/Transform/Shape，Visible 與自身 Locked 可改。Layer effectiveLocked 禁止 Type/Transform/Shape；父鎖禁止改自身 Locked，Visible 仍可改。Primary Local X/Y 唯讀。Hidden 不限制合法編輯。Land 未鎖但有鎖定子層，整體 Transform 及可能造成父位移的 Primary Resize 由 Core 判定，不預先禁用。顯示自身與 effective flags，不混淆。
- PROP-T10：3×3 Anchor x=left/center/right、y=top/center/bottom，標示 Local Coordinate，鍵盤可操作且有 accessible name。僅 Shape 目標提供。預設中心，真正選取改變/樣本切換重設；同一目標成功編輯不重設。Anchor 不是正式資料，不觸發 dispatch/dirty。若尺寸 Draft 尚未提交而點 Anchor，先按 Blur 契約以原 Anchor 結束 Draft，再改 Anchor；下一次 Resize 使用新 Anchor。完整補償由 Core 執行，UI 不計算位置。
- PROP-T11：成功後以 accepted state 同步欄位、清單、畫布及高亮，保留相機與選取；實質修改 Dirty sticky，Header 顯示 Unsaved changes；合法 no-op 不改 Dirty。可預期拒絕保留原正式狀態與畫面，欄位顯示原因；fatal 沿用 TASK-011，停止編輯，不假裝 rollback GPU。Renderer 未 ready 或 fatal 時禁止正式提交；不得因重新渲染而重掛 WebGL。
- PROP-T12：沿用 Node/Vitest 及實際 Chromium WebGL 驗證，不新增依賴；以可測試純 adapter 與 coordinator lifecycle 驗證數值、操作映射、事件順序，另以真實瀏覽器驗證 DOM focus/blur、鍵盤及 canvas/list 選取。錯誤訊息可讀且與欄位關聯，保留 Core 診斷，不吞錯。UI 控制項需有 label、disabled 狀態及鍵盤操作。

## 5. Acceptance Criteria
| ID | 驗收條件 |
|---|---|
| AC-01 | 四類 Object 及 Layer 欄位符合 §3，無多餘可寫欄位 |
| AC-02 | 無選取與多選保持唯讀，既有統計正確 |
| AC-03 | Name 合法重名、Unicode、前導零保留；非法空白拒絕 |
| AC-04 | Lead/Land Pin Number 同類重複拒絕，跨類相同及空值允許 |
| AC-05 | Land Pin 只在父層編輯；Layer 無 Name/Pin |
| AC-06 | Visible 即時同步清單及畫布，Hidden 仍可選取及合法編輯 |
| AC-07 | Locked Object 禁止正式幾何/文字編輯但可改 Visible/解鎖 |
| AC-08 | 父鎖/子鎖及 effective flags 符合 T09，解除父鎖保留子鎖 |
| AC-09 | Layer Type 排除已用類型，保留 ID/Primary/Transform |
| AC-10 | Primary Local X/Y 唯讀；Secondary Local X/Y 可修改 |
| AC-11 | Standard/Land 世界位置及 Layer 局部位置/旋轉正確 |
| AC-12 | Land 旋轉/移動保留子層局部值，鎖定子層拒絕實質變更 |
| AC-13 | 四種 Shape 合法 Resize；Circle radius；禁止退化、跨 Oblong 軸及改 DShape direction |
| AC-14 | 3×3 Anchor 全部可選，預設中心，局部方位正確 |
| AC-15 | 旋轉後固定邊/角補償由 Core 正確完成 |
| AC-16 | Primary Resize 補償父位置；Secondary 補償自身；鎖定子層限制正確 |
| AC-17 | Anchor 選擇不改正式資料/Dirty，選取變更重設，同目標提交保留 |
| AC-18 | 數值輸入格式、0–4 小數位設定、正負零及非法字串驗證 |
| AC-19 | 高精度正式值完整顯示，未修改 Enter/Blur 不解析或捨入 |
| AC-20 | 修改單軸/單尺寸時其餘高精度 Decimal 完整保留 |
| AC-21 | Enter、Blur 單次提交；Escape 取消且後續 Blur 不提交 |
| AC-22 | IME composition Enter 不提交，鍵盤及欄位 label 正常 |
| AC-23 | 非法 Draft 保留及欄位錯誤，修正後成功，Escape 恢復 |
| AC-24 | List/Canvas/Box selection 切換前處理舊 Draft，失敗仍可切換 |
| AC-25 | 過期 Blur、重複 Enter、重新渲染不寫入新目標或重複提交 |
| AC-26 | Anchor 點擊與尺寸 Blur 順序符合 T10 |
| AC-27 | 合法 no-op 不改 Dirty；實質修改顯示 Unsaved，手動還原仍 Dirty |
| AC-28 | Sample 切換依最新 Dirty 確認，取消保留，接受後清除 Draft/Anchor/Dirty |
| AC-29 | Core/Projection/Renderer 可預期拒絕保留正式資料、選取、相機及畫面 |
| AC-30 | fatal/not-ready/卸載不接受殘留提交；不新增 WebGL context 或永久 loop |
| AC-31 | 既有點選、多選、框選、Zoom/Pan、Zoom Fit 及畫布順序無 Regression |
| AC-32 | 既有 439 Product Tests / 33 Pages Tests 全部保留通過，新增具實質斷言的回歸測試 |
| AC-33 | 真實 Chromium WebGL 驗證 DPR 1/2，包含文字/數值提交、錯誤、選取切換及 Resize；提供實際結果，不以 mock 代替 |
| AC-34 | PRD 更新實際完成範圍；ARCH 僅必要責任邊界更新；不修改歷史 Frozen Spec |

## 6. 範圍限制
不新增/刪除 Object 或 Layer、不提供 Reorder UI、批次編輯、Canvas Drag Move、Undo/Redo、Save/Load、Environment Settings UI、Dimension、Constraint、產品容差。不得改 Core 正式契約、依賴方向、數值精度、CI/Publisher、Actions pins 或 lockfile。若發現必須修改 Core 契約的阻擋問題，停止該部分並回報，不擅自放寬。NRV 仍須在 Constraint Engine 前完成。

## 7. 驗證與交付
前置驗證 Node/npm、GitHub/npm Registry 連線、clean worktree、main baseline、遠端分支及 Frozen Spec SHA-256。從核准 Spec Commit 取出原始文件，PR 保留完全一致 bytes。執行 npm ci、npm run verify、python3 -B -m unittest discover -s .github/pages、git diff --check；保留原始結果。PR 精簡提供變更範圍、AC 對應測試、實際瀏覽器證據、限制及未完成項目，不聲稱未執行的驗證。不得自行 Merge 或手動部署。

## 8. V3.2 Stage D（交付驗收，非產品程式修改）
保持 PAGES_AUTH_MODE=task-pattern、PAGES_ACTIVATED=true，TASK-013 分支不得加入 PAGES_TASK_BRANCHES。核對同庫 PR、CI exact head artifact、自動 Preview、version.json/manifest/readiness、人工驗收及 Merge 後 Production/Cleanup。若自然發生修正 commit，驗證新 head 自動更新；不為測試製造 commit 或額外 PR。若失敗回報，不擅自改 Variable、手動發布或放寬安全契約。既有 Reconcile Pages 啟動異常與安全稽核限制繼續追蹤。V3.2 正式結案需 Stage D 證據。
