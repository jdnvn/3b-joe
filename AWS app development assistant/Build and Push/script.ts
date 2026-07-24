import {
  CodeBuildClient,
  StartBuildCommand,
  BatchGetBuildsCommand,
} from "@aws-sdk/client-codebuild";

// This step triggers an AWS CodeBuild project to build the API Docker image
// and push it to ECR. The CodeBuild project must be created as part of the
// CDK stack (or manually) with buildspec that builds api/Dockerfile.

const input = JSON.parse(await Bun.stdin.text());
const PROJECT_NAME = "nimbus-api-build";
const REGION = "us-east-1";

const client = new CodeBuildClient({ region: REGION });

console.error(`Starting CodeBuild project: ${PROJECT_NAME}`);

const startRes = await client.send(new StartBuildCommand({
  projectName: PROJECT_NAME,
  sourceVersion: "main",
}));

const buildId = startRes.build?.id;
if (!buildId) throw new Error("Failed to start build");

console.error(`Build started: ${buildId}`);

// Poll for completion
let status = "IN_PROGRESS";
while (status === "IN_PROGRESS") {
  await new Promise(r => setTimeout(r, 10000));

  const res = await client.send(new BatchGetBuildsCommand({ ids: [buildId] }));
  status = res.builds?.[0]?.buildStatus || "UNKNOWN";
  console.error(`Build status: ${status}`);
}

if (status !== "SUCCEEDED") {
  throw new Error(`Build failed with status: ${status}`);
}

console.log(JSON.stringify({
  status: "built",
  buildId,
  buildStatus: status,
}));
