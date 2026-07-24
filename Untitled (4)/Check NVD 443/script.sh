#!/usr/bin/env bash
set -u

cat >/dev/null

HOST="shodan.io"
PORT="443"
URL="https://${HOST}/"
PROXY="http://10.2.4.2:3128"
TIMEOUT_SECONDS="10"
START_MS=$(date +%s%3N)
CHECKED_AT=$(date -u +%Y-%m-%dT%H:%M:%SZ)
ERR_FILE=$(mktemp)
OUT_FILE=$(mktemp)

json_escape() {
  sed 's/\\/\\\\/g; s/"/\\"/g; s/\r//g' | tr '\n' ' '
}

HTTP_CODE=$(curl \
  --silent \
  --show-error \
  --location \
  --proxy "$PROXY" \
  --connect-timeout "$TIMEOUT_SECONDS" \
  --max-time "$TIMEOUT_SECONDS" \
  --output "$OUT_FILE" \
  --write-out '%{http_code}' \
  "$URL" 2>"$ERR_FILE")
CURL_EXIT=$?

if [ "$CURL_EXIT" -eq 0 ] && [ "$HTTP_CODE" -ge 200 ] && [ "$HTTP_CODE" -lt 500 ]; then
  AVAILABLE=true
  STATUS="available"
  HTTP_STATUS="200 OK"
  INCLUDE_ERROR=false
else
  AVAILABLE=false
  STATUS="unavailable"
  HTTP_STATUS="503 Service Unavailable"
  INCLUDE_ERROR=true
  ERROR=$(cat "$ERR_FILE" | json_escape | sed 's/[[:space:]]\+/ /g; s/^ //; s/ $//')
  if [ -z "$ERROR" ]; then
    ERROR="Proxy connection attempt failed, timed out after ${TIMEOUT_SECONDS} seconds, or returned HTTP status ${HTTP_CODE:-000}"
  fi
fi

END_MS=$(date +%s%3N)
ELAPSED_MS=$((END_MS - START_MS))
rm -f "$ERR_FILE" "$OUT_FILE"

BODY=$(mktemp)
{
  printf '{\n'
  printf '  "host": "%s",\n' "$HOST"
  printf '  "port": %s,\n' "$PORT"
  printf '  "url": "%s",\n' "$URL"
  printf '  "proxy": "%s",\n' "$PROXY"
  printf '  "available": %s,\n' "$AVAILABLE"
  printf '  "status": "%s",\n' "$STATUS"
  printf '  "checkedAt": "%s",\n' "$CHECKED_AT"
  printf '  "elapsedMs": %s' "$ELAPSED_MS"
  if [ -n "${HTTP_CODE:-}" ] && [ "$HTTP_CODE" != "000" ]; then
    printf ',\n  "httpStatus": %s' "$HTTP_CODE"
  fi
  if [ "$INCLUDE_ERROR" = true ]; then
    printf ',\n  "error": "%s"' "$ERROR"
  fi
  printf '\n}\n'
} > "$BODY"

printf 'HTTP/1.1 %s\r\n' "$HTTP_STATUS"
printf 'Content-Type: application/json; charset=utf-8\r\n'
printf 'Cache-Control: no-store\r\n'
printf 'Content-Length: %s\r\n' "$(wc -c < "$BODY" | tr -d ' ')"
printf '\r\n'
cat "$BODY"
rm -f "$BODY"
