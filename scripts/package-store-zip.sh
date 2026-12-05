#!/bin/sh
# Build the zip to upload to the Chrome Web Store.
# manifest.json must sit at the archive root, not inside an extra folder.
set -eu
cd "$(dirname "$0")/.."

version=$(sed -n 's/.*"version"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p' manifest.json | head -n 1)
if [ -z "$version" ]; then
  echo "Could not read version from manifest.json" >&2
  exit 1
fi

mkdir -p dist
out="dist/double-click-search-${version}.zip"
rm -f "$out"

zip -r "$out" \
  manifest.json \
  LICENSE \
  background-scripts \
  content-scripts \
  icons \
  -x "*.DS_Store" -x "*__MACOSX*"

echo "Created $out"
