import { useState } from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle, Button } from './shadcn'
import { ExternalLink, CheckCircle2, Circle } from 'lucide-react'

interface Step {
  id: string
  title: string
  description: string
  details: string[]
  links?: { label: string; url: string }[]
}

const steps: Step[] = [
  {
    id: 'aws-account',
    title: '1. Create AWS Free Tier Account',
    description: 'Sign up for an AWS account to access free-tier services.',
    details: [
      'Go to aws.amazon.com and click "Create an AWS Account"',
      'Enter email, password, and account name',
      'Choose "Personal" account type',
      'Enter payment info (required but won\'t be charged for free tier usage)',
      'Complete identity verification via phone',
      'Select the "Basic Support - Free" plan',
    ],
    links: [
      { label: 'AWS Signup', url: 'https://aws.amazon.com/free/' },
      { label: 'Free Tier Details', url: 'https://aws.amazon.com/free/?all-free-tier' },
    ],
  },
  {
    id: 'billing-alert',
    title: '2. Set Up Billing Alerts',
    description: 'Get notified before you accidentally spend money.',
    details: [
      'Go to AWS Console → Billing → Budgets',
      'Click "Create a budget" → "Zero spend budget"',
      'This alerts you the moment any charge appears',
      'Also create a custom budget at $5/month as a safety net',
    ],
    links: [
      { label: 'AWS Budgets Console', url: 'https://us-east-1.console.aws.amazon.com/billing/home#/budgets' },
    ],
  },
  {
    id: 'cli-setup',
    title: '3. Install & Configure AWS CLI',
    description: 'Set up CLI access for CDK deployments.',
    details: [
      'Install AWS CLI v2: brew install awscli (Mac) or download from AWS',
      'Create an IAM user with AdministratorAccess (for CDK)',
      'Run: aws configure',
      'Enter Access Key ID, Secret Access Key, region: us-east-1, output: json',
      'Verify with: aws sts get-caller-identity',
    ],
    links: [
      { label: 'Install CLI', url: 'https://docs.aws.amazon.com/cli/latest/userguide/getting-started-install.html' },
      { label: 'IAM Console', url: 'https://us-east-1.console.aws.amazon.com/iam/home#/users' },
    ],
  },
  {
    id: 'github-repo',
    title: '4. Create GitHub Repository',
    description: 'Create a private repo for the app source code.',
    details: [
      'Go to github.com/new',
      'Name it something like "my-nextjs-app"',
      'Set to Private',
      'Don\'t initialize with README (we\'ll push our own)',
      'Copy the repo URL for later',
    ],
    links: [
      { label: 'Create Repo', url: 'https://github.com/new' },
    ],
  },
  {
    id: 'cdk-bootstrap',
    title: '5. Bootstrap CDK',
    description: 'One-time setup to allow CDK deployments in your account.',
    details: [
      'Install CDK: npm install -g aws-cdk',
      'Run: cdk bootstrap aws://ACCOUNT_ID/us-east-1',
      'Find your account ID with: aws sts get-caller-identity --query Account --output text',
      'This creates an S3 bucket and IAM roles CDK needs',
    ],
    links: [
      { label: 'CDK Getting Started', url: 'https://docs.aws.amazon.com/cdk/v2/guide/getting_started.html' },
    ],
  },
]

export default function App() {
  const [completed, setCompleted] = useState<Set<string>>(new Set())

  const toggle = (id: string) => {
    setCompleted(prev => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const progress = Math.round((completed.size / steps.length) * 100)

  return (
    <div className="min-h-screen bg-background p-6 max-w-3xl mx-auto">
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-foreground">AWS Setup Guide</h1>
        <p className="text-muted-foreground mt-1">
          Next.js on ECS Fargate · us-east-1
        </p>
        <div className="mt-4 h-2 rounded-full bg-muted overflow-hidden">
          <div
            className="h-full bg-primary transition-all duration-300"
            style={{ width: `${progress}%` }}
          />
        </div>
        <p className="text-sm text-muted-foreground mt-1">{completed.size}/{steps.length} completed</p>
      </div>

      <div className="space-y-4">
        {steps.map(step => (
          <Card key={step.id} className={completed.has(step.id) ? 'opacity-60' : ''}>
            <CardHeader className="cursor-pointer" onClick={() => toggle(step.id)}>
              <div className="flex items-start gap-3">
                {completed.has(step.id) ? (
                  <CheckCircle2 className="h-5 w-5 text-primary mt-0.5 shrink-0" />
                ) : (
                  <Circle className="h-5 w-5 text-muted-foreground mt-0.5 shrink-0" />
                )}
                <div>
                  <CardTitle className="text-base">{step.title}</CardTitle>
                  <CardDescription>{step.description}</CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent className="pl-11">
              <ol className="list-decimal list-inside space-y-1 text-sm text-foreground">
                {step.details.map((d, i) => (
                  <li key={i}>{d}</li>
                ))}
              </ol>
              {step.links && (
                <div className="flex flex-wrap gap-2 mt-3">
                  {step.links.map(link => (
                    <Button key={link.url} variant="outline" size="sm" asChild>
                      <a href={link.url} target="_blank" rel="noopener noreferrer">
                        <ExternalLink className="h-3 w-3 mr-1" />
                        {link.label}
                      </a>
                    </Button>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  )
}
