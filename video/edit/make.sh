#!/bin/sh
# Whole edit chain. Run from video/:  sh edit/make.sh [--draft]
set -e
cd "$(dirname "$0")/.."
df -h / | tail -1
python3 edit/build.py durations
if [ -f animation/render.mjs ]; then
  node animation/render.mjs || echo "motion render failed; placeholders will be used for missing scenes"
fi
python3 edit/build.py all "$@"
