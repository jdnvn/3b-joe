const response = await fetch("https://api.original.3b.dev/api/v1/spaces");

if (!response.ok) {
  console.error(`Failed to fetch spaces: ${response.status} ${response.statusText}`);
  const body = await response.text();
  console.error(body);
  process.exit(1);
}

const spaces = await response.json();
console.log(JSON.stringify(spaces));
