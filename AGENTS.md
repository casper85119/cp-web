# cp-web 開發規範

適用於本儲存庫的所有 AI Coding Agent。

## 專案現況

cp-web 是開發初期的雲端 EDA Footprint 繪製與檢查工具。產品需求見 `PRD.md`。

- 根目錄使用 npm Workspaces，涵蓋 `apps/*` 與 `packages/*`。目前只有 `apps/web`，採用 TypeScript、React、Vite 與 ESLint，仍為範例介面。
- NestJS、PixiJS、Three.js、decimal.js、Vitest 與 Playwright 尚在規劃中。開發前請核對根目錄及相關工作區的 `package.json`。

## 修改範圍與授權

- 修改前先閱讀相關規格、程式碼與設定，理解既有架構，沿用設計模式與命名方式。程式碼識別名稱使用英文。
- 只做任務所需的修改，避免過度設計與不必要的抽象化。需求變更遵循 `PRD.md` 第 11 節。
- 未經明確授權，不得新增、移除或升級第三方套件，也不得變更公開 API、資料格式或核心架構。
- 未經明確授權，不得執行 Git commit、push、merge 或部署。推送至 `main` 會觸發部署流程。

## 架構原則

- Domain Model 是正式業務資料的唯一可信來源。Renderer 僅負責呈現，不得以畫布或場景物件儲存正式資料。
- 分離 UI、使用者互動、幾何運算、資料模型與檔案處理。Geometry Core 不得依賴 UI 框架或渲染函式庫。
- 高精度幾何運算使用精確十進位數值，不得任意以 JavaScript `number` 取代。渲染時轉換的數值不得回寫正式資料。
- AI 解析結果須先通過資料與幾何驗證，不得直接寫入正式 Domain Model。
- 設計重要修改操作時，須考量 Undo / Redo 如何一併還原與重做相關物件的資料變更。

## 指令與驗證

從儲存庫根目錄執行以下指令。

- 開發伺服器用 `npm run dev`，預覽建置結果用 `npm run preview --workspace=apps/web`。
- 建置用 `npm run build`，會在前端執行 `tsc -b && vite build`。
- 靜態檢查用 `npm run lint --workspace=apps/web`。目前根目錄與前端均無 `test` 腳本。

功能完成後執行相關建置、靜態檢查與測試。以繁體中文回報變更、執行指令與結果。驗證機制尚未建立、未執行或失敗時，須說明原因，不得宣稱通過。

## 待確認事項

座標原點、單位、精度與捨入規則、Undo / Redo 範圍與歷史管理、匯入匯出格式及 SPEC 解析規則等，見 `PRD.md` 第 10 節。遇到未定需求或架構決策，應列出問題並請人工確認，不得自行定案。
