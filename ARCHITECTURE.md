# CP Web — 系統架構設計

- 版本：0.17.0（Draft，待人工審查）
- 日期：2026-12-31
- 需求基準：[PRD.md](PRD.md) 0.19.0、[Object Model](OBJECT_MODEL_SPEC.md) 1.0.0 §19、[核心數值規格](NUMERICAL_SPEC.md) 0.4.1；開發規範：[AGENTS.md](AGENTS.md)
- TASK-008 歷史規格基準：main，commit `c6228ac06cb2921d1df535c97a5697edf12147fd`
- TASK-009A Implementation Baseline：main `7ba353c28bb5954deed34e5c84f6fbb613d5bce4`，[OBJECT_MODEL_SPEC.md](OBJECT_MODEL_SPEC.md) 0.1.0。009A 已透過 PR #12 合併。
- TASK-009B Implementation Baseline：main `444e0df0dff4edf77e9c14700c938789922eb63d`，OBJECT_MODEL_SPEC.md 0.2.0 §15。009B 已經 PR #13 合併。
- TASK-009C Implementation Baseline：main `a6b42c668599ee663b2de074b9123303d64e49d2`，OBJECT_MODEL_SPEC.md 0.3.0 §16。009C 已合併。
- TASK-009D Implementation Baseline：main `9fe876034f497dd744372c12e6b8c50e4affd820`（PR #14），15 檔 259 項通過。009D 已合併。
- TASK-009E Implementation Baseline：main `ef24c73017716b62aa6e0c391991d78a75613822`（PR #15），16 檔 279/279 通過。

PRD 定義產品需求，NUMERICAL_SPEC 定義詳細數值與幾何行為，本文界定架構與模組責任，AGENTS 規範開發流程。

本文以「已實作」描述可由儲存庫確認的內容；「預計」描述目標架構及建議責任邊界；「TBD」表示尚須人工確認。本文不新增產品需求、不代表功能已完成，也不授權安裝套件或提前實作。若與 PRD 或 AGENTS 衝突，應停止相關設計並依 PRD 第 11 節確認。

## 1. 架構目標與原則

- 支援瀏覽器 EDA Footprint 繪製、尺寸約束、檢查、2D/3D 預覽、I/O 與 SPEC 自動建立。
- Domain Model 是正式業務資料的唯一可信來源；畫布、清單及場景皆為投影。
- 核心模型、幾何與約束不依賴瀏覽器、React、NestJS 或渲染函式庫，可獨立測試並供前後端共用。
- 重要資料修改經 Application Command，相關變更以一致的交易處理；驗證失敗不得留下部分修改。
- 高精度資料與顯示數值分離；外部資料與 AI 結果須經驗證。
- 依 PRD 第 8 節逐步驗證與實作，不為尚未確認的功能建立不必要抽象。

## 2. 目前實際架構（已實作）

根目錄 npm Workspaces 涵蓋 apps/*、packages/*，已建立 apps/web、packages/shared、packages/domain-model、packages/geometry-core、packages/application-core、packages/renderer-2d。

```text
cp-web/
├── .nvmrc
├── .github/workflows/ci.yml
├── .github/workflows/deploy.yml
├── AGENTS.md
├── PRD.md
├── package.json
├── package-lock.json
├── packages/{shared,domain-model,geometry-core,application-core,renderer-2d}/{src,tests}/
├── benchmarks/decimal.bench.ts
├── tests/smoke.test.ts
├── tests/poc/
└── apps/web/
    ├── package.json
    ├── index.html
    ├── vite.config.ts
    ├── eslint.config.js
    ├── tsconfig.json
    ├── tsconfig.app.json
    ├── tsconfig.node.json
    ├── public/
    └── src/
        ├── main.tsx
        ├── App.tsx
        ├── App.css
        ├── index.css
        └── assets/
```

- React 19、TypeScript 6、Vite 8、ESLint 10 已列入前端 manifest；此處描述宣告版本，非執行環境驗證。
- main.tsx 使用 createRoot 與 StrictMode 掛載 App；App.tsx 整合 Geometry Viewer 與單選 Property Editor。
- TypeScript 設定區分瀏覽器程式與 Node 建置設定，根 tsconfig 引用兩者；Vite base 為 /cp-web；ESLint 檢查 TS/TSX 與 React Hooks。
- 根目錄使用 Vitest 5 執行測試。根 dev/build 腳本委派前端；前端 build 為 tsc -b && vite build，另有 lint、preview，無 test 腳本。
- 專案使用 Node.js 24.x，根目錄 `package.json` 的 `engines.node` 與 `.nvmrc` 須保持一致。CI 從 `.nvmrc` 讀取主版本，本機可選用支援此檔案的版本管理工具。
- CI 在 main 驗證正式版本，在 PR 先驗合併結果，再驗精確 Head。deploy.yml 只從受信任 main 執行，啟用後依 GitHub API 驗證候選，序列化發布完整 GitHub Pages 網站。詳見下方發布架構。
- 已實作 @cp-web/application-core → @cp-web/geometry-core → @cp-web/domain-model → @cp-web/shared → decimal.js。上述四個核心 workspace 各以 exports 公開單一 TypeScript 入口，使用 Node 24 可直接移除的型別語法，供 Vite 與 TypeScript Bundler 模式使用。renderer-2d 另有兩個公開入口，@cp-web/renderer-2d 提供純函式，@cp-web/renderer-2d/browser 提供 PixiJS 瀏覽器整合。跨套件只可使用公開入口，禁止深層匯入，依賴方向維持 §2 所述邊界。apps/server、NestJS、Three.js、Playwright 尚未導入。

### TASK-012A 繪製順序與框選（TD-BOX-01～09）

scene.ts 將有效可見項目依 Board、Outline、Land、Lead 穩定排序。renderer-2d 對最後接受的正常閉合路徑反向點選、正向框選。Window 檢查全部頂點，Crossing 以線段與矩形的分離軸及填色射線判定，沿用精確 binary64 整數單位，不裁切物件或外擴輪廓。

左鍵捕捉保留起點命中、Frame、畫布位置、尺寸及 DPR。空白起點超過點擊門檻後只更新不攔截指標的 DOM 選框。取消或放開先清除暫態，放開時回傳每條正常路徑的比對結果。Web 核對完整可見序列，依 Alt 與方向聚合，再由共用 reducer 一次產生選取候選。無效空間判定循可恢復錯誤路徑，保留已接受畫面。物件移動、即時候選高亮及自動平移延後。

### TASK-012 命中與選取（TD-HIT-01～09）

renderer-2d 在同一 Canvas 追蹤主滑鼠指標，最大偏移超過 4 CSS px 或畫面失效即取消點擊。僅反向查詢最後成功繪製的正常路徑，跳過高亮。先以頂點包圍盒外擴 5 CSS px 篩選，再把有限 binary64 螢幕值換成 2⁻¹⁰⁷⁴ 單位的 BigInt，以內積、外積和射線穿越判斷閉合線段距離及填色內部。這只保留投影後精度。線性掃描尚未驗證大型場景效能。

Web 依連線序號、畫面有效性及最新可見投影驗證命中，之後才解析 Alt。selection.ts 保存凍結的有序 ID 集合，與清單共用選取規則。刪層時在最早受影響位置以父項取代相關選取。選取與單筆編輯共用同步 prepare、accept、publish 邊界，無變化即沿用原集合。未提供批次交易或空間索引。

### TASK-013B 清單快速控制

App.tsx 依 scene.ts 的有效狀態繪製圖示，自身值提供開關狀態。editor.ts 的 toggleFlag 核對世代與就緒狀態，依目標 ID 重取最新列，透過原 dispatch 提交專用命令，無須改選或建立另一份旗標。

### TASK-013A 畫布腳號

scene.ts 依可見幾何繪製順序投影同一集合的腳號，必要時另查隱藏主層的世界邊界。以 boundsCenter 取得 Decimal 中心，精確合併後才交由 renderer-2d 轉成螢幕座標。editor.ts 保存檢視開關，關閉時跳過腳號投影。開關及正式編輯共用畫面驗收流程。

瀏覽器端在修改畫面前檢查紋理尺寸並暫借 Pixi 文字紋理。獨立容器置於高亮之上，與命中路徑及 Fit 邊界分離。相機移動重用文字，解析度或投影替換時釋放舊文字。每個檢視管理自己的樣式，Pixi 管理共享資源池。

### TASK-013 屬性編輯

PropertyEditor.tsx 管理焦點事件與局部固定點。property.ts 分離暫存輸入與正式快照，提交時依工作階段、選取及 ID 重取最新欄位，使用 shared 解析新值。editor.ts 在改選或切換範例前同步結束輸入，所有正式更新沿用 TASK-011 dispatch 與 Renderer 接受流程。

### TASK-011 工作階段（TD-EDIT-01～09）

AddObject.tsx 使用原生模態對話框保存字串草稿。提交時 editor.ts 在同步交易內驗證世代與就緒狀態，creation.ts 使用最新同類名稱、安全 UUID 與公開 Factory 建立單筆候選。新增經 addCollectionObject 後以新物件 ID 單選，連同標籤及高亮由當前相機一次接受。更新及移除仍依既有選取協調規則處理。

apps/web 的 editor.ts 以同步 dispatch 委派公開集合操作。每次讀取最新快照，拒絕重入和未就緒的編輯。核心同值結果共用原投影。其餘候選依物件及層 ID 調整選取，再由 scene.ts 投影。React 透過 useSyncExternalStore 訂閱，從當前 rows 解析屬性。切換樣本時遞增世代，連線另以序號隔離 StrictMode 重掛載與逾期回呼。

renderer-2d 的 prepare 使用實際 Camera 和 viewport 產生邊界、格線、路徑與高亮。確認視圖有效才清除 Graphics 並使用該結果繪製。成功後更新 Fit 邊界並發布工作階段快照，Dirty 持續到確認捨棄。可預見的候選錯誤保留舊畫面。繪製故障或 context lost 則釋放資源、清空游標及狀態讀數，保留最後接受的快照。GPU 像素原子性、自動復原與通用交易框架仍未提供。

### TASK-010 顯示邊界（TD-V01～07）

Web 的 samples.ts 透過公開 Factory 建立唯讀集合。scene.ts 依正式 ID 和父子有效旗標建立清單，僅投影可見物件或單層的世界輪廓及解析邊界。初始樣本投影失敗時顯示錯誤並允許切換。切換樣本會重新掛載 Renderer。

@cp-web/renderer-2d 主入口提供 Node 可測的相機及指令。僅依賴 shared、domain-model、geometry-core 和 PixiJS 8.24.0。瀏覽器入口 ./browser 非同步初始化 WebGL，管理事件、ResizeObserver、DPR、畫布和資源。關閉自動更新，按需重繪。卸載時取消監聽並銷毀自己的實例，逾期初始化不得插入畫布。

顯示用 toRendererNumber() 單向轉換 Decimal，檢查非有限值及可辨識的退化。CSS 座標為 (ox + sx, oy − sy)，DPR 只調整緩衝。依有號掃掠分段，半徑 r 以 CSS px 計，每段弧度 t 使 r t² / 8 ≤ 0.5，超過 8192 段報錯。比例限制 0.01～100000 px/mm，格線每軸最多 512 條。以上只限制展示，無法偵測所有有限精度損失。NRV-009D-01 仍待驗證，Constraint Engine 前置要求不變。

geometry-core 也直接引用 shared。依 GEO-D01～15，domain-model 驗證並凍結 LineComponent、ArcComponent，arcComponent 僅收標準方向角。geometry-core 的 createArc 接受未正規化方向，提供點、向量、角度、量測、BoundingBox2D 和 Transform2D。世界包圍盒先轉換實際幾何再求極值，不能用局部包圍盒四角代替，也不調整 Position。GEO-004 的標準圖形重建與位置補償已實作，跨物件交易仍待 Application Core 實作。

核心公開入口接受結構型別。geometry-core 在執行時檢查種類並重用 domain-model 的建構函式取得不可變座標及 Component 快照。包圍盒與已儲存的 Transform 由幾何層檢查完整欄位。只有內部函式能假設收到已驗證資料。內部 exact.ts 集中中點和距離比較所需的有限十進位係數處理，正式值建構與 P40 捨入仍由 shared 負責。詳見 NUMERICAL_SPEC 的審查修正說明。

### 標準 Shape 與定位（TASK-008 已實作）

- domain-model 定義 Shape 聯合型別、各類 Parameters、DShapeDirection、ShapeComponentKey、ShapeComponent、Transform2D 和 PlacedShape，驗證參數欄位與正值。geometry-core 繼續從原入口匯出 Transform2D 型別並負責轉換運算。套件依賴方向不變。
- geometry-core 依 SHP-D01～25 生成固定局部輪廓，經正式 Line、Arc 建構與端點、鍵、順序、類型及範圍檢查後才回傳。Parameters 是重建來源。凍結的 Components 不可獨立編輯。內部 WeakMap 依 Shape 實例保存已驗證的衍生包圍盒，WeakSet 辨識已建立的 PlacedShape。兩者均留在模組內。複製或反序列化的物件須從參數及 Transform 重新建構。
- placeShape 組合局部 Shape 與定位快照。withPosition、withRotation 沿用原 Shape。worldComponents 依鍵轉換每條線與弧，shapeWorldBounds 對實際幾何求聯集。resizeShape 接受完整候選參數與可選局部 Anchor，驗證最終方向與尺寸後重建，補償位置，保持旋轉。dShapeFromPoints 以世界中心、角落推導參數，再使用相同的 DShape 工廠。
- 純函式僅傳回不可變候選資料。Land 世界幾何按需推導。集合內可依 ID 解析指定物件的引用。Dimension、Constraint、集中式提交、Undo / Redo、Preview 與 3D Renderer 尚未實作。

## 3. 預計 Monorepo 結構

以下是規劃，不是現有目錄；本次僅新增本文。

```text
cp-web/
├── apps/
│   ├── web/
│   └── server/
├── packages/
│   ├── domain-model/
│   ├── geometry-core/
│   ├── constraint-engine/
│   ├── application-core/
│   ├── interaction/
│   ├── renderer-2d/
│   ├── renderer-3d/
│   ├── file-format/
│   └── shared/
├── tests/
│   ├── integration/
│   └── e2e/
├── AGENTS.md
├── PRD.md
├── ARCHITECTURE.md
└── package.json
```

## 4. Module 職責與責任邊界（預計）

| Module | 職責 | 不負責 |
|---|---|---|
| apps/web | React 工作區、分頁、選單、Object List、Filter、屬性介面、狀態列；組裝核心與 Renderer、API 呼叫 | 自行求解約束或直接修改正式幾何 |
| apps/server | NestJS API、SPEC 解析服務與外部服務整合；重用核心驗證 | UI、場景狀態；未確認的儲存與權限設計 |
| domain-model | Footprint、Object、Component、Dimension、識別與關聯、正式屬性及結構不變條件 | UI 狀態、求解、檔案格式、歷史管理 |
| geometry-core | Line、Arc、Shape 幾何建立、量測、交點、距離、邊界等純運算與幾何驗證 | 使用者操作、約束策略、正式資料提交 |
| constraint-engine | 分析 Dimension 關聯、受影響物件、求解候選變更與衝突診斷 | UI、歷史管理、直接提交正式資料 |
| application-core | Use Case、Command、驗證協調、交易提交、Undo/Redo、提供一致的唯讀資料投影 | DOM、PixiJS、Three.js、外部 API 實作 |
| interaction | 選取、Hit Test 協調、操作模式、輸入與暫時預覽；將意圖交給 Command | 正式資料所有權、約束求解、具體渲染 |
| renderer-2d | PixiJS Adapter、2D 幾何與 Dimension 顯示、視角轉換、圖形快取與資源釋放 | 正式資料修改、業務選取規則 |
| renderer-3d | Three.js Adapter、3D 預覽與場景資源；依已確認規則投影模型 | 將場景 mesh 作為正式幾何；自行決定高度等規格 |
| file-format | 匯入匯出、格式解析、版本轉換、序列化及格式驗證 | 直接提交匯入資料、SPEC AI 推論 |
| shared | 無業務語意的共用型別、工具與必要數值基礎設施 | 成為任意模組的集合或反向依賴核心 |

Domain Model 的 Outline、Lead、Land、Board、Shape 持有、Layer、UUID v4、名稱、Pin Number、Visible / Locked 及 Component Reference 依 [Object Model](OBJECT_MODEL_SPEC.md)。群組與陣列仍 TBD。Dimension 約束參數與標註位置分離。可共用的 3D 純幾何邏輯應與 Three.js Adapter 分離，位置待生成規則確認。

TASK-009A 在 packages/domain-model/src/object 實作 ID、共同欄位、名稱生成、Pin Number 驗證及集合檢查，由 src/index.ts 匯出並對應現有 Shape 種類。domain-model 僅依賴 shared，不反向引用 geometry-core。Factory 建立 readonly 且凍結的快照。依 OBJ-D19-A8、A10，更新接受完整驗證的外部凍結資料。來源恰有 id、name、visible、locked 四個可列舉自有資料屬性。先驗來源和輸入，再檢查鎖定，合法 No-op 共用原實例，有變更則回傳新凍結候選。依 OBJ-D19-A9，既有名稱集合含非法值時整批拒絕。沿用 TypeError / RangeError。共同欄位合法性不保證正式 Entity 或交易提交合法，也不授予取代物件或繞過鎖定的權限。

009B 的 domain-model 擁有 Outline、Lead、Board、StandardObject 聯合與 Kind 映射。geometry-core 的 assertPlacedShape 重用私有 WeakSet。application-core 負責扁平輸入、Factory、Object 私有 WeakSet、assertStandardObject、專用更新與精確 No-op。合法外部 Common Fields 不取得 Entity 資格。集合候選見 §19，交易授權與提交延後。

009E 依 OBJECT_MODEL_SPEC §18 在 domain-model/src/component-reference.ts 定義唯讀引用、描述符快照、UUID 正規化及身分比較。application-core/src/component-reference.ts 先驗正式 Entity，再驗引用，依 Object ID、類別、Layer ID、局部 Key 解析單一快照。局部解析共用 ShapeComponent。世界解析先確認局部身分，才使用 worldComponents 或 getPadstackLayerWorldComponents 投影完整輪廓，其他元件失敗也會傳出原始錯誤。無集合權威、快取或自動重連。

009F 的 domain-model/src/object-collection.ts 定義唯讀 ObjectCollection。application-core/src/object-collection.ts 以私有 WeakSet 驗證來源，先驗所有 Entity，再重用 009A 驗證器檢查物件、跨 Land 圖層及分組腳號。collection-operation.ts 依描述符擷取操作，對集合內目標委派既有 API。實質變更通過整體檢查後才凍結並登記新集合。候選不持有權威狀態或交易權限。引用依正規化 ID 線性查找，只委派命中目標給 009E。

domain-model、renderer、constraint-engine、file-format 均不得反向依賴 application-core。若須共享解析能力，由後續架構規格決定。

NRV-009D-01：Constraint Engine 正式開發前須在 Numerical Robustness Validation 分別檢驗 Land Position、Land Rotation、Primary Resize 對次層世界中心實際位移的影響，並確認極端 Factory 快照的舊世界投影無效時如何修復資料。此追蹤不阻擋 009E。P40 相對誤差與旋轉相消判準僅為暫時防護，不作產品容差。

009D 將 StandardObjectByKind 移入 domain-model/src/standard-object.ts，land.ts 直接引用該型別。application-core 的 index.ts 僅組裝公開入口，standard-object.ts 和 object-properties.ts 分管標準物件與共用屬性。land-geometry.ts 負責世界查詢、依 ID 編輯與父子鎖，透過 land.ts 共用既有登記。geometry-input.ts 共用描述符快照及精確比較，無新增套件依賴。

geometry-core/src/placement.ts 提供 composeTransforms、assertLocalPositionMove 及 resizeShapeAtParentTransform，與 resizeShape 共用 planResize、translate、checkMove。主層原始補償量依合成角度旋轉一次，次層另用世界中心差檢查。直接設定次層局部位置時，先精確驗證局部差值，再按父角投影，使用同一防護比較兩次合成的中心差。軸向精確加法、P40 相對誤差平方及雙軸相消尺度只作暫時防護，產品容差仍待確認。極端局部資料可能無法投影。詳見 OBJECT_MODEL_SPEC §17。

009C 在 domain-model/src/land.ts 定義 LayerType、PadstackLayer、Land、ObjectByKind、FootprintObject。application-core/src/index.ts 為唯一入口，共用屬性按正式 kind 映射。provenance.ts 用同一私有 WeakSet 辨識四種 Object，再按 kind 區分 Land 和 StandardObject，標準物件幾何 API 不接受 Land。land.ts 管理獨立 Layer WeakSet、Factory、結構和旗標更新。snapshot.ts 逐層擷取資料描述符及密集陣列，不讀取外部存取器。

Land 持有世界 Transform2D，Layer 僅持有局部 PlacedShape。沿用 transform2D 與 placeShape，不保存衍生世界幾何。Layer 更新經 Land 與正規化 Layer ID，完整 ID permutation 排序只改陣列順序，主層仍由 primaryLayerId 識別。驗來源、輸入、目標及結構後才檢查鎖定，再決定共用原實例或凍結並登記新候選。只重建變動節點。來源資格不授予交易提交或集合替換權。

## 5. 依賴方向（預計）

下表為建議允許的直接內部依賴上限，不要求每個依賴都實作。箭頭表示 import 方向，非資料流。

| Module | 可依賴 |
|---|---|
| shared | 無 |
| domain-model | shared |
| geometry-core | domain-model、shared |
| constraint-engine | geometry-core、domain-model、shared |
| file-format | geometry-core、domain-model、shared |
| application-core | 009B～F 僅 geometry-core、domain-model、shared。constraint-engine、file-format 為後續規劃 |
| interaction | application-core、geometry-core、domain-model、shared |
| renderer-2d | geometry-core、domain-model、shared |
| renderer-3d | geometry-core、domain-model、shared |
| apps/web | 上述 packages（按需） |
| apps/server | application-core、file-format、constraint-engine、geometry-core、domain-model、shared |

禁止反向或循環依賴；packages 不依賴 apps，兩個 apps 不互相 import，兩個 Renderer 不互相依賴，核心不依賴 interaction 或 Renderer。interaction 不直接依賴具體 Renderer；由 web 組裝視角轉換與輸入介面。跨模組只透過公開介面，不跨越私有實作。共用契約應放在實際擁有該語意的下層模組，而非一律搬入 shared。前後端通訊契約與傳輸格式 TBD。

## 6. 使用者操作與資料流

009B 已實作的更新流程為來源驗證 → 輸入驗證（結構用自有資料描述符快照）→ 適用的幾何候選 → Locked → 精確 No-op → 沿用原實例或登記新凍結候選。候選合法不代表可取代同 ID 的物件。以下完整交易流程為規劃。


候選資料先通過單一資料與集合一致性驗證，再執行適用的幾何及約束檢查。Application Core 未來協調交易，只提交完整合法的最終候選，失敗保留原狀。Visible / Locked 是持久化資料，與 Filter、選取和視角狀態分離。

```mermaid
flowchart TD
    UI["React UI / Canvas 輸入"] --> I["Interaction：操作意圖"]
    I --> A["Application Command"]
    A --> C["Candidate State"]
    C --> G["Geometry / Constraint 驗證"]
    G --> V{"驗證成功？"}
    V -->|否| E["回報診斷，不提交"]
    V -->|是| D["Domain Model 一致提交"]
    D --> P["唯讀資料投影"]
    P --> R2["2D Renderer"]
    P --> R3["3D Renderer"]
    P --> L["Object List / 屬性介面"]
    D --> H["適用的交易歷史"]
```

圖中歷史只記錄成功且屬於歷史範圍的交易，與正式提交保持一致。選單、屬性編輯及清單也可直接送出 Command；畫布輸入先經 interaction 解讀。Renderer 以穩定識別對應圖形，收到提交結果後更新或重建投影，不反向寫入模型。Undo/Redo 走相同投影更新路徑。

中鍵 Pan 與游標中心 Zoom 只更新 View Transform（INT-002～003）。選取、hover、操作模式及未完成繪圖預覽屬操作或視圖狀態，原則上不改正式幾何。清單與畫布共用選取狀態；Filter 與分頁的作用範圍、持久化及歷史語意待確認。桌面滑鼠命中與選取已依 TASK-012、TASK-012A 實作。

## 7. 高精度數值與渲染邊界（預計）

- 依 NUM-D01～10，shared 封裝 DecimalValue、輸入與投影。domain-model 提供 EnvironmentSettings、Point2D、Vector2D 與長度換算。以萬分之一 mm 的整數倍率換算，正式值僅除法捨入，副值用 BigInt 餘數直接判斷中點。
- 不先用 Number 解析高精度輸入再轉 Decimal。file-format 依 SER-001 以十進位字串交換及保存 JSON 高精度幾何值，分開保留正式值與顯示資訊並驗證往返。完整 Schema 待定。若需相容高精度 JSON Number，評估 lossless-json。
- Local Components 與 Shape Parameters 以局部包圍盒中心為定位基準，透過 Object Transform 映射到 World。非對稱修改須同步重建中心與定位，保持參數、Component、Dimension 一致。World 到 Screen 的轉換獨立，Renderer 邊界才將正式數值轉為顯示用 Number，並套用視角轉換。顯示結果、像素、mesh 與快取不得回寫覆蓋正式資料。
- 指標位置可由視角反轉換產生候選輸入，再依 GEO-001 及後續確認的吸附與指標精度規則建立正式值；不得直接將畫布圖形的位置當作正式座標。
- 十進位運算不代表所有弧線、角度或交點皆可有限位精確表示；須確認中間運算精度、容差與捨入時機。
- Domain Model 以零件主單位保存正式長度。Geometry Core 與 Constraint Engine 使用主單位，遵循 GEO 的固定世界座標、局部中心與角度規則。UI 輸入位數不限制內部運算，互動容差與正式容差分離。
- Application Core 獨立驗證環境鎖定與 Save 條件，依 ENV-004～009 處理設定及歷史交易。

## 8. Dimension、Constraint Engine 與 Undo/Redo（預計）

依 DIM-001～004 分離目標、實測、副值、格式及 SPEC 來源。求解失敗不得覆寫目標或清空副值。Dimension 保存關聯 Object/Component 的識別與約束參數，顯示位置獨立。Linear Dimension 支援單物件尺寸及物件間距；Leader Dimension 對應 Arc 的半徑或直徑，細節遵循 PRD 3.2 的待確認事項。

修改流程：
1. Command 接收尺寸修改意圖，讀取當前模型及相關約束。
2. Constraint Engine 分析直接與間接關聯（例如 A-B 與 B-C），產生候選幾何變更及診斷。
3. Geometry Core 驗證候選幾何；Constraint Engine 檢查其他既有 Dimension 是否仍成立。
4. 成功才由 application-core 一致提交 Dimension 與所有受影響幾何；驗證失敗完整拒絕，不得部分提交。
5. 單次修改以同一交易完整還原與重做所有相關資料，包含定位、副值及顯示資訊（CON-007～008），並同步更新畫布與清單。

依 CON-002～006，P0 強制保持其他目標與約束及幾何合法性。依序優先固定中心、平移關聯物件、固定側邊、調整可變且未受約束的尺寸，必要改尺寸時優先維持外部總尺寸端點。無可接受解則拒絕並提示。同層依影響物件數、變更幅度及可重現順序選解。

欠約束、多解、過度約束、無解、鎖定物件、刪除引用及循環關聯須有測試與明確診斷；求解演算法、圖結構與同層量化及最終選擇方法仍 TBD。

Undo/Redo 的責任在 application-core，而非 Renderer。可評估差異紀錄、可逆 Command 或快照；尚不選定歷史資料結構。需保證重做不因重新求解而意外改變已確認結果。歷史上限、操作合併、失敗操作紀錄、分頁隔離、儲存與載入後的歷史處理仍待確認。重要 Command 從初期設計即考量交易邊界，即使完整 Undo/Redo 依 PRD Phase 3 實作。

## 9. SPEC 解析、I/O 與資料驗證（預計）

```mermaid
flowchart TD
    S["SPEC 上傳"] --> X["Server 解析服務"]
    X --> C["候選規格資料與診斷"]
    F["Footprint 匯入"] --> M["file-format 解析"]
    C --> T["規格映射與候選模型"]
    M --> T
    T --> V["結構、引用、數值、幾何與約束驗證"]
    V -->|未通過| Q["回報錯誤 / 修正候選"]
    Q --> V
    V -->|通過| A["Application Command"]
    A --> D["正式 Domain Model"]
    D --> O["file-format 匯出"]
```

SPEC 解析與外部 AI/OCR 整合預計由 server 負責；是否採用 AI Agent、支援格式、解析方法、信心度、來源追蹤及人工確認時機仍 TBD。候選資料與正式模型隔離；依 SER-002～003 保留原始數值、尾零及單位，解析不得套用 UI 位數截斷。超出輸入精度時的正式套用方式及診斷欄位待定。資料缺漏、矛盾、模糊或單位不明不得擅自補成正式尺寸。

驗證層次：file-format 檢查格式與版本；domain-model 檢查結構及引用；geometry-core 檢查幾何有效性；constraint-engine 檢查尺寸一致性；application-core 統一控制提交。SPEC 映射規則尚待確認，不等同 Footprint 檔案解析。前端不得信任未驗證的 API 結果；後端亦不得僅依賴前端驗證。匯出從正式模型讀取，不能從 Renderer 反推。格式版本、未知欄位、相容性、單位轉換及錯誤政策 TBD。

## 10. 測試策略

009F 的 object-collection.test.ts 整合 009A～E，涵蓋候選原子性、19 種委派、引用生命週期與獨立幾何期望。types.test.ts 驗證公開面及型別負例，根 consumer.mts 和 packages.test.ts 驗證 Node、Vite 及相依方向。

009D 使用 land-geometry.test.ts 的 D-N01～10 解析案例、極端位移、鎖定及歷史候選，並擴充公開面與 Consumer。

009C 以 land.test.ts 驗證 32 種組合、來源、陣列、旗標、排序與共用。land-types.test.ts 和 types.test.ts 檢查型別及公開面，consumer.mts 與 packages.test.ts 驗證 Node 24、Vite 及套件方向。

009B 依 OBJECT_MODEL_SPEC.md §15 驗收。application-core 的 entity.test.ts、types.test.ts 涵蓋 12 組建立、來源、描述符、七項更新、數值防護順序、Kind 映射與私有邊界。consumer.mts 保留 25.4 並驗證 Lead 操作。

009A 依 OBJECT_MODEL_SPEC.md §11～12 驗收。object.test.ts 涵蓋 UUID 品牌不可互換、名稱、Pin Number、Factory、不可變更新、鎖定及集合驗證。typecheck:test 檢查型別，consumer.mts 與 packages.test.ts 驗證 Node、Vite 及相依邊界。沿用 npm run verify，跨模組與交易回歸留待後續。

Vitest 在 Node 執行冒煙、PoC、核心與入口測試。型別檢查另行執行。

下表為後續測試規劃。

| 層級 | 建議工具 | 驗證重點 |
|---|---|---|
| Unit | Vitest | 模型引用、Line/Arc、Shape 組成、精度、約束衝突、Command 交易、I/O |
| Integration | Vitest / NestJS Testing | Command 至模型及投影、關聯尺寸修改與還原、匯入匯出 round-trip、SPEC 驗證、API |
| E2E | Playwright | 繪製、選取、Zoom、Object List、Dimension、Undo/Redo、匯入匯出與 SPEC |
| Regression | 上述工具 | 已確認的幾何輸入與預期結果、曾發生的錯誤、精度邊界 |
| Performance | PoC 後確認 | 大量 Object/Component、Hit Test、畫布更新、求解延遲、歷史記憶體 |

對應 PRD AC-001～013：模型及幾何對應 001/002；2D、清單、Zoom、Hit Test 對應 003～006；Dimension/Constraint 對應 007～009；歷史對應 010；I/O、3D、SPEC 對應 011～013。測試數值與效能門檻須在規格確認後制定，不自行假設。

GitHub Actions 的 `CI`（`.github/workflows/ci.yml`）在以 `main` 為目標的 PR、推送至 `main` 或手動觸發時執行。唯一的 `verify` 工作在 Ubuntu 上使用 Node.js 24，以根目錄 `package-lock.json` 作為 npm 快取依據，僅授予 `contents: read`，限時 15 分鐘。

首次安裝、鎖定檔更新後或需要乾淨安裝時，從根目錄執行 `npm ci`。開發完成後執行 `npm run verify`，依序執行 `npm run typecheck:test`（核心、全部測試與 Benchmark）、`npm run lint`（前端、核心、測試與 Benchmark）、`npm test`、`npm run build`。`verify` 不含安裝步驟，任一檢查失敗即停止並回傳非零結束碼。

CI 在 `npm ci` 後以獨立步驟執行各項檢查，項目與順序須和 `verify` 保持一致。本機驗證與 GitHub Actions 實際執行結果須分開回報。開發時另可用 `npm run test:watch` 監看變更。根目錄直接宣告 ESLint、@eslint/js、typescript-eslint 與 Vite 開發相依。核心依賴由 manifest 測試與 ESLint 檢查。核心僅允許向下的 ./ 靜態引用和各自授權的公開套件入口，禁止動態載入。核心 TypeScript 設定不載入 DOM。這些檢查未追蹤符號連結、間接載入或完整相依圖。完整整合測試與 E2E 待導入。

## 11. 待確認架構決策與技術風險

| TBD | 風險與後續確認 |
|---|---|
| P40 適用值域、誤差與分類容差 | 影響全部幾何與 I/O；尚須以代表性產品資料驗證 |
| 集合交易授權、引用生命週期、群組與陣列 | 影響引用穩定性、清單與批次操作；確認 PRD 3.1/3.5 |
| Dimension 類型、固定基準與求解演算法 | 多解、衝突、循環關聯；以小型案例 PoC 比較策略 |
| Undo/Redo 範圍及歷史管理 | 大量關聯物件造成記憶體或不完整還原；比較交易紀錄方式 |
| Hit Test、Zoom、Filter、鎖定 UI 整合、分頁及選取規則 | UI 與正式資料可能混淆；確認狀態歸屬及互動語意 |
| 3D 生成與資料來源 | 2D 資料不足以推導高度、材料；不可自行補值 |
| I/O 格式與版本 | 精度遺失、相容性；先定義格式及 round-trip 驗收 |
| SPEC 解析及人工確認 | AI 誤判、來源不明；候選隔離與驗證，不擅定解析規則 |
| 前後端資料所有權與同步 | 多文件、並行編輯、API、儲存、使用者及權限尚未定義；唯一可信來源原則不等同已決定伺服器或瀏覽器為持久化權威 |
| 效能及渲染資源 | 大量圖形、React 重繪、GPU 資源與求解延遲；評估批次更新、索引及資源生命週期 |
| 工具鏈及部署 | ESM/CJS、Workspace exports、瀏覽器/Node 相容性、後端部署與 PR 合併限制 需另行確認 |
| PRD 階段與交易設計 | Phase 2 已有 Dimension 修改、Phase 3 才完整 Undo/Redo；初期須預留一致交易邊界，具體階段驗收待人工確認 |

上述為未決事項及階段銜接風險，不視為新增需求。各項決策應經人工確認，必要時依 PRD 第 11 節更新規格與本文，再進入實作。

### 開發里程碑

009A Identity & Common Properties → 009B Standard Object → 009C Land/Padstack → 009D Land Geometry/Transform → 009E Component Reference → 009F Integration/Regression。各子任務從最新已合併 main 開始，個別凍結規格、建立 PR、獨立審查及人工合併。A～E 已合併，F 在分支已實作，待獨立審查及人工合併。

Constraint Engine 正式開發前必須完成 Numerical Robustness Validation，涵蓋代表性尺寸、極端比例、大座標小位移、旋轉相消、精度損失、累積誤差及正式容差策略。P40 相對誤差及相消判準只是暫時防護，產品容差尚待確認。009A 未修改數值規格。

## 12. 版本紀錄

- 0.2.0（2026-12-28）依 TASK-004 同步數值與座標邊界、約束、交易和資料保存責任。

- 0.3.0（2026-12-28）TASK-006 建立核心套件與驗證流程。

- 0.4.0（2026-12-28）TASK-007 新增 geometry-core 與正式幾何資料邊界。

- 0.4.1（2026-12-28）TASK-007 Round 1 明確定義公開幾何運算的執行期驗證邊界。

- 0.5.0（2026-12-28）TASK-008 納入標準 Shape 資料所有權、驗證與定位流程。

- 0.5.1（2026-12-28）同步 TASK-008 Round 1 數值規格引用，套件邊界不變。

- 0.6.0（2026-12-29）同步 Object Model 規格、009A 邊界、分階段流程及數值驗證里程碑。
- 0.7.0（2026-12-29，Draft）新增 application-core、Standard Object 候選流程、依賴與測試邊界。
- 0.8.0（2026-12-29，Draft）新增 Land、Layer、來源驗證、集合更新及測試責任。
- 0.9.0（2026-12-29，Draft）009D 父子合成、逐層編輯、位移驗證與模組邊界。
- 0.10.0（2026-12-29，Draft）009E 單物件引用解析、完整輪廓投影與 NRV-009D-01。
- 0.11.0（2026-12-29，Draft）009E 合併，009F 集合來源、操作委派及分層驗證。
- 0.12.0（2026-12-29，Draft）TASK-010 新增 2D Renderer 與 Web 投影邊界。
- 0.13.0（2026-12-30，Draft）TASK-011 工作階段快照與 Renderer 接受邊界。
- 0.14.0（2026-12-30，Draft）TASK-012 已繪製路徑命中及不可變多選。
- 0.15.0（2026-12-30，Draft）TASK-012A 正常繪製順序、框選手勢及批次選取。
- 0.17.0（2026-12-31，Draft）TASK-013B 清單與編輯協調責任。

## GitHub Pages 發布架構

依 [TASK-INFRA-001](docs/tasks/TASK-INFRA-001.md) 與[操作手冊](docs/pages.md)，CI 僅有 contents read。PR 先測 GitHub 合併結果，再於獨立 runner 建置同一 PR 的精確 Head。兩者都執行完整驗證，不保留 checkout 憑證或共用快取。Vite 只接受數字 PR 與完整 SHA，產出靜態 version.json。預覽徽章使用建置常數，不依賴執行時 API。

受信任的 main 流程不執行 PR 程式或下載內容。provenance.py 由 API 核對工作流程、兩項 job、合併父節點、分支及 Artifact。site_files.py 驗證檔案樹與 ZIP。snapshot.py 將已驗證的靜態檔及 publication.json 組成 gh-pages 提交。publish.py 每次重新比對所有目標。只有 deploy job 使用 Pages 與 OIDC，report 以獨立 HTTP 核對與提交狀態記錄已確認版本。輸出分支不合回 main。

正式版與預覽共用 origin，預覽 JavaScript 具相同來源權限。只允許受信任的分支作者。引入登入、敏感儲存或祕密之前須重評來源隔離。V3.1 持續有效，V3.2 等待 Owner 真實整合驗收。
