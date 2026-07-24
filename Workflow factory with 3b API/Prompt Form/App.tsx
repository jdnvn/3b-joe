import { Button } from "./shadcn";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "./shadcn";
import {
  Field,
  FieldLabel,
  FieldDescription,
} from "./shadcn";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "./shadcn";
import { Textarea } from "./shadcn";
import { Sparkles } from "lucide-react";

function App() {
  const spaces: Array<{ id: string; name: string }> = JSON.parse(
    window.__STDIN__ || "[]"
  );
  const continuationPath = window.__CONTINUATION_PATHS__[0];

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <Card className="w-full max-w-lg">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Sparkles className="h-5 w-5" />
            Workflow Factory
          </CardTitle>
          <CardDescription>
            Describe what you want your workflow to do, and we'll build it for
            you.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form method="POST" action={continuationPath} className="space-y-6">
            <Field>
              <FieldLabel htmlFor="space_id">Space</FieldLabel>
              <Select name="space_id" required>
                <SelectTrigger id="space_id">
                  <SelectValue placeholder="Select a space" />
                </SelectTrigger>
                <SelectContent>
                  {spaces.map((space) => (
                    <SelectItem key={space.id} value={space.id}>
                      {space.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <FieldDescription>
                The space where the workflow will be created.
              </FieldDescription>
            </Field>

            <Field>
              <FieldLabel htmlFor="prompt">Prompt</FieldLabel>
              <Textarea
                id="prompt"
                name="prompt"
                placeholder="e.g. Build a workflow that monitors a GitHub repo for new issues and posts a summary to Slack every morning"
                rows={5}
                required
              />
              <FieldDescription>
                Describe the workflow you want to create. Be specific about
                triggers, data sources, and actions.
              </FieldDescription>
            </Field>

            <Field>
              <FieldLabel htmlFor="name">Name (optional)</FieldLabel>
              <input
                id="name"
                name="name"
                type="text"
                placeholder="My awesome workflow"
                className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm transition-colors placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              />
              <FieldDescription>
                Optional name. Auto-generated from the prompt if left blank.
              </FieldDescription>
            </Field>

            <Button type="submit" className="w-full">
              <Sparkles className="h-4 w-4 mr-2" />
              Create Workflow
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}

export default App;
