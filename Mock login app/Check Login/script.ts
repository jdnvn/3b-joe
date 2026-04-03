const raw = await Bun.stdin.text();

// Parse the form body from the HTTP request
const lines = raw.split("\r\n");
const bodyIndex = lines.indexOf("");
const body = lines.slice(bodyIndex + 1).join("\r\n");

const params = new URLSearchParams(body);
const username = params.get("username") ?? "";
const password = params.get("password") ?? "";

const loginPagePath = process.env.CONTINUATION_PATHS
  ? JSON.parse(process.env.CONTINUATION_PATHS)[0]
  : "/login";

if (username === "joe" && password === "joemama") {
  console.log(`HTTP/1.1 200 OK
Content-Type: text/html

<!DOCTYPE html>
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
</html>`);
} else {
  // Redirect back to the login page with an error
  console.log(`HTTP/1.1 302 Found
Location: ${loginPagePath}?error=1

`);
}
