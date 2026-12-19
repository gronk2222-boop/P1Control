#!/usr/bin/env bash
set -euo pipefail

# Run from the extracted OFBiz release after loading test data.
port_offset=10000
port=$((8443 + port_offset))
base="https://127.0.0.1:$port/ordermgr/control"
log="$PWD/runtime/logs/p1-smoke.log"
if curl --silent --insecure --max-time 2 "$base/main" >/dev/null; then
  echo "OFBiz smoke test port $port already has a listener" >&2
  exit 1
fi

# Constrain the disposable instance's web connectors to loopback.
sed -i 's|<!--<property name="address" value=""/>-->|<property name="address" value="127.0.0.1"/>|' \
  framework/catalina/ofbiz-component.xml

# Use a separate process group so cleanup also reaches the Gradle JVM and OFBiz.
setsid ./gradlew --no-daemon "ofbiz --start --portoffset $port_offset" >"$log" 2>&1 &
server=$!
cleanup() {
  result=$?
  if ((result != 0)); then
    tail -n 100 "$log" >&2
  fi
  kill -TERM -- "-$server" 2>/dev/null || true
  wait "$server" 2>/dev/null || true
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

# OFBiz ships a self-signed certificate for this isolated loopback test.
for ((attempt = 0; attempt < 120; attempt++)); do
  # The protected route renders its login form with HTTP 401 before authentication.
  if page="$(curl --silent --insecure --max-time 3 --write-out $'\n%{http_code}' "$base/main")" &&
     [[ "$page" == *$'\n401' && "$page" == *'name="USERNAME"' && "$page" == *'name="PASSWORD"' ]]; then
    echo "OFBiz Order Manager served its login page over HTTPS"
    exit 0
  fi
  kill -0 "$server" 2>/dev/null || break
  sleep 2
done
echo "OFBiz Order Manager did not become ready" >&2
exit 1
