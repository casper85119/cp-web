# TASK-009F — Integration / Regression

- 規格版本：1.0.0 Frozen / Pending Human Approval
- Baseline：`866f0a201e1f0713a34437d9c0f497f39a21c849`（PR #16 已合併；CI 52474953464、Deploy 52474953254 success；336 tests / 18 files）
- Workflow V3；Level 3；本檔為本任務唯一詳細規格。人工核准前不得開發。既有正式契約仍有效；衝突停止相關工作並回報。
- 目標：完成 Object Model 集合候選、集合查詢與 A～E 整合回歸，不建立完整 Footprint Document 或交易系統。

## Required Reading

以 Baseline 核對 AGENTS.md（完整，含授權及驗證）、PRD.md Object/Locked/Reference/交易及 TASK-009 進度、ARCHITECTURE.md 模組責任/依賴/候選與交易/測試、OBJECT_MODEL_SPEC.md §7～9、§11～12 集合相關、§15～18 更新/來源/鎖/引用/NRV；NUMERICAL_SPEC.md 完整（既有 AGENTS 數值任務要求）。其餘歷史按相依性查閱。核對根與相關 workspace manifest、lockfile、TS/ESLint/Vitest 設定；domain-model object/collection-validation.ts、object-id.ts、names.ts、standard-object.ts、land.ts、component-reference.ts；application-core provenance.ts、snapshot.ts、object-properties.ts、standard-object.ts、land.ts、land-geometry.ts、geometry-input.ts、component-reference.ts、公開入口及相關測試。無須重新分析無關歷史。若 main 已變更，停止並回報，不自行換基準。

## User Decisions（已確認）

| ID | 結果 |
|---|---|
| OBJ-D17-F1 B | Immutable Collection，查詢、候選新增、移除、更新 |
| OBJ-D11-F1 A | Land 任一 Layer locked 時拒絕刪除 Land；父 locked 同樣拒絕 |
| OBJ-D17-F2 A | 空集合合法，允許刪除最後一個 Object |

沿用 OBJ-D17-A1～3、D09、D07、D08-E1～3、D11、D14：Object ID 跨四類唯一；Layer ID 跨所有 Land 唯一；兩命名空間獨立；非空 Pin Number 按 Lead/Land 分組唯一，空字串不占用，大小寫及前導零精確；Name 重複合法；Hidden/Locked 不豁免唯一性。合法歷史快照不代表有替換權。Reference 不自動重連，重建應用新 ID；歷史 ID 重用防護尚未實作。

## Technical Decisions（委託）

### TD-F01 Collection

domain-model 新增 readonly `ObjectCollection { readonly objects: readonly FootprintObject[] }`，不含文件 ID、版本、選取、歷史、索引或衍生資料。application-core 負責 factory、私有 WeakSet 來源驗證及候選操作。`createObjectCollection(objects: readonly FootprintObject[]): ObjectCollection`、`assertObjectCollection(value: unknown): asserts value is ObjectCollection`。使用既有 arraySnapshot 密集自有可列舉資料索引檢查，不執行 getter/iterator、不修改或 freeze 呼叫者陣列。先驗所有 Entity provenance，再驗集合一致性；Land layers 來源沿用既有保證並可重驗。重用 009A 三個 Validator，傳入內部密集陣列；Pin 分兩組。禁止額外欄位、外部仿造 Collection、JSON/spread/frozen fake。回傳凍結 Collection 與新凍結陣列，合法 Entity 共用。空集合合法。查找線性即可，不建立公開 Map 或快取；不承諾效能門檻。

### TD-F02 候選新增、移除、查詢

application-core 公開：
- `findCollectionObject(collection: ObjectCollection, id: ObjectId): FootprintObject | undefined`
- `addCollectionObject(collection: ObjectCollection, object: FootprintObject): ObjectCollection`
- `removeCollectionObject(collection: ObjectCollection, id: ObjectId): ObjectCollection`
- `updateCollectionObject(collection: ObjectCollection, id: ObjectId, operation: CollectionObjectOperation): ObjectCollection`

先驗 Collection 來源；ID 用 createObjectId 正規化，合法未找到查詢回 undefined，修改/移除拋 RangeError。新增驗 Entity provenance 及完整候選集合；可新增本身 locked 的合法 Entity；重複 ID 即使同實例也拒絕。新增尾端、移除保留相對順序、更新保留索引。移除先驗目標，Object locked 或 Land 任一 layer.locked 拒絕（含主層、隱藏層）；不強制刪除。刪除最後一項合法。Collection factory 可建立任意當下合法快照，並非從舊集合提交的授權；不可將它當作正式狀態替換 API。

### TD-F03 受控語意更新

`CollectionObjectOperation` 為 application-core 公開 readonly discriminated union，判別欄位 `kind`，每個 variant 對應以下既有 API，欄位如表（不含 collection/object/id；layerId 是層目標）：

| kind | 欄位 | 委派 |
|---|---|---|
| renameObject | name:string | renameObject |
| setObjectVisible | visible:boolean | setObjectVisible |
| setObjectLocked | locked:boolean | setObjectLocked |
| setLeadPinNumber | pinNumber:string | setLeadPinNumber |
| setLandPinNumber | pinNumber:string | setLandPinNumber |
| setObjectPosition | position:Point2D | setObjectPosition（Standard） |
| setObjectRotation | rotation:DecimalValue | setObjectRotation（Standard） |
| resizeObject | parameters:Shape['parameters'], anchor?:ResizeAnchor\|undefined | resizeObject（Standard） |
| setLandPosition | position:Point2D | setLandPosition |
| setLandRotation | rotation:DecimalValue | setLandRotation |
| addPadstackLayer | layer:PadstackLayer | addPadstackLayer |
| removePadstackLayer | layerId:PadstackLayerId | removePadstackLayer |
| reorderPadstackLayers | ids:readonly PadstackLayerId[] | reorderPadstackLayers |
| setPadstackLayerType | layerId:PadstackLayerId, type:LayerType | setPadstackLayerType |
| setPadstackLayerVisible | layerId:PadstackLayerId, visible:boolean | setPadstackLayerVisible |
| setPadstackLayerLocked | layerId:PadstackLayerId, locked:boolean | setPadstackLayerLocked |
| setPadstackLayerLocalPosition | layerId:PadstackLayerId, position:Point2D | setPadstackLayerLocalPosition |
| setPadstackLayerLocalRotation | layerId:PadstackLayerId, rotation:DecimalValue | setPadstackLayerLocalRotation |
| resizePadstackLayer | layerId:PadstackLayerId, parameters:Shape['parameters'], anchor?:ResizeAnchor\|undefined | resizePadstackLayer |

操作外層以既有 snapshot 原則驗嚴格自有可列舉資料描述符；先安全讀取 kind descriptor，再驗完整 variant，不執行 getter、不重讀外部值；未知/額外/繼承正式欄位、symbol、非法 optional null 拒絕；anchor undefined 沿用既有預設。巢狀值交既有 API 快照及驗證。不得接受任意 replacement、callback、patch、外部同 ID 候選、公開 register、批次或通用交易 API。目標取自 Collection，類別不符 TypeError。既有 API 的輸入/幾何/鎖/精確 no-op 順序與錯誤不變；不得自行重寫鎖或數值判準。合法 no-op 回原 Collection；實質變更驗完整集合後才登記新 Collection。單一候選 Entity 已登記不代表集合提交；失敗不暴露新集合，不修改原始資料。解鎖後另行合法操作允許，不能以同一操作隱式解鎖。

### TD-F04 集合引用

公開 `resolveCollectionLocalComponent(collection: ObjectCollection, reference: ComponentReference): CollectionComponentReferenceResolution` 與 `resolveCollectionWorldComponent` 同簽章。新結果型別為既有 ComponentReferenceResolution 聯合 readonly `{status:'invalid',reason:'object-not-found'}`，不改既有單物件 failure union。先 assert collection，再 createComponentReference 完整驗證，依正規化 objectId 查找；不存在回 frozen invalid object-not-found，存在委派既有 local/world resolver。不得自動重連、掃描替代目標或以名稱/Pin/索引查找；不做全集合世界投影。Hidden/Locked 可查。原始數值錯誤傳出，local 成功不保證 world 成功。舊集合仍可解析其自身資料；新集合移除目標後失效。歷史 ID 重用未防護，不保證任意重用 ID 的引用失效；新建應提供新 ID。

### TD-F05 不可變性與錯誤

Collection 與陣列 freeze，未變 Entity/Layer/Shape 共用；成功更新只替換目標；no-op 回原實例。TypeError：非法來源、結構、UUID、操作種類/目標類別、非法 reference；RangeError：合法未找到的修改目標、重複 ID/Pin、鎖定、既有幾何限制。既有錯誤原樣傳出，不 catch-all。所有操作先驗來源，再驗外層輸入/ID，再查目標、委派既有 API、驗候選集合；不要求跨不同錯誤類別的額外全域排序。不得新增全域 ID registry、歷史追蹤、數值容差或正式狀態管理。

### TD-F06 模組與回歸

新增 domain-model/src/object-collection.ts、application-core/src/object-collection.ts（必要時拆 operation dispatch 私有檔）；公開入口匯出明確 API，沿用現有依賴方向。無新 workspace/第三方依賴/geometry-core 修改。不得讓 domain-model、renderer、constraint-engine 或 file-format 反向依賴 application-core。Node/Vite consumer 與 TS readonly/union 負向型別測試；架構測試保留。保留 336 基準測試有效覆蓋。補 FINDING-009E-01/02：Outline、Board 連續 rename/move/rotate/resize/flags 引用穩定；Land 次層 Oblong 雙軸、DShape 四方向及非軸向旋轉的獨立幾何期望，沿用既有測試專用精度判準（非產品容差）。回歸 Drill 主層改 Bottom 並 reorder、八層上限、父90°偏移、主層固定左側補償、鎖定次層阻擋父移動、刪層新 ID 重建、偽造 PlacedShape、數值錯誤傳遞。NRV-009D-01 不解決、不擴大數值契約。

### TD-F07 文件與 Workflow V3

本檔人工確認後原樣納入 docs/tasks/TASK-009F.md（不得自行改規格；實作證據放 PR）。AGENTS.md 同步 V3：共通規範必讀，任務指定相依章節，數值任務仍讀 NUMERICAL_SPEC；風險分級 L1 輕量/L2 標準/L3 完整；產品決策人工、一般技術 ChatGPT、Codex 實作、獨立審查、人工 merge；PR 精簡證據，不重貼規格。更新舊子任務禁止提前 F 的時效性文字，不放寬其他授權。OBJECT_MODEL_SPEC 1.0.0 §19 僅長期集合契約及本檔連結；PRD 0.12.0 產品行為；ARCHITECTURE 0.11.0 Draft 模組責任與依賴；E 已合併，F 分支已實作/待審查與 merge，不宣稱已合併。保留歷史決策及 TBD；NUMERICAL_SPEC 0.4.1 不改。1.0.0 表示 TASK-009 已確認範圍凍結，不表示所有未來 Object 功能完成。無全歷史文件重構。

## Acceptance Criteria

| ID | 驗收證據 |
|---|---|
| AC-009F-01 | 空集合及四類混合集合建立、readonly/freeze、原陣列不修改 |
| AC-009F-02 | 密集陣列 descriptor、稀疏/額外/symbol/getter/inherited 拒絕且 getter 不執行 |
| AC-009F-03 | 非正式 Entity、偽造 Collection、spread/JSON/frozen fake 拒絕 |
| AC-009F-04 | Object ID 跨類重複、同實例重複拒絕；所有 Entity 先驗來源 |
| AC-009F-05 | 跨 Land Layer ID 重複拒絕；Object/Layer 同字串合法 |
| AC-009F-06 | Lead/Land 各自非空 Pin 唯一；跨類相同、空、01/1、大小寫不同合法 |
| AC-009F-07 | 重名合法；Hidden/Locked 不豁免唯一性 |
| AC-009F-08 | 查詢 UUID 正規化、缺少 undefined、非法 TypeError |
| AC-009F-09 | 新增尾端、可新增 locked、衝突拒絕、原集合不變 |
| AC-009F-10 | 移除保持順序、最後一項可刪、缺少 RangeError |
| AC-009F-11 | Locked Standard/Land 拒絕刪除；任一 locked layer（主/次/hidden）拒絕 Land 刪除 |
| AC-009F-12 | 解鎖後合法刪除；Visible 不影響刪除權 |
| AC-009F-13 | 19 種語意操作各有成功委派案例；正確 kind 與目標 ID |
| AC-009F-14 | 操作 descriptor/unknown/extra/inherited/getter/optional 驗證及錯誤類別 |
| AC-009F-15 | 不允許任意同 ID replacement/callback/patch；無公開 register |
| AC-009F-16 | 更新 Pin 衝突及跨 Land 新增 Layer ID 衝突原子拒絕 |
| AC-009F-17 | 鎖定、父子鎖、主層位置、shape kind/axis/direction 及既有幾何限制不被繞過 |
| AC-009F-18 | 合法 no-op 原集合；受保護同值操作仍拒絕；失敗原快照不變 |
| AC-009F-19 | 成功只替換目標，保留索引及其他 Entity/Layer/Shape sharing |
| AC-009F-20 | 集合引用先驗來源與完整 reference；缺 Object 回 frozen object-not-found |
| AC-009F-21 | kind/layer/component 失效沿用 009E，無自動重連 |
| AC-009F-22 | local/world 解析正確，Hidden/Locked 可查，不投影無關物件 |
| AC-009F-23 | local 有效 world 數值失敗原錯誤傳出；無效身分不投影 |
| AC-009F-24 | 舊/新集合引用生命週期；刪除與新 ID 重建不繼承引用 |
| AC-009F-25 | Outline/Board 連續操作引用穩定（FINDING-009E-01） |
| AC-009F-26 | Land 次層 Oblong 雙軸、DShape 四方向、非軸向旋轉（FINDING-009E-02） |
| AC-009F-27 | Drill 主層改 Bottom/reorder ID 不變、八層容量拒絕 |
| AC-009F-28 | 父(10,20)旋轉90°偏移(.15,0)→(10,20.15)；主層寬4→6固定左側 X10→11、次層.5→11.5 |
| AC-009F-29 | 鎖定次層阻擋父幾何變更；偽造 PlacedShape 拒絕；原數值防護回歸 |
| AC-009F-30 | 公開型別 readonly、操作 union、Node/Vite consumer、依賴方向無變更 |
| AC-009F-31 | 336 基準測試有效覆蓋保留；npm ci、npm run verify、git diff --check 通過 |
| AC-009F-32 | 文件版本/狀態/V3/NRV 正確；PR 提供 AC 對應測試與 CI；獨立審查及人工 merge 待實際完成 |

## Deferred / 禁止範圍

完整 Footprint Document、目前狀態 Store、正式提交權限、Command/Transaction、批次更新/交換 Pin、Undo/Redo、歷史 ID 重用防護、Copy/Paste/映射、Dimension 刪除政策、Feature Reference、Constraint、Renderer/UI、File Format、整體 Land Resize、產品數值容差。不得建立占位 API。未來正式交易須驗最終候選並符合 CON-002～008。Numerical Robustness Validation 必須先於 Constraint Engine；NRV-009D-01 保留。

## Delivery / Review

人工核准後，將本檔提供 Codex 或放任務分支，確認內容一致再以短 Prompt 授權。依 AGENTS 建獨立分支/Commit/PR，不 merge。PR 僅回報 Baseline/Head、摘要、AC→測試位置（可分組）、本機與 CI 證據、偏差/限制、未完成項目，不複製本檔。獨立審查核對指定 SHA、差異、測試及 CI 原始 log；Finding 導向回報。遇產品衝突、重大架構取捨或須改數值契約停止相關實作並回報。
