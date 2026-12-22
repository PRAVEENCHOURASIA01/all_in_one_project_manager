#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
for file in frontend/*; do
  [ "$(basename "$file")" = backend.js ] || cp "$file" docs/demo/
done
cp build/icon.svg docs/icon.svg
