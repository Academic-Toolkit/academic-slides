## 1. 測試先行（每個 Example 一個測試，先看到失敗）

- [x] 1.1 在 tests/fixtures/labels/deck.qmd 與 tests/fixtures/labels/deck.tex 建 fixture（重複的粗體標籤、名字型標籤 (NC)、`[Example]{.k}` 與 `[Aside]{.other}`、重複的標題、notes 與 fenced code 裡的標籤、beamer 的 `\frametitle` 與 `\item \textbf{}`）；驗證：fixture 存在，內容只用構造的句子
- [x] 1.2 tests/check-labels.test.mjs 測「重複的粗體標籤被標出」，帶標記 `spec-example: slide-label-check / a bold label that repeats its sentence is marked`；驗證：在腳本寫好前執行 node --test tests/check-labels.test.mjs 失敗
- [x] 1.3 同檔測「名字型標籤列出但不標重複」，標記 `spec-example: slide-label-check / a label that is a name is listed without a repeat mark`；驗證：同上先失敗
- [x] 1.4 同檔測「span 標籤依 --label-classes 判斷」，標記 `spec-example: slide-label-check / span labels follow the label-classes option`；驗證：同上先失敗
- [x] 1.5 同檔測「重複的標題被標出」，標記 `spec-example: slide-label-check / a heading that repeats its first sentence is marked`；驗證：同上先失敗
- [x] 1.6 同檔測「notes 與 fenced code 不讀」，標記 `spec-example: slide-label-check / notes and fenced code are not read`；驗證：同上先失敗
- [x] 1.7 同檔測「beamer 的條列與 frame 標題」，標記 `spec-example: slide-label-check / beamer items and frame titles are read`；驗證：同上先失敗
- [x] 1.8 同檔測「列出重複仍以 0 結束」，標記 `spec-example: slide-label-check / listing repeats exits 0`；驗證：同上先失敗
- [x] 1.9 同檔測「檔案不存在以 2 結束」，標記 `spec-example: slide-label-check / a missing deck file exits 2`；驗證：同上先失敗
- [x] 1.10 tests/label-guidance.test.mjs 測 layout-rules.md 有規則、理由、違反例與符合例，標記 `spec-example: slide-label-guidance / layout rules state the label and heading rule with examples`；驗證：文件改動前執行失敗
- [x] 1.11 同檔測 SKILL.md 的十條規則指向該規則，標記 `spec-example: slide-label-guidance / the ten rules point to the label rule`；驗證：同上先失敗
- [x] 1.12 同檔測 SKILL.md 任務清單有只用於海報的 perspective-writer 步驟並寫明投影片不做，標記 `spec-example: slide-label-guidance / poster task list sends the text to perspective-writer`；驗證：同上先失敗
- [x] 1.13 同檔測 slide-qa 的 SKILL.md（檢查表、workflow、任務清單）與 checklist.md 都提到 check-labels.mjs 且說明它是建議性的，標記 `spec-example: slide-label-check / slide-qa and the checklist document check-labels`；驗證：同上先失敗

## 2. 實作

- [x] 2.1 新增 plugins/academic-slides/skills/slide-qa/scripts/check-labels.mjs：以 _lib.mjs 的 options() 與 findDeckFile() 讀參數與 deck 檔，依 spec 列出標籤與標題、標出重複，最後一行印總數，讀完一律以 0 結束；驗證：node --test tests/check-labels.test.mjs 全部通過
- [x] 2.2 在 references/layout-rules.md 加入規則（理由、違反例、符合例），在 academic-slide-design 的 SKILL.md 十條規則中加一條指向它，任務清單加入只用於海報的 perspective-writer 步驟；驗證：node --test tests/label-guidance.test.mjs 的前三個測試通過
- [x] 2.3 在 slide-qa 的 SKILL.md（檢查表、workflow、任務清單）、references/fix-table.md 與 academic-slide-design 的 references/checklist.md 記載 check-labels.mjs；驗證：node --test tests/label-guidance.test.mjs 全部通過

## 3. 收尾

- [x] 3.1 跑完整測試套件，確認既有測試不受影響；驗證：npm test（或 node --test tests/*.test.mjs）全部通過

## 4. spectra-verify 的修正

- [ ] 4.1 tests/check-labels.test.mjs 測 `\begin{frame}{X}` 標題，標記 `spec-example: slide-label-check / beamer frame titles written as a frame argument are read`；驗證：修改前執行失敗
- [ ] 4.2 同檔測中文標籤與帶重音的字，標記 `spec-example: slide-label-check / Chinese labels and accented words are compared`；驗證：修改前執行失敗
- [ ] 4.3 check-labels.mjs 讀 `\begin{frame}[...]{X}` 標題，字改用 Unicode 字母，中日韓文字依 spec 比對前兩個字；驗證：node --test tests/check-labels.test.mjs 全部通過
- [ ] 4.4 slide-qa 的 SKILL.md 那一列補上 `--skip-classes`；README 與 plugin.json 的描述加上 check-labels；plugin.json 與 .claude-plugin/marketplace.json 版本升到 0.9.0；驗證：npm test 全部通過，兩個檔案的版本一致
