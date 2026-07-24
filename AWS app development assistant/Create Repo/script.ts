const REPO_NAME = "nimbus-app";

async function main() {
  const username = await getUsername();

  // Check if repo already exists
  const checkRes = await fetch(`https://api.github.com/repos/${username}/${REPO_NAME}`, {
    headers: { "Accept": "application/vnd.github+json" },
  });

  if (checkRes.ok) {
    const repo = await checkRes.json();
    console.error(`Repo already exists: ${repo.html_url}`);
    console.log(JSON.stringify({ status: "exists", url: repo.html_url, clone_url: repo.clone_url, owner: username }));
    return;
  }

  // Create repo
  const createRes = await fetch("https://api.github.com/user/repos", {
    method: "POST",
    headers: {
      "Accept": "application/vnd.github+json",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      name: REPO_NAME,
      description: "React SPA + TypeScript Fargate API on AWS, managed by 3B workflow",
      private: false,
      auto_init: true,
    }),
  });

  if (!createRes.ok) {
    const err = await createRes.text();
    throw new Error(`Failed to create repo: ${createRes.status} ${err}`);
  }

  const repo = await createRes.json();
  console.error(`Created repo: ${repo.html_url}`);
  console.log(JSON.stringify({ status: "created", url: repo.html_url, clone_url: repo.clone_url, owner: username }));
}

async function getUsername(): Promise<string> {
  const res = await fetch("https://api.github.com/user", {
    headers: { "Accept": "application/vnd.github+json" },
  });
  if (!res.ok) throw new Error(`Failed to get user: ${res.status}`);
  const user = await res.json();
  return user.login;
}

main();
