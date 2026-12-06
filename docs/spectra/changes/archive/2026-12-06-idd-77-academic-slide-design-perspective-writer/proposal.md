## Why

海報與投影片的條列常以粗體標籤開頭，而標籤多半只是句子頭幾個字的重複，讀者同一件事讀兩次，句子也被切斷。各節與投影片標題也有同樣的情形。`academic-slide-design` 的規則與 `slide-qa` 的檢查都沒有談到這一點，所以 agent 依習慣替每一條加上標籤（issue #77）。海報的文字也沒有經過任何寫作紀律的審查。

## What Changes

- `academic-slide-design` 新增一條規則：條列的粗體開頭標籤、各節標題與投影片標題，只在讀者需要它才看得懂時保留（後文會回頭指稱的名字，或說出下文內容的標題）；只重複下文頭幾個字的就拿掉，改成以完整句子開頭。規則寫在 `references/layout-rules.md`，附理由與一個違反例、一個符合例；`SKILL.md` 的十條規則指向它。
- `academic-slide-design` 的任務清單新增一個只用於海報的步驟：海報文字定稿前，把文字（不含版面）交給 `perspective-writer`。投影片不做這一步。
- `slide-qa` 新增一支不判失敗的腳本 `check-labels.mjs`：列出 `.qmd`（與 `--tex` 的 beamer 檔）裡以粗體標籤開頭的條列與每個標題，標出第一個實詞在下文前 8 個字裡重複出現的項目。

## Non-Goals

- 不自動刪改標籤或標題：是否保留要人判斷，腳本只列出候選。
- 不改 `check-density.mjs` 或任何既有檢查的結束碼。
- 不新增海報 skill（#68）或 `perspective-writer` 的海報 facet（Academic-Toolkit/perspective-writer#40）。
- 不讀 render 後的 HTML；只讀原始檔。

## Capabilities

### New Capabilities

- `slide-label-guidance`: 標籤與標題只在讀者需要時保留的規則，以及海報文字交給 perspective-writer 的步驟
- `slide-label-check`: 列出粗體開頭標籤與標題、標出重複的建議性檢查

### Modified Capabilities

(none)

## Impact

- Affected specs: slide-label-guidance, slide-label-check
- Affected code:
  - New: plugins/academic-slides/skills/slide-qa/scripts/check-labels.mjs, tests/check-labels.test.mjs, tests/label-guidance.test.mjs, tests/fixtures/labels/deck.qmd, tests/fixtures/labels/deck.tex
  - Modified: plugins/academic-slides/skills/academic-slide-design/SKILL.md, plugins/academic-slides/skills/academic-slide-design/references/layout-rules.md, plugins/academic-slides/skills/academic-slide-design/references/checklist.md, plugins/academic-slides/skills/slide-qa/SKILL.md, plugins/academic-slides/skills/slide-qa/references/fix-table.md
