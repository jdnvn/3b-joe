#!/bin/bash
RESULT=$(curl -s "http://joe.internal/relay/0?turn=toggle")
cat <<EOF
HTTP/1.1 200 OK
Content-Type: application/json

$RESULT
EOF
