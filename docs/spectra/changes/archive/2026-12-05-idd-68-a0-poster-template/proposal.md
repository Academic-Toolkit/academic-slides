## Why

GitHub issue #68：plugin 有投影片的範本、設計原則與 revealjs 的檢查，沒有單頁的學會海報。之前每張海報都手寫建置、量測與調字級的腳本；也曾兩次在建置失敗後，把上一次的舊 PDF 當成這次的成果 commit。

## What Changes

- 新增 skill `academic-poster`：Quarto HTML 單頁海報範本（A0、A1、A2；直式或橫式），與 `new-poster.mjs`、`print-poster.mjs`、`check-pdf.mjs`、`measure-type.mjs`、`check-lines.mjs`、`try-sizes.mjs` 六支 script。
- `print-poster.mjs` 在 print media 下量測，放不下就拒絕輸出 PDF；放得下時先寫暫存檔、過 PDF 閘門、寫建置紀錄（輸入摘要與輸出 SHA-256），最後才替換交付檔。
- `academic-slide-design/references/posters.md`：海報字級範圍（標明尚未在閱讀距離實測）、放不下時刪哪裡、放大的順序；另外三個 skill 加上指向新 skill 的一句話。

## Non-Goals (optional)

- 不改 `slide-qa` 與 `slide-deck-scaffold` 的 revealjs script（海報工具獨立，那些 script 綁 revealjs）。
- 海報不共用投影片的 SCSS 主題，用自己的 CSS 變數。
- 這個 change 不升版號；何時發佈由維護者決定。

## Capabilities

### New Capabilities

- `academic-poster`: 建立、建置、量測與檢查單頁海報。

### Modified Capabilities

(none)

## Impact

- 新增：`plugins/academic-slides/skills/academic-poster/`（SKILL.md、scripts、templates/poster）、`plugins/academic-slides/skills/academic-slide-design/references/posters.md`、`tests/poster.test.mjs`。
- 只改文字：三個 SKILL.md 的指標、README、plugin.json 的說明、`tests/render-templates.sh`（以 A0 直式與 A1 橫式建置範本）。
- 印出 PDF 需要 poppler（`pdfinfo`、`pdffonts`）。
