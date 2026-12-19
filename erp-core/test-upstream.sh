#!/usr/bin/env bash
set -euo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
if [[ $# -eq 0 ]]; then
  work="$(mktemp -d)"
  trap 'rm -rf -- "$work"' EXIT
else
  work="$(mkdir -p "$1" && cd "$1" && pwd)"
fi

bash "$root/bootstrap.sh" "$work"
cd "$work"/apache-ofbiz-*/
echo "Building Apache OFBiz and running unit tests"
./gradlew --no-daemon build
echo "Loading disposable Derby data and running integration tests"
./gradlew --no-daemon cleanAll loadAll testIntegration
bash "$root/smoke-upstream.sh"
