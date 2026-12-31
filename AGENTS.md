# cp-web 開發規範

適用於本儲存庫的所有 AI Coding Agent。

## 專案現況

cp-web 是開發初期的雲端 EDA Footprint 繪製與檢查工具。產品需求見 `PRD.md`。

- 根目錄使用 npm Workspaces，涵蓋 `apps/*` 與 `packages/*`。前端為 `apps/web`，採用 TypeScript、React、Vite 與 ESLint，提供唯讀 Geometry Viewer。
- 根目錄已導入 Vitest。renderer-2d 使用 PixiJS v8，瀏覽器驗證另以 Chromium 與 WebGL 執行。Python Playwright 僅供驗收測試，NestJS、Three.js 尚在規劃中。開發前請核對根目錄及相關工作區的 `package.json`。

## Development Workflow V3.4

每次完整閱讀本檔共通規範。依任務指定的 Required Reading 查閱相依章節、設定、原始碼及測試。數值任務仍須完整閱讀 NUMERICAL_SPEC.md。依人工核准的風險分級執行，保留下列 Git、驗證及授權規則。

- L1 輕量。確認變更範圍，記錄相關檢查結果。
- L2 標準。核對受影響契約，將驗收條件對應至測試與文件。
- L3 完整。開發前核對 main、Implementation Baseline、Frozen Spec 版本與指定雜湊、人工授權及環境。規格缺失、基準或雜湊不符、環境驗證失敗或重大契約衝突時停止相關開發並回報。保留基準覆蓋，完成整合回歸、文件同步及完整驗證。

產品決策由人工裁決，一般技術決策可委託 ChatGPT，Codex 依核准規格實作。PR 精簡列出 Baseline / Head、變更摘要、決策與驗收對應測試位置、本機及 CI 證據、偏差、限制與未完成項目。不重貼規格。開發完成後交由 ChatGPT 獨立審查，再由人工合併。

## 核心規格

涉及數值、單位、座標、幾何、Dimension、Constraint、Interaction 或序列化的任務，必須先閱讀 [NUMERICAL_SPEC.md](NUMERICAL_SPEC.md)，不得違反已確認規格或自行定案 TBD。相關規格變更須經人工確認，並同步更新受影響的產品需求、架構、詳細規格及開發規範。

涉及 Object、Shape 持有、Object/Layer ID、Name、Pin Number、Visible/Locked、Land/Padstack、Component Reference、Factory、Immutable Update 或集合一致性的任務，必須先閱讀 [OBJECT_MODEL_SPEC.md](OBJECT_MODEL_SPEC.md) 與相關 PRD、ARCHITECTURE、NUMERICAL_SPEC。不得自行修改已確認決策或定案 TBD。依子任務授權範圍實作，不得提前建立後續 Entity、占位 API 或未授權依賴。每次回報決策 ID、驗收、測試位置及 PR 結果；Confirmed/Pending 不得宣稱已實作。

## 修改範圍與授權

- 修改前先閱讀相關規格、程式碼與設定，理解既有架構，沿用設計模式與命名方式。程式碼識別名稱使用英文。
- 只做任務所需的修改，避免過度設計與不必要的抽象化。需求變更遵循 `PRD.md` 第 11 節。
- 未經明確授權，不得新增、移除或升級第三方套件，也不得變更公開 API、資料格式或核心架構。

## Git 與 Pull Request 工作流程

除非使用者另有指示，開發任務適用以下常態授權，無須逐次詢問。

1. 更新遠端分支資訊，從最新的 `origin/main` 建立獨立的任務分支。
2. 執行與變更相關的建置、靜態檢查與測試。若驗證失敗，停止提交並回報原因。若尚無驗證機制，明確列出缺項並執行其他可用檢查。
3. 相關檢查通過後，僅提交本次任務的變更，推送至對應的遠端任務分支並設定 upstream。
4. 建立以 `main` 為目標的 Pull Request（PR），標題使用英文，說明使用繁體中文。回報 PR 連結，分別列出本機驗證結果與 GitHub Actions 的 CI 狀態。若尚未觸發、執行中或無法查詢，請明確說明，等待人工審查。

下列操作須另取得明確授權：

- 直接在 `main` 提交、推送至 `main`、合併分支或 PR、手動部署。推送至 `main` 會觸發自動部署。
- 強制推送、刪除遠端分支，或修改本次任務分支 upstream 以外的 Git 設定。

## 架構原則

- 單一資料驗證、集合一致性及正式交易提交責任分離。禁止透過通用 Patch、型別斷言或複製偽造合法資料、繞過 Factory 驗證、鎖定或 PlacedShape 來源驗證。
- Numerical Robustness Validation 完成前不得正式開發 Constraint Engine；不得將暫時數值安全防護當成產品容差。

- 僅透過公開入口引用。geometry-core 可依賴 domain-model 與 shared，domain-model 僅依賴 shared。shared 不依賴其他業務套件，核心禁止依賴 apps、DOM、React、Renderer 或循環引用。
- 正式值用 shared 的 decimal 從字串建立，遵守 NUM-D01～10、GEO-D01～15。Line、Arc 正式資料歸 domain-model，幾何衍生量歸 geometry-core。禁止業務模組自行設定 Decimal、以 UI 位數限制運算或引入全域容差。

- Domain Model 是正式業務資料的唯一可信來源。Renderer 僅負責呈現，不得以畫布或場景物件儲存正式資料。
- 分離 UI、使用者互動、幾何運算、資料模型與檔案處理。Geometry Core 不得依賴 UI 框架或渲染函式庫。
- 高精度幾何運算使用精確十進位數值，不得任意以 JavaScript `number` 取代。渲染時轉換的數值不得回寫正式資料。
- AI 解析結果須先通過資料與幾何驗證，不得直接寫入正式 Domain Model。
- 設計重要修改操作時，須考量 Undo / Redo 如何一併還原與重做相關物件的資料變更。

## 指令與驗證

從儲存庫根目錄執行以下指令。

以 `main` 為目標的 PR、推送至 `main` 或手動觸發會啟動 CI。CI 在 `npm ci` 後以獨立步驟執行各項檢查，項目與順序須和 `verify` 保持一致。

專案使用 Node.js 24.x，根目錄 `package.json` 的 `engines.node` 與 `.nvmrc` 須保持一致。CI 從 `.nvmrc` 讀取主版本，本機可選用支援此檔案的版本管理工具。

首次安裝、鎖定檔更新後或需要乾淨安裝時，從根目錄執行 `npm ci`。開發完成後執行 `npm run verify`，依序執行 `npm run typecheck:test`（核心、全部測試與 Benchmark）、`npm run lint`（前端、核心、測試與 Benchmark）、`npm test`、`npm run build`。`verify` 不含安裝步驟，任一檢查失敗即停止並回傳非零結束碼。

- 開發伺服器用 `npm run dev`，預覽建置結果用 `npm run preview --workspace=apps/web`。
- 建置用 `npm run build`，會在前端執行 `tsc -b && vite build`。
- 單獨執行靜態檢查用 `npm run lint`。
- 用 `npm test` 在 Node.js 環境執行全部測試一次，失敗時回傳非零結束碼。開發時用 `npm run test:watch` 監看變更。
- Vitest 自動探索 `tests/` 與 `packages/*` 下的 `*.test.ts`、`*.spec.ts`。另用 `npm run benchmark` 手動執行 TASK-005 微基準，不設 CI 時間門檻。

功能完成後執行相關建置、靜態檢查與測試。以繁體中文回報變更、執行指令與結果。驗證機制尚未建立、未執行或失敗時，須說明原因，不得宣稱通過。

## 待確認事項

P40 適用值域、各類容差、其餘 Undo / Redo 範圍與歷史管理、匯入匯出格式及 SPEC 解析規則等，見 `PRD.md` 第 10 節。產品 TBD 與重大架構取捨須列出問題，按下列權責交由人工確認。

## TASK-009B Standard Object

- 正式 Entity 型別歸 domain-model。application-core 只可透過公開入口使用 shared、domain-model、geometry-core，負責扁平 Factory Input、Factory 與專用更新。新增 Workspace 同步 manifest、lockfile、typecheck:test、ESLint、架構測試與 Node/Vite consumer。
- geometry-core 私有登記 PlacedShape，application-core 私有登記 Entity。僅用公開 assertion 驗來源，禁止複製、斷言偽造、任意 Patch 或替換 PlacedShape。
- 結構輸入只從可列舉自有資料描述符取快照，不重讀原值。拒絕繼承正式欄位（含可選欄位）、存取器與額外鍵。先驗來源與輸入，幾何候選先於 Locked，Locked 先於精確 No-op。候選合法不授予集合替換或交易權限。詳見 OBJECT_MODEL_SPEC.md §15。

## 決策與審查分工

- 使用者裁決產品預期行為、操作限制與業務規則。重大、不可逆或可能導致大量重構的架構選擇，須先評估並取得人工確認。
- ChatGPT 可受委託決定一般型別、API、內部模組拆分、Validator、Helper 與測試設計，並記錄理由。正式規格文件仍須人工審查。
- Codex 依審查通過的正式規格與任務授權實作，不能將上述委託解讀為可自行定案產品 TBD 或變更核心契約。維持獨立 PR 審查與人工 Merge。

## TASK-009C Land / Padstack

- 只在新建時由第一層確立 primaryLayerId。之後按正規化 ID 辨識，不得依排序重推、改派或移除主層。
- Layer 修改只能經 Land 與 Layer ID。有效 Visible 取父子 AND，Locked 取 OR，不回寫子旗標。子 Visible 可切換，父鎖禁止改子 Locked 或排序（含同值），子鎖禁止移除或改類型，父未鎖時子鎖不阻止排序。
- Transform、Point 逐層取描述符快照。Layer 與排序陣列只接受密集可列舉自有資料索引及原生 length，不透過外部方法或迭代器讀值。
- Object 共用私有來源登記且區分類別，Layer 獨立登記。候選資格不代表交易授權。依 OBJECT_MODEL_SPEC §16～18，未授權不得提前實作 UI 預填、歷史或交易功能。

## TASK-009D Land Geometry / Transform

- Land 使用世界座標，各層使用局部座標。主層依 primaryLayerId 識別，局部位置恆零且不可設定。衍生世界資料不得寫回。只做逐層 Resize。
- 依 §17 先驗來源、輸入與幾何候選，再驗父及目標鎖，精確 No-op 後保護其他鎖定層。父定位是否改變取決於正式值，不得使用外觀、投影或容差。
- 共用 geometry-core 的合成、Resize 計畫與位移檢查。主層以合成角度一次補償，次層驗局部及世界位移。不得放寬 P40、精確加法、相對誤差及雙軸相消防護。
- 遇重大產品或架構衝突、須放寬數值契約時停止相關修改並回報。

## TASK-009E Component Reference

- 本次授權依 OBJECT_MODEL_SPEC §18 執行。遵守人工確認的 OBJ-D08-E1～E3 與委託技術決策 TD-E01～08，交付獨立 PR，待獨立審查及人工合併。集合查找依 §19。不得提前實作複製映射或交易。
- domain-model 以嚴格自有可列舉資料描述符建立引用快照，重用 UUID 驗證，禁止存取器、額外鍵與繼承正式欄位。比較兩方均須驗證。
- application-core 先驗正式 Entity 來源，再驗引用。僅依指定快照的 ID 與局部 Key 解析，不自動重連。局部身分成功後才投影世界輪廓。原始數值錯誤須傳出，不得轉成引用失效或放寬防護。保留 NRV-009D-01。

## TASK-009F Integration / Regression

- 依 OBJECT_MODEL_SPEC §19 與 [Frozen Spec](docs/tasks/TASK-009F.md) 維護集合候選。先驗來源，從集合依 ID 取目標，委派既有專用操作後驗完整集合。禁止外部替換或繞過鎖定。
- 集合來源不授予正式提交權。交易、歷史 ID 防護、批次修改與自動重連均不在授權內。保留 NRV-009D-01。

## TASK-INFRA-001 與 V3.1

- V3.1 方案 C 以固定 Spec Commit 取得原文並核對 SHA-256 與 Git blob。方案 B 備援須使用人工授權的相同附件。本次另以方案 B 接受[限定範圍審查](docs/reviews/TASK-INFRA-001-ACTIONS-REVIEW.md)，不可擴大解讀。基礎設施另計，保留五項產品任務的品質追蹤。
- 依[發布手冊](docs/pages.md)執行。修改發布邏輯時加跑 `python3 -B -m unittest discover -s .github/pages`。不得由 Agent 啟用、手動部署、變更保護規則或合併。
- V3.2 仍為提案，僅於 Owner 完成真實整合驗收後啟用。可見行為須記錄人工驗收、當前 Head、Base、部署版本及網址，另需獨立審查、CI 與人工合併。程式或基準變動後重驗受影響項目。純文件免瀏覽器操作，只有獨立證明功能不變且核實當前身分與 CI，才可沿用先前功能證據。合併後核對 main CI、部署與正式版 SHA。

## TASK-014A Object Create

- 遵守 [Frozen Spec](docs/tasks/TASK-014A.md) 與 OBJECT_MODEL_SPEC §20。沿用 TASK-013D 腳號契約及環境輸入精度。新增與單選新物件須在同一 Editor 交易及同一畫面接受，禁止另行選取或自動 Fit。更新及移除沿用既有選取協調。

## TASK-INFRA-005 與 V3.4

- L3 先取指定 commit 文件原始位元組，比對 SHA-256、blob、遠端基準與授權。依 [Frozen Spec](docs/tasks/TASK-INFRA-005.md) §5 逐一核對 Required Reading。基準、規格、雜湊、重大架構、權限或無法排除的環境問題須停止回報。一般實作、型別、Lint、單元及瀏覽器問題同根因最多三輪，記錄原因、修正及重驗。禁止弱化測試、改安全設定或掩蓋失敗。
- 按[發布手冊](docs/pages.md#browser-acceptance-v34)安裝固定測試環境。保留 npm ci、npm run verify，另跑 python3 -B -m unittest discover -s .github/pages、npm run test:browser、兩次獨立正式 build smoke、git diff --check 與 git diff --cached --check。不得用 -O。全通過才推送與開 PR。審查核對完整身分、CI 及證據，分支或基準改變後重驗。
- BOOT-D01 A 僅適用 INFRA-005。預期舊 Gate 拒絕，不得繞過、宣稱 Preview Ready 或手動部署。Owner 審閱後才可由人工合併。014B 真實新 Gate 通過前保留原人工驗收。
