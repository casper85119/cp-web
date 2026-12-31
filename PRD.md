# CP Web — Product Requirements Document (PRD)

- 文件版本：0.20.0
- 更新日期：2026-12-31
- 狀態：Draft / 初步需求輪廓（已納入 Demo_1 介面參考與 Object Model 確認規格）
- 建立日期：2026-12-24
- 產品定位：雲端版 EDA Footprint 繪製、檢查與規格解析工具（專案代稱：CP Web）
- 專案資料夾／Repository 名稱：`cp-web`
- 參考資料：`Demo_1.webp`（FPK Component Printer 介面截圖）、[Object Model 規格](OBJECT_MODEL_SPEC.md)
- 備註：本文件整理目前已知需求及 Demo_1 可直接觀察到的介面資訊。無法由單張截圖確定的行為以 TBD 標記，不視為已確認規格。

## 畫布篩選面板（TASK-013C）

依 [Frozen Spec](docs/tasks/TASK-013C.md) FLT-D01，畫布右下角的 Filter 預設收合，僅提供 Show Pin Numbers。游標移入展開，移出且焦點離開後收合。鍵盤可用 Enter 或空白鍵展開、Tab 移至選項、Escape 收合。觸控可點圖示切換或點外部收合。成功切換樣本會收合面板，保留已接受的腳號設定。

## 清單快速控制（TASK-013B）

依 [Frozen Spec](docs/tasks/TASK-013B.md) QC-D01、QC-D02，每列眼睛與鎖頭可直接切換該列自身設定，不改變選取、固定點或視角。欄位失焦先依既有規則處理。Property Editor 僅保留圖層有效狀態唯讀資訊。

圖示呈現有效狀態。父層隱藏或鎖定時，↑on／↑off 標明受父層影響的自身設定。仍可切換子層顯示，父鎖期間不能切換子鎖。恢復父層後依各子層自身設定呈現。

## 畫布腳號（TASK-013A）

依 [Frozen Spec](docs/tasks/TASK-013A.md) PIN-D01～08，篩選面板中的 Show Pin Numbers 預設開啟，切換樣本保留，重載後重設。開關只改檢視。欄位失焦仍依 Property Editor 規則提交。

可見 Lead 在自身世界包圍盒中心顯示正式腳號。Land 只要任一層有效可見，即在主層世界包圍盒中心顯示一次，即使主層隱藏。鎖定不影響顯示。空字串略過，完整文字與 Decimal 中心都相同才合併，保留最後繪製者。

文字固定水平 12 CSS px，可超出圖形、互相重疊或被畫布邊界裁切，不影響點選、框選及 Zoom Fit。字形依系統字型而異。超出紋理能力時顯示診斷並拒絕候選。關閉期間可正常編輯，重新開啟時使用最新正式值，失敗則保持關閉。

## Property Editor（TASK-013）

依 [Frozen Spec](docs/tasks/TASK-013.md) PROP-D01～10，單選可逐欄編輯物件名稱、Lead/Land 腳號、世界定位及形狀尺寸。Land 逐層編輯類型、局部定位與尺寸，主層局部位置固定。隱藏仍可編輯，鎖定仍可切換顯示。子層鎖定時，未鎖 Land 仍可輸入定位，由 Core 判斷是否涉及受保護的位移。

Enter 或離開欄位提交，Escape 還原。錯誤保留輸入供修正，改選目標則捨棄失敗的輸入。正式值完整顯示，新輸入最多四位小數。尺寸使用局部九宮格固定點，切換選取回到中心。多選僅統計，實質修改顯示 Unsaved changes。切換範例前先處理輸入，再確認是否捨棄未儲存變更。

## Paint Order & Box Selection（TASK-012A）

依 [Frozen Spec](docs/tasks/TASK-012A.md) BOX-D01～12，正常繪製由下至上為 Board、Outline、Land、Lead。同類沿用集合及圖層順序。點選反向取第一個命中，高亮與 Alt 不改優先順序。

桌面滑鼠從空白處按住左鍵，最大位移超過 4 CSS px 啟動框選。向右 Window（藍色實線）要求完整包含，向左 Crossing（綠色虛線）接受相交、接觸或包含。Board、Outline 只算輪廓，Lead、Land 包含填色。邊界算入，不套用點選容差。被遮住的有效可見項目仍參與。Land 在 Window 需所有有效可見層符合，Crossing 任一層即可，無可見層時排除。Alt 分層判定。

拖曳只顯示選框，放開時依終點方向及當下修飾鍵一次套用共用選取規則。畫布外終點限於視窗邊界。零面積、Escape、視圖或場景變更取消手勢。從物件開始拖曳不觸發框選或移動。

## Hit Testing & Selection Foundation（TASK-012）

依 [Frozen Spec](docs/tasks/TASK-012.md) HIT-D01～18，桌面滑鼠左鍵可點選畫布。以輪廓中心線兩側各 5 CSS px（含邊界）及 Lead、Land 填色區為命中範圍，依正常繪製順序取最上方有效可見項目。鎖定仍可選。預設選 Land，按 Alt 選實際命中層，作業系統或瀏覽器可能攔截 Alt 組合鍵。

畫布與清單共用取代、Shift 加選、Ctrl 精確減選。清單直接選該列。Shift+Ctrl 或 Meta 不動作。點空白清空，加減選時點空白維持原狀。同一 Land 與子層互斥，以最新加選為準，兄弟層可並選。多選只顯示總數及各物件與圖層類別數量。選取不改正式資料、視角或 Dirty。畫布拖移物件、觸控筆及批次修改延後。

## Editor State Foundation（TASK-011）

依 [Frozen Spec](docs/tasks/TASK-011.md) EDIT-D01～08，Web 工作階段已支援內部單筆編輯。更新及移除成功保留平移、縮放及仍存在的選取，更新屬性和高亮。選取層被移除時改選父 Land，整個物件被移除時僅清除相關選取。核心或投影拒絕保留原狀，超出目前視角的繪製能力時可調整視角再試。

實質變更包含可見性和鎖定。手動還原仍有未儲存變更，切換不同範例前需確認捨棄。取消保留工作階段，確認後載入新範例並重新適配。若 WebGL 故障，停止編輯並保留已接受資料，可切換範例恢復。刪除工具、儲存、Undo / Redo 和約束仍在規劃中。

### TASK-014A 參數式新增物件

工具列 Add Object 在畫布可編輯時開啟，即使集合為空或未選取亦可使用。每次從 Outline、Rectangle、2 × 1、世界原點及 0° 開始。可選四類物件與四種標準形狀。圓半徑預設 1，DShape 預設朝右。Lead 和 Land 可填腳號，Land 以一個可選類型的主層開始，預設 Top。

開啟前先結束屬性草稿。對話框隔離背景操作，取消或 Escape 只捨棄本次新增。建立成功關閉對話框，單選新物件並標記未儲存，保留視角和腳號顯示設定。畫面外的物件可用 Zoom Fit 找到。可修正的錯誤保留草稿及先前畫面。詳見 [TASK-014A](docs/tasks/TASK-014A.md)。

## Demo 0.1 Geometry Viewer（TASK-010）

依 [Frozen Spec](docs/tasks/TASK-010.md) VIEW-D01～10，桌面版提供唯讀檢視。IC Package 為八腳示意，未經製造商認證。Shape Gallery 示範四種 Shape、多層定位及顯示旗標。切換時清空選取並適配可見輪廓。

- 選取規則已由 TASK-012 更新。選取 Land 標示全部有效可見層，選取單層僅標示該層。隱藏項目仍可查閱屬性，鎖定不影響標示。屬性以 mm 和度顯示，圖層位置與旋轉為局部值。
- Outline、Board 僅描邊，Lead、Land 半透明填色。滾輪以游標為中心縮放，中鍵同向平移，Zoom Fit 忽略隱藏輪廓。座標軸與適應格線基於固定世界原點。
- 不提供畫布編輯。視圖尺度、格線與弧線近似參數僅用於展示，不定義產品容差。TASK-010 已合併，人工瀏覽器驗收紀錄未提供。

---

## 1. 產品概述

### 1.1 產品目標

開發一套可於瀏覽器使用的雲端 EDA 軟體，初期聚焦於 Footprint 的繪製、尺寸定義、檢查、輸入／輸出，以及根據使用者提供的規格書（SPEC）自動建立 Footprint。

系統需具備精密幾何運算能力，並確保幾何資料在建立、修改、儲存、讀取及輸出過程中維持一致。

### 1.2 核心目標

1. 以 Object 模型表示 Footprint 的基本圖形及其組成線段／弧線。
2. 以 Dimension 描述圖形尺寸及物件間距，並支援修改尺寸後更新關聯幾何。
3. 提供 2D Canvas 進行繪製、選取及進階互動。
4. 提供 3D Canvas 預覽零件模型。
5. 提供 Object List 管理畫布物件。
6. 支援 Zoom、Undo／Redo。
7. 支援 Footprint 資料匯入及匯出。
8. 支援解析 SPEC，並依規則自動建立 Object 與 Dimension。

### 1.3 初期範圍

本文件列出的功能為產品初步範圍。零件環境、精度、幾何與尺寸行為依[核心數值規格](NUMERICAL_SPEC.md)的已確認條款，未決細節另行補充。

---

## 2. 名詞定義

| 名詞 | 定義 |
|---|---|
| Footprint | PCB 元件在電路板上的封裝圖形及相關資料 |
| Object | Footprint 中的基本物件類型，例如 Outline、Lead、Land、Board |
| Component | 組成 Object 的基本幾何元素，例如 Line、Arc |
| Geometry | 幾何資料本身，與畫面上的 Renderer 顯示物件分離 |
| Dimension | 描述單一物件尺寸或物件間距的尺寸標註及其關聯 |
| Linear Dimension | 線性尺寸標註 |
| Leader Dimension | 半徑或直徑等弧線相關尺寸標註 |
| 2D Canvas | 繪製及操作 Footprint 的二維畫布 |
| 3D Canvas | 預覽 Footprint 三維模型的畫布 |
| SPEC | 使用者提供的零件規格書 |
| Constraint | Dimension 對幾何資料形成的尺寸約束 |
| Hit Test | 判斷滑鼠或指標位置命中了哪個畫布物件或幾何元素 |

---

## 3. 功能需求

### 3.1 Object

#### 3.1.1 概述

每個 Object 代表一個業務實體。Outline、Lead、Board 各持有一個 PlacedShape，Land 則由 1～8 個 Padstack Layer 組成。四種 Object 都支援 Rectangle、Circle、Oblong、DShape，Land 以圖層為單位。建立後不得變更 Object Type、Shape Type、Oblong 長軸或 DShape 局部方向。

以下業務規格已確認。TASK-009A 識別與共同欄位已合併（PR #12）。TASK-009B 三種標準物件已合併（PR #13）。TASK-009C 已合併（PR #14），建立 Land、Layer、初始定位、旗標及集合內結構操作，詳見 [Object Model §16](OBJECT_MODEL_SPEC.md#16-task-009c-land--padstack-model)。

#### 3.1.2 Object 類型

| Object 類型 | 說明 |
|---|---|
| Outline | 零件外觀輪廓 |
| Lead | 零件接腳 |
| Land | 焊盤；通常包含多層圖形，例如 Top、Bottom、Soldermask 等 |
| Board | 版邊 |

Padstack 類型為 Top、Bottom、Soldermask_Top、Soldermask_Bottom、Pastemask_Top、Pastemask_Bottom、Internal、Drill，每種最多一層，任一類型可單獨存在。建立時第一層是永久主層，以 primaryLayerId 識別，不可移除或重新指定。Layer Type 即顯示名稱，可修改且保留 ID、幾何與引用。Land 世界定位與各層局部定位分離，主層局部位置固定為零，主層和次層均可獨立旋轉。固定側邊改尺寸時的位置補償及鎖定規則見 [Object Model §6～7](OBJECT_MODEL_SPEC.md)。

TASK-009D 已合併（PR #15），依 OBJECT_MODEL_SPEC §17 實作絕對世界定位、世界輪廓與包圍盒。Land 位置取主層中心，包圍盒涵蓋所有隱藏及鎖定層。移動或旋轉 Land 保留各層局部定位。圖層屬性編輯器使用局部座標。僅次層可改局部位置，主層連設零也拒絕。只允許逐層改尺寸，無整體 Resize。固定中心不補償，固定邊界由主層移動 Land 或次層移動自身。父鎖或目標鎖拒絕同值寫入。其他鎖定層阻止父定位實質改變，即使外觀或投影相同。未鎖的父層可接受正規化後的精確同值。

Land 內可自由排序，不改變主層身分，也不表示 PCB 疊構。父未鎖時可排序已鎖子層及解除自身子鎖。已鎖子層不可移除或改類型。父鎖定時禁止改子鎖及排序，包含同值操作，仍可切換 Layer Visible。Land 本身或任一圖層鎖定時均禁止刪除 Land，包括隱藏層及主層。

未來新增 Layer 介面預填主層 Shape 類型、尺寸、必要方向及局部旋轉，建立前可修改。UI 尚未實作。Factory 預設零位移和零旋轉，不複製主層，建立後各層獨立。

#### 3.1.3 基本圖形

| Shape | 組成 Component |
|---|---|
| Rectangle | 2 條垂直直線 + 2 條水平直線 |
| Circle | 1 個 Arc |
| Oblong | 2 條直線 + 2 個 Arc |
| DShape | 3 條直線 + 1 個 Arc |

#### 3.1.4 正式物件需求

- Outline、Lead、Board 透過專用操作改名、切換顯示與鎖定、設定絕對世界位置與角度、依完整參數及局部固定邊界改尺寸。僅 Lead 可使用標準物件的 Pin Number 操作。ID 與類型固定。
- 鎖定後僅能讀取、計算、切換顯示或設定自身鎖定。受保護操作即使值相同仍拒絕。合法且正式值完全相同才沿用原物件，圓形旋轉仍依正式角度判定。失敗保留原資料。候選不授予交易提交權限。詳細契約見 [Object Model §15](OBJECT_MODEL_SPEC.md#15-task-009b-standard-object)。


- Object ID 與 Layer ID 均為 UUID v4，正式值採小寫，在同一 Footprint 內分別唯一。Component Reference 以 Object ID、必要時的 Layer ID 及 Component Key 定位，不能依名稱、類型或索引識別。
- TASK-009E 已合併（PR #16），依 OBJECT_MODEL_SPEC §18 解析單一物件快照。Component Key 固定表示局部方位，旋轉後不改名。隱藏或鎖定不限制唯讀解析。引用失效只診斷原因，不搜尋替代目標或自動重連。世界幾何數值錯誤不使局部引用失效。Copy/Paste 映射延後，Dimension 刪除政策待確認。
- TASK-009F 允許空集合及刪除最後一項。依 ID 查詢、在末尾新增、原位更新或移除物件，保留其他物件的相對順序。鎖定物件可新增，必須先解鎖才能刪除。隱藏不改變刪除權限。名稱可重複，隱藏與鎖定均不豁免 ID 或腳號唯一性。衝突時保留原集合。
- 引用只在指定集合內查找。刪除後新集合找不到原目標，舊集合仍可查詢。重建須使用新 ID，歷史 ID 重用防護與正式交易延後。詳見 [Object Model §19](OBJECT_MODEL_SPEC.md#19-task-009f-object-collection)。
- Object Name 只供顯示，允許重名。預設以 Shape Type 加底線和同 Object Type 內最小可用正整數命名，Land 取主層 Shape Type。
- Lead 與 Land 的 Pin Number 預設空字串，可修改，同類非空值唯一，跨類可相同。[TASK-013D](docs/tasks/TASK-013D.md) PNV-D01～02 取代腳號原允許 Unicode 和內部空白的規則。非空腳號只接受英文字母、數字及 ASCII 標點，禁止所有空白。輸入時不過濾，提交失敗顯示錯誤並保留草稿供修正，正式值不變。Object Name 仍允許 Unicode 和內部空白。沒有 Pin Name，Pin Number 與 Object Name 各自獨立。字串驗證見 [Object Model §4～5](OBJECT_MODEL_SPEC.md)。
- Shape 由 Line／Arc 等基本幾何元素構成。四種基本圖形的 Position 均採局部包圍盒中心，改尺寸須同步維持參數、幾何與定位一致（GEO-002～004）。
- Object 必須具備可識別的類型及名稱。
- Object 的幾何資料應與畫布 Renderer 分離。
- Object 應可被 Object List 管理。
- Object 與 Layer 持久化 Visible、Locked，預設為 true、false。父隱藏遮蔽子層，父鎖定限制子層，均保留子層原值。隱藏不排除正式資料、約束或匯出。鎖定時禁止修改正式資料，允許檢視、切換顯示與解鎖。整體 Land 操作若改變鎖定圖層的世界幾何，必須完整拒絕。
- Object 的移動、複製、反編輯等進階操作列為後續擴充。

依 [GEO-D01～15](NUMERICAL_SPEC.md)，已實作非零長度的起終點 Line、以圓心與正半徑及起始角、有向掃掠角定義的 Arc、點與向量運算、解析包圍盒及剛體轉換。方向角採 [0°,360°)，完整圓保留 ±360°。

依 [SHP-D01～25](NUMERICAL_SPEC.md)，已實作四種標準 Shape。Rectangle 以寬高定義，Circle 只保存半徑，Oblong 由不相等的寬高決定長軸，DShape 另保存上、下、左、右其中一個局部半圓方向。Oblong 長軸與 DShape 方向在建立後鎖定。修改尺寸時從參數重建完整輪廓，保持局部語意鍵、類型及精確封閉。

PlacedShape 另存位置與旋轉。改尺寸預設固定中心，也可分別固定局部包圍盒的左右及上下邊界。DShape 可由中心和包圍盒角落兩點建立，主要位移軸決定方向，同幅時優先 X 軸。以上為純資料及幾何能力。標準物件已持有單一 PlacedShape，互動繪製與尺寸修改交易仍待實作。

#### 3.1.5 待確認

- 未來自由輪廓是否支援多個封閉或非封閉輪廓。
- Object 間是否允許父子階層及群組。

### 3.2 Dimension

#### 3.2.1 概述

Dimension 用於標示基本圖形的尺寸。使用者可選擇 Object 的 Component 建立尺寸關聯，並可修改尺寸數值。

修改某個 Dimension 時，系統需在不破壞其他既有 Dimension 的前提下，合理地調整相關幾何資料。

#### 3.2.2 Linear Dimension

- Demo_1 中用於標示尺寸的ㄇ字型線段。
- 可標示單一 Object 的尺寸。
- 可標示兩個 Object 之間的距離。
- 使用者可選擇相關 Object／Component。
- 可修改尺寸數值，並更新相關幾何。

#### 3.2.3 Leader Dimension

- Demo_1 中用於標示半徑、直徑的直線段。
- 可設定於 Circle、Oblong、DShape 的 Arc 上。
- 應能識別所標示的弧線及其對應幾何資料。

#### 3.2.4 關聯與約束需求

- Dimension 必須保存其關聯 Object／Component 的識別資訊。
- Dimension 的顯示位置與實際約束參數應分開處理。
- 修改 Dimension 時，必須維持其他目標值與約束，保持形狀合法。依 CON-002～006 選解，無解須提示並完整拒絕。
- 若多個 Dimension 形成衝突或無法滿足的約束，系統需能辨識並回報。
- 成功的 Dimension 修改須納入 Undo／Redo。

主值參與約束，副值可留空、手填或一鍵換算，僅供檢視。主值實際改變且提交成功才自動清空副值。尺寸線上方依序顯示主值和可選副值，保留輸入尾零、不顯示單位符號。輸入上限由零件統一設定（DIM-001～006）。

#### 3.2.5 待確認

- Linear Dimension 支援的尺寸類型：水平、垂直、斜向、總長、中心距等。
- 尺寸標註的方向、偏移、文字排列細節及箭頭規則。
- Leader Dimension 的半徑／直徑表示規則。
- 副值捨入為零的合法性與其他顯示格式。
- 同層多解的影響範圍計數、變更幅度量化及最終選擇方法。
- 刪除或修改被 Dimension 引用的 Component 時的處理方式。
- Dimension 是否可鎖定、隱藏或設為參考尺寸（Reference Dimension）。

### 3.3 2D Canvas

#### 3.3.1 概述

2D Canvas 為主要繪圖區域，對應 Demo_1 左側區塊。

#### 3.3.2 Demo_1 可觀察到的介面資訊

- Canvas 同時呈現多種顏色／線型的幾何輪廓、尺寸輔助線、尺寸文字及引線標註。
- 截圖可見一組規則排列的多列多欄圓形圖形，並有文字標籤；Object List 中亦可見 Array 與數量摘要，顯示系統至少需要考慮陣列型物件的表達方式。
- 圖面周圍可見水平及垂直方向的尺寸標註，尺寸文字可能包含主要尺寸、括號內參考值及其他數值；其精確意義及顯示規則待確認。
- 圖面左上方可見多條指向同一局部區域的 Leader 標註，旁邊有直徑符號及數值。
- 截圖同時呈現不同顏色的輪廓與標註，但各顏色代表的 Object 類型、Layer、選取狀態或尺寸狀態無法僅憑圖片判定。

#### 3.3.3 初期需求

- 顯示 Footprint 的 Object。
- 顯示 Linear Dimension 與 Leader Dimension。
- 支援基本圖形繪製。
- 支援點擊測試（Hit Test）及桌面滑鼠框選。
- 支援畫布縮放及按住滑鼠中鍵同向拖曳平移。兩者只改視角（INT-002～003）。
- 支援使用者與畫布物件的互動。
- 與 Object List、Dimension 資料及屬性編輯介面同步。

#### 3.3.4 後續擴充

- Object 反編輯。
- Object 移動。
- Object 複製。
- 更進階的選取、拖曳及編輯操作。

#### 3.3.5 待確認

- 繪圖工具及繪製流程。
- 陣列型 Object 的定義、排列方式、命名規則及是否以單一父物件管理多個子物件。
- Canvas 中各顏色、線型及文字樣式的語意。
- 截圖中括號及其他未定義標記的意義。
- 非滑鼠裝置的 Hit Test 行為。
- 格線、吸附（Snap）、輔助線及座標輸入。
- 大量圖形下的效能目標。

### 3.4 3D Canvas

#### 3.4.1 概述

提供 Footprint 的 3D 模型預覽。

#### 3.4.2 初期需求

- 根據 Footprint 資料產生或顯示 3D 模型。
- 提供獨立 3D 預覽畫布。
- 2D Footprint 與 3D 預覽之間應維持資料一致性。

#### 3.4.3 待確認

- 3D 模型產生規則。
- Land、Lead、Outline 等物件對應的 3D 表現。
- 元件本體高度、接腳高度、材料及顏色等屬性。
- 旋轉、平移、縮放及視角控制。
- 是否支援匯入外部 3D 模型。
- 3D 模型的輸出格式。

### 3.5 Object List

#### 3.5.1 概述

Object List 對應 Demo_1 右側列表，以樹狀結構顯示畫布中的 Object。

#### 3.5.2 Demo_1 可觀察到的介面資訊

- Object List 位於畫面右側，具有獨立標題區及可捲動的樹狀清單。
- 樹狀清單至少呈現 Object 類別節點、群組／容器節點及具體圖形項目。
- 截圖可見 `OUTLINE`、`LEAD` 類別；`OUTLINE` 下有 `Body` 群組及 `Base Rectangle` 圖形項目。
- `LEAD` 下可見名稱包含 `DIM`、`Ball (Bump)`、`Array`、`Circle`、尺寸資訊及數量資訊的項目；其下展開多個具名 Lead，例如 `B2`、`E1`、`D6` 等。
- 清單項目旁可見類似顯示／隱藏及鎖定的圖示控制。其圖示語意與點擊行為仍需實際操作確認。
- 項目文字可能包含類型、名稱、Layer／Signal、Shape、尺寸及數量等多種欄位；實際欄位定義待確認。

#### 3.5.3 初期需求

- 以可展開／收合的樹狀結構顯示 Object。
- 支援至少「類別 → 群組／陣列 → 個別圖形」的階層表達能力；實際階層規則待確認。
- 顯示每個項目的類型及名稱；視項目類型可顯示 Layer、Signal、Shape、尺寸及數量等摘要資訊。
- 支援群組或陣列項目及其子項目。
- 可透過項目旁的控制切換顯示狀態及鎖定狀態（圖示及作用範圍待確認）。
- Object List 的選取、展開、顯示及鎖定操作需與 2D Canvas 同步。
- 清單需支援垂直捲動；窄視窗或長名稱的呈現方式待確認。

#### 3.5.4 已確認邊界及待確認事項

Object 與 Layer 的有效顯示和鎖定規則依 [Object Model §6](OBJECT_MODEL_SPEC.md)。下列整合與介面細節待確認。

- 樹狀結構的分層規則。
- 是否顯示 Component、Land 圖層及 Dimension。
- 群組、陣列與其子項目的資料模型及批次操作規則。
- 清單項目摘要資訊的欄位及格式。
- 圖示與點擊方式、群組和陣列的狀態繼承。
- 重新命名、排序、群組及拖曳的 UI 操作方式。
- Dimension 標註可見性及鎖定對尺寸交易的影響。

### 3.6 工作區版面、文件分頁與功能選單

#### 3.6.1 Demo_1 可觀察到的介面資訊

Demo_1 顯示一個桌面型 EDA 編輯器風格的工作區，主要由以下區域組成：

1. **頂端文件分頁列**：截圖可見 `NSMD`、`SMD` 兩個分頁，並有新增分頁的 `+` 控制及各分頁關閉控制。
2. **主功能選單列**：可見 `OUTLINE`、`LEAD`、`LAND`、`BOARD`、`AREA`、`POSITION`、`VIEW`、`TOOLS`、`EDIT` 等入口。
3. **中央 2D Canvas**：主要繪圖與尺寸標註區域。
4. **右側 Object List**：顯示物件階層。
5. **右下 Filter 區域**：提供多個可勾選的篩選條件及子選項。
6. **底部狀態列**：可見 `Mode Select` 等操作模式資訊，右側另有版本／狀態類文字及小型控制圖示。

#### 3.6.2 初期需求

- 編輯器採用可辨識的多區域工作區：文件／工作分頁、功能選單、2D Canvas、Object List、Filter 及狀態列。
- 文件分頁需能表示目前開啟的文件或工作內容；分頁新增、關閉、切換及未儲存狀態提示待確認。
- 功能選單依功能領域分類，初步分類參考 Demo_1：Outline、Lead、Land、Board、Area、Position、View、Tools、Edit。
- 功能選單的分類名稱僅作為初步 IA（Information Architecture）參考，不代表每個分類的實際命令已確定。
- 工作區各區域應能獨立更新，並避免 Canvas 與側邊清單狀態不一致。
- 底部狀態列可呈現目前操作模式及必要的系統狀態資訊。

#### 3.6.3 待確認

- `NSMD`、`SMD` 分頁代表不同文件、Footprint 變體、Layer 視圖或工作模式中的哪一種。
- 分頁是否允許同時編輯多個 Footprint，以及是否共享 Object／Dimension 資料。
- 各功能選單的命令清單、啟用條件、快捷鍵及子選單。
- 是否支援面板拖曳、停駐、收合、調整寬度及版面配置保存。
- 狀態列需顯示的座標、單位、縮放倍率、選取數量、操作模式及版本資訊。

### 3.7 Filter

#### 3.7.1 Demo_1 可觀察到的介面資訊

Demo_1 的右下方有獨立 `FILTER` 區域，可見以下條件：

- `Associate`
- `Both Size`
- `Board Edge`
- `Combine`，展開後有 `All`、`Object`、`Line` 三個互斥選項
- `Corner`
- `Dimension`，展開後有 `All`、`Mark`、`General` 三個互斥選項

以上僅記錄截圖可見的文字與控制形式；各條件實際篩選的資料類型及組合邏輯尚未由截圖確定。

#### 3.7.2 初期需求

- 提供獨立 Filter 面板，以勾選項及必要的子選項呈現篩選條件。
- Filter 應能影響 Canvas 或 Object List 中項目的可見／可選範圍；實際作用對象與效果待確認。
- 支援多個篩選條件同時啟用。
- 對於同一篩選維度下互斥的選項，使用單選控制；例如截圖中的 Combine 與 Dimension 子選項。
- Filter 狀態變更應即時反映，並與目前文件／工作分頁隔離或共享的規則待確認。

#### 3.7.3 待確認

- 每個篩選條件的精確定義及對應資料欄位。
- 篩選是僅控制顯示、控制選取、限制編輯，或同時影響多種操作。
- 多個勾選條件之間採 AND、OR 或分組混合邏輯。
- `Combine`、`Dimension` 子選項的確切含義。
- Filter 狀態是否儲存於文件、使用者偏好或僅存在於當前工作階段。
- 是否需要 Filter 搜尋、重設及預設組合。

### 3.8 Zoom

支援以游標為中心縮放，游標下的世界點須維持螢幕位置（INT-003）。

#### 3.8.1 Zoom In

- 可透過按鍵放大畫布。
- 可透過滑鼠滾輪放大畫布。

#### 3.8.2 Zoom Out

- 可透過按鍵縮小畫布。
- 可透過滑鼠滾輪縮小畫布。

#### 3.8.3 Zoom Fit

- 自動調整畫布視角，使當前 Footprint 適應畫布可用區域。

#### 3.8.4 待確認

- Zoom In／Out 的倍率及步進。
- 最小及最大縮放倍率。
- Zoom Fit 的留白比例。
- 中鍵以外的平移快捷鍵。

### 3.9 Undo／Redo

#### 3.9.1 概述

每個重要操作均應支援還原及重做。

#### 3.9.2 初期需求

- 支援 Undo。
- 支援 Redo。
- 操作歷史需正確還原 Domain Model。
- Undo／Redo 後畫布及 Object List 應同步更新。
- 一次尺寸修改及所有連帶變更須作為單一交易，含副值、顯示格式與幾何。重做須重現原解（CON-007～008）。
- 環境設定變更不記入歷史。實際變更且任一歷史堆疊非空時，須經確認後同時保存並清除兩個堆疊（ENV-007～009）。

#### 3.9.3 待確認

- 其他操作的歷史紀錄範圍。
- 是否支援連續操作合併。
- 歷史紀錄數量或記憶體上限。
- 儲存、載入及版本切換時是否保留歷史。
- 尺寸修改以外的多物件操作交易邊界。
- 失敗或中止操作的診斷紀錄方式。

### 3.10 I/O

#### 3.10.1 概述

完成繪製的 Footprint 必須能匯入及匯出。

#### 3.10.2 初期需求

- 支援 Footprint 資料輸入。
- 支援 Footprint 資料輸出。
- 匯入後應能還原 Object、Component、Dimension 及相關屬性。
- 匯出資料應符合指定格式及精度要求。

#### 3.10.3 待確認

- 支援的檔案格式及版本。
- 匯入時的錯誤檢查及相容性策略。
- 匯出格式的欄位定義及數值格式。
- 未知欄位、未知 Object 類型及擴充欄位的處理方式。
- 單位及座標系統轉換規則。
- 是否需要保留原始檔案資訊。

### 3.11 SPEC 解析

#### 3.11.1 概述

使用者上傳零件規格書（SPEC），系統根據解析規則，自動建立完整 Footprint。

#### 3.11.2 初期需求

- 接收使用者上傳的 SPEC。
- 解析規格書中的尺寸及零件資訊。
- 將解析結果轉換為 Object 與 Dimension。
- 在 2D Canvas 顯示自動建立的 Footprint。
- 解析結果需能檢查及修正。保留 SPEC 原始單位、數值與有效尾零，解析不按 UI 位數截斷，後續編輯或換算不得覆寫來源（SER-002～003）。

#### 3.11.3 待確認

- 支援的 SPEC 檔案格式（PDF、圖片、文件或其他格式）。
- 規格書版面及表格辨識方式。
- OCR、文字抽取及圖面尺寸辨識需求。
- 單位、公差解析及超出 UI 精度的正式套用規則。
- 不完整、矛盾或模糊規格的處理方式。
- 自動繪製後的信心度、來源追蹤及人工確認流程。
- SPEC 解析是否使用 AI Agent，以及 AI 結果的驗證機制。

---

## 4. 非功能需求

### 4.1 幾何精度與數值保存

- 正式尺寸與幾何採高精度十進位，輸入不得先經 JavaScript `number` 轉換。
- 每顆零件獨立設定 Environment Settings，預設主單位 mm、副單位 inch、輸入上限 4 位（可設 0～4）。兩單位須相異。有相依正式尺寸或未完成繪圖、尺寸編輯時禁止變更，設定須 Save 才生效。正式計算使用主單位，內部精度獨立於 UI（ENV、NUM）。
- 內部資料及 I/O 格式必須避免 JSON 數值解析造成精度遺失。
- JSON 交換與保存正式高精度幾何值須用十進位字串，往返保留正式值及必要顯示資訊（SER-001）。
- Renderer 使用的 Number 僅作為顯示座標，不得回寫覆蓋原始高精度資料。
- 世界原點固定，X 向右、Y 向上為正。畫布視角不影響正式座標。
- 每次幾何運算應有可重複的自動化測試。

### 4.2 效能

- 2D Canvas 必須能處理大量 Object 與 Component。
- 畫布縮放、平移及選取操作應保持流暢。
- 幾何運算與 UI 呈現應分離，避免不必要的 UI 更新。
- 大量 Hit Test 應評估空間索引或其他加速結構。
- 具體物件數量、畫面更新率及操作延遲門檻待效能測試後訂定。

### 4.3 可維護性與擴充性

- 使用 TypeScript 建立主要應用程式及領域模型。
- Geometry Core 不應依賴 React、PixiJS 或 Three.js。
- Renderer 不應成為幾何資料的唯一來源。
- Object、Dimension、Constraint、I/O 等模組應具備清楚邊界。
- 新增 Object 類型、Shape、Dimension 類型及檔案格式時，不應要求大幅修改既有核心。

### 4.4 自動化測試

- 幾何運算、Dimension、Constraint 及 I/O 必須有 Unit Test。
- 跨模組資料流必須有 Integration Test。
- 主要使用者流程必須有 E2E Test。
- 重要幾何案例應建立 Regression Test。
- CI 流程應執行型別檢查、單元測試及必要的 E2E 測試。

---

## 5. 建議技術選型

以下為初步建議，實際版本應於專案建立時確認相容性及維護狀態。

| 層級 | 技術 | 用途 |
|---|---|---|
| Runtime | Node.js | 前端工具鏈及後端執行環境 |
| Frontend Build | Vite | 開發伺服器及前端建置 |
| Language | TypeScript | 主要開發語言 |
| UI Framework | React | UI 元件及應用程式介面 |
| Backend Framework | NestJS | API、服務及模組管理 |
| 2D Rendering | PixiJS | 2D Canvas |
| 3D Rendering | Three.js | 3D Canvas |
| Decimal Arithmetic | decimal.js（已確認，見 NUM-D01～10） | 高精度十進位運算 |
| Lossless JSON | lossless-json（選配） | 相容既有高精度 JSON Number |
| Unit / Integration Test | Vitest | 自動化測試 |
| E2E Test | Playwright | 瀏覽器操作測試 |

### 5.1 數值資料策略

以下為正式高精度幾何值的 JSON 字串示例，欄位名稱尚未定案。

```json
{
  "x": "12.1234567890123456789",
  "y": "5.9876543210987654321",
  "radius": "0.125"
}
```

由 Geometry Core 使用 Decimal 進行運算，再於 Renderer 邊界轉換為 Number。

`lossless-json` 不應取代明確的資料格式規範；當內部格式已將精度欄位定義為字串時，可不必依賴它處理一般資料讀取。

### 5.2 建議測試工具

- Vitest：幾何運算、資料模型、Constraint、I/O。
- Playwright：繪製、選取、Zoom、Object List、Undo／Redo 等完整使用者流程。
- NestJS Testing：後端 Service、Module、API 整合測試。
- TypeScript Compiler：型別及編譯檢查。

---

## 6. 建議系統模組與專案結構

建議採用 Monorepo，讓前端、後端及共用核心能共用型別與領域邏輯。

```text
cp-web/
├── apps/
│   ├── web/                    # React + Vite
│   └── server/                 # NestJS
│
├── packages/
│   ├── domain-model/           # Object / Dimension 模型
│   ├── geometry-core/          # Line / Arc / Shape 運算
│   ├── constraint-engine/      # Dimension 約束與求解
│   ├── application-core/       # Command / Undo / Redo
│   ├── interaction/            # Selection / Hit Test / Input
│   ├── renderer-2d/            # PixiJS Adapter
│   ├── renderer-3d/            # Three.js Adapter
│   ├── file-format/            # Import / Export
│   └── shared/                 # 共用型別及工具
│
├── tests/
│   ├── integration/
│   └── e2e/
│
└── package.json
```

### 6.1 核心架構原則

1. Domain Model 是幾何資料的唯一可信來源。
2. Geometry Core 不依賴 UI 或 Renderer。
3. PixiJS／Three.js 只負責顯示，不負責保存真實幾何資料。
4. 所有重要資料修改透過 Application Command 執行。
5. Undo／Redo 還原的是 Domain Model，而不是直接還原畫布圖形。
6. Constraint Engine 負責處理 Dimension 與幾何資料之間的關係。
7. I/O 使用明確且可版本化的資料格式。

---

## 7. 主要風險與設計注意事項

| 風險 | 可能影響 | 建議 |
|---|---|---|
| Dimension 多重約束 | 修改尺寸時產生矛盾或不唯一解 | 獨立 Constraint Engine，定義衝突策略 |
| 浮點精度 | 長度、座標及匯出資料不一致 | Decimal 計算、字串序列化、Renderer 邊界轉換 |
| Renderer 與資料耦合 | 更換繪圖引擎時需重寫核心 | Domain Model 與 Renderer 分離 |
| 大量圖形 | 畫面卡頓、Hit Test 成本過高 | 批次更新、空間索引、效能基準測試 |
| Undo／Redo | 關聯物件還原不完整 | Command Pattern、交易式操作 |
| SPEC 自動解析 | 規格辨識錯誤造成錯誤 Footprint | 保留來源、信心度及人工確認 |
| I/O 格式差異 | 匯入匯出資料遺失 | 格式版本管理、Round-trip Test |

---

## 8. 建議開發階段

009A 識別與共同欄位已合併 → 009B Standard Object 已合併 → 009C Land/Padstack 已合併 → 009D Land Geometry/Transform 已合併 → 009E Component Reference 已合併 → 009F 集合整合與回歸分支已實作，待獨立審查與人工合併。Constraint Engine 正式開發前須完成 Numerical Robustness Validation。P40 相對誤差與旋轉相消判準是暫時防護，產品容差待確認。

以下為建議順序，不代表已確認時程。

### Phase 0 — 技術驗證（PoC）

- 建立 React + Vite + TypeScript。
- 建立 NestJS。
- 建立 Monorepo。
- 驗證 PixiJS 2D Canvas。
- 驗證 Three.js 3D Canvas。
- 驗證 Decimal 幾何資料與 JSON 字串序列化。
- 建立 Vitest、Playwright 測試環境。

### Phase 1 — 幾何核心與基本畫布

- 建立 Object、Component、Shape 資料模型。
- 建立 Line、Arc 基本幾何運算。
- 實作 Rectangle、Circle、Oblong、DShape。
- 建立 2D Renderer。
- 實作 Zoom In、Zoom Out、Zoom Fit。
- 實作基本 Hit Test。

### Phase 2 — Object 管理與 Dimension

- 實作 Outline、Lead、Land、Board。
- 實作 Object List。
- 實作顯示及鎖定狀態。
- 實作 Linear Dimension。
- 實作 Leader Dimension。
- 建立 Constraint Engine 初版。
- 建立 Dimension 修改驗證案例。

### Phase 3 — 編輯操作與 Undo／Redo

- 實作重要操作的 Command。
- 實作 Undo／Redo。
- 實作 Object 移動、複製及反編輯。
- 驗證多物件及多 Dimension 的還原正確性。

### Phase 4 — I/O 與 3D

- 定義 Footprint 資料格式。
- 實作匯入及匯出。
- 建立 Round-trip Test。
- 實作 3D Geometry Generator。
- 串接 Three.js 預覽。

### Phase 5 — SPEC 解析

- 定義 SPEC 支援格式。
- 建立文件解析流程。
- 建立規格資訊與 Object／Dimension 的映射。
- 實作自動繪製。
- 加入解析結果驗證及人工修正流程。

---

## 9. 初步驗收方向

| ID | 驗收項目 | 初步驗收條件 |
|---|---|---|
| AC-001 | Object 建立 | 可建立支援的 Object 及基本 Shape |
| AC-002 | Geometry 組成 | Shape 的 Line／Arc 組成符合定義 |
| AC-003 | 2D 顯示 | Object 可正確顯示於 2D Canvas |
| AC-004 | Object List | 顯示類型及名稱，並可控制顯示／鎖定 |
| AC-005 | Zoom | Zoom In／Out／Fit 可正常運作 |
| AC-006 | Hit Test | 可識別指定位置命中的幾何物件 |
| AC-007 | Dimension | 可建立指定類型及關聯的 Dimension |
| AC-008 | Dimension 修改 | 修改尺寸後，相關幾何符合約束規則 |
| AC-009 | Constraint | 不可滿足的約束能被辨識並回報 |
| AC-010 | Undo／Redo | 重要操作可正確還原及重做 |
| AC-011 | I/O | 匯入匯出後資料符合精度及結構規則 |
| AC-012 | 3D Preview | 可根據 Footprint 資料顯示 3D 模型 |
| AC-013 | SPEC | 可將支援格式的 SPEC 解析並轉換成 Footprint |

實際精度容許值、效能數據及各項操作細節，待規格確認後補入。

---

## 10. 待補充需求清單

已確認項目以勾選標示，其餘細節待補。

- [x] 標準圖形參數、局部輪廓、方向鎖定與尺寸修改定位（SHP-D01～25）。
- [x] Object 支援的 Shape、識別、名稱、Pin Number、Visible / Locked 和 Component Reference 基本規則。
- [x] Line／Arc 參數表示與角度正規化細節。
- [x] Land / Padstack 類型、主層、定位與鎖定規則。
- [ ] Dimension 各種尺寸類型及顯示規則。
- [ ] Dimension 引用失效、拓樸變更與求解演算法。
- [x] 世界座標、零件單位、輸入精度及副值換算捨入規格。
- [x] 初始內部有效位數與捨入策略（NUM-D）。
- [ ] 業務值域、誤差控制與各類容差。
- [ ] 2D Canvas 繪圖、選取及編輯流程。
- [x] 桌面滑鼠 Hit Test 容許範圍及重疊優先順序（TASK-012）。
- [ ] Object List 樹狀結構及操作規則。
- [ ] Undo／Redo 操作範圍及歷史管理。
- [ ] Footprint 匯入／匯出格式。
- [ ] 3D 模型生成規則及輸出格式。
- [ ] SPEC 支援格式及解析規則。
- [ ] 效能基準：物件數量、FPS、操作延遲。
- [ ] 使用者、專案、權限及雲端儲存需求。

---

## 11. 規格變更原則

1. 新增或修改需求時，應更新對應章節，不以聊天紀錄作為唯一規格來源。
2. 已確認需求與待確認事項應明確區分。
3. 幾何及 Dimension 規則應盡可能附上輸入條件、預期結果及測試案例。
4. 重大資料格式變更應記錄版本及相容性策略。
5. 每項重要功能應具有可自動化驗證的驗收條件。


---

## 12. 版本紀錄

| 版本 | 日期 | 變更內容 |
|---|---|---|
| 0.1.0 | 2026-12-24 | 初步整理產品需求、領域模型、技術方向及開發階段。 |
| 0.2.0 | 2026-12-24 | 專案名稱統一為 `cp-web`；依 Demo_1 補充工作區版面、文件分頁、功能選單、Object List 階層／陣列、Filter 面板及 Canvas 標註的可觀察需求，並將無法由截圖確認的部分列為 TBD。 |
| 0.3.0 | 2026-12-28 | TASK-004 納入零件環境設定、精度、座標、視角、尺寸約束、交易與資料保存規則。 |
| 0.4.0 | 2026-12-28 | TASK-006 同步正式數值策略確認狀態。 |
| 0.5.0 | 2026-12-28 | TASK-007 確認基礎幾何與正式 Component 表示。 |
| 0.6.0 | 2026-12-28 | TASK-008 確認標準 Shape、定位、方向及尺寸修改。 |
| 0.7.0 | 2026-12-29 | 同步 TASK-009 已確認 Object Model 規格及 009A 分支範圍。完整 Entity 待後續實作。 |
| 0.8.0 | 2026-12-29 | 009A 合併，009B 標準物件、鎖定、專用操作及候選邊界。 |
| 0.9.0 | 2026-12-29 | 009B 合併，009C 主層永久身分、排序、父子旗標及 UI 預填規格。 |
| 0.10.0 | 2026-12-29 | 009C 合併，009D 世界幾何、局部編輯、逐層補償及鎖定。 |
| 0.11.0 | 2026-12-29 | 009D 合併，009E 引用身分、局部方位、失效診斷與世界投影限制。 |
| 0.12.0 | 2026-12-29 | 009E 合併，009F 集合操作、鎖定刪除與引用生命週期。 |
| 0.13.0 | 2026-12-29 | TASK-010 唯讀 Geometry Viewer 與示例範圍。 |
| 0.14.0 | 2026-12-30 | TASK-011 工作階段編輯、選取與捨棄行為。 |
| 0.15.0 | 2026-12-30 | TASK-012 畫布命中、清單同步與多選。 |
| 0.16.0 | 2026-12-30 | TASK-012A 繪製順序與框選。 |
| 0.17.0 | 2026-12-30 | TASK-013 單選屬性編輯。 |
| 0.18.0 | 2026-12-31 | TASK-013A 畫布腳號及檢視開關。 |
| 0.19.0 | 2026-12-31 | TASK-013B 將顯示與鎖定操作移至物件清單。 |
| 0.20.0 | 2026-12-31 | TASK-013C 將腳號開關移至畫布篩選面板。 |
