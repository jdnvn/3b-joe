const res = await fetch("https://api.github.com/repos/tines/3b/pulls?state=open&per_page=30", {
  headers: { "Accept": "application/vnd.github+json" }
});

if (!res.ok) {
  console.error(`GitHub API error: ${res.status} ${await res.text()}`);
  process.exit(1);
}

const prs = await res.json();

const summary = prs.map((pr: any) => ({
  number: pr.number,
  title: pr.title,
  author: pr.user?.login,
  url: pr.html_url,
  created: pr.created_at,
}));

console.log(JSON.stringify(summary, null, 2));
