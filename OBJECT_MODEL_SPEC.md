# CP Web — Object Model Specification

- 版本：0.2.0
- 日期：2026-12-29
- 狀態：業務決策已確認。TASK-009A 已獨立審查並人工合併（PR #12）。TASK-009B 分支已實作並通過本機 verify，PR CI 以該提交 Checks 為準，待獨立審查與人工合併。
- TASK-009B Implementation Baseline：main `444e0df0dff4edf77e9c14700c938789922eb63d`，CI 52445293343、Deploy 52445293351 成功，11 檔 193 項。
- TASK-009A Implementation Baseline：`7ba353c28bb5954deed34e5c84f6fbb613d5bce4`（PR #11）。
- 009A 基準 CI：52256256000；Deploy：52256256051，前次核實均成功。這是基準紀錄，本次 PR 驗證另列。
- 本次涵蓋 §15 Standard Object。009C～F 後續規劃尚未實作。

## 1. 原則與流程

Domain Model 為正式業務資料唯一來源。domain-model 僅依賴 shared；geometry-core 可依賴兩者；跨套件只走公開入口。禁止反向依賴、循環依賴、DOM、Renderer 及 UI 依賴。沿用 NUMERICAL_SPEC.md；不變更 Decimal P40、ROUND_HALF_EVEN、局部輪廓及暫時數值防護。正式值以十進位字串建立，Renderer Number 不得回寫。

FLOW-009 A：逐子任務凍結規格、開發、獨立 PR、獨立審查、人工 Merge；後續以合併後 main 為基準。每次追蹤決策、驗收、測試位置及 PR 結果。Confirmed/Pending 表示已確認未實作；Implemented 須有程式與驗證證據；TBD 尚未決；Deferred 明確延後。除 §12、§15 標明的 009A、009B 實作外，其餘新增規格為 Confirmed/Pending，除非明列 TBD 或 Deferred；TASK-008 既有 Shape 能力不因此變更。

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

各 Object 獨立 Factory，共用驗證；嚴格型別、不自動轉換（UUID 小寫正規化為明確例外）。具預設值欄位省略或 undefined 使用預設；null 拒絕；必填欄位不得省略。標準 Factory 見 §15，Land 留待 C；009A 只建立共同欄位，不是完整 Entity。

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

共同欄位合法性不證明正式 Entity 合法，也不授予操作、取代或提交交易的權限。相同 ID 搭配 locked=false 不能解除既有物件的鎖定。009A 當時延後的標準 Entity 來源與更新入口見 §15，交易權限仍延後。

009A 不實作完整 Object、Padstack、Footprint、Layer Type 結構、父子狀態、世界幾何、Pin Number 更新、Component Reference、Command、Undo/Redo、Constraint、UI、Renderer、File Format。PlacedShape 的 WeakMap/WeakSet 來源驗證邊界見 009B §15，不得展開複製、斷言或反向依賴繞過。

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

下表決策省略 OBJ-，驗收省略 AC-009A-。測試組名對應 packages/domain-model/tests/object.test.ts 的 AC 編號。009A 已完成獨立審查並合併。PR CI 與獨立審查結果以 GitHub 實際紀錄為準。

| 決策 | 009A 實作或後續責任 | 驗收 | 測試或證據 | 狀態 |
|---|---|---|---|---|
| D01～04、D09-6 | ObjectKind 型別 | 01、17 | AC01 | Implemented（僅型別） |
| D07-1～7 | object-id、collection-validation，獨立 ID 與正規化 | 02～03、12～13 | AC01、03、12 | Implemented |
| D09-1～4、11～12、16～17 | names，使用 Shape 前綴及呼叫端提供的同類名稱 | 04～05 | AC04、05，含 D19-A9 | Implemented（D09-4 採修訂版） |
| D09-7～10、18～20 | names、collection-validation，Pin 驗證及同類唯一性 | 06、14～15 | AC04、06、14 | Implemented（僅驗證） |
| D10-4～5、D11-1～3 | common-fields，預設狀態、鎖定改名、顯示及解鎖 | 07、11 | AC07、11 | Implemented（僅共同欄位） |
| D13-A1～4、D14-A1～3 | common-fields，Factory、專用更新、凍結與 No-op | 07～11 | AC07～11，含 D19-A8 | Implemented |
| D17-A1～3、D18-A1 | 集合逐項驗證後查重及例外分類 | 12～16 | AC12～16、各組非法輸入 | Implemented |
| D19-A1～7、D20-A1～2 | 公開入口、範圍、文件、型別與回歸 | 17～24 | AC01、tests/consumer.mts、tests/packages.test.ts、npm run verify、Git diff | Implemented（已合併） |
| D19-A8 | 合法外部凍結資料、來源先於 No-op | 09、10 | R1-AC01、05，AC09～11 | Implemented |
| D19-A9 | 整批名稱驗證 | 05、16 | R1-AC02，AC05 | Implemented |
| D19-A10 | 可列舉性與來源拒絕 | 08～10、16 | R1-AC03～06，OBJ-D19-A10 測試 | Implemented |
| D11、D14、D19-A8～10、D20 | 鎖定與不可變更新、文件、範圍及 PR | 09～11、24、18～23、25 | R1-AC07～10，AC09～11、§10.1、verify、PR #12 | 已通過並合併 |
| D20-A2 | PR CI、人工審查 | 25 | PR #12、CI 52444605034 | 已通過並合併 |
| D01～04、D09-6～10、D13～14 | C 的 Land Entity、圖層與 Pin 編輯（標準物件見 §15） | 後續 | 未實作 | Confirmed/Pending |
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

0.2.0（2026-12-29）：保留 009A 歷史，新增 §15 標準物件、31 項決策及 43 項驗收。

## 15. TASK-009B Standard Object

### 15.1 範圍與責任

domain-model 定義唯讀 Outline、Lead、Board。每個實例只有 kind、common（ObjectCommonFields）、placedShape，Lead 另有必備 pinNumber 字串。無頂層 ID、Name、旗標別名或 Pin Name。StandardObjectByKind 以唯讀 outline、lead、board 映射三型別，StandardObjectKind 是其鍵，StandardObject 是其值的判別聯合。ObjectKind 仍含 land，StandardObject 不含。三種物件各支援 §2 的四種 Shape。

### 15.2 公開型別與操作契約

geometry-core 的 assertPlacedShape(value: unknown): asserts value is PlacedShape 直接檢查原私有 WeakSet，不重建、不求世界包圍盒。application-core 僅匯出下列 11 個函式及兩種輸入型別，不轉匯出正式 Entity。StandardObjectInput 延伸 ObjectCommonFieldsInput，增加 readonly placedShape: PlacedShape。LeadInput 再增加 readonly pinNumber?: string | undefined。

下表 T extends StandardObject，更新結果 K 為 StandardObjectByKind[T['kind']]，保留單一種類或聯合，不承諾保留外加欄位或更窄的型別。Point2D、Shape、DecimalValue、ResizeAnchor 沿用原型別。

| 函式 | 參數（依序） | 結果 |
|---|---|---|
| createOutline | StandardObjectInput | Outline |
| createLead | LeadInput | Lead |
| createBoard | StandardObjectInput | Board |
| assertStandardObject | value: unknown | asserts value is StandardObject |
| renameObject | T, string | K |
| setObjectVisible | T, boolean | K |
| setObjectLocked | T, boolean | K |
| setLeadPinNumber | Lead, string | Lead |
| setObjectPosition | T, Point2D | K |
| setObjectRotation | T, DecimalValue | K |
| resizeObject | T, Shape['parameters'], anchor?: ResizeAnchor | K |

### 15.3 Factory 與嚴格輸入

扁平輸入必填 id、name、placedShape，不自動產生 ID 或名稱。可選 visible、locked，僅 Lead 可選 pinNumber。只有省略或自有 undefined 使用 true、false、空字串預設。拒絕 null、必填 undefined 及禁止欄位（含 kind、common、非 Lead 的 pinNumber），即使禁止欄位值為 undefined。重用 createObjectCommonFields、validatePinNumber 及 §3～5 的正規化與驗證。名稱與腳號獨立，保留大小寫和前導零。

Factory、Position、Parameters、Anchor 均只接受非 null 非陣列物件。明列欄位必須為可列舉自有資料屬性，拒絕多餘自有字串或 Symbol、存取器、缺必要欄及繼承正式欄位（含可選欄）。允許合規 class 實例和無原型物件。只用 descriptor.value 建立受控淺快照，不執行存取器、不再讀原輸入、不修改或凍結呼叫端資料。保留 PlacedShape、DecimalValue 實例，不以展開、序列化或斷言重建來源。本契約不保證抵禦任意惡意 Proxy。

### 15.4 來源、不可變性與授權

application-core 只在成功建立或實質更新後將凍結 Entity 加入獨立私有 WeakSet。兩種 assertion 都拒絕原始值、外部組合、複製、凍結仿造、型別斷言仿造與 JSON 還原。Common Fields 的外部結構例外不延伸至 Entity。子資料均不可變。同 ID 或同腳號候選可並存，無全域 ID 或腳號登記。來源合法不授權提交、取代或以新候選解除舊物件鎖定。集合唯一性與狀態轉移另驗。

### 15.5 Update、Locked、No-op

先驗 Entity，再驗操作輸入。Lead 專用操作另驗 kind。共同欄位重用 §10.1。幾何結構快照後先執行 geometry-core 候選，再檢查 Locked，最後判定 No-op。鎖定時改名、改腳號、移位、旋轉和改尺寸即使同值也拒絕。可讀取、計算、切換 Visible、設定或解除自身 Locked。Visible 不影響幾何、腳號及來源。

- withPosition 使用絕對世界位置，恰含 kind='point'、x、y。withRotation 使用絕對 degree，正規化至 [0,360)。不自行轉換或捨入。
- resizeShape 依目前 Shape 接受完整參數。Rectangle、Oblong 為 width/height，Circle 為 radius，DShape 為 width/height/direction。類型、Oblong 長軸及 DShape 局部方向不可改。沿用原局部補償與數值防護。Anchor 只允許 x（left/center/right）、y（bottom/center/top）。省略或 undefined 的整體或個別軸預設置中。
- 精確比較共同值、腳號及候選的 X/Y、正規化 Rotation、Shape kind、所有尺寸及方向。使用 DecimalValue.equals，不用 Number、容差、外觀或包圍盒代替。0 到 ±360 同值，圓形 0 到 90 仍修改。
- TypeError 用於來源、型別、結構、字串或非 Lead 專用操作錯誤。RangeError 用於鎖定、方向、範圍及數值限制。下層例外原樣傳遞，失敗不登記 Entity、不假裝 No-op、不修改原資料。
- 禁止通用 Patch、替換 Shape/PlacedShape、任意重建、公開登記或改 ID/kind。修改保留 ID、kind、未修改欄位與原來源資格。

| 操作 | Entity | common | placedShape |
|---|---|---|---|
| 改名、顯示、鎖定 | 新 | 新 | 原 |
| 腳號 | 新 | 原 | 原 |
| 位置、角度、尺寸 | 新 | 原 | 新 |
| 合法 No-op | 原 | 原 | 原 |

### 15.6 Workspace 與驗證

@cp-web/application-core 0.1.0 是私有 ESM，僅公開 ./src/index.ts。僅依賴 shared、domain-model、geometry-core 的 0.1.0 公開入口。沿用核心 strict、無 DOM、erasableSyntaxOnly、verbatimModuleSyntax。禁止反向、循環、私有路徑、跨界 traversal、動態載入及 UI/Renderer 依賴。根 typecheck:test、lint、Vitest、build、verify 與既有 CI 涵蓋此套件。

### 15.7 測試矩陣

下表代碼同時供 §15.8、§15.9 查核。檔案相對於 packages/，根目錄另標。PR 證據為任務分支 feat/task-009b-standard-object 的 Files changed 與該 Head 的 CI Checks，實際結果以 GitHub 為準。

| 代碼 | 實作位置 | 測試證據 |
|---|---|---|
| F | domain-model/src/index.ts、application-core/src/index.ts 的 prepare 與三 Factory | application-core/tests/entity.test.ts 的 AC01–04,07,09 十二組、AC03–05 預設與型別 |
| S | application-core/src/snapshot.ts | entity.test.ts AC05,23，描述符、讀取陷阱、繼承及非法鍵 |
| P | geometry-core/src/placement.ts、application-core/src/index.ts 的 register 與 assertions | entity.test.ts AC06,08,25，仿造及來源優先 |
| U | application-core/src/index.ts 的 changeCommon、setLeadPinNumber、changeGeometry | entity.test.ts AC10–16、AC10–13,25–29，七操作、共享及鎖定 |
| G | 同檔 setObjectPosition、setObjectRotation、resizeObject、sameShape | entity.test.ts AC17–19,22、AC19–20,27，獨立座標 (9,22)、直接幾何比較、方向 |
| E | 同檔 changeGeometry、geometry-core/src/placement.ts | entity.test.ts AC24,27,29–31，大座標精度例外與原實例 |
| T | domain-model、application-core 公開入口 | application-core/tests/types.test.ts 的 AC01,21,34–36 與 checkTypes，由 tsc 驗證 |
| W | manifest、tsconfig、根 ESLint 與 lockfile | 根 tests/packages.test.ts、tests/consumer.mts，依賴、Node 24、Vite 及 25.4 |
| V | 根 scripts 與變更範圍 | npm run verify、基準 Git diff、PR Checks |
| D | 本節、PRD §3.1/8、ARCHITECTURE §2/4～6/10～11、AGENTS | 文件差異及人工審查 |

### 15.8 Acceptance Criteria

分支本機驗證涵蓋 01～42，外部 CI 結果查 43。獨立審查與合併依 FLOW-009 另行進行。

| ID | 驗收條件 | 證據 |
|---|---|---|
| AC-009B-01 | 正式 Outline / Lead / Board 判別聯合 | F,T |
| AC-009B-02 | 三種 Object 各四種 Shape | F |
| AC-009B-03 | Common Fields 與預設值 | F |
| AC-009B-04 | Lead 專屬 Pin Number | F,U |
| AC-009B-05 | 嚴格 Factory Input 與 Descriptor Snapshot | F,S |
| AC-009B-06 | 合法 PlacedShape 來源 | P,F |
| AC-009B-07 | Entity Freeze 與子資料共用 | F,U |
| AC-009B-08 | Entity 私有登記與公開 Assertion | P |
| AC-009B-09 | 無全域 ID Registry | F,P |
| AC-009B-10 | Rename 與 Locked | U |
| AC-009B-11 | Visible 不受 Locked 限制 | U |
| AC-009B-12 | Locked 設定與解除 | U |
| AC-009B-13 | Lead Pin 更新 | U |
| AC-009B-14 | 保留 ID、Kind、未修改欄位 | U |
| AC-009B-15 | Structural Sharing 矩陣 | U |
| AC-009B-16 | 合法 No-op 原 Entity | U,G |
| AC-009B-17 | 絕對 Position | G |
| AC-009B-18 | 絕對 Rotation 與正規化 | G |
| AC-009B-19 | 完整 Parameters 與 Anchor Resize | G,S |
| AC-009B-20 | 禁止 Shape Type、Oblong 方向、DShape Direction 修改 | G |
| AC-009B-21 | 無公開 PlacedShape 替換 | T |
| AC-009B-22 | Decimal 正式資料 No-op | G |
| AC-009B-23 | 嚴格幾何輸入及 Snapshot | S,G |
| AC-009B-24 | 保留數值安全防護 | E |
| AC-009B-25 | Update 先驗來源 | P |
| AC-009B-26 | 一般驗證順序 | U |
| AC-009B-27 | 幾何候選優先於 Locked | E,G |
| AC-009B-28 | Locked 不可 No-op 繞過 | U |
| AC-009B-29 | TypeError / RangeError | U,S,E |
| AC-009B-30 | 原始下層錯誤傳遞 | E |
| AC-009B-31 | 失敗不修改或偽裝 No-op | E,P |
| AC-009B-32 | application-core Workspace | W |
| AC-009B-33 | 依賴方向合法 | W |
| AC-009B-34 | 公開入口與私有邊界 | W,T |
| AC-009B-35 | Kind Mapping 型別 | T |
| AC-009B-36 | Runtime / 型別 / 整合測試 | F,T,W |
| AC-009B-37 | 無第三方新增或升級 | W,V |
| AC-009B-38 | 不修改幾何演算法及數值契約 | P,E,V |
| AC-009B-39 | 不提前實作後續 | T,V |
| AC-009B-40 | 既有回歸通過 | V |
| AC-009B-41 | npm run verify 通過 | V |
| AC-009B-42 | 文件一致 | D |
| AC-009B-43 | PR CI 成功且可獨立審查 | V |

### 15.9 決策追蹤

全部由人工確認。AC 省略 AC-009B-，最後一欄對應 §15.7 的實作及測試，供 PR 逐項核對。

| Decision ID | 選擇 | 契約 | AC | 實作與測試 |
|---|---|---|---|---|
| OBJ-D13-B1 | C | 型別與操作分離 | 01,33 | F,W |
| OBJ-D13-B2 | B | assertPlacedShape | 06,38 | P,E |
| OBJ-D13-B3 | B | Entity 正式來源 | 08,25 | P |
| OBJ-D13-B4 | A | 最小 application-core | 32,39 | W,T |
| OBJ-D13-B5 | B | Common Composition | 01,07 | F |
| OBJ-D13-B6 | A | 扁平 Factory Input | 03,04 | F |
| OBJ-D13-B7 | B | 嚴格 Descriptor | 05 | S |
| OBJ-D14-B1 | B | 共用更新與 Lead 專屬更新 | 10–13 | U |
| OBJ-D14-B2 | B | Kind Mapping | 35 | T |
| OBJ-D14-B3 | B | Structural Sharing | 14,15 | U |
| OBJ-D14-B4 | B | 集合唯一性分離 | 09 | F |
| OBJ-D14-B5 | A | 一般驗證順序 | 25,26,28 | P,U |
| OBJ-D14-B6 | A | 絕對 Position / Rotation | 17,18 | G |
| OBJ-D14-B7 | A | 完整 Parameters / Anchor | 19,20 | G,S |
| OBJ-D14-B8 | C | 禁止替換 PlacedShape | 21 | T |
| OBJ-D14-B9 | B | Application No-op | 16,22 | U,G |
| OBJ-D14-B10 | A | 幾何候選優先於 Locked | 27,28 | E,U |
| OBJ-D11-B1 | B | 候選與授權分離 | 09,31,39 | F,E,V |
| OBJ-D13-B8 | B | assertStandardObject | 08,25 | P |
| OBJ-D14-B11 | B | 結構與數值驗證分工 | 23,24 | S,E |
| OBJ-D18-B1 | A | 既有例外分類 | 29 | U,E |
| OBJ-D18-B2 | A | 原始錯誤傳遞 | 30,31 | E |
| OBJ-D19-B1 | B | 11 API / Kind Mapping | 01,10–23,35 | T,U,G |
| OBJ-D19-B2 | A | Workspace | 32,33,37 | W,V |
| OBJ-D19-B3 | B | 單一公開入口 | 34 | W,T |
| OBJ-D19-B4 | B | 完整測試 | 36,40,41 | F,T,W,V |
| OBJ-D20-B1 | A | 文件 0.2.0 | 42 | D |
| OBJ-D20-B2 | A | 43 AC | 01–43 | D,V |
| OBJ-D19-B5 | B | 正式型別與 Input 分離 | 01,33,34,35 | F,T,W |
| OBJ-D13-B9 | B | Descriptor Snapshot | 05,06,23,31 | S,P,E |
| OBJ-D13-B10 | B | 拒絕繼承正式欄位 | 03,05,23,29 | F,S |

### 15.10 延後範圍

009B 的終點是單一合法候選。009C～F、Footprint 集合、Land/Padstack、階層、引用、父子旗標、交易、Command、Undo/Redo、Dimension、Constraint、UI、Renderer、檔案與 §13 延伸功能均未實作。保留 §13 TBD 與 Numerical Robustness Validation 前置里程碑。
