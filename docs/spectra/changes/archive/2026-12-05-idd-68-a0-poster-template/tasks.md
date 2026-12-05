## 1. 海報範本與建立 script

- [x] 1.1 Start a poster from the template：`new-poster.mjs` 寫出範本並填入紙張，把工具複製進 `tools/`；資料夾不是空的、名稱不安全、紙張不認得時拒絕。驗證：`tests/poster.test.mjs`（spec-example: academic-poster / New poster for A1 landscape）與拒絕的測試。

## 2. 建置與印出

- [x] 2.1 Build success is the exit status：`build.sh` 以失敗那一步的結束碼結束，並說明 PDF 沒有更新。驗證：`tests/poster.test.mjs`（spec-example: academic-poster / A step that prints success and exits non-zero）與 quarto 失敗的測試。
- [x] 2.2 Print only a poster that fits：`print-poster.mjs` 遇到溢位、比欄寬寬的框、`.poster` 不是紙張大小時拒絕，舊 PDF 不動；放得下時經暫存檔、PDF 閘門與建置紀錄才替換。驗證：`tests/poster.test.mjs`（spec-example: academic-poster / Overflow with an old PDF present；spec-example: academic-poster / A poster that fits is printed and recorded）與框大小的測試。

## 3. 檢查與調整工具

- [x] 3.1 PDF gate and freshness check：`check-pdf.mjs` 拒絕 A4、兩頁與未嵌入的字型，`--fresh` 指出變動的來源檔。驗證：`tests/poster.test.mjs`（spec-example: academic-poster / The PDF gate rejects a wrong page；spec-example: academic-poster / An old PDF is not taken for the current sources）。
- [x] 3.2 Measure the printed type：`measure-type.mjs` 依區域回報字級，SVG 文字換算成印出的大小。驗證：`tests/poster.test.mjs`（spec-example: academic-poster / SVG text is measured at its printed size）。
- [x] 3.3 List short last lines：`check-lines.mjs` 列出最後一行不超過 `--max` 個字的段落。驗證：`tests/poster.test.mjs`（spec-example: academic-poster / Short last lines are listed）。
- [x] 3.4 Try sets of type sizes：`try-sizes.mjs` 逐組回報放不放得下，不寫任何檔，不認得的變數拒絕。驗證：`tests/poster.test.mjs`（spec-example: academic-poster / Trial sizes report fit for each set）。

## 4. 設計原則與整合

- [x] 4.1 Poster design guidance：`academic-slide-design/references/posters.md`、另外三個 SKILL.md 的指標、README 與 plugin 說明。驗證：讀過檔案內容；`npm run test:render` 以 A0 直式與 A1 橫式建置範本並通過 `check-pdf --fresh`。
