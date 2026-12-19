#!/usr/bin/env bash
set -euo pipefail
: "${OFBIZ_REF:?Set OFBIZ_REF to a reviewed upstream release tag or commit}"
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
DEST="$ROOT/vendor/ofbiz"
mkdir -p "$ROOT/vendor"
if [[ ! -d "$DEST/.git" ]]; then
  git clone --no-checkout https://github.com/apache/ofbiz-framework.git "$DEST"
fi
git -C "$DEST" fetch --tags origin
git -C "$DEST" checkout --detach "$OFBIZ_REF"
git -C "$DEST" rev-parse HEAD
cd "$DEST"
./gradlew --no-daemon build
