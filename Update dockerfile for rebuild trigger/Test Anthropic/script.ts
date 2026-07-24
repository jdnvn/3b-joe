const response = await fetch("https://api.anthropic.com/v1/messages", {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    "anthropic-version": "2023-06-01",
  },
  body: JSON.stringify({
    model: "claude-sonnet-4-20250514",
    max_tokens: 256,
    messages: [
      { role: "user", content: "Say hello in one sentence." }
    ],
  }),
});

if (!response.ok) {
  const err = await response.text();
  console.error(`Error ${response.status}: ${err}`);
  process.exit(1);
}

const data = await response.json();
console.log(JSON.stringify(data, null, 2));
