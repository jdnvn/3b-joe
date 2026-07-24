// Push to GitHub - pushes the app-repo volume to a GitHub remote
// Requires GitHub connected app

import { execSync } from 'child_process';
import { existsSync } from 'fs';

const repoDir = '/storage/app-repo';

if (!existsSync(repoDir)) {
  console.error('ERROR: /storage/app-repo not found. Run the Repo step first.');
  process.exit(1);
}

// Read repo URL from stdin (or use env)
const input = await Bun.stdin.text();
const repoUrl = input.trim() || process.env.GITHUB_REPO_URL;

if (!repoUrl) {
  console.error('ERROR: No repo URL provided. Pass it via stdin or set GITHUB_REPO_URL.');
  process.exit(1);
}

function run(cmd: string) {
  console.error(`$ ${cmd}`);
  execSync(cmd, { cwd: repoDir, stdio: 'inherit' });
}

// Initialize git if needed
if (!existsSync(`${repoDir}/.git`)) {
  run('git init');
  run('git branch -M main');
}

run(`git remote remove origin 2>/dev/null || true`);
run(`git remote add origin ${repoUrl}`);
run('git add -A');
run('git commit -m "Update from 3B workflow" --allow-empty');
run('git push -u origin main --force');

console.log(JSON.stringify({ status: 'pushed', repo: repoUrl }));
