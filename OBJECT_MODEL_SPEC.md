# CP Web — Object Model Specification

- 版本：1.0.0
- 日期：2026-12-29
- 狀態：業務決策已確認。TASK-009A 已獨立審查並人工合併（PR #12）。TASK-009B 已審查並合併（PR #13）。TASK-009C 已合併（PR #14）。TASK-009D 已合併（PR #15）。
- TASK-009E Implementation Baseline：main `ef24c73017716b62aa6e0c391991d78a75613822`（PR #15），16 檔 279/279 通過。
- TASK-009D Implementation Baseline：main `9fe876034f497dd744372c12e6b8c50e4affd820`（PR #14），15 檔 259 項通過。
- TASK-009C Implementation Baseline：main `a6b42c668599ee663b2de074b9123303d64e49d2`（PR #13），13 檔 214 項通過。
- TASK-009B Implementation Baseline：main `444e0df0dff4edf77e9c14700c938789922eb63d`，CI 52445293343、Deploy 52445293351 成功，11 檔 193 項。
- TASK-009A Implementation Baseline：`7ba353c28bb5954deed34e5c84f6fbb613d5bce4`（PR #11）。
- 009A 基準 CI：52256256000；Deploy：52256256051，前次核實均成功。這是基準紀錄，本次 PR 驗證另列。
- TASK-009E 已合併（PR #16）。TASK-009F 分支已實作，待獨立審查與人工合併。1.0.0 僅凍結 TASK-009 已確認範圍，未來 Object 功能仍有待確認項目。

## 1. 原則與流程

Domain Model 為正式業務資料唯一來源。domain-model 僅依賴 shared；geometry-core 可依賴兩者；跨套件只走公開入口。禁止反向依賴、循環依賴、DOM、Renderer 及 UI 依賴。沿用 NUMERICAL_SPEC.md；不變更 Decimal P40、ROUND_HALF_EVEN、局部輪廓及暫時數值防護。正式值以十進位字串建立，Renderer Number 不得回寫。

FLOW-009 A：逐子任務凍結規格、開發、獨立 PR、獨立審查、人工 Merge；後續以合併後 main 為基準。每次追蹤決策、驗收、測試位置及 PR 結果。Confirmed/Pending 表示已確認未實作；Implemented 須有程式與驗證證據；TBD 尚未決；Deferred 明確延後。除 §12、§15、§16 標明的 009A～C 實作外，其餘新增規格為 Confirmed/Pending，除非明列 TBD 或 Deferred；TASK-008 既有 Shape 能力不因此變更。

## 2. Object 與 Shape（OBJ-D01～04、D09-6）

一個 Object 為一個業務實體。正式 kind 為 `outline | lead | land | board`，採字串判別聯合。Outline、Lead、Board 各持有一個 PlacedShape；Land 持有 Padstack Layers。四類均支援 Rectangle、Circle、Oblong、DShape（Land 以 Layer 為單位）。建立後禁止改 Object Type、Shape Type、Oblong 長軸及 DShape 局部 Direction；允許合法 Resize、Rotation。標準 Shape 以參數主導、局部包圍盒中心定位、固定語意 Component Key、精確封閉 CCW；世界包圍盒依實際幾何求得。參數加工與自由輪廓 Deferred，不建立占位 API。

## 3. ID（OBJ-D07-1～7）

ObjectId、PadstackLayerId 為不同 branded string；呼叫端提供 UUID，Factory 不產生亂數。嚴格 UUID v4：8-4-4-4-12 ASCII 十六進位，version 4，variant 8/9/a/b；接受大小寫，儲存小寫；拒絕前後空白、URN、大括號、非字串、其他版本、Nil。每種 ID 在同一 Footprint 各自唯一，兩個命名空間可有相同字串。建立後 ID 不可改。不得以名稱或索引作身分。

## 4. Object Name（OBJ-D09-1～6、11～17）

Name 僅供顯示；手動建立、改名、匯入可同類或跨類重名，不自動修正。必須非空字串，拒絕純空白、前後空白、控制字元；允許 Unicode、一般標點及內部空白；保留大小寫、前導零及原始字串，不 trim 或 Unicode 正規化；未設定產品長度上限。

預設名一律 Shape Type + `_` + 最小可用正整數；前綴 Rectangle、Circle、Oblong、DShape。Land 以 Primary Layer Shape Type 為準。呼叫端提供相同 Object Type 的所有現有名稱，生成器以完整字串比對；Rectangle_01、rectangle_1 不占 Rectangle_1；1、2、4 已用則選 3。刪除後可重用。Factory 接收完整名稱，不查集合；名稱生成器不保證並行交易唯一性，且手動重名合法。改 Shape 尺寸、Layer Type 不自動改名。

D09-4 舊 Object Type 前綴已被取代；D09-5、13、15 的獨立 Layer Name 提案作廢，D09-14 修正為 Layer Type 即顯示名稱，不保存獨立 Name。D09-17 A：同 Object Type 內獨立流水號。

## 5. Pin Number（OBJ-D09-7～10、18～20）

不存在 Pin Name 欄位或別名。Lead、Land 各持有可編輯 pinNumber；Outline、Board 無此欄位。Land 的正式值屬整個 Land，不屬 Primary Layer，也不限制編輯入口（舊 D09-7D 已取代）。依 [TASK-013D](docs/tasks/TASK-013D.md) PNV-D01 取代原允許 Unicode 與內部空白的腳號條款。只接受原始字串，Factory 省略或自有 undefined 時預設空字串。空字串合法，其餘每個碼元須在 U+0021～U+007E，禁止所有空白，不轉換或截斷，無產品長度上限。完全字串比對，A1/a1、01/1 不同；非空值在 Lead 內及 Land 內各自唯一，跨類可相同；空字串排除唯一性。修改重複值拒絕並保留原資料。Name 與 Pin Number 獨立，不自動同步；Layer 變更不影響 Pin Number。

## 6. Visible / Locked（OBJ-D10-1～5、D11-1～3）

Object 與每個 Land Layer 均持有布林 visible、locked，預設 true、false，皆為持久化正式屬性。Land 有效子層可見性 = land.common.visible && layer.visible；有效鎖定 = land.common.locked || layer.locked。父狀態不覆寫子層原值。隱藏只影響呈現與畫布 Hit Test/框選，仍可從 Object List 選取並在未鎖定時編輯；正式幾何、約束、引用、唯一性及正式匯出不排除。3D 具體投影與 Dimension 標註可見性 TBD。ENV-004 仍包含隱藏與鎖定的正式尺寸。

Locked 保護正式資料（名稱、Pin Number、幾何、結構、刪除等）；允許選取、檢視、Visible 切換、解除自身鎖定、建立引用及正式計算。父鎖定禁止變更子層 Locked，仍允許切換子層 Visible。已鎖子層不得移除或改類型，父未鎖時可排序已鎖子層。D11-3 A：若整體 Land 操作會改變任何有效鎖定 Layer 的世界幾何，拒絕整個操作；不得僅移動未鎖定層。主層固定側邊 Resize 的補償亦須檢查其他鎖定層。依 §17 保護正式父定位，父未鎖時精確同值不受其他子鎖阻擋。禁止刪除含鎖定子層的 Land。Undo/Redo、匯入與 Constraint 交易細節留待後續確認；不得以候選 API 繞過鎖定。

## 7. Land / Padstack（OBJ-D05-1～7、D06～D06-7）

不可變 Layer 陣列 1～8 層，類型精確為 Top、Bottom、Soldermask_Top、Soldermask_Bottom、Pastemask_Top、Pastemask_Bottom、Internal、Drill；各類型最多一層，任一類可單獨存在，每層一個標準 Shape，32 種組合皆合法。無獨立 Layer Name；無 Linked/Expansion；矩陣鋼網開口用獨立物件。

建立時第一層為永久主層，自由排序後身分不變，保存 primaryLayerId，不可移除或重新指定。Land 保存世界 Transform2D，Layer 保存局部 Transform2D，預設零位移及零旋轉；主層局部位置固定 (0,0)，局部旋轉可改。Land Position 為主層中心。子層世界中心 = 父位置 + 依父旋轉轉換的局部偏移；世界角度為父子角度和正規化至 [0,360)。不保存重複世界衍生資料。

未來 UI 預填主層 Shape 類型、尺寸、必要方向及局部旋轉，建立前可修改。Factory 仍預設零 Transform，各層互相獨立。

依 §17，局部編輯器 UI 延後，主層禁止獨立設定位置。全層 Bounds 包括隱藏及鎖定層，無整體 Resize。整體移動旋轉不改局部定位；固定中心 Resize 不補償；固定側邊 Resize 主層由 Land Position 吸收補償，其他層局部值不變；非主層補償自身局部位置。所有操作受 §6 鎖定政策約束。所有層可改類型（含主層），保留 ID、Shape、Transform、引用及主層身分；顯示名稱隨類型改變。候選須唯一，UI 排除已用類型，不自動交換。

## 8. Component Reference（OBJ-D08-1～3）

一般 Object 使用 objectId + componentKey；Land 必須使用 objectId + layerId + componentKey，採判別聯合。無 Shape ID；Circle key 為 arc，其餘為 bottom/right/top/left。驗證所屬物件、層及 key。改名、位移、旋轉、合法 Resize、Layer Type 修改、排序保留引用。刪除再建須新 ID，舊引用失效，不自動連回。Feature Reference、Dimension 刪除交易及拓樸重映射 TBD。

## 9. Factory、Update、集合（OBJ-D13-A1～4、D14-A1～3、D17-A1～3、D18-A1）

各 Object 獨立 Factory，共用驗證；嚴格型別、不自動轉換（UUID 小寫正規化為明確例外）。具預設值欄位省略或 undefined 使用預設；null 拒絕；必填欄位不得省略。標準 Factory 見 §15，Land 見 §16；009A 只建立共同欄位，不是完整 Entity。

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
| Pin | 空字串、94 個可列印非空白 ASCII 字元及其組合合法；任意空白、控制字元、DEL、非 ASCII、孤立代理碼及非原始字串拒絕；A1/a1、01/1 不重複；多空值合法；相同非空值拒絕 |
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
| D01～04、D09-6～10、D13～14 | C 的 Land Entity、圖層與 Pin 編輯（標準物件見 §15） | §16 | land.test.ts | 已合併 |
| D05、D06、D09-5/13/14/15 修訂、D10～11 | D 定位與世界幾何鎖定（初始定位與父子旗標見 §16）；無獨立 Layer Name | §17 | land-geometry.test.ts | 已合併 |
| D08、OBJ-D08-E1～E3 | E 單物件引用 | §18 | component-reference.test.ts | 已合併（PR #16） |
| OBJ-D17-F1、OBJ-D11-F1、OBJ-D17-F2 | F 集合整合 | §19 | object-collection.test.ts | 分支已實作，待獨立審查與人工合併 |
| D12、D15、D16、D13～20 剩餘 | 後續對應任務 | 待確認 | 未實作 | TBD |

009A Identity & Common Properties → 009B Standard Object → 009C Land/Padstack → 009D Land Geometry/Transform → 009E Component Reference → 009F Integration/Regression。各自獨立 PR。009F 跨功能案例：Drill 先建再改 Bottom 主層 ID 不變；八層全滿拒絕新增；Land (10,20) 旋轉 90°、偏移 (0.15,0) 得 (10,20.15)；主層中心 X=10 寬4→6 固定左側得 X=11，次層偏移0.5 得11.5（前提無鎖定阻礙）；鎖定次層世界幾何改變則整體拒絕；刪層重建舊引用失效；偽造 PlacedShape 拒絕。

## 13. TBD / Deferred 與數值里程碑

Object List 階層、群組、陣列、複製與刪除交易、跨歷史引用生命週期、Feature、完整文件與交易 API、Undo/Redo 歷史範圍、匯入、Constraint 細節尚待確認。Chamfer/Fillet、Combine OR/NOT/AND/XOR、Pin Template、Linked/Expansion、Lead/Land 轉換延後，不建立占位欄位。

Numerical Robustness Validation 必須在 Constraint Engine 正式開發前完成：代表性產品尺寸、極端比例、大座標小位移、旋轉相消、精度損失、累積誤差預算及正式容差策略。P40 相對誤差及雙軸旋轉相消判準僅暫時安全防護，不是產品容差；一般角度世界輪廓不保證精確封閉。本版不修改 NUMERICAL_SPEC.md。

## 14. 版本紀錄

0.1.0：TASK-009A 人工審查版，記錄已確認決策及後續待決事項；取代交接檔中的舊命名、Layer Name、Pin Name 與整體凍結流程提案。本版另納入兩項 A 方案確認、009A 分支實作與驗收對照。

0.1.0（PR #12 第一輪修正）：補登既有 OBJ-D19-A8、A9，新增 OBJ-D19-A10 B 與 R1-AC01～10 驗收對照，保留 AC-009A-01～25。

0.2.0（2026-12-29）：保留 009A 歷史，新增 §15 標準物件、31 項決策及 43 項驗收。

0.3.0（2026-12-29）：009B 已合併，新增 §16、六項產品決策、八項技術決策及 34 項驗收。

0.4.0（2026-12-29）：009C 已合併，新增 §17、五項產品決策、九項技術決策及 42 項驗收。

0.5.0（2026-12-29）：009D 合併，新增 §18、三項產品決策、八項技術決策、35 項驗收與 NRV-009D-01。

1.0.0（2026-12-29）：009E 合併，§19 集合契約與引用查找。

## 15. TASK-009B Standard Object

### 15.1 範圍與責任

domain-model 定義唯讀 Outline、Lead、Board。每個實例只有 kind、common（ObjectCommonFields）、placedShape，Lead 另有必備 pinNumber 字串。無頂層 ID、Name、旗標別名或 Pin Name。StandardObjectByKind 以唯讀 outline、lead、board 映射三型別，StandardObjectKind 是其鍵，StandardObject 是其值的判別聯合。ObjectKind 仍含 land，StandardObject 不含。三種物件各支援 §2 的四種 Shape。

### 15.2 公開型別與操作契約

geometry-core 的 assertPlacedShape(value: unknown): asserts value is PlacedShape 直接檢查原私有 WeakSet，不重建、不求世界包圍盒。009B 當時 application-core 僅匯出下列 11 個函式及兩種輸入型別，不轉匯出正式 Entity。StandardObjectInput 延伸 ObjectCommonFieldsInput，增加 readonly placedShape: PlacedShape。LeadInput 再增加 readonly pinNumber?: string | undefined。

009C 擴充的三項共同屬性操作見 §16.3，其餘維持原契約。下表 T extends StandardObject，更新結果 K 為 StandardObjectByKind[T['kind']]，保留單一種類或聯合，不承諾保留外加欄位或更窄的型別。Point2D、Shape、DecimalValue、ResizeAnchor 沿用原型別。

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

009B 本機驗證涵蓋 01～42，43 對應 CI 52454059571 成功，已獨立審查並合併 PR #13。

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

009B 的終點是單一合法候選。當時延後的 Land 結構與旗標見 §16。009B 交付時 009C～F、Footprint 集合、Land/Padstack、階層、引用、父子旗標、交易、Command、Undo/Redo、Dimension、Constraint、UI、Renderer、檔案與 §13 延伸功能均未實作。保留 §13 TBD 與 Numerical Robustness Validation 前置里程碑。

## 16. TASK-009C Land / Padstack Model

### 16.1 範圍與六項人工產品決策

009C 建立單一 Land 候選、局部圖層及初始定位。產品決策（User Decision）與驗收對照如下。AC 省略 AC-009C-。已由 PR #14 合併。

| ID | 選擇 | 契約 | 實作或文件 | AC | 狀態 |
|---|---|---|---|---|---|
| OBJ-D05-C1 | C | 新增 Layer 介面預填 Primary Layer 的 Shape Type、尺寸及必要方向參數，正式建立前可修改 | §7、§16.6 | 30 | Confirmed / Pending（UI） |
| OBJ-D11-C1 | A | 禁止移除已鎖定的非主層，必須先解鎖 | removePadstackLayer | 20 | Confirmed / Implemented |
| OBJ-D11-C2 | A | Land Locked 時禁止修改子層自身 Locked | setPadstackLayerLocked | 18 | Confirmed / Implemented |
| OBJ-D05-C2 | B | 正式 Layer 集合允許自由排序，Primary 身分不變 | reorderPadstackLayers | 06、22 | Confirmed / Implemented |
| OBJ-D11-C3 | B | Land 未鎖定時，允許已鎖定 Layer 重新排序 | reorderPadstackLayers | 23 | Confirmed / Implemented |
| OBJ-D06-C1 | B | 新增 Layer 介面預填 Primary Layer 局部旋轉，正式建立前可修改 | §7、§16.6 | 30 | Confirmed / Pending（UI） |

### 16.2 委託技術設計（Technical Decision）

| ID | 實作與理由 | AC |
|---|---|---|
| TD-C01 | domain-model/src/land.ts 擁有正式型別。application-core/src/index.ts 保留標準操作及單一入口，land.ts 負責 Land 與層操作。沿用既有三個下層公開入口，無新依賴。 | 01、27～32 |
| TD-C02 | provenance.ts 共用 Object WeakSet，再依 kind 區分 Standard 與 Land。land.ts 的 Layer WeakSet 獨立。只登記合法凍結結果，保留歷史候選。複製、凍結仿造、JSON 還原及斷言不取得資格。 | 09、12、13、29 |
| TD-C03 | land.ts 的 transform 用 transform2D 建立世界與局部定位。placeShape 驗 Shape 並保留實例，使用原 DecimalValue 精確規則。只保存一份局部幾何。 | 07～09、30、32 |
| TD-C04 | snapshot.ts 逐層取 Factory、Transform、Point 的可列舉自有資料描述符。拒絕多餘自有鍵、Symbol、繼承正式欄位、存取器。陣列只取原生 length 與密集自有資料索引，不用外部方法或迭代器，避免二次讀取。 | 10、11 |
| TD-C05 | createLand 先驗所有層來源、1～8 容量、正規化 ID 及精確類型唯一性、首層零偏移，再凍結獨立陣列。共用合法 Layer，避免深拷貝。 | 02～08、24 |
| TD-C06 | 共同欄位映射擴充到四類。Layer 更新僅經 Land 和 ID，避免繞過父鎖。標準幾何操作保留標準來源斷言。 | 14～18、27～29 |
| TD-C07 | 新增附尾，移除保序，排序驗證正規化後完整 ID permutation，拒絕缺漏、重複、未知 ID。主層永久依 ID，順序不代表 PCB 疊構或 UI 暫時排序。 | 19～24 |
| TD-C08 | 來源 → 輸入 → 目標與候選結構 → 適用鎖定 → 精確 No-op → 凍結登記。錯誤原樣傳遞，失敗不修改原實例、不部分更新。 | 15、18～26 |

### 16.3 正式型別及 Public API

- domain-model 匯出 §7 的 LayerType、PadstackLayer（id、type、visible、locked、局部 placedShape）、Land（kind='land'、common、pinNumber、世界 transform、primaryLayerId、readonly layers）、ObjectByKind（StandardObjectByKind 加 land）及 FootprintObject（四種值的聯合）。欄位均 readonly。StandardObject 保持三類，無獨立層名稱或腳號。
- application-core 的 PadstackLayerInput 必填 id、type、shape，可選 transform、visible、locked。LandInput 延伸 ObjectCommonFieldsInput，必填 layers，可選 pinNumber、transform。僅省略或自有 undefined 套預設，拒絕 null。旗標預設 true、false，腳號空字串，Transform 預設零位移與零旋轉。指定時須有 position（kind='point'、x、y）與 rotation，角度正規化至 [0,360)。主層可非零旋轉，其他層可偏移。可建立初始鎖定候選。不凍結呼叫端輸入，不限制原型。
- ID、名稱和腳號沿用 §3～5。每次查詢都驗來源及正規化 UUID。Object 與 Layer 分屬獨立命名空間。允許同 ID 候選。預設名稱由呼叫端按 primaryLayerId 找到主層，用其 Shape kind 呼叫 generateDefaultObjectName。結構變更不自動改名或改腳號。
- 以下 id 均為 PadstackLayerId，所有 assertion 接收 unknown 並縮窄為對應正式型別。

| 操作 | 參數與結果 |
|---|---|
| createPadstackLayer、createLand | 對應 Input → PadstackLayer、Land |
| assertPadstackLayer、assertLand、assertFootprintObject | 只接受對應登記來源 |
| renameObject、setObjectVisible、setObjectLocked | T extends FootprintObject 與 string 或 boolean → ObjectByKind[T['kind']]，不保留任意擴充欄位 |
| setLandPinNumber | Land、string → Land |
| addPadstackLayer、removePadstackLayer、reorderPadstackLayers | Land 加上合法 Layer、id 或 readonly ID 陣列 → Land |
| setPadstackLayerType、setPadstackLayerVisible、setPadstackLayerLocked | Land、id、對應 LayerType 或 boolean → Land |
| isPadstackLayerEffectivelyVisible、isPadstackLayerEffectivelyLocked | Land、id → boolean（§6，即時計算，不保存） |

所有實質更新新建 Land。共同屬性另建 common，腳號僅換 Land。層操作重建陣列，只有層屬性修改另建目標層。共用未變 common、世界 Transform、所有未修改層及既有局部 PlacedShape。合法同值或同序回傳原 Land。無公開登記、通用 Patch、替換或主層改派。定位更新見 §17。

非法來源、種類、UUID、類型字串、欄位或描述符拋 TypeError。合法 ID 不存在、重複 ID 或類型、容量、主層移除或偏移、非法排列及鎖定衝突拋 RangeError。下層幾何及數值錯誤維持原契約。

### 16.4 Locked 操作矩陣

| 操作 | Land Locked | 僅目標 Layer Locked | 皆未鎖定 |
|---|---|---|---|
| 修改 Land Name | 拒絕 | 允許 | 允許 |
| 修改 Land Pin Number | 拒絕 | 允許 | 允許 |
| 修改 Land Visible | 允許 | 允許 | 允許 |
| 修改 Land Locked | 允許 | 允許 | 允許 |
| 新增 Layer | 拒絕 | 允許 | 允許 |
| 移除非主層 | 拒絕 | 拒絕 | 允許 |
| 移除主層 | 拒絕 | 拒絕 | 拒絕 |
| 修改 Layer Type | 拒絕 | 拒絕 | 允許 |
| 修改 Layer Visible | 允許 | 允許 | 允許 |
| 修改 Layer Locked | 拒絕 | 允許 | 允許 |
| Layer 排序 | 拒絕 | 允許 | 允許 |
| 有效狀態查詢 | 允許 | 允許 | 允許 |

鎖定優先於同值及同序判斷。其他層鎖定不阻止新增合法層、改 Land 名稱或腳號。允許新增已鎖定層。層類型變更不得交換，不修改 ID 或主層資格。

### 16.5 AC-009C-01～34 與測試追溯

各列對應 feat/task-009c-land-padstack 的 PR Files changed 與 Head Checks。預設測試位置為 packages/application-core/tests/land.test.ts，C 編號對應測試名稱。型別測試由 tsc 驗證。34 的外部狀態依實際 PR 記錄。

| AC | 驗收條件 | 測試或靜態證據 |
|---|---|---|
| AC-009C-01 | 正式型別、完整 Object 聯合、readonly，Layer 無 Name / Pin | land-types.test.ts C01 |
| AC-009C-02 | 八種 Layer Type × 四種 Shape 全部合法，任一類型可單獨存在 | C02 sole 32 組 |
| AC-009C-03 | 1～8 層容量限制，空及超量拒絕 | C03 capacity |
| AC-009C-04 | Layer Type 精確驗證、唯一性、無自動交換 | C04 exact types |
| AC-009C-05 | UUID 正規化、同 Land Layer ID 唯一、ID namespace 分離 | C05 normalized identities |
| AC-009C-06 | Primary 首層確立、不可移除或重新指定 | C06 primary follows its ID |
| AC-009C-07 | Primary 零位移、可非零旋轉、次層可偏移 | C07 independent normalized transforms |
| AC-009C-08 | 父子 Transform 預設、正規化、凍結，無衍生世界欄位 | C08 sole、independent transforms |
| AC-009C-09 | Shape 來源驗證、拒絕偽造、保留合法幾何 | C09 shared object registration |
| AC-009C-10 | Land / Layer Factory 嚴格欄位及巢狀 Descriptor | C10 snapshot every level |
| AC-009C-11 | 陣列密集 Snapshot，拒絕 Getter、Hole、額外鍵 | C11 capture dense arrays |
| AC-009C-12 | 來源 Assertion 正確區分，拒絕外部仿造資料 | C12 shared object registration |
| AC-009C-13 | 允許合法同 ID 候選，無全域 ID Registry | C13 normalized identities |
| AC-009C-14 | Name / Pin 預設與格式契約，沿用主層 Shape 命名依據 | C14 primary follows its ID、common changes |
| AC-009C-15 | Land Name / Pin 更新與 Locked，無跨集合查詢 | C15 common changes |
| AC-009C-16 | 父子 Visible / Locked 預設及有效狀態真值表 | C16 truth tables、sole |
| AC-009C-17 | 父切換保留子旗標，Layer Visible 例外 | C17 truth tables |
| AC-009C-18 | 父鎖定拒絕子 Locked 更新，包含同值 | C18 truth tables |
| AC-009C-19 | 新增附尾、來源、容量、唯一性、父鎖定 | C19 capacity、append |
| AC-009C-20 | 移除非主層，拒絕鎖定或主層，保留相對順序 | C20 append、primary follows its ID |
| AC-009C-21 | 任意 Layer Type 合法修改，保留 ID、幾何、Primary、Pin、Name | C21 layer edits、primary follows its ID |
| AC-009C-22 | 完整 ID permutation，自由移動 Primary，拒絕非法排列 | C22 primary follows its ID |
| AC-009C-23 | 子鎖定允許排序，父鎖定拒絕，包含同序 | C23 primary follows its ID |
| AC-009C-24 | 完整 Structural Sharing 矩陣 | C24 common changes、append、layer edits、primary follows its ID |
| AC-009C-25 | 合法 No-op 回傳原實例，Locked 先於 No-op | C25 common changes、layer edits、truth tables |
| AC-009C-26 | 錯誤分類、來源優先、失敗原資料不變 | C26 validate before lock、candidate conflicts |
| AC-009C-27 | 無任意替換、Patch、Register 或獨立 Layer Update | types.test.ts 公開清單、land-types.test.ts |
| AC-009C-28 | Canonical Kind Mapping 與既有 API 回歸 | land-types.test.ts C28、entity.test.ts |
| AC-009C-29 | Standard Geometry API 拒絕 Land，009D 未提前實作 | C29 shared object registration、land-types.test.ts |
| AC-009C-30 | UI 預填僅記錄需求，Factory 維持零 Transform 預設 | §7、C30 sole、independent transforms |
| AC-009C-31 | 無新依賴、無反向依賴、單一公開入口 | 根 tests/packages.test.ts、tests/consumer.mts、manifest diff |
| AC-009C-32 | 無數值或幾何演算法改動，NUMERICAL_SPEC 不變 | geometry-core、shared、NUMERICAL_SPEC.md 基準 diff |
| AC-009C-33 | 全部既有測試、npm ci、npm run verify、git diff --check 通過 | npm ci、verify、git diff --check |
| AC-009C-34 | 文件版本、決策與測試追溯、PR CI、獨立審查 | 四份文件、PR #14 已合併 |

### 16.6 延後事項與後續交接

- Confirmed / Pending：新增 Layer 的 UI 預填見 §7，不提供預填 Helper，介面可於建立前修改，建立後 Shape、尺寸、旋轉不連動。
- Implemented：§17 處理父子世界合成、輪廓與 Bounds、位置與旋轉更新、Resize、主層固定側邊補償及世界幾何鎖定。
- 009E 引用與失效見 §18。009F 跨 Land Layer ID、Object ID、分組腳號唯一性與集合整合見 §19。重建須給新 ID，歷史重用防護尚未實作。未來還原須保存主層 ID，不得依順序推導。
- 含鎖定子層的 Land 禁止整體刪除（§19）。TBD：交易授權、歷史等見 §13。候選來源不授權正式提交。描述符快照不保證抵禦任意敵意 Proxy。保留 Numerical Robustness Validation 里程碑。

## 17. TASK-009D Land Geometry / Transform

### 17.1 User Decisions

| Decision ID | 方案 | 正式契約 |
|---|---|---|
| OBJ-D11-D1 | A | Locked 保護正式世界 Transform，不考慮旋轉對稱或外觀等價 |
| OBJ-D11-D2 | B | Land 未鎖定且整體定位為精確 No-op 時，即使存在鎖定子層仍允許 |
| OBJ-D06-D1 | A | Primary Layer 不提供獨立位置修改，即使輸入零亦拒絕 |
| OBJ-D06-D2 | A | 未來 Layer Property Editor 使用 Local Coordinate；UI 延後 |
| OBJ-D06-D3 | A | Land 不提供整體 Resize，各 Layer 獨立修改 |

依序對應 AC-009D-24～25、36（protectChildren），23（move），12（setPadstackLayerLocalPosition），11～13、40（局部 API，UI 延後），14、37、40（逐層 resizePadstackLayer）。程式位於 application-core/src/land-geometry.ts。

### 17.2 Technical Decisions 與驗收索引

| 決策 | 實作與邊界 | AC-009D |
|---|---|---|
| TD-D01 | geometry-core/src/placement.ts 的 composeTransforms 先檢查 Transform。世界中心為父位置加上依父角旋轉的局部中心，角度用 modularSum 對 360° 取餘。零偏移保留父位置，零角保留向量，結果凍結。 | 01～03、33 |
| TD-D02 | land-geometry.ts 依 ID 取層，以 placeShape 建暫時世界定位。worldComponents 保留鍵，shapeWorldBounds 求真實線弧極值，union 包含全層，與順序、類型、顯示或鎖定無關。不得以旋轉局部框替代。 | 04～08 |
| TD-D03 | application-core/src/index.ts 限定九個新增入口，land-geometry.ts 只接受正式 Land。geometry-input.ts 共用快照。 | 08～13、31、37 |
| TD-D04 | placement.ts 共用 planResize、applyLocal 和父座標補償，業務層只按主層 ID 選擇補償座標系。 | 14～20、35 |
| TD-D05 | placement.ts 共用 translate、checkMove、checkTranslation。合成與兩種補償沿用同一數值契約。 | 33～36、38 |
| TD-D06 | move 和 changeLayer 先驗候選，依正式父定位與精確相等保護鎖定層。 | 21～28、32、36 |
| TD-D07 | provenance.ts、land.ts 及 placement.ts 各沿用既有私有來源。只在驗收候選後呼叫 edit 或 register。 | 29～32 |
| TD-D08 | 兩套件 standard-object.ts 分離型別與操作。domain-model 的 land.ts 不再反向引用入口。application-core 的 object-properties.ts 管共用屬性，land.ts 管結構，幾何讀寫獨立。 | 37～40 |
| TD-D09 | Vitest 驗解析值、極端拒絕及歷史實例，tsc 驗型別，Node 24 和 Vite 驗入口。 | 01～42 |

### 17.3 公開操作

```ts
getPadstackLayerWorldTransform(
  land: Land,
  id: PadstackLayerId,
): Transform2D

getPadstackLayerWorldComponents(
  land: Land,
  id: PadstackLayerId,
): ReturnType<typeof worldComponents>

getPadstackLayerWorldBounds(
  land: Land,
  id: PadstackLayerId,
): BoundingBox2D

getLandWorldBounds(
  land: Land,
): BoundingBox2D

setLandPosition(
  land: Land,
  position: Point2D,
): Land

setLandRotation(
  land: Land,
  rotation: DecimalValue,
): Land

setPadstackLayerLocalPosition(
  land: Land,
  id: PadstackLayerId,
  position: Point2D,
): Land

setPadstackLayerLocalRotation(
  land: Land,
  id: PadstackLayerId,
  rotation: DecimalValue,
): Land

resizePadstackLayer(
  land: Land,
  id: PadstackLayerId,
  parameters: Shape['parameters'],
  anchor?: ResizeAnchor,
): Land
```

父和子皆為絕對設定，分別採世界與局部座標。依 primaryLayerId 辨識主層，排序或改類型不改身分。主層局部位置固定零且禁止設定，局部角度可改。Standard 幾何 API 仍排除 Land。無 Layer 世界定位寫入、任意替換或通用 Patch。

Point 限 kind='point'、x、y。完整尺寸為 Rectangle / Oblong 的 width、height，Circle 的 radius，DShape 另需在寬高外提供 direction。Anchor 可省略，x 為 left / center / right、y 為 bottom / center / top，省略或 undefined 取 center，拒絕 null。依 §15 只讀可列舉自有資料描述符，拒絕存取器、繼承正式欄位、未知鍵與 Symbol，不回讀或凍結外部輸入，保留 DecimalValue。無任意 Proxy 隔離保證。

### 17.4 純幾何與安全限制

- 公開 composeTransforms(parent: Transform2D, local: Transform2D): Transform2D。
- 私有 planResize(input: PlacedShape, parameters: Shape['parameters'], anchor: ResizeAnchor = {}) 回傳 { next: Shape, local: Vector2D }。重建保留類型、Oblong 長軸及 DShape 方向。由新舊局部半尺寸差取得未旋轉位移，左或下為正差，右或上反號，中心或無尺寸變化為零。
- 公開 resizeShapeAtParentTransform(input: PlacedShape, parent: Transform2D, parameters: Shape['parameters'], anchor: ResizeAnchor = {}, compensation: 'parent' | 'local' = 'local') 回傳凍結的 { parent: Transform2D, placement: PlacedShape }。主層用 parent，原始向量按父子合成角度旋轉一次再加於父位置。次層用 local，按局部角旋轉後加至自身位置，另將原向量依合成角度旋轉，對比新舊合成世界中心差。兩者保持旋轉及未編輯層的局部資料。原 resizeShape 仍僅處理自身。
- 每個受影響中心都要安全合成。軸向 0/90/180/270° 用 requireSum 精確驗和。一般角度以 P40 HALF_EVEN 檢查 1 加上 (回收位移 / 預期位移 − 1) 的平方仍等於 1。只有雙軸非零時，預期與實際分量絕對值均小於較小原始分量絕對值，且加至該尺度均無法辨識，才可豁免相消殘差。預期零但額外移動亦須拒絕，除非符合該相消規則。
- 009C Factory 仍接受原合法局部資料，極端情況可能在查詢或更新時拒絕。一般角度世界輪廓不保證精確封閉，解析包圍盒無區間外擴保證。暫時防護不構成產品容差或完整誤差預算。1e-37 僅供小尺度解析值測試。Constraint Engine 前仍須 Numerical Robustness Validation。

### 17.5 鎖定、來源及共用

依序驗正式來源、正規化 ID 與操作輸入、候選及必要數值、父鎖、直接目標鎖、精確 No-op、其他子鎖，最後才登記。精確比較 Decimal 座標、正規化角度、類型、全部尺寸及方向。父同值可免重投影。父實質改變即保護鎖定子層，與外觀、對稱及投影捨入無關。查詢不回寫。格式、來源或結構錯誤為 TypeError，合法但未知 ID、主層定位限制、方向、鎖定及數值限制為 RangeError，下層例外原樣傳遞。

| 操作 | 父鎖定 | 直接目標鎖定 | 其他子層鎖定 |
|---|---|---|---|
| Land Position / Rotation 實際改變 | 拒絕 | N/A | 拒絕 |
| Land Position / Rotation 精確同值 | 拒絕 | N/A | 允許 |
| Primary Local Position | 拒絕 | 拒絕 | 拒絕 |
| Secondary Local Position | 拒絕 | 拒絕 | 允許 |
| Primary / Secondary Local Rotation | 拒絕 | 拒絕 | 允許 |
| Layer Resize 無父補償 | 拒絕 | 拒絕 | 允許 |
| Primary Resize 有父補償 | 拒絕 | 拒絕 | 拒絕 |
| 世界幾何查詢 | 允許 | 允許 | 允許 |

父鎖及直接目標鎖均禁止同值寫入。未改變父定位的操作不受其他鎖定層阻擋。

| 操作 | Land | Common | Parent Transform | Layer Array | 目標 Layer |
|---|---|---|---|---|---|
| Land Position / Rotation | 新 | 共用 | 新 | 共用 | 共用 |
| Secondary Local Position / Rotation | 新 | 共用 | 共用 | 新 | 新 |
| Primary Local Rotation | 新 | 共用 | 共用 | 新 | 新 |
| 固定中心 Resize | 新 | 共用 | 共用 | 新 | 新 |
| Secondary 固定側邊 Resize | 新 | 共用 | 共用 | 新 | 新 |
| Primary Resize 有父補償 | 新 | 共用 | 新 | 新 | 新 |
| 合法 No-op | 共用 | 共用 | 共用 | 共用 | 共用 |

未編輯的 Layer 及其 PlacedShape 共用，純定位保留 Shape。失敗不修改歷史實例、不登記新 Entity。來源資格不代表交易授權。

### 17.6 AC-009D 與測試追溯

PR #15 已合併。第一輪審查基準的 npm ci 與 npm run verify 通過，16 檔 275 項（保留基準 259 項）。下表 G 為 geometry-core/src/placement.ts，L 為 application-core/src/land-geometry.ts，I 為 application-core/src/geometry-input.ts。D 開頭的案例見 application-core/tests/land-geometry.test.ts。以 feat/task-009d-land-geometry → main 的 PR Files changed、Head Checks 及獨立審查為外部證據。42 外部追溯見 PR #15。

| AC | 條件 | 實作 | 測試或靜態證據 |
|---|---|---|---|
| AC-009D-01 | 父子 Transform 公式正確，使用 Decimal 並正規化角度 | G L | D-N01、02 |
| AC-009D-02 | Cardinal Rotation、零偏移精確，包含 (10,20.15) 解析案例 | G | D-N01 |
| AC-009D-03 | 一般角度及父子角度合成正確，包含 30° / 45° 解析案例 | G | D-N05、07 |
| AC-009D-04 | 世界輪廓保留 Component Key，Arc 使用解析極值能力 | L | D04–08 |
| AC-009D-05 | 各 Layer World Bounds 正確 | L | D04–08 |
| AC-009D-06 | Land Bounds 包含 Hidden / Locked Layer，與排序及 Type 無關 | L | D04–08 |
| AC-009D-07 | Land Position 不改為 Bounds Center，不新增世界衍生欄位 | L | D04–08、land.test.ts C02 |
| AC-009D-08 | 查詢驗證正式來源與 ID，Locked 時允許查詢 | L | D04–08、D30–32 |
| AC-009D-09 | Land 絕對世界位置更新正確，所有局部資料不變 | L | D09–13 |
| AC-009D-10 | Land 絕對世界角度更新正確，所有局部資料不變 | L | D09–13 |
| AC-009D-11 | Secondary Local Position 可獨立修改 | L G | D09–13、D-N06、§17.8 |
| AC-009D-12 | Primary Local Position 一律拒絕，包含零值 | L | D-N10 |
| AC-009D-13 | Primary / Secondary Local Rotation 可獨立修改 | L | D09–13 |
| AC-009D-14 | 支援四種 Shape Resize，使用完整參數 | I G | D14–16 |
| AC-009D-15 | 禁止 Shape Type、Oblong 軸、DShape Direction 改變 | G | D14–16 |
| AC-009D-16 | 固定中心 Resize 不進行位置補償 | G L | D14–16 |
| AC-009D-17 | Primary 固定左側 4→6，父 X10→11，次層世界 X11.5 | G L | D-N03 |
| AC-009D-18 | Primary 使用合成世界角度一次補償，局部中心保持零 | G L | D-N04 |
| AC-009D-19 | Secondary 固定側邊補償自身，父及其他 Layer 不變 | G L | D-N05 |
| AC-009D-20 | 雙軸 Anchor、縮小、放大及旋轉後固定側邊正確 | G | D-N05 |
| AC-009D-21 | 父鎖定時所有幾何寫入拒絕，包含同值操作 | L | D-N09 |
| AC-009D-22 | 直接目標鎖定時拒絕幾何寫入，包含同值操作 | L | D-N09 |
| AC-009D-23 | 父未鎖且存在鎖定子層時，父同值及 0°→360° 允許 | L | D-N09 |
| AC-009D-24 | 父實際移動、旋轉時保護鎖定子層，包含對稱 Circle | L | D-N08、D36 |
| AC-009D-25 | Primary Resize 改變父位置且其他 Layer 鎖定時拒絕 | L | D-N09 |
| AC-009D-26 | 無父補償及獨立次層操作不受其他 Layer 鎖定影響 | L | D-N09 |
| AC-009D-27 | Hidden 不影響正式幾何編輯與 Locked 保護 | L | D-N09 |
| AC-009D-28 | 精確 No-op，合法同值回傳原實例 | I L | D09–13、D14–16、D-N09 |
| AC-009D-29 | 完整 Structural Sharing 矩陣，原候選不變 | L land.ts | D09–13、D-N03～05、D14–16 |
| AC-009D-30 | 正式來源及 ID 驗證，歷史候選合法，偽造拒絕 | L land.ts | D30–32、D-N01、D09–13 |
| AC-009D-31 | 嚴格 Point / Parameters / Anchor Snapshot，Getter 不執行 | I snapshot.ts | D31 |
| AC-009D-32 | TypeError / RangeError、驗證優先順序及失敗不修改 | G L | D-N06、09、D30–32 |
| AC-009D-33 | 大座標小位移合成拒絕，Cardinal 精確防護 | G | D-N06 |
| AC-009D-34 | 一般角度位移遺失拒絕，雙軸相消與單軸反例 | G | D-N07 |
| AC-009D-35 | Primary 直接世界補償驗證，Secondary 局部與世界雙重驗證 | G | D-N04～06、D35、D25 |
| AC-009D-36 | 不以投影捨入或外觀等價繞過 Locked / No-op | L | D36、D-N08 |
| AC-009D-37 | 九項 API 型別、Readonly、無任意替換，Standard API 排除 Land | index.ts L | land-types.test.ts D37、types.test.ts、D30–32 |
| AC-009D-38 | 共用數值 Guard，既有 Geometry / Standard 行為不變 | G I | anchor.test.ts、entity.test.ts |
| AC-009D-39 | 模組拆分、公開入口、無新依賴，Node / Vite Consumer 通過 | 兩套件 standard-object.ts | tests/packages.test.ts、tests/consumer.mts、manifest diff |
| AC-009D-40 | UI、整體 Resize、交易等延後，不新增產品容差 | §17.7 | 公開面與基準 diff |
| AC-009D-41 | npm ci、npm run verify、git diff --check，259 項基準測試通過 | 任務分支 | npm ci、verify、git diff --check |
| AC-009D-42 | 文件版本、決策追溯、PR CI 與獨立審查流程 | 四份文件 | PR #15 已合併、CI #27 |

### 17.7 交付邊界

- Confirmed / Pending：未來 Layer Property Editor 採局部座標，UI 與預填延後。
- 009E 引用見 §18。009F 集合整合見 §19。Deferred：交易、歷史、Constraint、Renderer 與檔案。Land 不提供整體 Resize。
- TBD：正式產品容差、尺寸適用範圍及 §13 未決事項。

### 17.8 TASK-009D Round 1 Review（PR #15）

審查基準 `73e679833d48be7a665056600eca7f983b53977d`，CI #25 通過，16 檔 275 項。第一輪獨立審查要求修改。保留 0.4.0 及原 42 項驗收，修正後 CI #26 通過，PR #15 已合併，基準 279/279 通過。

- FINDING-009D-01（P2）：原本直接定位只驗候選中心。D-N06 在父 X=1e39、父角 30°、次層 X=1e25 增加 0.01 時，新舊中心各自可合成，但世界位移從預期 (0.005√3, 0.005) 變成 (0, 0.005)。依 TD-D05，直接定位也須檢查世界位移。
- geometry-core/src/placement.ts 新增公開 assertLocalPositionMove(parent: Transform2D, before: Transform2D, after: Transform2D): void。逐軸用 requireSum 驗證舊座標加局部差值精確等於新座標，再合成新舊中心。局部位置差在父座標系，僅依父角旋轉。checkMove 沿用 §17.4 的軸向精確加法、P40 相對誤差平方與雙軸相消限制，相消尺度取自位移向量。局部差值不可精確回復、舊中心無法安全投影或世界位移失真時，在鎖定與 No-op 前拋出 RangeError。Factory、Standard Object 及 Resize 行為不變。
- 父層絕對平移仍可能使次層投影同值。D36 明定未鎖定時保留正式父定位變更，存在鎖定層即拒絕。若要求每個次層都能回收父平移，會改變該接受範圍。父旋轉可能改變偏移層的中心，但零偏移中心可不動。局部旋轉只改方向。旋轉以正式正規化角度和合成有效性判斷，不以中心或輪廓是否變化判斷。世界輪廓仍有 §17.4 的有限精度限制。
- FINDING-009D-02（P3）：ARCHITECTURE.md 0.9.0 Draft 的需求基準已對齊 PRD.md 0.10.0。

補充驗收依 application-core/tests/land-geometry.test.ts 追溯。R1-AC-01 使用 D-N06 的兩個獨立 Factory 快照證明投影遺失，再驗直接定位及 Resize 均拒絕。R1-AC-02～03 使用 R1 cardinal and general。R1-AC-04～05 使用 R1 cancellation 驗單軸與雙軸正反例。R1-AC-06～07 使用 D-N06、D-N09、D30–32、D36 和 R1 rotations 驗證失敗保留、鎖定及順序。R1-AC-08～10 對照原測試、四個 R1 新測試、本節、架構基準、完整 verify、差異檢查及 PR Checks。

## 18. TASK-009E Component Reference

- TASK-009E Implementation Baseline：main `ef24c73017716b62aa6e0c391991d78a75613822`（PR #15），16 檔 279/279 通過。
- 基準 CI #27（52472051786）、Deploy #17（52472051956）成功。009E 的 PR 證據另見 feat/task-009e-component-reference → main 的 Files changed 和 Head Checks。已合併（PR #16）。

### 18.1 User Decisions

| 決策 | 契約 | 實作與驗收 |
|---|---|---|
| OBJ-D08-E1 A | 失效只報原因，不搜尋、建議、重連或修復目標。 | A，10～14、27～29 |
| OBJ-D08-E2 D | 新 ID 不繼承引用。複製、貼上、Dimension 複製及 ID Mapping 政策延後。 | A，27～29 |
| OBJ-D08-E3 B | 身分與世界數值錯誤分離。局部有效時世界投影仍可能失敗，原錯誤直接傳出。 | A，30～31 |

### 18.2 Technical Decisions 與公開契約

D 為 packages/domain-model/src/component-reference.ts，A 為 packages/application-core/src/component-reference.ts。僅透過各套件 index.ts 公開。

| 決策 | 設計與責任 | AC-009E |
|---|---|---|
| TD-E01 | D 定義身分，A 解析指定物件。沿用 geometry-core 公開入口，無新增依賴、工作區或共用框架。 | 01、33 |
| TD-E02 | D 的 StandardComponentReference 為 readonly { kind: 'standard', objectId: ObjectId, componentKey: ShapeComponentKey }，LandComponentReference 為 readonly { kind: 'land', objectId: ObjectId, layerId: PadstackLayerId, componentKey: ShapeComponentKey }。ComponentReference 是兩者聯合。 | 01～02、08 |
| TD-E03 | D 的 createComponentReference(input: unknown): ComponentReference 建立新凍結資料。equalComponentReferences(a: ComponentReference, b: ComponentReference): boolean 先完整驗證雙方，再比類別、正規化 ID 與 Key。 | 02～08 |
| TD-E04 | A 的 resolveLocalComponent 及 resolveWorldComponent 均接收 (object: FootprintObject, reference: ComponentReference)，回傳 ComponentReferenceResolution。固定失效順序如下。 | 09～14 |
| TD-E05 | A 先做局部查找，再按需投影完整世界輪廓。局部元件共用正式實例。 | 15～21、30～31 |
| TD-E06 | A 每次唯讀解析指定正式快照，不改寫物件或引用，無交易授權。 | 22～29、32 |
| TD-E07 | 兩套件 component-reference.test.ts，另有 types.test.ts、tests/consumer.mts 及 packages.test.ts 驗公開面與回歸。 | 01～34 |
| TD-E08 | 同步本節、PRD、ARCHITECTURE、AGENTS，保留 NUMERICAL_SPEC 0.4.1 及 NRV 追蹤。 | 35 |

引用為可序列化的身分資料。無 Reference ID、Shape ID、名稱、腳號、圖層類型、索引、實例、來源登記或座標快取。建立時不查目標存在性。合法外部 Record 無須預先凍結。所有消費入口重新建立正規快照。僅讀精確自有可列舉資料描述符，不執行存取器，不回讀或修改外部輸入。拒絕 null、陣列、基本值、缺欄、額外鍵（含 Symbol）、不可列舉或繼承的正式欄位。Standard 禁止任何 layerId，包含 undefined 或繼承值。不承諾完整隔離惡意 Proxy。

ID 重用 createObjectId / createPadstackLayerId 的 UUID v4 驗證與小寫正規化。kind 和 Key 嚴格區分大小寫，不裁切或轉型。Circle 使用 arc，其餘使用 bottom、right、top、left。Rectangle 全為直線，Oblong 長軸兩端及 DShape 指定方向為弧。旋轉不改局部 Key。

先 assertFootprintObject，再驗引用。非法來源或輸入拋 TypeError。合法資料依序檢查下表，第一個不符即回傳凍結的 { status: 'invalid', reason }。ComponentReferenceFailureReason 為下列四個字串的聯合。成功回傳凍結的 { status: 'resolved', component: ShapeComponent }。ComponentReferenceResolution 為兩種 readonly 結果的判別聯合。

| 檢查 | reason |
|---|---|
| 指定快照 Object ID 不同，不推論整個 Footprint | object-id-mismatch |
| Standard / Land 類別不同 | object-kind-mismatch |
| Land 找不到指定 Layer ID | layer-not-found |
| 目標局部 Shape 缺少 Key | component-not-found |

Land 依 ID 查找後 assertPadstackLayer。兩類皆 assertPlacedShape，再用 localComponents 依 Key 查找。局部解析及身分失效均不投影。世界解析成功前須由 worldComponents 或 getPadstackLayerWorldComponents 轉換整個輪廓，再按 Key 取回。其他元件退化也可能導致世界解析失敗。原始 TypeError / RangeError 不包裝、不轉失效，不以局部或部分幾何替代。一般角度世界輪廓仍不保證精確封閉。

改名、腳號、Visible、Locked、合法定位旋轉與 Resize、改層類型及排序均保留引用。隱藏或鎖定可建立及查詢。主層依 primaryLayerId 識別。刪除次層後，新快照失效，舊快照仍可解析。不同 ID 即使幾何相同也不匹配。

### 18.3 Acceptance Criteria

測試前綴 E 對應上述 D 或 A 套件的 tests/component-reference.test.ts。下表列出驗收與證據，外部審查狀態依 PR 記錄。

| AC | 條件 | 證據 |
|---|---|---|
| AC-009E-01 | readonly 判別聯合與 layerId 限制 | A E01、immutable 型別負例 |
| AC-009E-02 | 外部 Record 轉凍結快照，輸入不變 | D E02 |
| AC-009E-03 | UUID 正規化及格式、版本、Variant、空白拒絕 | D E02～04、E07 |
| AC-009E-04 | Kind / Key 嚴格字串及大小寫 | D E04 |
| AC-009E-05 | 缺欄、額外鍵、Symbol、不可列舉、存取器與繼承拒絕，Getter 不執行 | D E05 |
| AC-009E-06 | null、陣列、基本值及 Standard layerId 即使 undefined 亦拒絕 | D E06 |
| AC-009E-07 | 比較全部身分欄位、大小寫 UUID、實例及非法輸入 | D E07 |
| AC-009E-08 | Factory 不查目標或全域登記 | D E08 |
| AC-009E-09 | 正式來源拒絕展開、JSON 與凍結仿造 | A E09 |
| AC-009E-10 | Object ID 不符 | A E10–14 |
| AC-009E-11 | Object 類別不符 | A E10–14 |
| AC-009E-12 | 找不到 Layer，不用索引或類型替代 | A E10–14、E28 |
| AC-009E-13 | 找不到 Key，含 Circle right | A E10–14 |
| AC-009E-14 | 診斷順序固定，非法輸入不被遮蔽 | A E09、E14 |
| AC-009E-15 | 12 種 Standard × Shape 全部 Key | A E15 |
| AC-009E-16 | 32 種 Layer Type × Shape 全部 Key | A E16 |
| AC-009E-17 | Oblong 雙軸、DShape 四向及線弧類型 | A E17 |
| AC-009E-18 | 局部共用及結果凍結 | A E18、resolved、checkPair |
| AC-009E-19 | Standard 世界平移及旋轉已知座標 | A E19 |
| AC-009E-20 | Land 父子合成已知線弧座標 | A E20 |
| AC-009E-21 | 旋轉後仍使用局部方位 | A E21 |
| AC-009E-22 | 改名、腳號、顯示、鎖定後引用有效 | A E22 |
| AC-009E-23 | Standard 移動、旋轉及 Resize 讀最新幾何 | A E23 |
| AC-009E-24 | Land 及 Layer 定位和旋轉後引用有效 | A E24 |
| AC-009E-25 | 主次層固定邊界 Resize 後引用有效 | A E25 |
| AC-009E-26 | 改類型及排序後依 ID 查找，含主層非首位 | A E26 |
| AC-009E-27 | 刪層後新舊快照各自解析 | A E27 |
| AC-009E-28 | 新 Layer ID 不自動重連 | A E28 |
| AC-009E-29 | 相同幾何不同 Object ID 不匹配 | A E29 |
| AC-009E-30 | 局部成功、世界合成原始 RangeError | A E30 |
| AC-009E-31 | 失效不投影，完整輪廓失敗傳出 | A E31 兩案例 |
| AC-009E-32 | 唯讀解析不改寫資料，無交易授權 | A E32、E30 |
| AC-009E-33 | 公開入口與型別，私有邊界及依賴不變 | A E33、types.test.ts、根 consumer.mts 與 packages.test.ts |
| AC-009E-34 | 既有 279 項及新增正反例、乾淨安裝、完整驗證與差異檢查 | npm ci、npm run verify、git diff --check |
| AC-009E-35 | 文件、NRV、CI、獨立審查與人工合併 | 四份文件與 PR #16（已合併） |

### 18.4 Deferred / TBD

單一正式快照不保證是權威版本。相同 ID 的多份合法快照可並存。集合查找與唯一性見 §19。歷史 ID 重用防護、正式提交、Feature Reference、拓樸重映射與交易延後。Copy/Paste 映射、Dimension 刪除政策待確認。

NRV-009D-01：Constraint Engine 正式開發前須在 Numerical Robustness Validation 分別檢驗 Land Position、Land Rotation、Primary Resize 對次層世界中心實際位移的影響，並確認極端 Factory 快照的舊世界投影無效時如何修復資料。此追蹤不阻擋 009E。P40 相對誤差與旋轉相消判準僅為暫時防護，不作產品容差。

## 19. TASK-009F Object Collection

完整操作與驗收契約見 [TASK-009F Frozen Spec 1.0.0](docs/tasks/TASK-009F.md)。

- **OBJ-D17-F1 B**　ObjectCollection 僅持有按序排列的唯讀 FootprintObject 陣列。集合與獨立陣列凍結，共用合法 Entity。先驗全部來源再依 §9 驗完整候選。四類共用 Object ID 命名空間，所有 Land 共用另一個 Layer ID 命名空間。Lead、Land 分組比較非空腳號，保留大小寫與前導零。允許重名，隱藏或鎖定均須查重。
- **OBJ-D11-F1 A**　物件本身鎖定或 Land 任一層鎖定時禁止刪除，含主層與隱藏層。可先依法解鎖再另行操作。新增可接受已鎖定的正式物件。
- **OBJ-D17-F2 A**　允許空集合及移除最後一項。依正規化 ID 查找，缺少時查詢回傳 undefined，移除或更新拋 RangeError。新增附尾、移除保留相對順序、更新保留索引。
- 操作先驗集合來源與輸入，僅對該快照內的目標委派 §15～17 專用操作。禁止外部替換、任意 Patch 或批次改寫。保留原有幾何、鎖定與精確同值順序。合法同值共用原集合，實質變更只替換目標，驗完整集合後才回傳新候選。失敗保留原資料。合法快照不授予正式狀態替換權，未來交易須驗最終候選並遵守 CON-002～008。
- 完整驗證引用後依 Object ID 查找，缺少時回傳凍結的 invalid / object-not-found。命中才依 §18 解析局部或世界元件，不投影其他物件，原數值錯誤照常傳出。移除不影響舊快照。新建應使用新 ID，不自動重連，尚無歷史 ID 重用防護。

## 20. TASK-014A 單筆建立

依 [CRT-D01～05](docs/tasks/TASK-014A.md)，Web 提交時按 §3～5 產生新 ID 與名稱，納入同類所有隱藏及鎖定物件。沿用 §15～17 的 Factory 和 §19 的集合驗證。新 Land 只含一個局部零位姿的主層，位置與旋轉屬於 Land。接受畫面時選取父物件。既有 Land 新增其他層的介面仍延後。
