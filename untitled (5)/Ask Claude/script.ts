const response = await fetch("https://api.anthropic.com/v1/messages", {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    "anthropic-version": "2023-06-01",
  },
  body: JSON.stringify({
    model: "claude-sonnet-4-20250514",
    max_tokens: 1024,
    messages: [
      { role: "user", content: "Hello, who are you?" }
    ],
  }),
});

const data = await response.json();
console.error("Status:", response.status);
console.log(JSON.stringify(data, null, 2));
