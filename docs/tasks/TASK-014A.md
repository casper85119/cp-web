# TASK-014A — Object Create

- Version: 0.1.0
- Status: Candidate — Pending Owner Spec Approval
- Date: 2026-12-31
- Risk: L3 — Domain / Editor Integration
- Repository: casper85119/cp-web
- Implementation Baseline: `8a06e9095d2f36b1bfb93ecf0a62d9ef7687182e`
- Development branch: `task-014a-object-create`
- Spec branch: `spec/task-014a`
- Frozen path: `docs/tasks/TASK-014A.md`
- Workflow: Development Workflow V3.3; GitHub pinned spec 優先，附件備援。本 Candidate 不授權開發；Owner 核准後原文凍結，不改 bytes。

## 1. 目標與基準

提供參數式新增 Outline、Lead、Land、Board，重用正式 Factory、集合驗證與 Editor 交易。為 Spec Intelligence 建立可重用的單筆正式建立路徑，不提前設計 AI API 或批次交易。Baseline 已有四種 Shape、createOutline/createLead/createBoard/createLand、createPadstackLayer、addCollectionObject、Editor dispatch add；現有 add 使用 reconcile 保留選取，本任務須將新增物件的單選與同一 accepted frame 原子提交，不能先提交再 select。

## 2. Owner 已確認產品決策

| ID | 裁決 |
|---|---|
| CRT-D01 | A：參數式建立介面，不提供滑鼠繪製 |
| CRT-D02 | A：世界位置預設 (0,0)，建立前可修改 |
| CRT-D03 | A：成功清除原選取，單選新 Object（Land 選父物件） |
| CRT-D04 | A：Land 初始一個 Primary Layer，預設 Top，可於建立前修改類型 |
| CRT-D05 | A：成功關閉新增介面，保留 Camera，不自動 Fit |

## 3. 委託技術決策

| ID | 決策與理由 |
|---|---|
| CRT-TD01 | 重用既有 Factory 與公開入口；避免第二套資料模型及來源驗證漏洞。 |
| CRT-TD02 | 重用 Editor add candidate；在一次 accept 內包含新選取，避免部分提交。 |
| CRT-TD03 | 正式輸入由字串建立 Decimal，遵守 NUM 與既有 Property Editor 輸入精度；不經 Number。 |
| CRT-TD04 | 使用既有 ID Factory 與 crypto.randomUUID() 或既有安全 UUID v4 來源；不可用 Math.random，失敗明確回報。 |
| CRT-TD05 | 使用 generateDefaultObjectName，依最新集合、同 Object kind 全部名稱（含 hidden/locked）取最小可用正整數。 |
| CRT-TD06 | Lead/Land 腳號重用 TASK-013D 驗證及集合唯一性。 |
| CRT-TD07 | Land 只建立一層，主層局部位置及旋轉為零；世界位置與旋轉歸 Land。 |
| CRT-TD08 | 可預期失敗保留 accepted collection/selection/dirty/camera/frame；fatal 沿用既有失效處理，不假裝可恢復。 |
| CRT-TD09 | DOM Draft 與正式資料分離；使用 generation 與 readiness 防護，避免 stale 或重入提交。 |
| CRT-TD10 | 不新增套件、不新增跨 package 公開 API，除非現有契約無法滿足且先回報。 |
| CRT-TD11 | 工具列 Add Object 開啟具標籤的 modal 表單；預設 Outline/Rectangle、width 2、height 1、radius 1、rotation 0、DShape Right；每次重新開啟重設。理由：簡單可重現，非工程推定值。 |
| CRT-TD12 | 名稱自動產生，建立後可由 Property Editor 修改；Pin Number 預設空，Visible=true、Locked=false。避免重複介面。 |
| CRT-TD13 | 不要求 live canvas preview；可提供局部示意但不得視為正式驗證或修改畫布。理由：減少額外 renderer 路徑。 |
| CRT-TD14 | 開啟前依既有 finishDraft 處理 Property Editor；成功或失敗的既有 draft 行為不改寫。Modal 期間隔離背景操作，Cancel/Escape 只取消新增 draft。 |

## 4. 功能契約

### 4.1 表單

- Add Object 按鈕在可編輯且 renderer ready 時可用；不可因無選取或空集合禁用。不可用、fatal、label-only unavailable 時禁止建立，不繞過現有 recovery。
- Object Type: Outline / Lead / Land / Board；Shape Type: Rectangle / Circle / Oblong / DShape。所有 16 組合法組合可建立。
- Rectangle/Oblong/DShape 顯示 Width/Height；Circle 顯示 Radius；DShape 顯示既有 Core 定義的四種方向（UI 可用易讀標籤，實際值以正式型別為準）。不得用示意圖代替 Core 幾何契約。Oblong 不等寬高、DShape 尺寸/方向等限制沿用 Factory。
- Position X/Y、Rotation 可編輯，單位依現有 environment（目前 mm、degree）；使用現有數值輸入語法與最多四位小數限制（依 environment），不得以 UI rounding 改正式值。空值、非法數字、非有限值、超精度或 Core 拒絕值不得提交。Rotation 正規化沿用 Core。
- Lead/Land 顯示 Pin Number，允許空字串或 ASCII 0x21–0x7E；非法草稿保留，提交拒絕，不 trim、轉大小寫、轉數字或靜默過濾。沿用 013D 對貼上、IME、控制字元與瀏覽器正規化的防護。非 Lead/Land 不傳腳號欄位。
- Land 顯示 Primary Layer Type，預設 Top；完整既有 LayerType 集合：Top、Bottom、Soldermask_Top、Soldermask_Bottom、Pastemask_Top、Pastemask_Bottom、Internal、Drill，仍受正式 Factory 約束。只建立一層；primaryLayerId 由 Factory 確立，local transform=(0,0,0)，世界 transform 使用表單值。不可由排序重新推導主層。
- 切換種類時只驗證及提交當前適用欄位；非適用欄位不得污染正式輸入。可保留 modal 內未使用的 draft，重新開啟重設。名稱以 Shape Type 命名，不以 Object Type；Land 以主層 Shape 命名。
- Create 為明確提交；Enter 依表單標準提交但 IME 組字、重複鍵及選單操作不得誤提交。Cancel/Escape 關閉不提交；錯誤保留 draft 並提供可理解訊息。具 accessible name、焦點進入/限制/返回、鍵盤操作；背景不能觸發畫布選取、框選、縮放、平移、sample switch 或其他編輯。不得把 modal 內事件傳入 canvas。

### 4.2 正式建立與交易

1. 開啟前完成既有 Property Editor draft 處理，再讀最新狀態。若舊 draft 合法提交，其變更獨立成立；新增取消或失敗不回滾該筆已接受修改。若舊 draft 非法，保留既有錯誤行為；不得將其誤作新增輸入。
2. Create 時驗 generation、ready、busy、當前集合；從最新集合產生名稱與新 UUID。重用 geometry-core createShape/transform2D/placeShape、domain-model ID/Decimal 相關入口與 application-core Factory。不得偽造 PlacedShape、Entity 或直接 mutate collection。
3. Standard Object 使用世界 PlacedShape；Land 使用世界 transform 與一個局部主層。以 addCollectionObject 取得候選，完整驗 ID、腳號與來源，維持既有集合順序。
4. 在 Editor 同一交易內產生新 Object 單選（不是 Layer），project 新場景、labels，於目前 camera 準備及接受 frame，再 publish scene/selection/dirty。不可先 publish 再另呼叫 select；不可先 fit 或另建 renderer。既有 update/remove selection reconcile 行為保持。
5. 成功後清除本次錯誤、關閉 modal，dirty=true，保留 camera、showPins、sample、其他物件資料。新增在畫布外亦不自動 fit；可由既有 Zoom Fit 找到。新物件立即可由清單/Property Editor 操作。
6. Factory、collection、projection 或可恢復 renderer 拒絕時保留原 accepted 資料與畫面、選取、dirty、camera；顯示錯誤、保留新增 draft 供修正。不得將 renderer fatal 降級為成功或繞過 readiness；fatal 仍依現有流程保留正式資料並停止編輯。取消不修改正式資料。防止 double click、stale generation、重入及重複提交。

## 5. 不在範圍

Object Delete (014B)、額外 Layer 新增/刪除/排序 (014C)、Canvas Drag Move (015)、滑鼠繪製、批次建立、Custom Profile、Dimension、Constraint、Undo/Redo、Spec Parser、匯入匯出、套件更新、CI/Publisher/權限調整。不得提前建立占位 API。既有四種 Shape 的數值限制不放寬。

## 6. Required Reading / Preflight

完整閱讀 AGENTS.md、此 Frozen Spec、OBJECT_MODEL_SPEC.md、NUMERICAL_SPEC.md；PRD.md、ARCHITECTURE.md 相關 Object/Editor/Renderer/Interaction/Spec 章節；docs/tasks/TASK-009B/C/D/F、011、012、012A、013、013A/B/C/D 的受影響契約；根與相關 workspace package.json、lockfile、tsconfig、eslint、現有測試。檢查 apps/web/src/editor.ts、App.tsx、PropertyEditor.tsx、property.ts、selection.ts、scene.ts、samples.ts、CSS；domain-model names/ID/land、application-core Factory/collection、geometry-core Shape/placement、renderer-2d accept 與 browser tests。歷史 Frozen Spec 不修改。

開發前核對 Owner 授權、pinned spec commit/path/SHA-256 或核准 blob、origin/main 精確 baseline、遠端分支無衝突；執行 node -v（24.x）、npm -v、git ls-remote --heads origin、npm ping --registry=https://registry.npmjs.org/、npm view vitest version。任一失敗、基準不符、規格缺失、重大契約衝突停止並回報；不得自行修改 DNS/proxy/認證。從 baseline 建立指定分支，將核准原文納入 PR，不合併 spec branch。

## 7. 驗收與測試矩陣

| AC | 預期 | 最低證據 |
|---|---|---|
| AC01 | Add Object 可在無選取/空集合開啟；未 ready/fatal 禁用 | Editor + browser |
| AC02 | 四種 Object × 四種 Shape 合法建立，正確參數與類型 | 16 組自動測試 |
| AC03 | 預設 Outline/Rectangle、2×1、原點、0°；重新開啟重設 | browser |
| AC04 | X/Y 正負值及 rotation 正規化，Decimal 精確 | unit + browser |
| AC05 | Circle radius、Oblong 長軸、DShape 四方向正確 | unit |
| AC06 | 空、非法、零/負尺寸、超精度、Core 不合法參數拒絕 | unit + browser |
| AC07 | 同類 Shape 名稱最小可用序號，含 hidden/locked、跨類獨立 | unit |
| AC08 | UUID v4、Object/Layer ID 唯一，碰撞拒絕 | unit |
| AC09 | Land 預設 Top、可選合法 LayerType、唯一 primary、局部零位姿 | unit + browser |
| AC10 | Land 世界 transform 正確，無額外 Layer | unit |
| AC11 | Lead/Land 空腳號、ASCII、前導零/大小寫保留 | unit + browser |
| AC12 | 非法腳號/貼上/IME 保留 draft 並拒絕；同類重複拒絕、跨類允許 | unit + browser |
| AC13 | 非適用欄位不提交；切換 Shape/Kind 不使用 stale 參數 | unit + browser |
| AC14 | Visible=true、Locked=false；其他物件引用及順序不變 | unit |
| AC15 | 成功同一 accept frame 單選新 Object，Land 不選 Layer | Editor + browser |
| AC16 | 成功 dirty=true、關閉 modal、保留 camera/showPins | Editor + browser |
| AC17 | 新增畫布外不自動 Fit；清單、Property Editor、Zoom Fit 可用 | browser |
| AC18 | Factory/集合/投影/可恢復 renderer 拒絕完整保留 accepted state/frame，保留 draft | Editor + browser |
| AC19 | fatal/epoch change 不提交候選、不繞過 recovery | Editor |
| AC20 | Cancel/Escape 無正式變更；鍵盤焦點正確 | browser |
| AC21 | 背景事件隔離、Enter/IME/double click 不重複建立 | browser + Editor |
| AC22 | 開啟前 Property Editor 合法/非法 draft 依既有規則處理 | browser |
| AC23 | Show Pins off 可合法新增，重新開啟顯示最新腳號；Land 單一 label | browser |
| AC24 | 既有 selection、box、filter、flags、property、sample dirty confirm、label-only recovery 不退化 | regression |
| AC25 | 正式 API/依賴方向/immutable provenance/數值防護保持 | architecture + unit |
| AC26 | 文件同步、Frozen 原文、CI/Preview 身分一致 | review |

測試須有獨立期望值，不能只以同一實作產生預期。對錯誤驗原 collection/selection/dirty 與 frame 接受次數，不能只驗錯誤文字。對真實瀏覽器驗實際 DOM、WebGL、camera、選取、高亮與鍵盤；至少 Chromium，DPR 1/2，回報版本、WebGL backend、未覆蓋平台。沿用現有 browser harness，不新增依賴。無法執行必要測試時不得宣稱通過，停止交付或回報阻塞。

## 8. 文件、交付與驗證

更新 PRD 對應新增行為、OBJECT_MODEL_SPEC/ARCHITECTURE/AGENTS 僅同步實際受影響契約，保留歷史決策與數值限制。不得將未實作 roadmap 宣稱完成。執行 npm ci、npm run verify、python3 -B -m unittest discover -s .github/pages、git diff --check、受影響真實 Chromium 回歸（新增專用測試及既有 property/pins/filter/selection/box/recovery 等適用測試）。回報實際命令、測試數、AC 對應位置、失敗與限制。所有必要驗證通過後推送指定分支、建立 main PR；不得自行 Merge 或部署。

PR 精簡列 baseline/head、Frozen spec identity、決策/AC 對應、local/CI/preview 證據及偏差。ChatGPT 獨立 review 後由 Owner 對 exact Ready Preview 驗收，核實 merge readiness，Owner Merge，再核實 main CI、Publisher、production version/manifest 與 preview cleanup。分支清理依 Owner 最新指示延後。
