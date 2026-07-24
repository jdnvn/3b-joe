import { Button } from "./shadcn";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "./shadcn";
import { Alert, AlertDescription, AlertTitle } from "./shadcn";
import { CheckCircle, AlertCircle, ExternalLink, ArrowLeft } from "lucide-react";

function App() {
  const data = JSON.parse(window.__STDIN__ || "{}");
  const isError = data.error;

  if (isError) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-4">
        <Card className="w-full max-w-lg">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-destructive">
              <AlertCircle className="h-5 w-5" />
              Creation Failed
            </CardTitle>
            <CardDescription>
              Something went wrong while creating your workflow.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <Alert variant="destructive">
              <AlertCircle className="h-4 w-4" />
              <AlertTitle>Error {data.status}</AlertTitle>
              <AlertDescription>{data.message}</AlertDescription>
            </Alert>
            <Button variant="outline" className="w-full" asChild>
              <a href="javascript:history.back()">
                <ArrowLeft className="h-4 w-4 mr-2" />
                Go Back
              </a>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  const workflowUrl = `https://original.3b.run/${data.id}`;

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <Card className="w-full max-w-lg">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-green-600 dark:text-green-400">
            <CheckCircle className="h-5 w-5" />
            Workflow Created!
          </CardTitle>
          <CardDescription>
            Your workflow is being built from your prompt. The AI is working on
            it in the background.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="rounded-md border p-4 space-y-3">
            <div className="space-y-1">
              <p className="text-sm font-medium text-muted-foreground">
                Workflow ID
              </p>
              <p className="text-sm font-mono">{data.id}</p>
            </div>
            {data.name && (
              <div className="space-y-1">
                <p className="text-sm font-medium text-muted-foreground">
                  Name
                </p>
                <p className="text-sm">{data.name}</p>
              </div>
            )}
            <div className="space-y-1">
              <p className="text-sm font-medium text-muted-foreground">
                Prompt
              </p>
              <p className="text-sm">{data.prompt}</p>
            </div>
            <div className="space-y-1">
              <p className="text-sm font-medium text-muted-foreground">
                Branch
              </p>
              <p className="text-sm font-mono">{data.branch_id}</p>
            </div>
          </div>

          <div className="flex gap-2">
            <Button className="flex-1" asChild>
              <a href={workflowUrl} target="_blank" rel="noopener noreferrer">
                <ExternalLink className="h-4 w-4 mr-2" />
                Open Workflow
              </a>
            </Button>
            <Button variant="outline" className="flex-1" asChild>
              <a href="javascript:history.back()">
                <ArrowLeft className="h-4 w-4 mr-2" />
                Create Another
              </a>
            </Button>
          </div>

          <p className="text-xs text-muted-foreground text-center">
            The AI is building your workflow in the background. Check the chat in
            your workflow to follow progress.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}

export default App;
