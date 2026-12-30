# TASK-010 瀏覽器操作紀錄

AC-010-06～12、14～19、21、23 開發驗證。Debian Chromium 156.0.8078.79，headless、SwiftShader 軟體 WebGL，使用現有環境自動操作 Vite 開發版 /cp-web/（React StrictMode）。未新增瀏覽器測試相依。以下為實測畫面，人工驗收仍待完成。

## 1280 × 720

1. [IC Package](ic.png) 初始無選取，比例 60.83 px/mm。左鍵拖曳不改相機或選取。
2. 清單選取 [Pad 1](land.png) 同時標示兩層，再選 [Soldermask_Top](layer.png) 僅標示外層。比例不變。
3. 在視窗 (600,300) 滾輪 −240，縮放至 87.19 px/mm。前後狀態列同為 (−0.3352,1.2164) mm。[中鍵平移](pan.png) 從 (650,350) 到 (700,380)，兩端皆為 (0.2382,0.6430) mm。Zoom Fit 後在 (650,350) 回到 (0.4867,0.3945) mm 和原比例。
4. [Shape Gallery](gallery.png) 自動適配至 36.50 px/mm 並清除選取。檢視圓、兩軸長孔、四向 DShape、描邊及填色。隱藏大圓和遠方隱藏 Land 未擴大範圍。

## 1920 × 1080

中鍵移動後將視窗由 1280 × 720 放大。以 canvas 的 CSS 邊界定位中心，前後為 (−1.3699,0.8219) mm 和 36.50 px/mm。Zoom Fit 後為 60.70 px/mm。

- [鎖定矩形](locked.png) 可標示。
- [隱藏父層](hidden.png) 可查閱，沒有高亮或輪廓。
- [旋轉 Land](offset.png) 標示主層、偏移次層及鑽孔。

## 生命週期

來回切換兩輪，每次就緒均為單一 canvas。確認 WebGL context 存在，主要操作流程無 console error 或未捕捉例外。回到 1280 × 720，中鍵按住時分別派送 blur、pointercancel、lostpointercapture，再移動滑鼠，均停止平移。另以 DPR 2 檢查緩衝寬度為 CSS 寬度兩倍，相同位置的游標值及比例與 DPR 1 相同。模擬缺少 WebGLRenderingContext 時顯示 WebGL unavailable 且沒有殘留畫布。

## Round 1 修正驗證

Chromium 156.0.8078.79，SwiftShader WebGL，1280 × 720，React StrictMode。以下故障僅由測試端注入。

- FINDING-010-01。分別派送 deltaY 為 NaN 的 wheel、中鍵捕捉時 clientX 為 NaN 的 pointermove，以及畫布左界為 Infinity 時的 wheel。各次均顯示 Non-finite display value，清空比例並移除畫布。舊畫布無指標捕捉，後續 wheel 不再被攔截。切換後均恢復單一 WebGL 畫布。無 console error 或未捕捉例外。
- FINDING-010-02。選取並縮放 IC Package 後，在瀏覽器攔截開發版 scene.ts 回應，使 project 暫時拋出 Projection test。[切換到失敗樣本](failed.png) 後仍可使用選單，清單、畫布、選取與屬性已清空。移除故障後[切回 IC Package](recovered.png)，自動適配至初始 60.83 px/mm，無選取。
