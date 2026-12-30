#!/bin/bash
# Sends one position to Traccar, the way the phone app does.
set -euo pipefail
if [ $# -lt 3 ]; then
  echo "Usage: $0 <deviceId> <lat> <lon> [speedKnots] [unixTime]" >&2
  exit 1
fi
curl --silent --show-error --fail-with-body --max-time 10 --get http://127.0.0.1:5055/ \
  --data-urlencode "id=$1" \
  --data-urlencode "lat=$2" \
  --data-urlencode "lon=$3" \
  --data-urlencode "speed=${4:-10}" \
  --data-urlencode "timestamp=${5:-$(date +%s)}"
