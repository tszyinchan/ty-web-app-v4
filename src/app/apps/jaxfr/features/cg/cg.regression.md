# CG — Regression Script

改這個 feature 的行為（路由、package / layer 寫入、Panel On/Off、Package Output / Layer Output）時，**必須同步更新本檔**，否則該次改動不算完成。

| | |
|---|---|
| Feature 路由 | `/cg` |
| 子頁 | `/cg/list`、`/cg/new`、`/cg/edit/:id`、`/cg/edit/:id/layer/:layerId`；overlay `http://cg.localhost:4200/o/:token` 或 `https://cg.tszyin.com/o/:token` |
| 測試帳 | `.cursor/test-credentials.local.json` 的 **user-a**（USER） |
| Super Admin | 左欄功能列、`tyapp_user_feature_access` grant。劇本有標 `Needs Super Admin` 的才列 |
| 結果報告 | `.cursor/regression/runs/YYYY-MM-DD-cg.md`（gitignore） |

---

## 執行規則

1. 先完整讀完本劇本，再開始點。
2. `ng serve` 必須由使用者在可見 terminal 跑；確認 `http://localhost:4200` 可開。
3. Cursor browser **必須是使用者看得到的那個分頁**。
4. Cursor browser 用 **user-a** 登入。
5. 照 A → CLEANUP 順序跑。CLEANUP **一定要跑**。
6. **遇到 Fail：先旗標，不要改程式。**
7. 截圖不算驗證。

---

## 測試資料標記

| 代號 | 名稱 | 用途 |
|---|---|---|
| PKG_A | `[TEST] CG CH36` | Channel package + Logo layer |
| PKG_B | `[TEST] CG News SNG` | Source package（證明 package 不是寫死頻道） |

---

## 前置條件

- [ ] `http://localhost:4200` 已開
- [ ] 已在 Supabase 跑過 `supabase/sql/cg-v2.sql`（會 drop v1 的 `tyapp_cg_slot`）
- [ ] 已在 Supabase 跑過 `supabase/sql/cg-package-duration.sql`（package `duration_ms` + Output RPC；**不要**再跑一次 v2）
- [ ] 已在 Supabase 跑過 `supabase/sql/cg-package-look.sql`（package `look` color/mono；**不要**再跑一次 v2）
- [ ] 已在 Supabase 跑過 `supabase/sql/cg-layer-look.sql`（layer `look` inherit/color/mono；**不要**再跑一次 v2）
- [ ] 已在 Supabase 跑過 `supabase/sql/cg-logo-storage.sql`（public bucket `cg-logo` + 清掉 `payload.imageUrl` 的 `data:image`；**不要**再跑一次 v2、**不要** drop `tyapp_cg_*`）
- [ ] 已在 Supabase 跑過 `supabase/sql/cg-traffic-v1.sql`（流量最佳化：`rev`、`tyapp_cg_get_output_state_by_token`；**一定要在前端部署前跑**，可重跑）
- [ ] 已在 Supabase 跑過 `supabase/sql/cg-title.sql`（Title On/Off RPC、`rev` 不含 `title.onAir` / `live.on`、state 多 `titles`；**一定要在前端部署前跑**，可重跑）
- [ ] 已在 Supabase 跑過 `supabase/sql/cg-package-owner.sql`（package `user_id`、擁有者 RLS、刪除 / cue / Title RPC 檢查父套件擁有者；**一定要在前端部署前跑**，可重跑。活躍 Super Admin 必須剛好一位，否則既有套件不會被指定擁有者）
- [ ] `.cursor/test-credentials.local.json` 存在；用 **user-a** 登入成功
- [ ] user-a 已有 CG feature grant（沒有則左欄看不到 CG，`/cg/list` 會被送回 Welcome）
- [ ] `/cg/list` 沒有名稱以 `[TEST] CG` 開頭的 package；有的話先當 leftover 刪掉

---

## 場景

### A — 多個 package，不是寫死 CH36

| # | 操作 | 預期 |
|---|---|---|
| A1 | 左欄點 **CG**，或開 `/cg/list` | 進入 package 清單。**有**殼層頂列（標題 CG、Refresh、New package）。左欄用畫面左緣的懸浮漢堡鈕開關。內容是 `standard-list-view` 列 + Article 同款 `mat-form-field` 搜尋（不是自製卡片格子）。**沒有**頁面切換動畫。Panel（`/cg/edit`）**沒有**殼層頂列，自己佔滿剩餘畫面；懸浮漢堡鈕仍可打開左欄。清單不再鎖 `width=1280`；進 Panel 才鎖桌面寬 |
| A2 | 點 **New package**。預設 **Studio mode**。Name = `PKG_A`。頂列順序：**Take/Create** 在雲端狀態**左邊**。點 **Create** | 建立成功；狀態變 **On air**；Copy OBS（content_copy）可用 |
| A3 | 再 New，Name = `PKG_B`，Role = Source，Create | 兩個 package 並存 |
| A3b | 看清單 | 只有 user-a 建立的 package（這輪是 `PKG_A`、`PKG_B`）。Super Admin 名下的正式 package 不出現 |
| A3c | 位址列改成別人的 `/cg/edit/<正式 package id>`。沒有正式 id 就略過 | 讀取失敗 toast。不顯示該 package 的名稱或 layer |

### B — Panel On/Off，定位在 Stage 上

| # | 操作 | 預期 |
|---|---|---|
| B0 | 打開 `PKG_A`（Studio 開）。頂部 Studio / Direct pill 切到 **Direct** | 兩個 monitor 都仍在；**Take →** 變灰（Direct 自動存）。頂部其他掣位置完全不動。切回 Studio → Take 回復可用 |
| B0a | Studio mode **關**（Direct）：撥 Logo On/Off，或改 Look | ~0.5s auto-save；無 Take 鈕 |
| B0b | Package 含 Ticker（tile 在跑）。Studio mode **關**：撥 On/Off，或改 Look | ~0.5s 後狀態回到 **On air**；On air 監看與 overlay 跟上。Ticker 動畫不會把自動存一直清掉 |
| B1 | Studio 開。頂部 monitor bar：Preview、**Take**、Program；右邊一行 Package 設定（Name、Studio/Direct、☁ 狀態；Channel／Source、Appear、Look、Alpha/Dim、Enlarge Program、Copy OBS、深紅 Delete package）。**冇左欄**。下面 Layers strip（每層一張卡，monitor 同頂列一樣闊）。點 Logo 卡 | 卡底由左至右：六點 drag、On/Off、名。冇綠點、冇 `…`。下面 Layer panel 係大 tab 內容\|樣式\|設定（見 P 節）。內容頁冇 On air 提示列。Strip 冇標題句 |
| B1b | 開任一 Layer desk → Delete layer → confirm | 留在同一 Package Panel（`/cg/edit/:id`），**不要**跳 `/login`。draft 少一 tile；Studio 下需 Take 才寫 DB |
| B1c | List 點 package → Panel；點 tile 開 desk → 再點同 tile 關；Back → list；New package | URL 皆為絕對 `/cg/…`，不要進 `/login`。Overlay 複製鈕產生 `cg.*.tszyin.com/o/…`（或 localhost） |
| B1f | 已存在的 package 點 **Delete package** | 共用確認框（玻璃面板、外陰影、無開場動畫）。字句仍是 `Delete this package and its layers?`。**Delete**（紅光澤）才軟刪並回 `/cg/list`；**Cancel** 或 Esc 關閉，package 還在 |
| B1a | `PKG_A`（Studio）加新 Logo（未 Take）。看 desk 小監看 | desk 可預覽草稿；**尚未有 DB id 前** Layer Live 不會寫上氣。Take 後才有 layer id，之後改內容才 live（Layer 內容一律 Live） |
| B1d | Package Studio：改已有 id 的 Logo Scale／圖。**不要**碰 On/Off | Package **不**變 Unsaved／Take；Package On air／overlay 內容立刻變 |
| B1e | Studio：Off Logo → Take → 開 desk 改 Scale | Package Pending／On air **不**畫該層；desk 監看**仍**顯示。改完 On → Take 才回混音 |
| B1b | 已 Take 過的 Logo：Choose local image | ~0.5s 後 Package **On air** 與 overlay 換圖（不必再 Take）。Storage URL |
| B2 | 改 Logo Anchor／X／Y／Scale（Package Studio，已有 layer id） | Package Pending 與 **On air** 都動（內容 Live）；不必 Take；Package 不 Unsaved。Top right + 小 X/Y → 靠右上。Outline 開 → desk 黃框紅影；OBS 無框 |
| B2a | Logo 樣式頁 ① Place | 只有 3×3 Anchor／X／Y（px）／Scale／Outline；無 Unit／Width；輸入框非全寬；滑鼠停在 X／Y／Scale 上滾輪可加減 |
| B2k | 九宮格定位（Logo 與 Subtitle 都測）：X=4、Y=4，逐一點 9 個 Anchor | 四個角落各自靠對應角落、離邊約 4；Top/Bottom center 只靠上/下邊；Center left/right 只靠左/右邊；永遠在畫面內 |
| B2l | Logo／Subtitle 選 Top center | X 欄變灰顯示「—」且不能輸入、滾輪無效；Y 照用。改選 Center left → Y 灰、X 可用。選正中 Center → X、Y 都灰，內容在畫面正中 |
| B2m | 先在 Top left 把 X 設 20，換成 Top center，再換回 Top left | 換成 Top center 時 X 被忽略；換回後 X 仍是 20（數值沒被改寫） |
| B2n | Subtitle Place：Anchor 下方有 Align 三顆按鈕。點 Anchor Top left | Align 自動變 Left，字幕框左邊緣在 Anchor 點（離左、上各 X、Y），字幕框貼著文字大小。再手動點 Align right → 框的右邊緣移到同一個 Anchor 點、往左延伸；News／Show preset 不變 Custom |
| B2o | Subtitle Anchor Bottom right（X=4、Y=11），依序點 Align right / center / left | right：框右邊緣在 Anchor 點，整個框在畫面內；center：框中心在 Anchor 點，一半超出畫面右側；left：框左邊緣在 Anchor 點，整個框在畫面外。垂直位置三次相同；tile、desk、overlay 一致 |
| B2o2 | Subtitle Anchor Bottom center + Align left / right；Anchor Bottom left + Align right | Bottom center：框左（或右）邊緣在畫面水平中心，不自動夾回畫面；Bottom left + right：框右邊緣在離左邊 X 處、往左超出畫面。皆不被限制在畫面內 |
| B2o3 | Subtitle 一句兩行（含 `\n`）的 cue，各 Align 值 | 框寬跟最長那行；兩行文字靠左／置中／靠右與 Align 同方向；cue 換句淡出時舊句貼在同一邊緣，不跳位 |
| B2p | 新加 Subtitle | 預設 Bottom center、Align center，約離底部 11%（外觀同舊預設）；Place 沒有 Width 欄（只有 X / Y / Scale）；Style 區沒有「文字對齊」下拉 |
| B2b | Logo desk 沒有 Studio mode / Apply / Discard。離開 desk（關 tile、Back）不會出現 confirm | 一律 Live，沒有「Discard and leave」提示 |
| B2e | On air 監看 = 實際播出：Studio 與 Direct 都做：改 Scale、撥 On/Off（Take）、改 Look、cue Down，同時開 overlay 分頁 | Panel **On air** 是 iframe 載入 `/o/<package token>`（DevTools 看得到 iframe 的 src）。與 overlay 逐項一致（位置、大小、灰階、字幕句）；On air 比編輯晚約 0.5–1s（debounce + RPC）。Direct 模式 On air 也走這條，不是草稿。切換 Studio / Direct 時 On air iframe 不重新載入 |
| B2e2 | Package 含 Title（Story + locator On）、Clock、Weather、Logo。OBS Browser Source 1920×1080 開同一個 package URL | Panel On air（小監看與放大）與 OBS 的位置、字級、換行、Title 壓扁、描邊、陰影一致（只差縮放）；字型與 OBS 相同（同一台電腦） |
| B2e3 | Panel 頂列 **Enlarge On air**（`open_in_full`，在 Copy OBS 右邊）。新 package 未 Create 時 | 未 Create：按鈕停用。已存在：開大監看（無開場動畫），Alpha / Dim 切換會同步小監看，Close 或 Esc 關閉 |
| B2e4 | 使用者偏好 **dark** 與 **light** 各測一次，Alpha 與 Dim 各看一次 | On air 監看背景是 Alpha 格子或 Dim 深色，**不是**白色或黑色不透明底（iframe 透明） |
| B2f | 斷網（或封鎖 Realtime）後改 Logo Scale | 出現錯誤提示；Panel **On air**（iframe 也收不到）與 OBS 都維持舊畫面（不顯示沒送到 OBS 的內容） |
| B2g | Subtitle 設定 Font / Size / Color / Stroke 後看 Layer tile 與 desk 監看 | tile 與 desk 字幕樣式一致（tile 不再只套 preset） |
| B2h | 同一個 Logo（預設 px 位置，圖片較大）在 tile、desk、overlay 比例 | 三處相對位置與大小一致（px 以 1920 為基準，不是在小監看上放大） |
| B2h2 | 固定畫布：同一個 Title（長標題會被壓扁）、Subtitle（兩行）、Clock 在 tile、desk、Pending、On air、OBS 各看一次 | 只差縮放：換行點、壓扁比例、描邊粗細、陰影距離在每處相同。DevTools 裡 `app-cg-stage .stage` 是 1920×1080 加上 `scale(...)` |
| B2h3 | 瀏覽器分頁開 `/o/<token>`，把視窗拉成很寬或很高（非 16:9） | 畫面維持 16:9，置中留邊，不被拉變形；字級不隨視窗高度單獨變化 |
| B2h4 | Logo 與 Title 的 Outline 開，在 desk 看 | 黃框紅影在 desk 小監看上仍清楚可見（約 3px），OBS / On air 沒有框 |
| B2i | Subtitle cue 後重新整理 Panel，再按 cue Down | overlay 立刻換句（不必等 30s poll） |
| B2j | Studio：Logo Off → Take → 開 desk | desk 不顯示 on-air 警示；On → Take 後警示出現 |
| B3 | Package 設定裡唯一的 **Alpha / Dim** | 頂列 Preview／Program、每張 layer 卡、Layer desk、放大 Program 同時換底（棋盤 / 暗底）。Layers strip 冇第二個開關 |
| B4 | Studio mode：撥 Logo On/Off | tile 變淡但仍看得到縮圖。Pending 淡出。On air 先不變（混音仍等 Take）。開 desk：監看**仍顯示**該層。Package **變** Unsaved |
| B5 | **Take**（Studio） | On air 追上 Pending 的 On/Off、排序、Package 欄位；**不**靠 Take 重寫 Layer 內容 |
| B6 | Layers strip 虛線卡同旁邊 layer 卡一樣高。下拉在上，下面是較大的 **+** 按鈕。選 Logo 再 **+**；再選 Subtitle 再 **+** | 每種加一張同頂列 monitor 一樣大的卡。冇 `+ Logo` 一排按鈕 |
| B6b | 加 Subtitle，Cue 上氣，**不要 Take** | overlay 立刻換句。Layout / Layer Look / Style 在有 id 後也立刻上氣（Layer Direct） |
| B7 | 兩層 Logo On，Take。再開 overlay。Off 一層再 Take | 那層淡出；另一層不眨眼 |
| B8 | Appear = Cut，Take。On/Off 再 Take | Host 瞬間切 |
| B8a | Package Appear = Fade。切 Logo Look Color↔B&W（不要改 On/Off） | Look **瞬間**切（不跟 Package Fade）；On/Off 仍用 Package Appear |
| B8b | Package Look = B&W（已 Take）。Layer Look = Color。看 tile 與 desk | tile／Package 監看／OBS **灰**；desk 大監看仍 **彩色**（Layer Look only） |
| B9 | 拖排序（Studio），再 Take | 沒 Take 前 On air / overlay 不變 |
| B10 | Package Look = B&W（Studio），再 Take | Take 前 On air 仍彩色（Package 欄位） |
| B11 | Subtitle Look = Color，Package B&W，Take | 全部仍灰 |
| B12 | Style = Show，不要 Take（已有 id） | Package On air / overlay 改 Show（Layer Direct）；Package 不 Unsaved |
| B13 | Subtitle Copy to `PKG_B` | 新 Layer、Blank |
| B13a | 同一個 Package，Copy to package 選 `Name (this package)`，Copy | 新 tile 緊接在來源後面，名稱是原名加 ` copy`，On。Desk 打開複本。內容與來源相同（字幕 Blank、Title 的卡片與 Live 為 Off）。Studio：Pending 有、On air 要等 Take。Direct：約 0.5s 後上 OBS。複本有自己的 OBS URL |
| B14 | 未 Take 改 Scale（Studio，已有 id） | Package On air 也變（Layer Direct）；On/Off 仍要 Take；Package 不因 Scale 而 Unsaved |
| B15 | Cue = Cut。↓（cue down） | 字幕瞬間換句 |
| B16 | 視窗縮到手機寬 | 仍是桌面三欄 |
| B17 | Load 含雙行 cue 的 .srt（約 2000 句）。點中段 queue、看 Panel On air 與 overlay | 同一句；queue 筆數 = cue 數（雙行 cue 不算兩筆）。重整 Panel 後筆數不變 |
| B18 | 連按 Down 約 20 次 | overlay 最後停在與 Panel 相同的一句（不亂序、不拆行） |
| B19 | 1920×1080 開 Subtitle desk | Place / Style / Cue / queue 都點得到；窄於約 1300px desk 時可捲。Font 有 Web fonts / Installed on OBS PC；Other… 會出現文字框 |
| B20 | Subtitle：選華康中黑體 (DFHei)，句子含中文與 English 123。再點 Bold、Italic、Underline、Strikethrough，以及 Gradient | 中文、英文、數字都是同一字體（英文不再是 Segoe UI）；英數字距仍比中文緊。四個樣式作用在整句。Gradient 出現 End color 與 Angle，填色是雙色、描邊仍單色。關掉 Gradient 回到實色。沒有這些新欄位的舊字幕維持 Regular、無底線、實色 |

### C — Package Output

| # | 操作 | 預期 |
|---|---|---|
| C1 | 點 Copy OBS（content_copy），另開分頁 | `cg.localhost:4200/o/…`（或正式 `cg.tszyin.com`）。真透明。壞 token 空白 |
| C1b | 把 C1 的 overlay URL 貼到無痕視窗（沒有 Jaxfr 登入） | 仍看得到播出畫面，不會被送到 `/login` |
| C2 | Studio：改 Scale（已有 id），不要 Take，看 overlay | overlay / Package On air **立刻**變（Layer Direct） |
| C3 | Layer desk 點 Copy OBS（Layer output） | 只畫那層 |
| C4 | Overlay 已開。Panel cue Down | overlay **立刻**換句（小 cue broadcast，不必等 30s poll） |

### T — 流量（Network 面板 / Supabase 請求數；OBS 畫面行為必須與改版前一致）

| # | 操作 | 預期 |
|---|---|---|
| T1 | Overlay 開著、不操作 2 分鐘，看 Network | 每 30s 只有一個 `tyapp_cg_get_output_state_by_token`（幾百 bytes）；**沒有** `tyapp_cg_get_output_by_token` |
| T2 | 連按 cue Down ~10 次，看 Network | overlay 即時換句；poll 仍只打 state RPC，不下載完整 output；Layer cue RPC 照常寫 DB |
| T3 | 只改 Layer **Name**（有 id） | DB 更新；**沒有**新的 Realtime broadcast，也沒有 `get_output_by_token`；overlay 不眨眼 |
| T3b | 改 Scale／Anchor／Look／Style | overlay 仍在約 0.5–1s 內變（有 publish）；改回原值再改，同樣有 publish |
| T4 | Studio：只改 Package **Name**／Role 再 Take | 不產生 broadcast；改 On/Off、排序、Duration、Look 再 Take → overlay 照舊更新 |
| T5 | 只開 Package Output overlay（不開 Layer Output），改 Layer 內容 | Package overlay 正常更新；Layer token 不 broadcast（Presence 無人聽）。再開一個 Layer Output 分頁後改內容，該分頁也更新 |
| T6 | Take 後看 Network | 沒有緊接的 `tyapp_cg_package` + `tyapp_cg_layer` 完整重抓；Panel 狀態（On air、Layer id）正確 |
| T7 | 暫時斷網 30s 後復網 | overlay 保持原畫面不變空白；復網後自動對齊（一次 full fetch） |

### W — 滑鼠滾輪（Layer desk 與 Package Appear）

| # | 操作 | 預期 |
|---|---|---|
| W1 | Logo desk：滑鼠停在 X 上滾（不點）：往上、往下 | 每格 ±0.1；Alt ±0.01；Shift ±1；預覽立刻變；desk 不跟著捲動 |
| W2 | Scale 滾到底（往下） | 停在 0.05，不再變；到底後繼續滾不產生新的 Network 寫入 |
| W3 | Subtitle desk：Size／字距／行距／Scale X／Scale Y／Stroke／Shadow Distance／Radius 各滾一格 | 步進依序 0.1／0.01／0.05／0.05／0.05／0.01／0.5／0.5；News 會變 Custom |
| W4 | 字距（預設 0.104）往上滾一格 | 對齊格線 → 0.11，再一格 0.12 |
| W5 | Shadow Angle：135 往上滾；滾過 360；0 往下滾 | 步進 15（Alt 1、Shift 45）；360 之後回 0；0 往下變 345 |
| W5b | Gradient Angle（先開 Gradient） | 與 Shadow Angle 相同步進與回繞 |
| W6 | Cue ms 往下滾到底 | 停在 50，不變成 Cut；ms 欄位不消失。往上到 5000 停住 |
| W7 | Cue ms 連續滾約 2 秒，看 Network | 只有停手後約 0.5s 一次 `tyapp_cg_layer` update + 一次 publish |
| W8 | Package Appear ms 滾輪（Studio） | 步進 50；Studio 要 Take 才上 OBS |
| W9 | Font 下拉：滑鼠停在上面往下滾到底 | 依選單順序換字體（含 Default），不會選到「Other…」；到底停住 |
| W10 | Copy to package 下拉滾輪 | 在「Choose…」與各 package 間移動；不會自動 Copy |
| W11 | X 被置中錨點忽略（顯示 `—`） | 滾輪無作用 |

### Clock / Weather

| # | 操作 | 預期 |
|---|---|---|
| K1 | 新增 Clock layer | Desk 有 Background、Text place、Style、Clock。Stage 右上顯示香港時間，每秒 +1 |
| K2 | Format 改 `y年M月d日 HH:mm:ss`，Language 繁體中文 | 畫面上有「年」「月」「日」與中文星期（若格式含 EEEE） |
| K3 | Timezone 改 Tokyo | 時間改成東京，與香港差 1 小時 |
| K4 | Custom，輸入一個整分時間，按 Push | 立刻顯示該時間，下一秒 +1。只改輸入、不按 Push 不會上 OBS |
| K5 | 切回 Live | 回到現在時間 |
| K6 | Background 選一張圖，Anchor 與文字不同 | 圖與文字各自定位；Clear 後只剩文字 |
| K7 | 新增 Weather，地點搜尋 Tokyo 並選取 | 一列顯示溫度、濕度、圖示。預設 Hong Kong 在選取前就有資料 |
| K8 | 等分鐘交界（或把 Temperature 改成 Celsius / Fahrenheit） | alternate 在奇偶分鐘切換 °C / °F；固定單位不切換 |

### Breaking / Ticker

| # | 操作 | 預期 |
|---|---|---|
| N1 | Catalog 加 Breaking | Desk 左有 Background，右有 queue、Seconds each、Fade/Cut、Background place、Text place（Height）、Style。直排顯示兩則範例，每字一行 |
| N2 | 單行輸入超過 24 字按 Add | 不加入，錯誤提示。20–24 字可以加入，列上有 Small |
| N3 | Textarea 貼三行（一行超過 24 字）按 Append | 合法行加入；提示被跳過的行號。Replace all 會換成 textarea 的內容。Load .txt 是附加 |
| N4 | 拖曳、上下、Enabled 關掉一行、刪一行、Clear all（要 confirm） | 順序與開關即時反映。關掉的行不再輪到。Clear 之後畫面空白 |
| N5 | 多行時看 desk 與 overlay | 每隔「Seconds each」換下一則，最後回到第一則。Fade 有交疊；Cut 直接切。單行則一直停著 |
| N6 | 某一則正在播時刪掉它 | 畫面上那則播完才消失，不會突然抽走。下一則接已啟用的行 |
| N7 | Layer 在 On air 時改一行，選 Next pass，再選另一行 Apply now | Next pass：畫面上的舊字播完（Breaking 到這個時段結束），新字輪到時才出現。Apply now：若該則正在播，字立刻換。所有畫面結果相同 |
| N8 | 加 Ticker。開 Fade left / Fade right。橫排打 `--` 和 `...` | 文字由右向左循環，項目之間有空隙。左右邊緣漸隱，底圖不被漸隱。Speed、Gap、X、Y、Width、Height 會改視窗與速度。預設是貼底滿寬（X 0、Y 993.6、寬 1920、高 86.4）。`--` 顯示成 `——`，`...` 顯示成 `……`，其餘照打字 |
| N9 | Ticker 正在捲的一行按刪除 | 那一行繼續捲出左緣，不會瞬間消失 |
| N10 | Package 把 Breaking 或 Ticker 從 Off 再 On | **不**從第一則重來：Breaking 直接顯示這個時段該播的那則；Ticker 整個視窗立刻排滿、在跑。overlay、On air 監看、tile、desk 同一格（Desk 因 force-show 一直在播，也同一格） |
| N13 | 同一個 Breaking（每則 4 秒）同時開 OBS、瀏覽器 `/o/`、Panel On air、tile | 四處同一則、同一刻換（差距不超過一次淡入淡出）。重新整理其中一個，載入後立刻是同一則 |
| N14 | 同一個 Ticker 同時開 OBS、瀏覽器 `/o/`、Panel On air、tile；把 Panel 分頁切到背景 1 分鐘再切回 | 各處跑馬燈的位置相同（只差縮放）。切回後立刻對齊，不是從切走的地方接著跑 |
| N15 | Ticker 在播時刪掉正在畫面上的那則，或改 Speed | 畫面上的字繼續跑完才消失（或維持位置）；之後進來的新字在所有畫面同一位置（可能出現一次空隙）。重新整理的畫面在舊字離開後與其他畫面一致 |
| N11 | Breaking 有底圖時看 desk、瀏覽器 `/o/`、OBS | 直排文字出現在底圖上。字寬不隨字數變。不是只有底圖 |
| N12 | Ticker 在 OBS 把 Style 的 Size 調大再調小 | OBS 字級跟著變，間距（Gap）也跟著字級。與瀏覽器 `/o/`、Panel On air 一致（只差縮放） |
| N16 | 舊的 Ticker（以前是寬 100%、貼底置中）打開 Text place | 畫面仍貼底滿寬。數字是像素：X 0、Y 993.6、寬 1920、高 86.4。沒有 Anchor |
| N17 | 把 Width 改成 800、X 改成 100、Y 改成 40 | 文字窗變成 800×86.4，左緣在 100、上緣在 40。底圖不跟著動 |
| N18 | Crawl 改成 Up，X 設 0，再設負數。佇列有兩則（一則含 COVID-19 和 12，以及 `。，「」`） | 直欄左緣在 X，X 0 貼齊畫面左邊，不是置中。負 X 超出左緣。沒有 Width。每個漢字一格正放，由下往上捲。`COVID` 順時針轉 90 度，`-` 與 `12` 直立。`，。` 在格右上角，`「」` 是直排字形。Height 是看得到的長度。兩則接成一條，中間有 Gap。Fade top / Fade bottom 淡的是上下緣。底圖不被淡 |
| N19 | Package 是 Fade，把正在 Up 的 Ticker 關掉 | 字繼續往上捲，同時整層變透明，停住發生在已經看不見之後。Cut 則馬上消失 |
| N20 | 同一個 Up 的 Ticker 開 OBS 和瀏覽器 `/o/` | 兩邊是同一格直排（只差縮放）。改 Speed 後新進來的字位置一致 |
| N13 | Breaking 一則接近 24 字、下一則只有幾個字 | 兩則字寬相同。長的那則只在垂直方向變扁 |
| N14 | Fade 從長那則切到短那則 | 短的那則淡入時已是自己的高度，淡出結束後不會再放大 |
| N15 | Breaking 或直排 Ticker 播 `測試：「直排（垂直）」A股漲3.5%"Test" (12)` | 每個字一格由上往下。`「（）` 變成 `﹁︵︶﹂`。`，` 若有則在格右上角。`3.5` 的小數點保持半形，數字直立置中。`A` 直立。`Test` 和引號、以及 `(12)` 的括號順時針轉 90 度，數字不轉 |

### Title

| # | 操作 | 預期 |
|---|---|---|
| T1 | Catalog 加 Title | Desk 有四個大 tab：內容 / 文字樣式 / 項目樣式 / 設定。內容頁 Queue 有一則「標題範例」，畫面上還沒有字 |
| T2 | 選 Strap，輸入一句 Headline，Push，把該列 On | 畫面底部出現白字。再 On 關掉，字淡出（Cut 則立刻消失） |
| T3 | 依序建 Name super（Name + Title）、Credit（Role + Name）、Name + source（Name、Title、Source）、Name stack（Name + Title）、Banner（紅字）、Locator（一個詞）、Story + locator（Headline、Subhead、Locator） | 每一種只顯示自己的欄位。Name super 與 Credit 各是左右兩個獨立框。Name + source 的 Name 在左上、Title 在下一行且較寬、Source 在右上。Name stack 的 Name 短、Title 長，沒有右側字。Story + locator 的 Locator 在右上，Subhead 在下一行且比 Headline 寬。Banner 用 Accent |
| T4 | 同一 template 開兩列 | 兩列疊在同一個位置。不同 template 可以同時 On，各用自己的 Place |
| T5 | 文字樣式頁切 Primary / Secondary / Accent 細 tab，Primary 加大（px）、Accent 改色 | 同一個編輯器換槽，下面三槽對照表即時更新；Size 顯示 px（= vh × 10.8），再顯示出嚟同輸入值差 ≤0.1px。字變大，框的寬度不變。Strap 的 Headline、Name super 的 Name、Locator、Story + locator 的 Headline、Live 的 Headline 一起變大。Banner 用 Accent。輸入框裡還沒 Push 的字不會上畫面 |
| T6 | 項目樣式頁選一個 template 細 tab，上傳底圖，把某個字的 Anchor 改到別的角落，再 Clear | 底圖與每個字各自定位。Clear 後只剩文字。Outline 畫出每個字的框，只在 desk，OBS 沒有框。Anchor 係 3×3 九宮格；Background X / Y 顯示 px（% × 19.2 / 10.8），OBS 畫面同改之前 pixel 一致 |
| T7 | 把 Name + source 的 Name 打很長，Source 也打很長 | Name 只在自己的框裡變扁。Source 的框與位置不變，字太長只壓自己的框，仍靠右 |
| T8 | Live：只改 Headline、不按 Push | 標題右邊仍是上一句出街文字（空則 —）。OBS 與 On air 監看不變。按該欄 Push（或 Enter）後只有那一欄更新，標題旁的字跟著變。Clear 在 Push 左邊，一按就清走該欄輸入框同出街文字，建議清單仍留住那句。On 打開後用 Item style 裡 Live 的位置（舊資料第一次跟當時的 Story + locator 一樣），並且 queue 裡正在 On 的 Story + locator 會關掉。Name + source 不受影響 |
| T8b | Live Headline 連 Push 兩句不同的字，再點輸入框選回第一句 | 建議只列出這個 layer 該欄最近 Push 過的字（Headline／Subhead／Locator 分開，每欄最多 15，最新在前）。選一句只填入輸入框，畫面不變，要再 Push 才出街。Clear 不清走建議。複製 layer 或換電腦沒有這份清單 |
| T9 | Layer 在 On air 時撥 queue On/Off | 約一次往返就上畫面，不是等整包 snapshot。改 Style 或改已在播的列文字仍會整包更新 |
| T10 | Copy to package | 新 layer 的 queue 還在，但沒有任何一列 On，Live 也是 Off |
| T11 | 項目樣式頁選 Name + source。Source 的 Y 改成與 Name 不同再改回。把 Source 的 Width 改小，Align 改成 Center 再改回 Right。Anchor 改到中間那一列 | 兩個字不會互相推動。Y 不同就分開。Width 只改 Source 那塊框。短字依 Align 待在框裡。中間列的 X 或 Y 顯示 —，數字還留著 |
| T12 | 項目樣式頁選 Live（第 9 個細 tab）。把 Headline 的 Width 改掉，再選回 Story + locator | Live 的 Width 是新的，Story + locator 仍是原來的。Live On 時畫面用 Live 的框；Queue 的 Story + locator On 時用自己的框。字體仍跟著 Text style 的 Primary / Secondary。內容頁 Queue 表單的 8 個 template tab 沒有 Live。Live 同 Story + locator 頁都寫明「獨立複本」 |

### P — Panel 佈局（monitor bar／Layers strip／大小 tab／px）

改前後用同一個 package 對照，**OBS 出街畫面 pixel 必須一致**；內容改動即時出街（唔經 Take），Take 只用於結構改動（加／刪層、On/Off、排序、Package 欄位）。

| # | 操作 | 預期 |
|---|---|---|
| P1 | 1920 寬打開含 Logo、Subtitle、Clock、Weather、Breaking、Ticker、Finance、Title 的 package | 由上至下：monitor bar（Studio 兩個 monitor + Take；Direct 一個 Program）→ Layers strip（每層一張卡，monitor 同頂列同闊，底列六點／On-Off／名，虛線加層卡同高，下拉後是較大的 **+**）→ Layer panel。**冇左欄**。Package 設定喺 monitor 右邊，冇「Package 設定」標題 |
| P2 | Layers strip 拖卡底左六點改次序；撥同一列 On/Off；點卡再開 **設定** tab | 次序同 On/Off 係結構改動（Studio 要 Take）；設定係 desk tab，卡上冇 `…` |
| P3 | 每層大 tab：Logo／Subtitle／Clock／Weather／Breaking／Ticker／Finance 都係 內容\|樣式\|設定；Title 係 內容\|文字樣式\|項目樣式\|設定 | Active tab 白色同 panel 連埋一體冇底邊，inactive 灰色矮啲。換層後回到 內容 tab |
| P4 | 內容頁（每層）| 次序：monitor（16:9）→ 直播控制 → Queue／Cue list → 新增內容最底。冇「On air — 呢層出緊街」提示列。1920 唔使 scroll |
| P5 | 樣式頁（每層）| 次序：① Place（3×3 Anchor + X／Y／Width／Height，全部 px）→ ② Style（共用 editor，字體 px；Logo 註明冇文字樣式）→ ③ Layer 進出（Subtitle／Breaking：Fade／Cut + ms，註明唔係 Package Appear；其餘層係說明）。1920 唔使 scroll |
| P6 | 設定頁 | 改名、Layer Look、Copy to package、Layer OBS、Danger zone 的 Delete layer（confirm）。Package 層頂部**只有** Copy OBS + Delete package，唔重複 |
| P7 | 數值換算：Subtitle 字體 px = 儲存 vh × 10.8；位置 X／Width px = % × 19.2、Y／Height px = % × 10.8（px layout ×1）。打開、切 tab、不改任何值再回來 | 顯示值係該 package 儲存值；不改就唔寫入（package 不 Unsaved、OBS 無 publish）；輸入再讀回誤差 ≤0.1px |
| P8 | Anchor 3×3 九宮格逐格點（所有有 Anchor 的層） | 格嘅位置 = 畫面位置；底層值 1–9 不變（同舊 Anchor 一一對應）；中間列／行嘅 X 或 Y 顯示 — |
| P9 | 換頁用 tab：Queue template（Breaking／Ticker／Title）、Title 文字槽、Item style template | 全部細 tab（同款細一號 30px）；Timezone、Clock Format Pattern 仍係 dropdown；Fade／Cut、Align、B／I／U／S 仍係 pill |
| P10 | 視窗縮到約 960 寬 | Package 設定收進 `tune` 圖示（彈出卡冇「Package 設定」字）；Layers strip 仍在；大／細 tab 摺兩行；Layer monitor 縮到 480×270；內容頁有「收起 monitor／展開 monitor」掣；所有功能仍在 |
| P12 | 開任一 Layer desk，把視窗高度縮到放唔晒內容頁（再試窄窗，樣式頁欄位超出寬度） | **整頁不捲**。Monitor bar 同 Layers strip 一直留在原位。Layer panel 食晒剩低高度；放唔晒先喺 tab 內容區橫向同／或直向捲。大 tab 留在 panel 頂，唔跟住內容捲走 |
| P11 | 改 Subtitle／Breaking／Ticker Style，與 Clock／Weather／Title 文字樣式同位置的 editor，Subtitle 的 News／Show 預設值 | 欄位顯示實際出街的有效值（News 5.6vh = 60.5px 之類，由儲存值換算），唔係空白；改任一欄 News／Show 轉 Custom |

### Finance

| # | 操作 | 預期 |
|---|---|---|
| F1 | Catalog 加 Finance | Desk 內容頁左是 Crawl / One by one，右是港股藍籌開關，預設全部 On。不能輸入名單以外的代號。關掉一檔，捲動條不再出現它。畫面頂部一條深色橫條，由右向左捲，每格有代號、中文名、現價、箭嘴、升跌額和百分比。預設貼頂滿寬 |
| F2 | 切到 One by one | Place 重置到右下。右欄可勾選指數和匯率。畫面上一次一個紅底卡片，淡去下一個。秒數和 Fade / Cut 只影響這張卡 |
| F3 | Rise 改成 Green up，再改回 Red up | 正數升跌的顏色跟著換。Crawl 和 One by one 同一套 |
| F4 | 斷網或報價暫時失敗 | 最後一筆數字留在畫面上，不空白。恢復後約一分鐘內更新。匯率是當天中間價，不是每秒 |
| F5 | 同一個 Finance Crawl 開 OBS 和瀏覽器 `/o/` | 兩邊捲到同一格（只差縮放）。改 Speed 後新進來的一格位置一致 |
| F6 | 加一層 Ticker 在底部，Finance Crawl 留在頂部 | 兩條各捲各的。Ticker 的新聞佇列和直排不受 Finance 影響 |
| F7 | 樣式頁為 Finance 選底圖（本機或 URL），改底圖 Anchor，再 Clear | 底圖獨立於文字窗。有圖時深色條和紅底變透明，字留在上面。Clear 後回到深色條或紅底 |

### CLEANUP

| # | 操作 | 預期 |
|---|---|---|
| Z1 | 刪除 `PKG_A`、`PKG_B` | 清單不再出現 `[TEST] CG` |
