import git from "isomorphic-git";
import http from "isomorphic-git/http/node";
import * as fs from "node:fs";
import * as path from "node:path";

const input = JSON.parse(await Bun.stdin.text());
const cloneUrl = input.clone_url;
const owner = input.owner;
const repoDir = "/storage/nimbus-code/nimbus-app";

const author = { name: "3B Workflow", email: "workflow@3b.dev" };

// Clone or pull
const gitDir = path.join(repoDir, ".git");
if (fs.existsSync(gitDir)) {
  console.error("Repo exists, pulling latest...");
  await git.pull({ fs, http, dir: repoDir, ref: "main", author });
} else {
  console.error("Cloning repo...");
  fs.mkdirSync(repoDir, { recursive: true });
  await git.clone({ fs, http, dir: repoDir, url: cloneUrl, ref: "main", singleBranch: true });
}

// Scaffold project structure
console.error("Scaffolding project...");

function writeFile(filePath: string, content: string) {
  const full = path.join(repoDir, filePath);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, content);
}

// --- infra/ (CDK) ---
writeFile("infra/package.json", JSON.stringify({
  name: "nimbus-infra",
  version: "1.0.0",
  scripts: { build: "tsc", cdk: "cdk", deploy: "cdk deploy --all --require-approval never", synth: "cdk synth" },
  dependencies: { "aws-cdk-lib": "^2.170.0", constructs: "^10.4.0", "source-map-support": "^0.5.21" },
  devDependencies: { "aws-cdk": "^2.170.0", typescript: "^5.7.0" }
}, null, 2));

writeFile("infra/tsconfig.json", JSON.stringify({
  compilerOptions: { target: "ES2020", module: "commonjs", lib: ["es2020"], declaration: true, strict: true, outDir: "./dist", rootDir: "./", skipLibCheck: true },
  include: ["bin/**/*", "lib/**/*"]
}, null, 2));

writeFile("infra/cdk.json", JSON.stringify({ app: "npx ts-node bin/app.ts" }, null, 2));

writeFile("infra/bin/app.ts", `#!/usr/bin/env node
import 'source-map-support/register';
import * as cdk from 'aws-cdk-lib';
import { NimbusStack } from '../lib/nimbus-stack';

const app = new cdk.App();
new NimbusStack(app, 'NimbusStack', {
  env: { account: process.env.CDK_DEFAULT_ACCOUNT, region: 'us-east-1' },
});
`);

writeFile("infra/lib/nimbus-stack.ts", `import * as cdk from 'aws-cdk-lib';
import * as ec2 from 'aws-cdk-lib/aws-ec2';
import * as ecs from 'aws-cdk-lib/aws-ecs';
import * as ecr from 'aws-cdk-lib/aws-ecr';
import * as ecs_patterns from 'aws-cdk-lib/aws-ecs-patterns';
import * as s3 from 'aws-cdk-lib/aws-s3';
import * as cloudfront from 'aws-cdk-lib/aws-cloudfront';
import * as origins from 'aws-cdk-lib/aws-cloudfront-origins';
import { Construct } from 'constructs';

export class NimbusStack extends cdk.Stack {
  constructor(scope: Construct, id: string, props?: cdk.StackProps) {
    super(scope, id, props);

    const repo = new ecr.Repository(this, 'ApiRepo', {
      repositoryName: 'nimbus-api',
      removalPolicy: cdk.RemovalPolicy.DESTROY,
      emptyOnDelete: true,
    });

    const vpc = new ec2.Vpc(this, 'Vpc', {
      maxAzs: 2,
      natGateways: 0,
      subnetConfiguration: [
        { cidrMask: 24, name: 'public', subnetType: ec2.SubnetType.PUBLIC },
      ],
    });

    const cluster = new ecs.Cluster(this, 'Cluster', { vpc });

    const api = new ecs_patterns.ApplicationLoadBalancedFargateService(this, 'ApiService', {
      cluster,
      cpu: 256,
      memoryLimitMiB: 512,
      desiredCount: 1,
      taskImageOptions: {
        image: ecs.ContainerImage.fromEcrRepository(repo, 'latest'),
        containerPort: 3000,
      },
      publicLoadBalancer: true,
      assignPublicIp: true,
    });

    const webBucket = new s3.Bucket(this, 'WebBucket', {
      removalPolicy: cdk.RemovalPolicy.DESTROY,
      autoDeleteObjects: true,
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
    });

    const distribution = new cloudfront.Distribution(this, 'WebDist', {
      defaultBehavior: {
        origin: origins.S3BucketOrigin.withOriginAccessControl(webBucket),
        viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
      },
      defaultRootObject: 'index.html',
      errorResponses: [
        { httpStatus: 403, responseHttpStatus: 200, responsePagePath: '/index.html' },
        { httpStatus: 404, responseHttpStatus: 200, responsePagePath: '/index.html' },
      ],
    });

    new cdk.CfnOutput(this, 'ApiUrl', { value: api.loadBalancer.loadBalancerDnsName });
    new cdk.CfnOutput(this, 'WebUrl', { value: distribution.distributionDomainName });
    new cdk.CfnOutput(this, 'EcrRepoUri', { value: repo.repositoryUri });
    new cdk.CfnOutput(this, 'WebBucketName', { value: webBucket.bucketName });
  }
}
`);

// --- api/ (Fastify) ---
writeFile("api/package.json", JSON.stringify({
  name: "nimbus-api", version: "1.0.0",
  scripts: { start: "node dist/index.js", dev: "tsx src/index.ts", build: "tsc" },
  dependencies: { fastify: "^5.2.0" },
  devDependencies: { typescript: "^5.7.0", tsx: "^4.19.0", "@types/node": "^22.0.0" }
}, null, 2));

writeFile("api/tsconfig.json", JSON.stringify({
  compilerOptions: { target: "ES2022", module: "commonjs", outDir: "./dist", rootDir: "./src", strict: true, esModuleInterop: true, skipLibCheck: true },
  include: ["src/**/*"]
}, null, 2));

writeFile("api/src/index.ts", `import Fastify from 'fastify';

const app = Fastify({ logger: true });

app.get('/', async () => ({ status: 'ok', service: 'nimbus-api', timestamp: new Date().toISOString() }));
app.get('/health', async () => ({ healthy: true }));

app.listen({ port: 3000, host: '0.0.0.0' }).then(() => {
  console.log('nimbus-api listening on :3000');
});
`);

writeFile("api/Dockerfile", `FROM node:20-slim AS builder
WORKDIR /app
COPY package.json package-lock.json* ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:20-slim
WORKDIR /app
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/node_modules ./node_modules
COPY package.json .
EXPOSE 3000
CMD ["node", "dist/index.js"]
`);

// --- web/ (Vite + React) ---
writeFile("web/package.json", JSON.stringify({
  name: "nimbus-web", version: "1.0.0",
  scripts: { dev: "vite", build: "vite build", preview: "vite preview" },
  dependencies: { react: "^19.0.0", "react-dom": "^19.0.0" },
  devDependencies: { "@vitejs/plugin-react": "^4.3.0", vite: "^6.0.0", typescript: "^5.7.0", "@types/react": "^19.0.0", "@types/react-dom": "^19.0.0" }
}, null, 2));

writeFile("web/vite.config.ts", `import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: { proxy: { '/api': 'http://localhost:3000' } },
});
`);

writeFile("web/index.html", `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"><title>Nimbus</title></head>
<body><div id="root"></div><script type="module" src="/src/main.tsx"></script></body>
</html>
`);

writeFile("web/src/main.tsx", `import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';

ReactDOM.createRoot(document.getElementById('root')!).render(<React.StrictMode><App /></React.StrictMode>);
`);

writeFile("web/src/App.tsx", `import { useEffect, useState } from 'react';

export default function App() {
  const [status, setStatus] = useState<string>('loading...');

  useEffect(() => {
    fetch('/api/').then(r => r.json()).then(d => setStatus(d.status)).catch(() => setStatus('error'));
  }, []);

  return (
    <div style={{ fontFamily: 'system-ui', padding: '2rem', maxWidth: '600px', margin: '0 auto' }}>
      <h1>Nimbus</h1>
      <p>API status: <strong>{status}</strong></p>
    </div>
  );
}
`);

writeFile("web/tsconfig.json", JSON.stringify({
  compilerOptions: { target: "ES2020", module: "ESNext", moduleResolution: "bundler", jsx: "react-jsx", strict: true, skipLibCheck: true },
  include: ["src"]
}, null, 2));

// --- Root files ---
writeFile(".gitignore", `node_modules/
dist/
.cdk.staging/
cdk.out/
*.js.map
`);

writeFile("README.md", `# nimbus-app

React SPA + TypeScript Fargate API on AWS. Managed by 3B workflow.

## Structure
- \`infra/\` — AWS CDK stack (VPC, ECS, S3, CloudFront)
- \`api/\` — Fastify API (deployed to Fargate)
- \`web/\` — React SPA (deployed to S3/CloudFront)
`);

// Push via GitHub API (trees + commits) since git protocol auth isn't proxied
console.error("Pushing via GitHub API...");

const REPO = `${owner}/nimbus-app`;
const API = "https://api.github.com";

async function ghFetch(path: string, options: RequestInit = {}) {
  const res = await fetch(`${API}${path}`, {
    ...options,
    headers: { "Accept": "application/vnd.github+json", "Content-Type": "application/json", ...options.headers },
  });
  if (!res.ok) throw new Error(`GitHub API ${path}: ${res.status} ${await res.text()}`);
  return res.json();
}

// Get current main ref
const refData = await ghFetch(`/repos/${REPO}/git/ref/heads/main`);
const parentSha = refData.object.sha;

// Collect all files to push
function collectFiles(dir: string, prefix = ""): { path: string; content: string }[] {
  const entries: { path: string; content: string }[] = [];
  for (const entry of fs.readdirSync(path.join(repoDir, dir), { withFileTypes: true })) {
    const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.name === ".git") continue;
    if (entry.isDirectory()) {
      entries.push(...collectFiles(path.join(dir, entry.name), rel));
    } else {
      entries.push({ path: rel, content: fs.readFileSync(path.join(repoDir, dir, entry.name), "utf-8") });
    }
  }
  return entries;
}

const files = collectFiles("");
console.error(`Pushing ${files.length} files...`);

// Create blobs
const treeItems = [];
for (const file of files) {
  const blob = await ghFetch(`/repos/${REPO}/git/blobs`, {
    method: "POST",
    body: JSON.stringify({ content: file.content, encoding: "utf-8" }),
  });
  treeItems.push({ path: file.path, mode: "100644", type: "blob", sha: blob.sha });
}

// Create tree
const tree = await ghFetch(`/repos/${REPO}/git/trees`, {
  method: "POST",
  body: JSON.stringify({ tree: treeItems }),
});

// Create commit
const commit = await ghFetch(`/repos/${REPO}/git/commits`, {
  method: "POST",
  body: JSON.stringify({
    message: "Initial scaffold: CDK infra + Fastify API + React SPA",
    tree: tree.sha,
    parents: [parentSha],
  }),
});

// Update ref
await ghFetch(`/repos/${REPO}/git/refs/heads/main`, {
  method: "PATCH",
  body: JSON.stringify({ sha: commit.sha }),
});

console.error("Pushed to GitHub");
console.log(JSON.stringify({ status: "synced", repo: cloneUrl, commitSha: commit.sha }));
