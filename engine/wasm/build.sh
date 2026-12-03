#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
OUT="$ROOT/studio/engine"
mkdir -p "$OUT"
em++ "$ROOT/engine/wasm/dsp.cpp" \
  -O3 -std=c++17 \
  -s WASM=1 \
  -s MODULARIZE=1 \
  -s EXPORT_ES6=1 \
  -s ENVIRONMENT=web,worker \
  -s ALLOW_MEMORY_GROWTH=1 \
  -s EXPORTED_FUNCTIONS='["_fd_gain","_fd_peak","_fd_normalize","_fd_fade","_malloc","_free"]' \
  -o "$OUT/faradacity-dsp.js"
echo "Built $OUT/faradacity-dsp.js and its .wasm companion"
