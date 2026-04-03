const raw = await Bun.stdin.text();

// Parse the form body from the HTTP request (handle both \r\n and \n)
const bodyDelimiter = raw.includes("\r\n\r\n") ? "\r\n\r\n" : "\n\n";
const bodyStart = raw.indexOf(bodyDelimiter);
const body = bodyStart >= 0 ? raw.slice(bodyStart + bodyDelimiter.length) : raw;

const params = new URLSearchParams(body.trim());
const username = params.get("username") ?? "";
const password = params.get("password") ?? "";

const loginPagePath = process.env.CONTINUATION_PATHS
  ? JSON.parse(process.env.CONTINUATION_PATHS)[0]
  : "/login";

if (username === "joe" && password === "joemama") {
  const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Welcome</title>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body {
      min-height: 100vh; display: flex; align-items: center; justify-content: center;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
      background: #f8fafc; color: #0f172a;
    }
    .card {
      background: white; border-radius: 12px; padding: 48px; text-align: center;
      box-shadow: 0 1px 3px rgba(0,0,0,0.1); max-width: 400px; width: 100%;
    }
    .icon { font-size: 48px; margin-bottom: 16px; }
    h1 { font-size: 24px; margin-bottom: 8px; }
    p { color: #64748b; font-size: 15px; }
  </style>
</head>
<body>
  <div class="card">
    <div class="icon">🎉</div>
    <h1>Welcome, Joe!</h1>
    <p>You have successfully logged in.</p>
  </div>
</body>
</html>`;
  process.stdout.write(`HTTP/1.1 200 OK\r\nContent-Type: text/html\r\n\r\n${html}`);
} else {
  // Redirect back to the login page with an error
  const separator = loginPagePath.includes("?") ? "&" : "?";
  process.stdout.write(`HTTP/1.1 302 Found\r\nLocation: ${loginPagePath}${separator}error=1\r\n\r\n`);
}
