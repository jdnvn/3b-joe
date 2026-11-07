import { gunzipSync } from "node:zlib";
import {
  AutoScalingClient,
  DescribeAutoScalingGroupsCommand,
  DetachInstancesCommand,
} from "@aws-sdk/client-auto-scaling";
import {
  BedrockClient,
  ListInferenceProfilesCommand,
} from "@aws-sdk/client-bedrock";
import {
  CreateTagsCommand,
  DescribeInstancesCommand,
  EC2Client,
  TerminateInstancesCommand,
} from "@aws-sdk/client-ec2";
import {
  GetCommandInvocationCommand,
  InvocationDoesNotExist,
  SendCommandCommand,
  SSMClient,
} from "@aws-sdk/client-ssm";

const REGION = "eu-west-1";
const WARM_POOL = "roomba-warm-pool";
const OWNER = "ade";

const ssm = new SSMClient({ region: REGION });
const ec2 = new EC2Client({ region: REGION });
const autoscaling = new AutoScalingClient({ region: REGION });
const bedrock = new BedrockClient({ region: REGION });

const boxScript = Buffer.from(await Bun.file(`${import.meta.dir}/box.py`).text()).toString("base64");

export async function isRunning(instanceId: string) {
  const { Reservations } = await ec2.send(
    new DescribeInstancesCommand({ InstanceIds: [instanceId] }),
  );
  return Reservations?.[0]?.Instances?.[0]?.State?.Name === "running";
}

export async function claim() {
  const { AutoScalingGroups } = await autoscaling.send(
    new DescribeAutoScalingGroupsCommand({ AutoScalingGroupNames: [WARM_POOL] }),
  );
  const inService = (AutoScalingGroups?.[0]?.Instances ?? [])
    .filter((i) => i.LifecycleState === "InService" && i.HealthStatus === "Healthy")
    .map((i) => i.InstanceId!);
  if (!inService.length) throw new Error("No warm devbox is available right now");
  const { Reservations } = await ec2.send(new DescribeInstancesCommand({ InstanceIds: inService }));
  const instance = Reservations?.flatMap((r) => r.Instances ?? []).find(
    (i) => !i.Tags?.some((t) => t.Key === "RoombaDraining"),
  );
  if (!instance?.InstanceId) throw new Error("Every warm devbox is draining");

  await autoscaling.send(
    new DetachInstancesCommand({
      AutoScalingGroupName: WARM_POOL,
      InstanceIds: [instance.InstanceId],
      ShouldDecrementDesiredCapacity: false,
    }),
  );
  await ec2.send(
    new CreateTagsCommand({
      Resources: [instance.InstanceId],
      Tags: [
        { Key: "Owner", Value: OWNER },
        { Key: "Name", Value: "ade" },
      ],
    }),
  );
  return instance.InstanceId;
}

export async function terminate(instanceId: string) {
  await ec2.send(new TerminateInstancesCommand({ InstanceIds: [instanceId] }));
}

export async function models() {
  const { inferenceProfileSummaries } = await bedrock.send(
    new ListInferenceProfilesCommand({ maxResults: 1000 }),
  );
  return (inferenceProfileSummaries ?? [])
    .map((p) => p.inferenceProfileId!)
    .filter((id) => /anthropic\.claude|openai\.gpt/.test(id))
    .sort();
}

export async function box<T>(instanceId: string, args: Record<string, unknown>): Promise<T> {
  const encodedArgs = Buffer.from(JSON.stringify(args)).toString("base64");
  const { Command } = await ssm.send(
    new SendCommandCommand({
      InstanceIds: [instanceId],
      DocumentName: "AWS-RunShellScript",
      TimeoutSeconds: 30,
      Parameters: {
        commands: [`echo ${boxScript} | base64 -d > /tmp/ade-box.py && python3 /tmp/ade-box.py ${encodedArgs}`],
      },
    }),
  );
  const stdout = await invocationOutput(Command!.CommandId!, instanceId);
  return JSON.parse(gunzipSync(Buffer.from(stdout, "base64")).toString());
}

async function invocationOutput(commandId: string, instanceId: string) {
  const deadline = Date.now() + 40_000;
  while (Date.now() < deadline) {
    await Bun.sleep(300);
    try {
      const out = await ssm.send(
        new GetCommandInvocationCommand({ CommandId: commandId, InstanceId: instanceId }),
      );
      if (out.Status === "Success") return out.StandardOutputContent!;
      if (out.Status !== "Pending" && out.Status !== "InProgress" && out.Status !== "Delayed") {
        throw new Error(`Devbox command ${out.Status}: ${out.StandardErrorContent?.slice(-500)}`);
      }
    } catch (e) {
      if (!(e instanceof InvocationDoesNotExist)) throw e;
    }
  }
  throw new Error("Timed out waiting for the devbox");
}
