Dev toolchain for the **nimbus-app** — a React SPA + TypeScript Fargate API hosted on AWS (us-east-1), with CDK for infrastructure.

**Triggers:**
- Cost Dashboard is accessed via `/nimbus-cost-dashboard` (webpage)
- Cost API serves data at `/nimbus-cost-api`
- The repo creation and deploy pipeline runs on demand

**The flow:**
1. **Create Repo** → creates `nimbus-app` on GitHub
2. **Sync Code** → scaffolds CDK + app code into a volume, pushes to GitHub
3. **Build and Push** → builds container image, pushes to ECR
4. **Deploy** → runs CDK deploy to update AWS infra

**Dev tools:**
- [Cost Dashboard](<Cost Dashboard/App.tsx>) — visual spend tracker with daily charts and service breakdown
- [Cost API](<Cost API/script.ts>) — backing data from AWS Cost Explorer

**Connected apps:** GitHub (repo management), AWS (Cost Explorer, ECR, ECS, CloudFormation)

**Side effects:** Creates a GitHub repo, pushes code, deploys AWS infrastructure, builds container images.
