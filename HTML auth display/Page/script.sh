#!/bin/sh
BODY='<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Hello</title>
<style>
  body { margin:0; font-family: ui-sans-serif, system-ui, sans-serif; background:#0f172a; color:#e2e8f0; display:flex; min-height:100vh; align-items:center; justify-content:center; }
  .card { text-align:center; padding:3rem; }
  h1 { font-size:2.5rem; margin:0 0 .5rem; }
  p { color:#94a3b8; }
</style>
</head>
<body>
  <div class="card">
    <h1>Hello from 3B</h1>
    <p>This page is served behind external ID auth.</p>
  </div>
</body>
</html>'
LEN=$(printf '%s' "$BODY" | wc -c)
printf 'HTTP/1.1 200 OK\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: %s\r\n\r\n%s' "$LEN" "$BODY"
