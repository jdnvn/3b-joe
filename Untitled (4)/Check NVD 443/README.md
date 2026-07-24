This route checks whether `shodan.io` is reachable on TCP port `443` through the HTTP proxy at `http://10.2.4.2:3128`.

Trigger it with `GET /check-nvd-443`. The response is JSON with the target host, port, proxy URL, availability, elapsed time, HTTP status when available, and any connection error. The implementation is in [script.sh](script.sh).
