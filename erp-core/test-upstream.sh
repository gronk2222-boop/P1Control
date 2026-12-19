#!/usr/bin/env bash
set -euo pipefail
version=24.09.09
archive="apache-ofbiz-${version}.zip"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
cd "$work"
base="https://archive.apache.org/dist/ofbiz"
curl --fail --location --retry 3 --remote-name "$base/$archive"
curl --fail --location --retry 3 --remote-name "$base/$archive.sha512"
expected="$(sed 's/.*=//' "$archive.sha512" | tr -d '[:space:]' | grep -Eo '[a-fA-F0-9]{128}' | head -n 1)"
[[ "$expected" =~ ^[a-fA-F0-9]{128}$ ]]
[[ ${#expected} -eq 128 ]]
printf '%s  %s\n' "$expected" "$archive" | sha512sum -c -
unzip -q "$archive"
cd "apache-ofbiz-${version}"
if [[ ! -f gradle/wrapper/gradle-wrapper.jar ]]; then
  bash gradle/init-gradle-wrapper.sh
fi
./gradlew --no-daemon cleanAll loadAll testIntegration
