# TASK-011 — Editor State Foundation

- Status: Frozen specification / pending Product Owner approval
- Workflow: Development Workflow V3; Risk: L3
- Implementation baseline: `77b25af64a6dc6c8a41b2e0df749fa9e99626954`
- Approved prerequisite: TASK-010 PR #18 merged; main CI 389 tests passed. Human browser acceptance record not supplied.
- Repository destination: `docs/tasks/TASK-011.md` (after approval, preserve this file verbatim).

## 1. Objective and scope

建立 Web 工作階段的唯一正式 ObjectCollection 更新入口，協調候選資料、選取、投影及 Renderer，為後續 Editor 功能提供基礎。保留 Demo 0.1 的唯讀操作介面；不新增正式 Property Editor、建立/刪除工具、Hit Test 或拖曳編輯。以測試及開發驗證 harness 驗證更新入口，不在正式 Demo 暴露測試操作或故障注入。

## 2. User Decisions

| ID | Choice | Contract |
|---|---|---|
| EDIT-D01 | A | 成功編輯保留仍存在的選取 ID，從新資料解析屬性及高亮。 |
| EDIT-D02 | B | 刪除選取 Layer 而 Land 仍存在，改選該 Land。 |
| EDIT-D03 | A | 核心更新或候選幾何投影失敗，拒絕整次編輯，保留原資料、畫面、選取及 Dirty，顯示錯誤。 |
| EDIT-D04 | B | Dirty 時切換不同 Sample 必須確認；取消保留原狀，確認捨棄後切換。 |
| EDIT-D05 | A | 編輯成功保留 Pan/Zoom，不自動 Fit。 |
| EDIT-D06 | A | 刪除選取 Object（含選取其 Layer）清除選取，顯示 No selection。 |
| EDIT-D07 | A | Dirty 為黏滯旗標，手動恢復原值仍 Dirty，直到捨棄或未來儲存。 |
| EDIT-D08 | A | 正式幾何合法但目前 Camera 無法繪製時拒絕編輯，保留 Camera，提示調整視角後重試。 |

## 3. Technical Decisions

### TD-EDIT-01 — Ownership
apps/web 持有單一工作階段狀態；React 只訂閱/呈現同一已接受快照。純狀態轉換及協調器可在 Node 測試。不得將 UI、Camera、Pixi 或顯示限制移入 application-core。不得新增 workspace、第三方狀態管理依賴或全域 Command Bus。沿用公開入口及既有依賴方向。內部命名與檔案拆分由實作者決定。

### TD-EDIT-02 — Snapshot
已接受狀態包含 Sample、正式 ObjectCollection、其衍生 rows/items、Selection ID、Dirty；錯誤及 Renderer readiness 屬工作階段狀態。正式資料仍由既有 Factory/Collection API 產生；不得複製成可變模型或由 Renderer 回寫。初始 Sample 投影失敗沿用 TASK-010 可恢復錯誤狀態，不偽造空集合。所有 UI 讀取同一版本；衍生資料不得作為第二正式來源。

### TD-EDIT-03 — Dispatch
提供單一同步操作協調入口，支援 addCollectionObject、removeCollectionObject、updateCollectionObject（完整既有 19 種 CollectionObjectOperation）。重用正式 API、型別、驗證、鎖定、ID 正規化及精確 No-op；不得提供任意 replacement、patch、callback 或 batch。先取得最新已接受狀態，不使用 React stale closure；連續操作依序處理，不在 React render/reducer 或可重播 updater 內執行 Renderer 副作用。拒絕 reentrant 或未就緒的編輯，明確回報，不排隊延遲提交。合法 No-op 保留原集合、投影、選取、Camera、Dirty，不重繪；清除先前操作錯誤。不得以 No-op 跳過核心驗證。

### TD-EDIT-04 — Selection
僅保存 Object ID 與 optional Layer ID，不保存 Row/Entity。從最新 rows 解析 Property Viewer，Renderer 使用同一 target。仍存在則保留；Layer 消失且父 Land 存在則選父；父 Object 消失則清除。非選取目標變更不影響選取；無選取時不自動選新物件。Hidden 可選但無高亮，Locked 正常高亮，沿用 TASK-010。Layer type/reorder 不改選取身份。

### TD-EDIT-05 — Candidate acceptance
順序：正式 API 產生候選 → 精確 No-op 判定 → 選取協調 → project(candidate) → 以目前有效 Camera 準備完整繪製指令（含 bounds、lines、arcs、highlight、必要 grid/viewport 檢查）→ Renderer 接受準備結果 → 發布同一候選快照。沿用 renderer-2d 的 box/commands 等純函式，不能只驗 bounds 或以預設 Camera 代替實際 Camera。準備不得改動現有 Graphics、Camera、場景或正式狀態；使用同一準備結果繪製，避免驗證與繪製路徑分歧。候選準備與接受須在同一同步邊界；若 viewport/camera/renderer generation 已變更，拒絕過期準備結果或重新準備，不得提交過期結果。Renderer 未初始化、已 dispose、零尺寸或 pending fit 尚無有效 Camera 時拒絕編輯。只驗有效可見幾何，Hidden 正式資料仍經核心驗證；顯示 Hidden 時重新驗證。顯示限制不是產品幾何容差。可預見投影錯誤不得走既有 fatal dispose 路徑；回報原始原因及適用的調整視角提示。

### TD-EDIT-06 — Renderer lifecycle
同一 Sample 的正常編輯在既有 Pixi Application/Canvas/Context 更新 items、boxes、selection；不重新 mount、不重新 Fit、不變更 Camera，不增加監聽器。可使用暫存 Graphics 建立候選畫面，成功才替換，失敗清理暫存資源；避免先 clear 舊 Graphics 再執行可能失敗的候選準備。維持按需繪製。更新後 Zoom Fit 使用最新有效可見 bounds；空集合仍可顯示 grid/axes，沿用既有空場景 Fit 行為。正常 resize、DPR、pan、zoom、selection 行為不得退化。切換 Sample 保留既有重新掛載及初始 Fit 行為。

### TD-EDIT-07 — Dirty and Sample switch
初始有效 Sample 為 clean。每次接受不同 Collection 實例後 Dirty=true（含 Visible/Locked）；No-op、失敗、選取、Camera 不改旗標。手動恢復原值仍 Dirty。不引入深層比較、儲存、歷史或 beforeunload 新政策。選同一 Sample 不重置、不提示；不同 Sample 且 Dirty 使用明確確認（可用原生 confirm）；取消保留原資料、選取、Camera、Dirty、下拉選項及既有錯誤。確認後捨棄舊工作階段，重新建立目標 Sample、清除選取、Dirty=false、初始 Fit；目標載入失敗沿用 TASK-010 錯誤場景及切換恢復能力，不復活已確認捨棄的資料。

### TD-EDIT-08 — Error boundaries
區分 operation rejection 與 fatal renderer/environment failure。前者保留已接受狀態及畫面；後者（WebGL context lost、GPU/DOM/資源故障等）不能保證舊像素可見，必須顯示明確錯誤、停止接受編輯、清理失效資源，不偽稱成功。候選尚未接受時保留舊正式快照；已接受後的外部故障不回滾正式資料。保留已接受 rows/selection/dirty，清除失效 cursor/status。切換 Sample 可恢復，仍遵守 Dirty 確認。舊非同步初始化或 callback 不得覆寫新工作階段；維持 StrictMode、AbortSignal、dispose idempotence 與資源清理。GPU 原子交易、context restore 自動重建不在本次保證範圍。

### TD-EDIT-09 — Verification and documentation
保留 389 項基準測試，新增 Node Vitest 純狀態、協調及 Renderer preparation 測試，並以實際瀏覽器驗證同一 Canvas 更新、Camera 保留、拒絕候選、Dirty 確認及資源生命週期。測試 harness 必須呼叫正式入口，不以 mock 成功取代全部真實投影驗證；可注入外部故障驗證錯誤邊界。不得將測試 harness 或 debug controls 放入正式產品入口。更新 PRD、ARCHITECTURE 的已實作/預計區分及版本紀錄，保留既有正式規格與 NRV 追蹤；不改 NUMERICAL_SPEC、OBJECT_MODEL_SPEC 的產品契約。AGENTS 若無衝突不需重寫。PR 依 V3 提供精簡驗證證據及瀏覽器環境、步驟、結果、限制。

## 4. Acceptance Criteria

| ID | Verification |
|---|---|
| AC-011-01 | main baseline、Frozen Spec、既有公開入口與依賴方向一致。 |
| AC-011-02 | 無新 workspace/依賴；核心正式資料契約不變。 |
| AC-011-03 | 初始 Sample 使用正式 Factory，clean、無選取。 |
| AC-011-04 | 單一入口委派 add/remove/update，覆蓋 19 種 operation 的 dispatch（可參數化）。 |
| AC-011-05 | 非法輸入、重複 ID/Pin、Locked 拒絕沿用核心驗證。 |
| AC-011-06 | 成功更新使用新集合；未變動 Entity 共享，舊快照不變。 |
| AC-011-07 | No-op 保留原集合及投影身份、Dirty、選取、Camera，不重繪；Locked no-op 仍拒絕。 |
| AC-011-08 | 連續兩次操作使用最新已接受快照，不遺失第一筆修改。 |
| AC-011-09 | 更新 Name/Width/Position 後 Property Viewer、rows、畫布均反映同一新快照。 |
| AC-011-10 | Layer type/reorder 保留 ID 選取，無舊 Row。 |
| AC-011-11 | 刪除選取非主 Layer 改選 Land；刪除非選取 Layer 不影響選取。 |
| AC-011-12 | 刪除選取 Object 或選取 Layer 所屬 Land 清除選取。 |
| AC-011-13 | 新增物件不自動選取；Hidden/Locked 高亮規則維持。 |
| AC-011-14 | 核心拒絕保留集合、rows/items、選取、Dirty、Camera、畫面。 |
| AC-011-15 | 世界幾何或 bounds 投影失敗同樣完整拒絕。 |
| AC-011-16 | 真實候選 bounds 可通過但 commands 在目前 Camera 失敗（例如 Arc budget），完整拒絕、不 dispose，調整視角後可重試。 |
| AC-011-17 | 候選準備不改舊 Graphics；使用同一準備結果接受，不重算成不同 Camera。 |
| AC-011-18 | 未就緒、零尺寸、disposed、過期 generation/reentrant 操作不提交。 |
| AC-011-19 | 成功編輯維持同一 Canvas/Pixi 實例、Camera、事件監聽，無自動 Fit。 |
| AC-011-20 | 編輯後手動 Fit 使用最新 bounds；刪除至空集合仍可操作。 |
| AC-011-21 | Hidden 極端幾何不新增顯示驗證；顯示時若不可繪製則拒絕。 |
| AC-011-22 | 實質修改含 Visible/Locked 標記 Dirty；選取、視角、失敗、No-op 不改旗標。 |
| AC-011-23 | 手動恢復原值仍 Dirty。 |
| AC-011-24 | 同 Sample 不重置；clean 切換不提示；Dirty 取消完整保留。 |
| AC-011-25 | Dirty 確認切換後重新建樣本、clean、無選取、初始 Fit。 |
| AC-011-26 | 目標 Sample 投影失敗仍可切換有效 Sample 恢復。 |
| AC-011-27 | 注入 Renderer fatal 故障：未接受候選不提交；已接受資料不因後續故障回滾；清理並阻止編輯。 |
| AC-011-28 | StrictMode、逾期初始化、切換、卸載不殘留 Canvas/監聽或舊 callback。 |
| AC-011-29 | TASK-010 pan/zoom/grid/selection/fit/resize/DPR 及錯誤恢復回歸。 |
| AC-011-30 | 實際瀏覽器驗證與可重現證據；正式 UI 無 debug 操作。 |
| AC-011-31 | npm ci、npm run verify、git diff --check 成功，389 基準測試不刪減；文件同步。 |
| AC-011-32 | 獨立審查、人工驗收、使用者 Merge、main CI 與部署確認後結案。 |

## 5. Deferred / limitations

正式編輯 UI、Hit Testing、建立刪除工具、拖曳、Preview、Undo/Redo、Command/Transaction framework、Constraint、持久化、多文件、歷史 ID 防護、GPU context restore、效能最佳化與極端數值改善均延後。NRV-009D-01 及 Numerical Robustness Validation 在 Constraint Engine 前完成的要求不變。Camera 依賴的編輯拒絕是 Demo 階段顯示限制，不得擴散到正式模型。TASK-011 不宣告 Demo 0.2 完成。

## 6. Workflow gate

人工核准本文件後才產出 Codex Prompt（方案 B）。Codex 核對 baseline、附件完整性、AGENTS、相關現行規格及環境；有衝突停止回報。不得自行修改 Frozen Spec 或產品決策。PR 不自動 Merge。獨立審查依 L3 檢查狀態一致性、投影接受邊界、生命週期及測試有效性；V3 品質追蹤記錄 Finding、文件一致性、回歸測試、審查輪數與可取得文字量代理指標，不宣稱未取得的實際 Token 用量。
