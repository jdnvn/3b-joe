import {
  Card, CardContent, CardDescription, CardHeader, CardTitle,
} from "./shadcn";
import { Badge } from "./shadcn";
import { Button } from "./shadcn";
import { Separator } from "./shadcn";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "./shadcn";
import {
  Tabs, TabsContent, TabsList, TabsTrigger,
} from "./shadcn";
import {
  Alert, AlertDescription, AlertTitle,
} from "./shadcn";
import {
  Shield, ShieldAlert, ShieldCheck, ShieldX, ExternalLink,
  Globe, Clock, AlertTriangle, CheckCircle2, XCircle, Image,
} from "lucide-react";

interface AnalysisData {
  url: string;
  timestamp: string;
  urlscan: any;
  virustotal: any;
}

function parseData(): AnalysisData | null {
  try {
    return JSON.parse(window.__STDIN__);
  } catch {
    return null;
  }
}

function ThreatLevel({ malicious, suspicious, total }: { malicious: number; suspicious: number; total: number }) {
  const score = malicious + suspicious;
  let color = "text-green-600 dark:text-green-400";
  let bg = "bg-green-100 dark:bg-green-950";
  let icon = <ShieldCheck className="h-8 w-8" />;
  let label = "Clean";

  if (score > 5) {
    color = "text-red-600 dark:text-red-400";
    bg = "bg-red-100 dark:bg-red-950";
    icon = <ShieldX className="h-8 w-8" />;
    label = "Malicious";
  } else if (score > 0) {
    color = "text-amber-600 dark:text-amber-400";
    bg = "bg-amber-100 dark:bg-amber-950";
    icon = <ShieldAlert className="h-8 w-8" />;
    label = "Suspicious";
  }

  return (
    <div className={`flex items-center gap-3 rounded-lg p-4 ${bg} ${color}`}>
      {icon}
      <div>
        <p className="text-lg font-bold">{label}</p>
        <p className="text-sm opacity-80">
          {malicious} malicious / {suspicious} suspicious out of {total} engines
        </p>
      </div>
    </div>
  );
}

function URLScanSection({ data }: { data: any }) {
  if (data.status === "error") {
    return (
      <Alert variant="destructive">
        <AlertTriangle className="h-4 w-4" />
        <AlertTitle>URLScan Error</AlertTitle>
        <AlertDescription>{data.error}</AlertDescription>
      </Alert>
    );
  }

  if (data.status === "pending") {
    return (
      <Alert>
        <Clock className="h-4 w-4" />
        <AlertTitle>Scan Still Processing</AlertTitle>
        <AlertDescription>
          {data.message}{" "}
          {data.resultUrl && (
            <a href={data.resultUrl} target="_blank" rel="noopener noreferrer" className="underline font-medium">
              View on URLScan.io
            </a>
          )}
        </AlertDescription>
      </Alert>
    );
  }

  const verdicts = data.verdicts || {};
  const overall = verdicts.overall || {};
  const page = data.page || {};

  return (
    <div className="space-y-4">
      {/* Verdict */}
      <div className="flex items-center gap-3 rounded-lg border p-4">
        {overall.malicious ? (
          <ShieldX className="h-6 w-6 text-red-500" />
        ) : overall.score > 0 ? (
          <ShieldAlert className="h-6 w-6 text-amber-500" />
        ) : (
          <ShieldCheck className="h-6 w-6 text-green-500" />
        )}
        <div>
          <p className="font-semibold">
            {overall.malicious
              ? "Flagged as Malicious"
              : overall.score > 0
              ? "Potentially Suspicious"
              : "No Threats Detected"}
          </p>
          <p className="text-sm text-muted-foreground">
            Score: {overall.score ?? "N/A"} | 
            {overall.categories?.length > 0
              ? ` Categories: ${overall.categories.join(", ")}`
              : " No specific categories flagged"}
          </p>
        </div>
      </div>

      {/* Page Info */}
      {page.domain && (
        <div className="grid grid-cols-2 gap-3 text-sm">
          <div className="rounded-lg border p-3">
            <p className="text-muted-foreground text-xs mb-1">Domain</p>
            <p className="font-medium">{page.domain}</p>
          </div>
          <div className="rounded-lg border p-3">
            <p className="text-muted-foreground text-xs mb-1">IP Address</p>
            <p className="font-medium">{page.ip || "N/A"}</p>
          </div>
          <div className="rounded-lg border p-3">
            <p className="text-muted-foreground text-xs mb-1">Server</p>
            <p className="font-medium">{page.server || "N/A"}</p>
          </div>
          <div className="rounded-lg border p-3">
            <p className="text-muted-foreground text-xs mb-1">Country</p>
            <p className="font-medium">{page.country || "N/A"}</p>
          </div>
          {page.title && (
            <div className="rounded-lg border p-3 col-span-2">
              <p className="text-muted-foreground text-xs mb-1">Page Title</p>
              <p className="font-medium truncate">{page.title}</p>
            </div>
          )}
        </div>
      )}

      {/* Screenshot */}
      {data.screenshotUrl && (
        <div className="space-y-2">
          <p className="text-sm font-medium flex items-center gap-1.5">
            <Image className="h-4 w-4" /> Page Screenshot
          </p>
          <div className="rounded-lg border overflow-hidden">
            <img
              src={data.screenshotUrl}
              alt="Page screenshot"
              className="w-full"
              onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }}
            />
          </div>
        </div>
      )}

      {/* Links */}
      <div className="flex gap-2">
        {data.resultUrl && (
          <Button variant="outline" size="sm" asChild>
            <a href={data.resultUrl} target="_blank" rel="noopener noreferrer">
              <ExternalLink className="h-3.5 w-3.5 mr-1.5" />
              Full Report on URLScan.io
            </a>
          </Button>
        )}
      </div>
    </div>
  );
}

function VirusTotalSection({ data }: { data: any }) {
  if (data.status === "error") {
    return (
      <Alert variant="destructive">
        <AlertTriangle className="h-4 w-4" />
        <AlertTitle>VirusTotal Error</AlertTitle>
        <AlertDescription>{data.error}</AlertDescription>
      </Alert>
    );
  }

  if (data.status === "pending") {
    return (
      <Alert>
        <Clock className="h-4 w-4" />
        <AlertTitle>Analysis Still Processing</AlertTitle>
        <AlertDescription>{data.message}</AlertDescription>
      </Alert>
    );
  }

  const stats = data.stats || {};
  const results = data.results || {};
  const urlReport = data.urlReport;
  const total = Object.values(stats).reduce((a: number, b: any) => a + (Number(b) || 0), 0) as number;

  // Get the engines that detected something
  const detections = Object.values(results).filter(
    (r: any) => r.category === "malicious" || r.category === "suspicious"
  );

  return (
    <div className="space-y-4">
      {/* Overall threat level */}
      <ThreatLevel
        malicious={stats.malicious || 0}
        suspicious={stats.suspicious || 0}
        total={total}
      />

      {/* Stats breakdown */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <StatBox label="Malicious" value={stats.malicious || 0} variant="red" />
        <StatBox label="Suspicious" value={stats.suspicious || 0} variant="amber" />
        <StatBox label="Harmless" value={stats.harmless || 0} variant="green" />
        <StatBox label="Undetected" value={stats.undetected || 0} variant="gray" />
      </div>

      {/* URL Report info */}
      {urlReport && (
        <div className="grid grid-cols-2 gap-3 text-sm">
          {urlReport.last_http_response_code && (
            <div className="rounded-lg border p-3">
              <p className="text-muted-foreground text-xs mb-1">HTTP Response</p>
              <p className="font-medium">{urlReport.last_http_response_code}</p>
            </div>
          )}
          {urlReport.last_final_url && urlReport.last_final_url !== data.url && (
            <div className="rounded-lg border p-3 col-span-2">
              <p className="text-muted-foreground text-xs mb-1">Final URL (after redirects)</p>
              <p className="font-medium truncate">{urlReport.last_final_url}</p>
            </div>
          )}
          {urlReport.reputation !== undefined && (
            <div className="rounded-lg border p-3">
              <p className="text-muted-foreground text-xs mb-1">Reputation</p>
              <p className="font-medium">{urlReport.reputation}</p>
            </div>
          )}
          {urlReport.categories && Object.keys(urlReport.categories).length > 0 && (
            <div className="rounded-lg border p-3 col-span-2">
              <p className="text-muted-foreground text-xs mb-1">Categories</p>
              <div className="flex flex-wrap gap-1 mt-1">
                {Object.entries(urlReport.categories).map(([engine, cat]: [string, any]) => (
                  <Badge key={engine} variant="secondary" className="text-xs">
                    {cat}
                  </Badge>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Detection details */}
      {detections.length > 0 && (
        <div className="space-y-2">
          <p className="text-sm font-medium text-destructive">
            Detections ({detections.length})
          </p>
          <div className="rounded-lg border overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Engine</TableHead>
                  <TableHead>Category</TableHead>
                  <TableHead>Result</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {detections.map((r: any) => (
                  <TableRow key={r.engine_name}>
                    <TableCell className="font-medium">{r.engine_name}</TableCell>
                    <TableCell>
                      <Badge
                        variant={r.category === "malicious" ? "destructive" : "secondary"}
                      >
                        {r.category}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-sm">{r.result || ""}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </div>
      )}

      {/* Link */}
      {data.vtUrl && (
        <Button variant="outline" size="sm" asChild>
          <a href={data.vtUrl} target="_blank" rel="noopener noreferrer">
            <ExternalLink className="h-3.5 w-3.5 mr-1.5" />
            Full Report on VirusTotal
          </a>
        </Button>
      )}
    </div>
  );
}

function StatBox({ label, value, variant }: { label: string; value: number; variant: string }) {
  const colors: Record<string, string> = {
    red: "text-red-600 dark:text-red-400",
    amber: "text-amber-600 dark:text-amber-400",
    green: "text-green-600 dark:text-green-400",
    gray: "text-muted-foreground",
  };

  return (
    <div className="rounded-lg border p-3 text-center">
      <p className={`text-2xl font-bold ${colors[variant]}`}>{value}</p>
      <p className="text-xs text-muted-foreground">{label}</p>
    </div>
  );
}

export default function App() {
  const data = parseData();

  if (!data) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-4">
        <Alert variant="destructive">
          <AlertTriangle className="h-4 w-4" />
          <AlertTitle>Error</AlertTitle>
          <AlertDescription>Failed to load analysis results.</AlertDescription>
        </Alert>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background p-4 sm:p-8">
      <div className="max-w-4xl mx-auto space-y-6">
        {/* Header */}
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <Shield className="h-6 w-6 text-primary" />
            <h1 className="text-xl font-bold tracking-tight text-foreground">
              URL Threat Analysis Report
            </h1>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            <Globe className="h-4 w-4" />
            <code className="rounded bg-muted px-2 py-0.5 text-xs break-all">
              {data.url}
            </code>
            <span className="text-xs">"</span>
            <span className="flex items-center gap-1 text-xs">
              <Clock className="h-3 w-3" />
              {new Date(data.timestamp).toLocaleString()}
            </span>
          </div>
        </div>

        <Separator />

        {/* Tabbed results */}
        <Tabs defaultValue="virustotal">
          <TabsList className="w-full grid grid-cols-2">
            <TabsTrigger value="virustotal" className="gap-1.5">
              <Shield className="h-4 w-4" />
              VirusTotal
            </TabsTrigger>
            <TabsTrigger value="urlscan" className="gap-1.5">
              <Search className="h-4 w-4" />
              URLScan.io
            </TabsTrigger>
          </TabsList>

          <TabsContent value="virustotal" className="mt-4">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">VirusTotal Analysis</CardTitle>
                <CardDescription>
                  Scanned against 70+ antivirus engines and URL blocklists
                </CardDescription>
              </CardHeader>
              <CardContent>
                <VirusTotalSection data={data.virustotal} />
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="urlscan" className="mt-4">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">URLScan.io Analysis</CardTitle>
                <CardDescription>
                  Live page scan with screenshot, DOM analysis, and network inspection
                </CardDescription>
              </CardHeader>
              <CardContent>
                <URLScanSection data={data.urlscan} />
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}
