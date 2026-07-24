import { mkdirSync, writeFileSync } from 'fs';
import { join } from 'path';

const root = '/storage/app-repo';

function write(rel: string, content: string) {
  const full = join(root, rel);
  const dir = full.substring(0, full.lastIndexOf('/'));
  mkdirSync(dir, { recursive: true });
  writeFileSync(full, content);
  console.error(`wrote ${rel}`);
}

// ─── Next.js App ───────────────────────────────────────────

write('app/package.json', JSON.stringify({
  name: "my-nextjs-app",
  version: "0.1.0",
  private: true,
  scripts: {
    dev: "next dev",
    build: "next build",
    start: "next start",
  },
  dependencies: {
    next: "^14",
    react: "^18",
    "react-dom": "^18",
  },
  devDependencies: {
    "@types/node": "^20",
    "@types/react": "^18",
    typescript: "^5",
  }
}, null, 2));

write('app/tsconfig.json', JSON.stringify({
  compilerOptions: {
    target: "es5",
    lib: ["dom", "dom.iterable", "esnext"],
    allowJs: true,
    skipLibCheck: true,
    strict: true,
    noEmit: true,
    esModuleInterop: true,
    module: "esnext",
    moduleResolution: "bundler",
    resolveJsonModule: true,
    isolatedModules: true,
    jsx: "preserve",
    incremental: true,
    plugins: [{ name: "next" }],
    paths: { "@/*": ["./*"] }
  },
  include: ["next-env.d.ts", "**/*.ts", "**/*.tsx"],
  exclude: ["node_modules"]
}, null, 2));

write('app/next.config.js', `/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'standalone',
}
module.exports = nextConfig
`);

write('app/app/layout.tsx', `export const metadata = {
  title: 'My App',
  description: 'Next.js on ECS Fargate',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  )
}
`);

write('app/app/page.tsx', `export default function Home() {
  return (
    <main style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '100vh', fontFamily: 'system-ui' }}>
      <div style={{ textAlign: 'center' }}>
        <h1 style={{ fontSize: '2rem', marginBottom: '0.5rem' }}>Hello from ECS Fargate 🚀</h1>
        <p style={{ color: '#666' }}>Next.js · us-east-1 · Deployed via CDK</p>
      </div>
    </main>
  )
}
`);

write('app/app/api/health/route.ts', `import { NextResponse } from 'next/server'

export async function GET() {
  return NextResponse.json({ status: 'ok', timestamp: new Date().toISOString() })
}
`);

// ─── Dockerfile for the Next.js app ────────────────────────

write('app/Dockerfile', `FROM node:20-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json* ./
RUN npm ci

FROM node:20-alpine AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run build

FROM node:20-alpine AS runner
WORKDIR /app
ENV NODE_ENV production
RUN addgroup --system --gid 1001 nodejs && adduser --system --uid 1001 nextjs
COPY --from=builder /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static
USER nextjs
EXPOSE 3000
ENV PORT 3000
CMD ["node", "server.js"]
`);

// ─── CDK Infrastructure ────────────────────────────────────

write('infra/package.json', JSON.stringify({
  name: "infra",
  version: "0.1.0",
  bin: { infra: "bin/infra.js" },
  scripts: {
    build: "tsc",
    cdk: "cdk",
  },
  dependencies: {
    "aws-cdk-lib": "^2",
    constructs: "^10",
  },
  devDependencies: {
    "aws-cdk": "^2",
    typescript: "^5",
  }
}, null, 2));

write('infra/tsconfig.json', JSON.stringify({
  compilerOptions: {
    target: "ES2020",
    module: "commonjs",
    lib: ["es2020"],
    declaration: true,
    strict: true,
    noImplicitAny: true,
    strictNullChecks: true,
    noImplicitThis: true,
    alwaysStrict: true,
    outDir: "cdk.out",
    rootDir: ".",
    esModuleInterop: true,
  },
  exclude: ["node_modules", "cdk.out"]
}, null, 2));

write('infra/cdk.json', JSON.stringify({
  app: "npx ts-node --prefer-ts-exts bin/infra.ts",
  context: {
    "@aws-cdk/core:stackName": "MyNextjsApp"
  }
}, null, 2));

write('infra/bin/infra.ts', `#!/usr/bin/env node
import 'source-map-support/register';
import * as cdk from 'aws-cdk-lib';
import { AppStack } from '../lib/app-stack';

const app = new cdk.App();
new AppStack(app, 'MyNextjsAppStack', {
  env: { account: process.env.CDK_DEFAULT_ACCOUNT, region: 'us-east-1' },
});
`);

write('infra/lib/app-stack.ts', `import * as cdk from 'aws-cdk-lib';
import * as ec2 from 'aws-cdk-lib/aws-ec2';
import * as ecs from 'aws-cdk-lib/aws-ecs';
import * as ecr from 'aws-cdk-lib/aws-ecr';
import * as elbv2 from 'aws-cdk-lib/aws-elasticloadbalancingv2';
import { Construct } from 'constructs';

export class AppStack extends cdk.Stack {
  constructor(scope: Construct, id: string, props?: cdk.StackProps) {
    super(scope, id, props);

    // VPC with 2 AZs, no NAT gateways (cost saving)
    const vpc = new ec2.Vpc(this, 'Vpc', {
      maxAzs: 2,
      natGateways: 0,
      subnetConfiguration: [
        { name: 'public', subnetType: ec2.SubnetType.PUBLIC, cidrMask: 24 },
      ],
    });

    // ECR Repository
    const repo = new ecr.Repository(this, 'AppRepo', {
      repositoryName: 'my-nextjs-app',
      removalPolicy: cdk.RemovalPolicy.DESTROY,
    });

    // ECS Cluster
    const cluster = new ecs.Cluster(this, 'Cluster', { vpc });

    // Task Definition
    const taskDef = new ecs.FargateTaskDefinition(this, 'TaskDef', {
      memoryLimitMiB: 512,
      cpu: 256,
    });

    taskDef.addContainer('app', {
      image: ecs.ContainerImage.fromEcrRepository(repo, 'latest'),
      portMappings: [{ containerPort: 3000 }],
      logging: ecs.LogDrivers.awsLogs({ streamPrefix: 'app' }),
    });

    // Fargate Service
    const service = new ecs.FargateService(this, 'Service', {
      cluster,
      taskDefinition: taskDef,
      desiredCount: 1,
      assignPublicIp: true,
      vpcSubnets: { subnetType: ec2.SubnetType.PUBLIC },
    });

    // ALB
    const alb = new elbv2.ApplicationLoadBalancer(this, 'ALB', {
      vpc,
      internetFacing: true,
    });

    const listener = alb.addListener('Listener', { port: 80 });
    listener.addTargets('AppTarget', {
      port: 3000,
      protocol: elbv2.ApplicationProtocol.HTTP,
      targets: [service],
      healthCheck: { path: '/api/health' },
    });

    // Outputs
    new cdk.CfnOutput(this, 'LoadBalancerDNS', {
      value: alb.loadBalancerDnsName,
    });
    new cdk.CfnOutput(this, 'EcrRepoUri', {
      value: repo.repositoryUri,
    });
  }
}
`);

// ─── GitHub Actions ────────────────────────────────────────

write('.github/workflows/deploy.yml', `name: Build and Deploy

on:
  push:
    branches: [main]

env:
  AWS_REGION: us-east-1
  ECR_REPOSITORY: my-nextjs-app

jobs:
  deploy:
    runs-on: ubuntu-latest
    permissions:
      id-token: write
      contents: read

    steps:
      - uses: actions/checkout@v4

      - name: Configure AWS credentials
        uses: aws-actions/configure-aws-credentials@v4
        with:
          aws-access-key-id: \${{ secrets.AWS_ACCESS_KEY_ID }}
          aws-secret-access-key: \${{ secrets.AWS_SECRET_ACCESS_KEY }}
          aws-region: \${{ env.AWS_REGION }}

      - name: Login to Amazon ECR
        id: login-ecr
        uses: aws-actions/amazon-ecr-login@v2

      - name: Build, tag, and push image
        working-directory: ./app
        run: |
          docker build -t \${{ steps.login-ecr.outputs.registry }}/\${{ env.ECR_REPOSITORY }}:latest .
          docker push \${{ steps.login-ecr.outputs.registry }}/\${{ env.ECR_REPOSITORY }}:latest

      - name: Force new deployment
        run: |
          aws ecs update-service --cluster MyNextjsAppStack-Cluster --service MyNextjsAppStack-Service --force-new-deployment
`);

// ─── Root files ────────────────────────────────────────────

write('.gitignore', `node_modules/
.next/
cdk.out/
*.d.ts
`);

write('README.md', `# My Next.js App

Next.js application deployed on AWS ECS Fargate via CDK.

## Structure

- \\\`app/\\\` — Next.js application
- \\\`infra/\\\` — CDK infrastructure code
- \\\`.github/workflows/\\\` — CI/CD pipeline

## Deploy

1. \\\`cd infra && npm install && cdk deploy\\\`
2. Push to main — GitHub Actions builds and deploys automatically.
`);

console.log(JSON.stringify({ status: 'ok', message: 'Repo scaffolded at /storage/app-repo' }));
