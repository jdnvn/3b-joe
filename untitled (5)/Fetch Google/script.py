import urllib.request
import sys

response = urllib.request.urlopen("https://www.google.com")
body = response.read()
print(f"Status: {response.status}", file=sys.stderr)
print(f"Content length: {len(body)}", file=sys.stderr)
print(body.decode("utf-8", errors="replace"))
