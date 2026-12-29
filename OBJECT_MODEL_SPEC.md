# CP Web — Object Model Specification

- 版本：0.1.0
- 日期：2026-12-29
- 狀態：業務決策已確認。TASK-009A 已在任務分支實作，PR #12 第一輪修正完成，待第二輪獨立審查及人工決定是否合併。
- Implementation Baseline：`7ba353c28bb5954deed34e5c84f6fbb613d5bce4`（PR #11）。
- 基準 CI：52256256000；Deploy：52256256051，前次核實均成功。這是基準紀錄，本次 PR 驗證另列。
- 本次僅涵蓋 §10 的識別與共同欄位。009B～F 後續規劃尚未實作。

## 1. 原則與流程

Domain Model 為正式業務資料唯一來源。domain-model 僅依賴 shared；geometry-core 可依賴兩者；跨套件只走公開入口。禁止反向依賴、循環依賴、DOM、Renderer 及 UI 依賴。沿用 NUMERICAL_SPEC.md；不變更 Decimal P40、ROUND_HALF_EVEN、局部輪廓及暫時數值防護。正式值以十進位字串建立，Renderer Number 不得回寫。

FLOW-009 A：逐子任務凍結規格、開發、獨立 PR、獨立審查、人工 Merge；後續以合併後 main 為基準。每次追蹤決策、驗收、測試位置及 PR 結果。Confirmed/Pending 表示已確認未實作；Implemented 須有程式與驗證證據；TBD 尚未決；Deferred 明確延後。除 §12 標明的 009A 分支實作外，其餘新增規格為 Confirmed/Pending，除非明列 TBD 或 Deferred；TASK-008 既有 Shape 能力不因此變更。

## 2. Object 與 Shape（OBJ-D01～04、D09-6）

一個 Object 為一個業務實體。正式 kind 為 `outline | lead | land | board`，採字串判別聯合。Outline、Lead、Board 各持有一個 PlacedShape；Land 持有 Padstack Layers。四類均支援 Rectangle、Circle、Oblong、DShape（Land 以 Layer 為單位）。建立後禁止改 Object Type、Shape Type、Oblong 長軸及 DShape 局部 Direction；允許合法 Resize、Rotation。標準 Shape 以參數主導、局部包圍盒中心定位、固定語意 Component Key、精確封閉 CCW；世界包圍盒依實際幾何求得。參數加工與自由輪廓 Deferred，不建立占位 API。

## 3. ID（OBJ-D07-1～7）

ObjectId、PadstackLayerId 為不同 branded string；呼叫端提供 UUID，Factory 不產生亂數。嚴格 UUID v4：8-4-4-4-12 ASCII 十六進位，version 4，variant 8/9/a/b；接受大小寫，儲存小寫；拒絕前後空白、URN、大括號、非字串、其他版本、Nil。每種 ID 在同一 Footprint 各自唯一，兩個命名空間可有相同字串。建立後 ID 不可改。不得以名稱或索引作身分。

## 4. Object Name（OBJ-D09-1～6、11～17）

Name 僅供顯示；手動建立、改名、匯入可同類或跨類重名，不自動修正。必須非空字串，拒絕純空白、前後空白、控制字元；允許 Unicode、一般標點及內部空白；保留大小寫、前導零及原始字串，不 trim 或 Unicode 正規化；未設定產品長度上限。

預設名一律 Shape Type + `_` + 最小可用正整數；前綴 Rectangle、Circle、Oblong、DShape。Land 以 Primary Layer Shape Type 為準。呼叫端提供相同 Object Type 的所有現有名稱，生成器以完整字串比對；Rectangle_01、rectangle_1 不占 Rectangle_1；1、2、4 已用則選 3。刪除後可重用。Factory 接收完整名稱，不查集合；名稱生成器不保證並行交易唯一性，且手動重名合法。改 Shape 尺寸、Layer Type 不自動改名。

D09-4 舊 Object Type 前綴已被取代；D09-5、13、15 的獨立 Layer Name 提案作廢，D09-14 修正為 Layer Type 即顯示名稱，不保存獨立 Name。D09-17 A：同 Object Type 內獨立流水號。

## 5. Pin Number（OBJ-D09-7～10、18～20）

不存在 Pin Name 欄位或別名。Lead、Land 各持有可編輯 pinNumber；Outline、Board 無此欄位。Land 的正式值屬整個 Land，不屬 Primary Layer，也不限制編輯入口（舊 D09-7D 已取代）。預設空字串；除允許空字串外沿用 Name 字串規則。A/1、A 1、Unicode 現階段合法；未來可集中增加特殊字元限制，不提前建立策略框架；收緊時需評估舊資料遷移。完全字串比對，A1/a1、01/1 不同；非空值在 Lead 內及 Land 內各自唯一，跨類可相同；空字串排除唯一性。修改重複值拒絕並保留原資料。Name 與 Pin Number 獨立，不自動同步；Layer 變更不影響 Pin Number。

## 6. Visible / Locked（OBJ-D10-1～5、D11-1～3）

Object 與每個 Land Layer 均持有布林 visible、locked，預設 true、false，皆為持久化正式屬性。Land 有效子層可見性 = land.visible && layer.visible；有效鎖定 = land.locked || layer.locked。父狀態不覆寫子層原值。隱藏只影響呈現與畫布 Hit Test/框選，仍可從 Object List 選取並在未鎖定時編輯；正式幾何、約束、引用、唯一性及正式匯出不排除。3D 具體投影與 Dimension 標註可見性 TBD。ENV-004 仍包含隱藏與鎖定的正式尺寸。

Locked 保護正式資料（名稱、Pin Number、幾何、結構、刪除等）；允許選取、檢視、Visible 切換、解除自身鎖定、建立引用及正式計算。父鎖定不可由子層解鎖繞過。D11-3 A：若整體 Land 操作會改變任何有效鎖定 Layer 的世界幾何，拒絕整個操作；不得僅移動未鎖定層。主層固定側邊 Resize 的補償亦須檢查其他鎖定層。刪除含鎖定子層的父物件、Undo/Redo、匯入與 Constraint 交易細節留待後續確認；不得以候選 API 繞過鎖定。

## 7. Land / Padstack（OBJ-D05-1～7、D06～D06-7）

不可變 Layer 陣列 1～8 層，類型精確為 Top、Bottom、Soldermask_Top、Soldermask_Bottom、Pastemask_Top、Pastemask_Bottom、Internal、Drill；各類型最多一層，任一類可單獨存在，每層一個標準 Shape，32 種組合皆合法。無獨立 Layer Name；無 Linked/Expansion；矩陣鋼網開口用獨立物件。

第一層永久主層，保存 primaryLayerId，不可移除或重新指定。Land 保存世界 Transform2D，Layer 保存局部 Transform2D，預設零位移及零旋轉；主層局部位置固定 (0,0)，局部旋轉可改。Land Position 為主層中心。子層世界中心 = 父位置 + 依父旋轉轉換的局部偏移；世界角度為父子角度和正規化至 [0,360)。不保存重複世界衍生資料。

整體移動旋轉不改局部定位；固定中心 Resize 不補償；固定側邊 Resize 主層由 Land Position 吸收補償，其他層局部值不變；非主層補償自身局部位置。所有操作受 §6 鎖定政策約束。所有層可改類型（含主層），保留 ID、Shape、Transform、引用及主層身分；顯示名稱隨類型改變。候選須唯一，UI 排除已用類型，不自動交換。

## 8. Component Reference（OBJ-D08-1～3）

一般 Object 使用 objectId + componentKey；Land 必須使用 objectId + layerId + componentKey，採判別聯合。無 Shape ID；Circle key 為 arc，其餘為 bottom/right/top/left。驗證所屬物件、層及 key。改名、位移、旋轉、合法 Resize、Layer Type 修改、排序保留引用。刪除再建須新 ID，舊引用失效，不自動連回。Feature Reference、Dimension 刪除交易及拓樸重映射 TBD。

## 9. Factory、Update、集合（OBJ-D13-A1～4、D14-A1～3、D17-A1～3、D18-A1）

各 Object 獨立 Factory，共用驗證；嚴格型別、不自動轉換（UUID 小寫正規化為明確例外）。具預設值欄位省略或 undefined 使用預設；null 拒絕；必填欄位不得省略。正式 Factory 留待 B/C；009A 只建立共同欄位，不是完整 Entity。

對外獨立業務操作，內部共用更新機制，不提供任意 Partial Patch。合法不可變子資料可 Structural Sharing；合法 No-op 回傳原實例。先驗證來源及輸入，再檢查鎖定，再判斷 No-op，最後建立凍結候選。失敗不改原資料。已鎖定時即使改為相同名稱仍拒絕。

單一資料合法性與集合一致性分離。Land 內 Layer Type 唯一性屬 Land 結構；跨 Footprint Object ID、Layer ID 及同類 Pin Number 唯一性由集合層負責。009A 僅純函式檢查，不建立 Footprint Collection；先驗證每個輸入，再檢查唯一性。批次交易未來驗證完整最終候選，一次提交，禁止中間非法狀態對外提交。正式交易須遵守 CON-002～008。

沿用 Exception：TypeError 用於非法型別、格式、名稱、Pin Number、kind、布林、更新來源；RangeError 用於鎖定改名及重複 Object ID、Layer ID、非空 Pin Number。不引入 Result 或錯誤框架。

## 10. TASK-009A API 與範圍（OBJ-D19-A1～10）

放於 packages/domain-model/src/object/，由既有 src/index.ts 公開入口匯出。object-id.ts 定義 ID，names.ts 共用名稱與 Pin 字串驗證，common-fields.ts 定義 ObjectKind、共同欄位與操作，collection-validation.ts 驗證集合。無新 Workspace 或第三方依賴。

```ts
type ObjectKind = 'outline' | 'lead' | 'land' | 'board';
// ObjectId / PadstackLayerId 為不同 branded string。
function createObjectId(value: unknown): ObjectId;
function createPadstackLayerId(value: unknown): PadstackLayerId;
function validateObjectName(value: unknown): void;
function validatePinNumber(value: unknown): void;
function generateDefaultObjectName(shapeType: Shape['kind'], existingNames: readonly string[]): string;
interface ObjectCommonFieldsInput {
  readonly id: ObjectId;
  readonly name: string;
  readonly visible?: boolean;
  readonly locked?: boolean;
}
interface ObjectCommonFields {
  readonly id: ObjectId;
  readonly name: string;
  readonly visible: boolean;
  readonly locked: boolean;
}
function createObjectCommonFields(input: ObjectCommonFieldsInput): ObjectCommonFields;
function renameObjectCommonFields(fields: ObjectCommonFields, name: string): ObjectCommonFields;
function setObjectCommonFieldsVisible(fields: ObjectCommonFields, visible: boolean): ObjectCommonFields;
function setObjectCommonFieldsLocked(fields: ObjectCommonFields, locked: boolean): ObjectCommonFields;
function validateUniqueObjectIds(ids: readonly ObjectId[]): void;
function validateUniquePadstackLayerIds(ids: readonly PadstackLayerId[]): void;
function validateUniquePinNumbers(pinNumbers: readonly string[]): void;
```

以上為簽章規格示意，不是可直接編譯的宣告檔。Shape['kind'] 沿用既有 rectangle/circle/oblong/dShape；不重建 ShapeKind。ObjectCommonFields 不含 kind 或 pinNumber，不可作正式 Entity；Factory 重驗 ID、Name、布林，回傳 readonly + Object.freeze。更新來源須合法；合法 No-op 原實例亦須不可變。Optional Property 的明確 undefined 須與既有 TS 設定相容。集合驗證不修改輸入，UUID 正規化後比對；Pin Number 呼叫端先按 Object Type 分組。名稱生成器拒絕非法 Shape kind。

### 10.1 已確認的輸入邊界（2026-12-29）

TBD-01 A、TBD-02 A 均在 PR #12 建立前由人工確認。第一輪獨立審查後再次確認並補登正式 ID，FINDING-009A-01、02 的原阻擋解除。兩者的舊識別僅供追蹤。第三項為第一輪審查後新增的人工決策。

- **OBJ-D19-A8 A（原 TBD-01 A）**：接受 Factory、正式更新結果及合法外部凍結資料。來源須為非 null、非陣列的凍結物件，恰有 id、name、visible、locked 四個符合 A10 的自有資料屬性。不得有存取器或額外自有字串、Symbol 屬性。ID 須已為小寫 UUID v4，名稱合法，兩個旗標均為 boolean。違反即拋 TypeError，不補欄、不正規化或凍結來源。
- **OBJ-D19-A9 A（原 TBD-02 A）**：呼叫端提供同一 Object Type 的名稱。generateDefaultObjectName 先驗證 Shape['kind'] 及所有既有名稱，包含其他前綴。任一非法即拋 TypeError，不跳過或修剪。以完整字串尋找最小可用正整數序號，合法重名只占一次，保留大小寫與前導零差異，不改輸入。
- **OBJ-D19-A10 B（FINDING-009A-03）**：四個欄位皆須 enumerable === true。任一不可列舉即拋 TypeError，不自動轉換。改名、變更顯示與鎖定均先驗來源，再驗輸入、檢查適用鎖定規則，最後才判斷 No-op。合法 No-op 回傳原實例，實質修改回傳新凍結資料。

共同欄位合法性不證明正式 Entity 合法，也不授予操作、取代或提交交易的權限。相同 ID 搭配 locked=false 不能解除既有物件的鎖定。正式 Entity 的來源、更新入口與交易權限留待後續子任務。

不實作完整 Object、Padstack、Footprint、Layer Type 結構、父子狀態、世界幾何、Pin Number 更新、Component Reference、Command、Undo/Redo、Constraint、UI、Renderer、File Format。PlacedShape 的 WeakMap/WeakSet 來源驗證邊界留待 009B，不得展開複製、斷言或反向依賴繞過。

## 11. 測試與驗收（OBJ-D20-A2）

| 群組 | 必測案例及預期 |
|---|---|
| ID | 合法小寫、大寫、混合大小寫 v4 正規化；v1/v7、Nil、非法 variant、缺連字號、空白、大括號、URN、null/undefined/number 拒絕；兩 branded ID 靜態不可互換 |
| Name | Rectangle_1、001、Unicode、標點、內部空白合法；空、純空白、前後空白、控制字元拒絕；無名稱選 1，1/2/4 選 3，刪 2 可重用；Rectangle_01、rectangle_1 不占 1；重名集合仍正常；四種前綴；非法 kind 拒絕 |
| Pin | 空、A1、EP、001、A/1、A 1、Unicode 合法；純空白、前後空白、控制字元、number 拒絕；A1/a1、01/1 不重複；多空值合法；相同非空值拒絕 |
| Factory | 省略或 undefined 的預設值；false/true 保留；字串、數字、null 布林拒絕；缺 ID/Name 拒絕；回傳 frozen；非法 ID 不因 brand 斷言通過 |
| Update | 合法改名新實例、原值不變；合法 No-op 原實例；鎖定改名及相同名拒絕；鎖定 Visible 修改、解鎖允許；非法輸入拒絕且原資料不變 |
| Round 1 | Factory 與三種修改結果均凍結且只有四個可列舉自有資料欄位。逐欄隱藏時，三種操作各測 No-op 與修改，共 24 組均須拋 TypeError 並保留原描述符。合法外部來源仍可更新，末端其他前綴非法名稱仍須拒絕。 |
| Collection | 空集合、單值、不同 ID 通過；兩種 ID 各自重複拒絕；大小寫 UUID 同值拒絕；非法 UUID/Pin 拒絕；多空 Pin 通過；非空重複拒絕；輸入不變 |

驗收：公開 API、型別與執行期驗證、不可變與 No-op、名稱與唯一性覆蓋完整；不新增反向依賴或循環；不提前實作後續 Entity；不修改 TASK-008 幾何或數值防護；既有測試全通過；根目錄 `npm run verify`（typecheck:test、lint、test、build）通過；文件與實作狀態一致；PR CI 通過並獨立審查。測試數量非驗收指標。型別測試須由 typecheck 驗證。Shape/Padstack Structural Sharing、跨類分組及完整交易整合測試延後。

### 11.1 驗收條件

| ID | 驗收條件 |
|---|---|
| AC-009A-01 | ObjectKind 定義符合規格 |
| AC-009A-02 | ObjectId、PadstackLayerId 為獨立 Branded Type |
| AC-009A-03 | UUID v4 驗證及小寫正規化正確 |
| AC-009A-04 | Object Name 驗證符合規格 |
| AC-009A-05 | 預設名稱生成符合 Shape Type 及最小可用流水號 |
| AC-009A-06 | Pin Number 驗證符合規格 |
| AC-009A-07 | Common Fields Factory 與預設值正確 |
| AC-009A-08 | readonly 與 Object.freeze 正確 |
| AC-009A-09 | Immutable Update 與 Structural Sharing 正確 |
| AC-009A-10 | 合法 No-op 回傳原實例 |
| AC-009A-11 | Locked 改名限制正確 |
| AC-009A-12 | Object ID 集合唯一性驗證正確 |
| AC-009A-13 | Padstack Layer ID 集合唯一性驗證正確 |
| AC-009A-14 | Pin Number 集合唯一性驗證正確 |
| AC-009A-15 | 先驗證所有輸入，再檢查唯一性 |
| AC-009A-16 | TypeError / RangeError 契約正確 |
| AC-009A-17 | 公開 API 與型別測試通過 |
| AC-009A-18 | 套件依賴方向及架構限制維持 |
| AC-009A-19 | 無新增第三方套件或 Workspace |
| AC-009A-20 | 未提前實作後續任務 |
| AC-009A-21 | 既有數值與幾何規格未受修改 |
| AC-009A-22 | 既有測試全部通過 |
| AC-009A-23 | npm run verify 全部通過 |
| AC-009A-24 | 正式文件與實作狀態一致 |
| AC-009A-25 | PR CI 成功且可供獨立人工審查 |

## 12. 里程碑與追蹤

下表決策省略 OBJ-，驗收省略 AC-009A-。測試組名對應 packages/domain-model/tests/object.test.ts 的 AC 編號。Implemented 指本分支的 009A 範圍，未宣稱已合併。PR CI 與獨立審查結果以 GitHub 實際紀錄為準。

| 決策 | 009A 實作或後續責任 | 驗收 | 測試或證據 | 狀態 |
|---|---|---|---|---|
| D01～04、D09-6 | ObjectKind 型別 | 01、17 | AC01 | Implemented（僅型別） |
| D07-1～7 | object-id、collection-validation，獨立 ID 與正規化 | 02～03、12～13 | AC01、03、12 | Implemented |
| D09-1～4、11～12、16～17 | names，使用 Shape 前綴及呼叫端提供的同類名稱 | 04～05 | AC04、05，含 D19-A9 | Implemented（D09-4 採修訂版） |
| D09-7～10、18～20 | names、collection-validation，Pin 驗證及同類唯一性 | 06、14～15 | AC04、06、14 | Implemented（僅驗證） |
| D10-4～5、D11-1～3 | common-fields，預設狀態、鎖定改名、顯示及解鎖 | 07、11 | AC07、11 | Implemented（僅共同欄位） |
| D13-A1～4、D14-A1～3 | common-fields，Factory、專用更新、凍結與 No-op | 07～11 | AC07～11，含 D19-A8 | Implemented |
| D17-A1～3、D18-A1 | 集合逐項驗證後查重及例外分類 | 12～16 | AC12～16、各組非法輸入 | Implemented |
| D19-A1～7、D20-A1～2 | 公開入口、範圍、文件、型別與回歸 | 17～24 | AC01、tests/consumer.mts、tests/packages.test.ts、npm run verify、Git diff | Implemented（分支） |
| D19-A8 | 合法外部凍結資料、來源先於 No-op | 09、10 | R1-AC01、05，AC09～11 | Implemented |
| D19-A9 | 整批名稱驗證 | 05、16 | R1-AC02，AC05 | Implemented |
| D19-A10 | 可列舉性與來源拒絕 | 08～10、16 | R1-AC03～06，OBJ-D19-A10 測試 | Implemented |
| D11、D14、D19-A8～10、D20 | 鎖定與不可變更新、文件、範圍及 PR | 09～11、24、18～23、25 | R1-AC07～10，AC09～11、§10.1、verify、PR #12 | 待第二輪獨立審查 |
| D20-A2 | PR CI、人工審查 | 25 | 本分支 PR Checks | 待外部驗收 |
| D01～04、D09-6～10、D13～14 | B/C 正式 Entity、持有 Shape、Pin 編輯 | 後續 | 未實作 | Confirmed/Pending |
| D05、D06、D09-5/13/14/15 修訂、D10～11 | C/D 圖層、定位、父子及世界幾何鎖定；無獨立 Layer Name | 後續 | 未實作 | Confirmed/Pending |
| D08、D17 | E/F 引用及整合 | 後續 | 未實作 | Confirmed/Pending |
| D12、D15、D16、D13～20 剩餘 | 後續對應任務 | 待確認 | 未實作 | TBD |

009A Identity & Common Properties → 009B Standard Object → 009C Land/Padstack → 009D Land Geometry/Transform → 009E Component Reference → 009F Integration/Regression。各自獨立 PR。後續跨功能案例：Drill 先建再改 Bottom 主層 ID 不變；八層全滿拒絕新增；Land (10,20) 旋轉 90°、偏移 (0.15,0) 得 (10,20.15)；主層中心 X=10 寬4→6 固定左側得 X=11，次層偏移0.5 得11.5（前提無鎖定阻礙）；鎖定次層世界幾何改變則整體拒絕；刪層重建舊引用失效；偽造 PlacedShape 拒絕。

## 13. TBD / Deferred 與數值里程碑

Object List 階層、群組、陣列、複製刪除、引用生命週期、Feature、完整集合與交易 API、Undo/Redo 歷史範圍、匯入、Constraint 細節尚待確認。Chamfer/Fillet、Combine OR/NOT/AND/XOR、Pin Template、Linked/Expansion、Lead/Land 轉換延後，不建立占位欄位。

Numerical Robustness Validation 必須在 Constraint Engine 正式開發前完成：代表性產品尺寸、極端比例、大座標小位移、旋轉相消、精度損失、累積誤差預算及正式容差策略。P40 相對誤差及雙軸旋轉相消判準僅暫時安全防護，不是產品容差；一般角度世界輪廓不保證精確封閉。本版不修改 NUMERICAL_SPEC.md。

## 14. 版本紀錄

0.1.0：TASK-009A 人工審查版，記錄已確認決策及後續待決事項；取代交接檔中的舊命名、Layer Name、Pin Name 與整體凍結流程提案。本版另納入兩項 A 方案確認、009A 分支實作與驗收對照。

0.1.0（PR #12 第一輪修正）：補登既有 OBJ-D19-A8、A9，新增 OBJ-D19-A10 B 與 R1-AC01～10 驗收對照，保留 AC-009A-01～25。
