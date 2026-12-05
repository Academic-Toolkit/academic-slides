#!/bin/sh
# Rebuild the poster: Quarto → HTML → one-page PDF, in this folder:  sh build.sh  [extra print-poster options]
# The PDF is replaced only when every step succeeds; a failure leaves the old PDF and says it is stale.
# Commit or send the PDF only on exit status 0, and check it against the sources first:
#   if sh build.sh && node tools/check-pdf.mjs --pdf "__NAME__.pdf" --fresh; then git add "__NAME__.pdf" "__NAME__.build.json"; fi
# (do not test for the "✓ wrote" message: a step can print it and still fail.)
# Needs: quarto, node with Playwright (npm i -D playwright && npx playwright install chromium), poppler (pdfinfo).
set -u
cd "$(dirname "$0")" || exit 1
PAPER=__PAPER__
ORIENTATION=__ORIENTATION__

for arg in "$@"; do
  case "$arg" in
    -h|--help) node tools/print-poster.mjs --help; echo "build.sh: options are passed to print-poster.mjs; nothing was built" >&2; exit 2 ;;
  esac
done

quarto render "__NAME__.qmd"
status=$?
if [ "$status" -ne 0 ]; then
  echo "✗ quarto render failed (exit $status); __NAME__.pdf was not changed and does not reflect the current sources" >&2
  exit "$status"
fi
node tools/print-poster.mjs --html "__NAME__.html" --out "__NAME__.pdf" --paper "$PAPER" --orientation "$ORIENTATION" "$@"
status=$?
if [ "$status" -ne 0 ]; then
  echo "✗ build failed (exit $status); __NAME__.pdf was not changed and does not reflect the current sources" >&2
fi
exit "$status"
