const response = await fetch("https://joe.3b.live/calculate?branch=v-_ouE5kzGmH", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ a: 6, b: 7, op: "multiply" }),
});

const body = await response.text();
if (!response.ok) {
  console.error(`calculate failed: ${response.status} ${body}`);
  process.exit(1);
}

console.log(body);
