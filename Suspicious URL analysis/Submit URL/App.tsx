import { useState } from "react";
import {
  Card, CardContent, CardDescription, CardHeader, CardTitle,
} from "./shadcn";
import { Button } from "./shadcn";
import { Input } from "./shadcn";
import { Badge } from "./shadcn";
import {
  Field, FieldLabel, FieldDescription,
} from "./shadcn";
import { Spinner } from "./shadcn";
import { Shield, Search, AlertTriangle } from "lucide-react";

export default function App() {
  const [url, setUrl] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const analyzePath = window.__CONTINUATION_PATHS__[0];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (!url.trim()) {
      setError("Please enter a URL to analyze.");
      return;
    }

    try {
      new URL(url.trim().startsWith("http") ? url.trim() : `https://${url.trim()}`);
    } catch {
      setError("Please enter a valid URL (e.g. https://example.com).");
      return;
    }

    setLoading(true);

    try {
      const res = await fetch(analyzePath, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: url.trim() }),
      });

      if (!res.ok) {
        const text = await res.text();
        throw new Error(text || `Error ${res.status}`);
      }
    } catch (err: any) {
      setError(err.message || "Something went wrong.");
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <div className="w-full max-w-lg space-y-6">
        <div className="text-center space-y-2">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-full bg-primary/10 mb-2">
            <Shield className="h-7 w-7 text-primary" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            URL Threat Analyzer
          </h1>
          <p className="text-muted-foreground text-sm">
            Submit a suspicious URL to scan it against URLScan.io and VirusTotal
          </p>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Analyze a URL</CardTitle>
            <CardDescription>
              Enter a URL below to check it for phishing, malware, and other threats.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4">
              <Field>
                <FieldLabel htmlFor="url">Suspicious URL</FieldLabel>
                <Input
                  id="url"
                  type="text"
                  placeholder="https://suspicious-site.example.com/login"
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  disabled={loading}
                />
                <FieldDescription>
                  The full URL including protocol (https://)
                </FieldDescription>
              </Field>

              {error && (
                <div className="flex items-center gap-2 text-sm text-destructive">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  {error}
                </div>
              )}

              <Button type="submit" className="w-full" disabled={loading}>
                {loading ? (
                  <>
                    <Spinner className="mr-2 h-4 w-4" />
                    Scanning — this may take up to 30 seconds...
                  </>
                ) : (
                  <>
                    <Search className="mr-2 h-4 w-4" />
                    Scan URL
                  </>
                )}
              </Button>
            </form>
          </CardContent>
        </Card>

        <div className="flex items-center justify-center gap-2 text-xs text-muted-foreground">
          <span>Powered by</span>
          <Badge variant="secondary">URLScan.io</Badge>
          <Badge variant="secondary">VirusTotal</Badge>
        </div>
      </div>
    </div>
  );
}
