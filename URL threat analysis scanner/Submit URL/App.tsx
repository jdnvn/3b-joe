import { useState } from "react";
import { Button } from "./shadcn";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "./shadcn";
import { Field, FieldLabel, FieldDescription } from "./shadcn";
import { InputGroup, InputGroupInput, InputGroupAddon } from "./shadcn";
import { Shield, Search, AlertTriangle, Globe } from "lucide-react";

export default function App() {
  const continuationPath = window.__CONTINUATION_PATHS__?.[0];
  const [url, setUrl] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    if (!url.trim()) {
      e.preventDefault();
      return;
    }
    setSubmitting(true);
  };

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <div className="w-full max-w-xl space-y-6">
        <div className="text-center space-y-2">
          <div className="flex justify-center">
            <div className="rounded-full bg-primary/10 p-3">
              <Shield className="h-8 w-8 text-primary" />
            </div>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">URL Threat Analyzer</h1>
          <p className="text-muted-foreground text-sm">
            Submit a suspicious URL to scan it with URLScan.io and VirusTotal
          </p>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Analyze a URL</CardTitle>
            <CardDescription>
              Enter the full URL including the protocol (e.g. https://)
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form method="POST" action={continuationPath} onSubmit={handleSubmit}>
              <div className="space-y-4">
                <Field>
                  <FieldLabel htmlFor="url">Suspicious URL</FieldLabel>
                  <InputGroup>
                    <InputGroupAddon align="inline-start">
                      <Globe className="h-4 w-4" />
                    </InputGroupAddon>
                    <InputGroupInput
                      id="url"
                      name="url"
                      type="url"
                      placeholder="https://example.com/suspicious-page"
                      value={url}
                      onChange={(e) => setUrl(e.target.value)}
                      required
                    />
                  </InputGroup>
                  <FieldDescription>
                    The URL will be scanned publicly on both platforms
                  </FieldDescription>
                </Field>

                <Button type="submit" className="w-full" disabled={submitting || !url.trim()}>
                  {submitting ? (
                    <>Submitting for analysis...</>
                  ) : (
                    <>
                      <Search className="mr-2 h-4 w-4" />
                      Scan URL
                    </>
                  )}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        <div className="flex items-start gap-2 rounded-lg border border-border bg-muted/50 p-3 text-xs text-muted-foreground">
          <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" />
          <p>
            Scans are submitted publicly. Do not submit URLs containing sensitive
            personal information, credentials, or internal resources.
          </p>
        </div>
      </div>
    </div>
  );
}
