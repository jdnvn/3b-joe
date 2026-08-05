import { useState } from "react";
import { Button } from "./shadcn";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "./shadcn";
import { Field, FieldLabel, FieldDescription } from "./shadcn";
import { InputGroup, InputGroupInput, InputGroupAddon } from "./shadcn";
import { Shield, Search, AlertTriangle, ExternalLink } from "lucide-react";

export default function App() {
  const continuationPaths = window.__CONTINUATION_PATHS__ ?? [];
 console.log("Submit URL component mounted", { continuationPaths: window.__CONTINUATION_PATHS__, stdin: window.__STDIN__ });
  const analyzeUrl = continuationPaths[0] ?? "#";
  const [url, setUrl] = useState("");
  const [submitting, setSubmitting] = useState(false);

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <div className="w-full max-w-xl space-y-6">
        <div className="text-center space-y-2">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-primary/10 mb-2">
            <Shield className="h-8 w-8 text-primary" />
          </div>
          <h1 className="text-3xl font-bold tracking-tight text-foreground">
            URL Threat Analyzer
          </h1>
          <p className="text-muted-foreground text-lg">
            Scan suspicious URLs with URLScan.io and VirusTotal
          </p>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Search className="h-5 w-5" />
              Submit URL for Analysis
            </CardTitle>
            <CardDescription>
              Enter a URL to scan for threats, phishing, malware, and other security issues.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form
              method="POST"
              action={analyzeUrl}
              onSubmit={() => setSubmitting(true)}
            >
              <div className="space-y-4">
                <Field>
                  <FieldLabel htmlFor="url">Suspicious URL</FieldLabel>
                  <InputGroup>
                    <InputGroupAddon align="inline-start">
                      <ExternalLink className="h-4 w-4 text-muted-foreground" />
                    </InputGroupAddon>
                    <InputGroupInput
                      id="url"
                      name="url"
                      type="url"
                      placeholder="https://example.com/suspicious-page"
                      required
                      value={url}
                      onChange={(e) => setUrl(e.target.value)}
                    />
                  </InputGroup>
                  <FieldDescription>
                    Paste the full URL including the protocol (http:// or https://)
                  </FieldDescription>
                </Field>

                <Button
                  type="submit"
                  className="w-full"
                  size="lg"
                  disabled={submitting || !url}
                >
                  {submitting ? (
                    <>Analyzing...</>
                  ) : (
                    <>
                      <AlertTriangle className="h-4 w-4 mr-2" />
                      Analyze URL
                    </>
                  )}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        <p className="text-xs text-center text-muted-foreground">
          URLs are submitted to URLScan.io (public scan) and VirusTotal for analysis.
        </p>
      </div>
    </div>
  );
}
