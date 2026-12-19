#!/usr/bin/env bash
set -euo pipefail

version=24.09.09
archive="apache-ofbiz-${version}.zip"
base="https://archive.apache.org/dist/ofbiz"
work="${1:?Usage: bootstrap.sh EMPTY_WORK_DIRECTORY}"
mkdir -p "$work"
cd "$work"
if [[ -n "$(ls -A)" ]]; then
  echo "OFBiz requires an empty work directory: $PWD" >&2
  exit 1
fi

curl --fail --location --retry 3 --connect-timeout 15 --max-time 180 --remote-name "$base/$archive"
curl --fail --location --retry 3 --connect-timeout 15 --max-time 60 --remote-name "$base/$archive.sha512"
# Apache publishes this digest in whitespace-separated groups after the filename.
expected="$(sed '1s/^[^:]*:[[:space:]]*//' "$archive.sha512" | tr -d '[:space:]')"
if [[ ! "$expected" =~ ^[a-fA-F0-9]{128}$ ]]; then
  echo "Unexpected SHA-512 format for $archive" >&2
  exit 1
fi
printf '%s  %s\n' "$expected" "$archive" | sha512sum -c -
unzip -q "$archive"
cd "apache-ofbiz-${version}"
bash gradle/init-gradle-wrapper.sh
