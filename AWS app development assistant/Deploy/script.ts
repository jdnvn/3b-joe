import {
  CloudFormationClient,
  CreateStackCommand,
  UpdateStackCommand,
  DescribeStacksCommand,
  DescribeStackEventsCommand,
} from "@aws-sdk/client-cloudformation";
import { STSClient, GetCallerIdentityCommand } from "@aws-sdk/client-sts";

await Bun.stdin.text(); // consume stdin

const REGION = "us-east-1";
const STACK_NAME = "NimbusStack";

const cfn = new CloudFormationClient({ region: REGION });
const sts = new STSClient({ region: REGION });

// Get account ID
const identity = await sts.send(new GetCallerIdentityCommand({}));
const accountId = identity.Account!;
console.error(`AWS Account: ${accountId}`);

// CDK bootstrap check - we'll skip for now, use direct CloudFormation
// The template below is equivalent to what CDK would produce

const template = {
  AWSTemplateFormatVersion: "2010-09-09",
  Description: "Nimbus App - React SPA + Fargate API",
  Resources: {
    // ECR Repository
    ApiRepo: {
      Type: "AWS::ECR::Repository",
      Properties: {
        RepositoryName: "nimbus-api",
        ImageScanningConfiguration: { ScanOnPush: true },
      },
    },

    // VPC
    Vpc: {
      Type: "AWS::EC2::VPC",
      Properties: {
        CidrBlock: "10.0.0.0/16",
        EnableDnsHostnames: true,
        EnableDnsSupport: true,
        Tags: [{ Key: "Name", Value: "NimbusVpc" }],
      },
    },
    InternetGateway: {
      Type: "AWS::EC2::InternetGateway",
    },
    VpcGatewayAttachment: {
      Type: "AWS::EC2::VPCGatewayAttachment",
      Properties: {
        VpcId: { Ref: "Vpc" },
        InternetGatewayId: { Ref: "InternetGateway" },
      },
    },
    PublicSubnet1: {
      Type: "AWS::EC2::Subnet",
      Properties: {
        VpcId: { Ref: "Vpc" },
        CidrBlock: "10.0.1.0/24",
        AvailabilityZone: { "Fn::Select": ["0", { "Fn::GetAZs": "" }] },
        MapPublicIpOnLaunch: true,
        Tags: [{ Key: "Name", Value: "NimbusPublic1" }],
      },
    },
    PublicSubnet2: {
      Type: "AWS::EC2::Subnet",
      Properties: {
        VpcId: { Ref: "Vpc" },
        CidrBlock: "10.0.2.0/24",
        AvailabilityZone: { "Fn::Select": ["1", { "Fn::GetAZs": "" }] },
        MapPublicIpOnLaunch: true,
        Tags: [{ Key: "Name", Value: "NimbusPublic2" }],
      },
    },
    PublicRouteTable: {
      Type: "AWS::EC2::RouteTable",
      Properties: { VpcId: { Ref: "Vpc" } },
    },
    PublicRoute: {
      Type: "AWS::EC2::Route",
      DependsOn: "VpcGatewayAttachment",
      Properties: {
        RouteTableId: { Ref: "PublicRouteTable" },
        DestinationCidrBlock: "0.0.0.0/0",
        GatewayId: { Ref: "InternetGateway" },
      },
    },
    Subnet1RouteTableAssoc: {
      Type: "AWS::EC2::SubnetRouteTableAssociation",
      Properties: {
        SubnetId: { Ref: "PublicSubnet1" },
        RouteTableId: { Ref: "PublicRouteTable" },
      },
    },
    Subnet2RouteTableAssoc: {
      Type: "AWS::EC2::SubnetRouteTableAssociation",
      Properties: {
        SubnetId: { Ref: "PublicSubnet2" },
        RouteTableId: { Ref: "PublicRouteTable" },
      },
    },

    // ECS Cluster
    EcsCluster: {
      Type: "AWS::ECS::Cluster",
      Properties: { ClusterName: "nimbus-cluster" },
    },

    // Task execution role
    TaskExecutionRole: {
      Type: "AWS::IAM::Role",
      Properties: {
        AssumeRolePolicyDocument: {
          Statement: [{
            Effect: "Allow",
            Principal: { Service: "ecs-tasks.amazonaws.com" },
            Action: "sts:AssumeRole",
          }],
        },
        ManagedPolicyArns: [
          "arn:aws:iam::aws:policy/service-role/AmazonECSTaskExecutionRolePolicy",
        ],
      },
    },

    // Task definition (placeholder - needs image)
    TaskDef: {
      Type: "AWS::ECS::TaskDefinition",
      Properties: {
        Family: "nimbus-api",
        Cpu: "256",
        Memory: "512",
        NetworkMode: "awsvpc",
        RequiresCompatibilities: ["FARGATE"],
        ExecutionRoleArn: { "Fn::GetAtt": ["TaskExecutionRole", "Arn"] },
        ContainerDefinitions: [{
          Name: "api",
          Image: { "Fn::Sub": "${AWS::AccountId}.dkr.ecr.${AWS::Region}.amazonaws.com/nimbus-api:latest" },
          PortMappings: [{ ContainerPort: 3000 }],
          LogConfiguration: {
            LogDriver: "awslogs",
            Options: {
              "awslogs-group": "/ecs/nimbus-api",
              "awslogs-region": { Ref: "AWS::Region" },
              "awslogs-stream-prefix": "ecs",
              "awslogs-create-group": "true",
            },
          },
        }],
      },
    },

    // Security group for ALB
    AlbSecurityGroup: {
      Type: "AWS::EC2::SecurityGroup",
      Properties: {
        GroupDescription: "Nimbus ALB SG",
        VpcId: { Ref: "Vpc" },
        SecurityGroupIngress: [
          { IpProtocol: "tcp", FromPort: 80, ToPort: 80, CidrIp: "0.0.0.0/0" },
        ],
      },
    },

    // Security group for Fargate tasks
    TaskSecurityGroup: {
      Type: "AWS::EC2::SecurityGroup",
      Properties: {
        GroupDescription: "Nimbus Task SG",
        VpcId: { Ref: "Vpc" },
        SecurityGroupIngress: [
          { IpProtocol: "tcp", FromPort: 3000, ToPort: 3000, SourceSecurityGroupId: { Ref: "AlbSecurityGroup" } },
        ],
      },
    },

    // ALB
    Alb: {
      Type: "AWS::ElasticLoadBalancingV2::LoadBalancer",
      Properties: {
        Name: "nimbus-alb",
        Scheme: "internet-facing",
        SecurityGroups: [{ Ref: "AlbSecurityGroup" }],
        Subnets: [{ Ref: "PublicSubnet1" }, { Ref: "PublicSubnet2" }],
      },
    },
    TargetGroup: {
      Type: "AWS::ElasticLoadBalancingV2::TargetGroup",
      Properties: {
        Port: 3000,
        Protocol: "HTTP",
        TargetType: "ip",
        VpcId: { Ref: "Vpc" },
        HealthCheckPath: "/health",
      },
    },
    Listener: {
      Type: "AWS::ElasticLoadBalancingV2::Listener",
      Properties: {
        LoadBalancerArn: { Ref: "Alb" },
        Port: 80,
        Protocol: "HTTP",
        DefaultActions: [{ Type: "forward", TargetGroupArn: { Ref: "TargetGroup" } }],
      },
    },

    // ECS Service
    EcsService: {
      Type: "AWS::ECS::Service",
      DependsOn: "Listener",
      Properties: {
        Cluster: { Ref: "EcsCluster" },
        ServiceName: "nimbus-api",
        TaskDefinition: { Ref: "TaskDef" },
        DesiredCount: 1,
        LaunchType: "FARGATE",
        NetworkConfiguration: {
          AwsvpcConfiguration: {
            AssignPublicIp: "ENABLED",
            SecurityGroups: [{ Ref: "TaskSecurityGroup" }],
            Subnets: [{ Ref: "PublicSubnet1" }, { Ref: "PublicSubnet2" }],
          },
        },
        LoadBalancers: [{
          ContainerName: "api",
          ContainerPort: 3000,
          TargetGroupArn: { Ref: "TargetGroup" },
        }],
      },
    },

    // S3 bucket for SPA
    WebBucket: {
      Type: "AWS::S3::Bucket",
      Properties: {
        BucketEncryption: {
          ServerSideEncryptionConfiguration: [{ ServerSideEncryptionByDefault: { SSEAlgorithm: "AES256" } }],
        },
        PublicAccessBlockConfiguration: {
          BlockPublicAcls: true,
          BlockPublicPolicy: true,
          IgnorePublicAcls: true,
          RestrictPublicBuckets: true,
        },
      },
    },

    // CloudFront OAC
    CloudFrontOAC: {
      Type: "AWS::CloudFront::OriginAccessControl",
      Properties: {
        OriginAccessControlConfig: {
          Name: "nimbus-web-oac",
          OriginAccessControlOriginType: "s3",
          SigningBehavior: "always",
          SigningProtocol: "sigv4",
        },
      },
    },

    // CloudFront Distribution
    WebDistribution: {
      Type: "AWS::CloudFront::Distribution",
      Properties: {
        DistributionConfig: {
          Enabled: true,
          DefaultRootObject: "index.html",
          Origins: [{
            Id: "S3Origin",
            DomainName: { "Fn::GetAtt": ["WebBucket", "RegionalDomainName"] },
            OriginAccessControlId: { Ref: "CloudFrontOAC" },
            S3OriginConfig: { OriginAccessIdentity: "" },
          }],
          DefaultCacheBehavior: {
            TargetOriginId: "S3Origin",
            ViewerProtocolPolicy: "redirect-to-https",
            AllowedMethods: ["GET", "HEAD"],
            CachedMethods: ["GET", "HEAD"],
            ForwardedValues: { QueryString: false },
          },
          CustomErrorResponses: [
            { ErrorCode: 403, ResponseCode: 200, ResponsePagePath: "/index.html" },
            { ErrorCode: 404, ResponseCode: 200, ResponsePagePath: "/index.html" },
          ],
        },
      },
    },

    // Bucket policy for CloudFront
    WebBucketPolicy: {
      Type: "AWS::S3::BucketPolicy",
      Properties: {
        Bucket: { Ref: "WebBucket" },
        PolicyDocument: {
          Statement: [{
            Effect: "Allow",
            Principal: { Service: "cloudfront.amazonaws.com" },
            Action: "s3:GetObject",
            Resource: { "Fn::Sub": "${WebBucket.Arn}/*" },
            Condition: {
              StringEquals: {
                "AWS:SourceArn": { "Fn::Sub": "arn:aws:cloudfront::${AWS::AccountId}:distribution/${WebDistribution}" },
              },
            },
          }],
        },
      },
    },

    // CodeBuild project for building Docker images
    CodeBuildRole: {
      Type: "AWS::IAM::Role",
      Properties: {
        AssumeRolePolicyDocument: {
          Statement: [{
            Effect: "Allow",
            Principal: { Service: "codebuild.amazonaws.com" },
            Action: "sts:AssumeRole",
          }],
        },
        Policies: [{
          PolicyName: "CodeBuildPolicy",
          PolicyDocument: {
            Statement: [
              {
                Effect: "Allow",
                Action: ["ecr:*", "logs:*", "s3:*"],
                Resource: "*",
              },
              {
                Effect: "Allow",
                Action: ["ecr:GetAuthorizationToken"],
                Resource: "*",
              },
            ],
          },
        }],
      },
    },
    CodeBuildProject: {
      Type: "AWS::CodeBuild::Project",
      Properties: {
        Name: "nimbus-api-build",
        ServiceRole: { "Fn::GetAtt": ["CodeBuildRole", "Arn"] },
        Artifacts: { Type: "NO_ARTIFACTS" },
        Environment: {
          ComputeType: "BUILD_GENERAL1_SMALL",
          Image: "aws/codebuild/standard:7.0",
          Type: "LINUX_CONTAINER",
          PrivilegedMode: true,
          EnvironmentVariables: [
            { Name: "AWS_ACCOUNT_ID", Value: { Ref: "AWS::AccountId" } },
            { Name: "AWS_DEFAULT_REGION", Value: { Ref: "AWS::Region" } },
            { Name: "IMAGE_REPO_NAME", Value: "nimbus-api" },
          ],
        },
        Source: {
          Type: "GITHUB",
          Location: "https://github.com/TinesEng/nimbus-app.git",
          BuildSpec: `version: 0.2
phases:
  pre_build:
    commands:
      - aws ecr get-login-password --region $AWS_DEFAULT_REGION | docker login --username AWS --password-stdin $AWS_ACCOUNT_ID.dkr.ecr.$AWS_DEFAULT_REGION.amazonaws.com
  build:
    commands:
      - cd api
      - docker build -t $IMAGE_REPO_NAME .
      - docker tag $IMAGE_REPO_NAME:latest $AWS_ACCOUNT_ID.dkr.ecr.$AWS_DEFAULT_REGION.amazonaws.com/$IMAGE_REPO_NAME:latest
  post_build:
    commands:
      - docker push $AWS_ACCOUNT_ID.dkr.ecr.$AWS_DEFAULT_REGION.amazonaws.com/$IMAGE_REPO_NAME:latest`,
        },
      },
    },
  },
  Outputs: {
    ApiUrl: { Value: { "Fn::GetAtt": ["Alb", "DNSName"] } },
    WebUrl: { Value: { "Fn::GetAtt": ["WebDistribution", "DomainName"] } },
    EcrRepoUri: { Value: { "Fn::Sub": "${AWS::AccountId}.dkr.ecr.${AWS::Region}.amazonaws.com/nimbus-api" } },
    WebBucketName: { Value: { Ref: "WebBucket" } },
    CodeBuildProject: { Value: { Ref: "CodeBuildProject" } },
  },
};

// Deploy the stack
const templateBody = JSON.stringify(template);

async function waitForStack() {
  const maxWait = 600_000; // 10 min
  const start = Date.now();
  while (Date.now() - start < maxWait) {
    const res = await cfn.send(new DescribeStacksCommand({ StackName: STACK_NAME }));
    const status = res.Stacks?.[0]?.StackStatus;
    console.error(`Stack status: ${status}`);
    if (status?.endsWith("_COMPLETE") || status?.endsWith("_FAILED")) {
      return res.Stacks![0];
    }
    await new Promise(r => setTimeout(r, 15000));
  }
  throw new Error("Timed out waiting for stack");
}

// Check if stack exists
let stackExists = false;
try {
  const res = await cfn.send(new DescribeStacksCommand({ StackName: STACK_NAME }));
  stackExists = !!res.Stacks?.length;
} catch (e: any) {
  if (!e.message?.includes("does not exist")) throw e;
}

if (stackExists) {
  console.error("Updating existing stack...");
  try {
    await cfn.send(new UpdateStackCommand({
      StackName: STACK_NAME,
      TemplateBody: templateBody,
      Capabilities: ["CAPABILITY_IAM"],
    }));
    const stack = await waitForStack();
    const outputs: Record<string, string> = {};
    for (const out of stack.Outputs || []) {
      if (out.OutputKey && out.OutputValue) outputs[out.OutputKey] = out.OutputValue;
    }
    console.log(JSON.stringify({ status: "updated", stackStatus: stack.StackStatus, outputs }));
  } catch (e: any) {
    if (e.message?.includes("No updates are to be performed")) {
      console.error("No changes to deploy");
      const res = await cfn.send(new DescribeStacksCommand({ StackName: STACK_NAME }));
      const stack = res.Stacks![0];
      const outputs: Record<string, string> = {};
      for (const out of stack.Outputs || []) {
        if (out.OutputKey && out.OutputValue) outputs[out.OutputKey] = out.OutputValue;
      }
      console.log(JSON.stringify({ status: "no-changes", stackStatus: stack.StackStatus, outputs }));
    } else {
      throw e;
    }
  }
} else {
  console.error("Creating new stack...");
  await cfn.send(new CreateStackCommand({
    StackName: STACK_NAME,
    TemplateBody: templateBody,
    Capabilities: ["CAPABILITY_IAM"],
    OnFailure: "DELETE",
  }));
  const stack = await waitForStack();
  const outputs: Record<string, string> = {};
  for (const out of stack.Outputs || []) {
    if (out.OutputKey && out.OutputValue) outputs[out.OutputKey] = out.OutputValue;
  }
  console.log(JSON.stringify({ status: "created", stackStatus: stack.StackStatus, outputs }));
}
