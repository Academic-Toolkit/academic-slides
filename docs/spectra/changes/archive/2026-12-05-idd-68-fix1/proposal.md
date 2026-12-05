## Why

GitHub issue #68 第 1 輪 verify（6 席）指出：建置在 PDF 已替換之後才可能失敗、來源摘要在印出之後才取、只檢查紙張邊緣而不檢查欄位、字型清單失敗被當成「沒有字型」、`--png` 與 `--dry-run` 沒有寫進規格。這個 change 修正這些行為並把它們寫進規格。

## What Changes

- 印出流程：鎖檔、在新的暫存資料夾完成 PDF、閘門、PNG 與建置紀錄後才搬移，PDF 最後搬；建置前後比對來源。
- 版面：每個框都對照包住它的框與紙張四邊；圖片或資源沒有載入就拒絕。
- PDF 閘門：字型清單失敗即失敗；MediaBox 原點與 CropBox 要精確相等。
- 新鮮度：逐檔比對；渲染出的 HTML 另外記錄、不在時略過；記錄不再指定根目錄；連結不跟隨；`*.log` 不算來源。
- `build.sh` 保留 Quarto 的結束碼、名稱加引號；`new-poster` 名稱不收括號、檔案獨占建立、一次替換。
- `measure-type` 只計印出的文字、SVG 取垂直縮放；`check-lines` 只看區塊自己的文字、跨欄分行。
- 新增 `--png` 與 `--dry-run` 的規格；設計原則的要求改為可執行的檢查。

## Non-Goals (optional)

- 不隔離不受信任的海報（第三方海報的沙箱是另一個設計，記為 follow-up）。
- 不比對系統字型檔的雜湊、不檢查每個字元實際用的字型（follow-up）。

## Capabilities

### New Capabilities

(none)

### Modified Capabilities

- `academic-poster`: 修正印出、閘門、新鮮度、量測的行為，新增 PNG 與 dry run。

## Impact

- `plugins/academic-slides/skills/academic-poster/scripts/*`、`templates/poster/*`、`SKILL.md`、`tests/poster.test.mjs`、`tests/render-templates.sh`、plugin 說明。
