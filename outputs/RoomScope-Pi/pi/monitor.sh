#!/bin/bash
set -eu
url=http://127.0.0.1:8781/start
until python3 -c 'import urllib.request; urllib.request.urlopen("http://127.0.0.1:8781/api/frames",timeout=2).close()' 2>/dev/null; do sleep 2; done
args=(--headless)
if [[ ${1:-} == --desktop ]]; then args=(--new-window); fi
exec chromium "${args[@]}" --no-first-run --disable-dev-shm-usage --disable-background-timer-throttling --disable-renderer-backgrounding --user-data-dir=/var/lib/roomscope-chromium "$url"
