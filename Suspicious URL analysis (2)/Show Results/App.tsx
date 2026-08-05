import { useMemo } from "react";
import {
  Card, CardContent, CardDescription, CardHeader, CardTitle,
} from "./shadcn";
import { Badge } from "./shadcn";
import { Button } from "./shadcn";
import { Separator } from "./shadcn";
import {
  Item, ItemContent, ItemDescription, ItemMedia, ItemTitle,
  ItemGroup, ItemSeparator,
} from "./shadcn";
import {
  Shield, ShieldAlert, ShieldCheck, ShieldX,
  ExternalLink, Globe, AlertTriangle, CheckCircle2,
  XCircle, Clock, ArrowLeft, Eye,
} from "lucide-react";

interface AnalysisData {
  analyzedUrl: string;
  analyzedAt: string;
  urlscan: any;
  virustotal: any;
}

function getThreatLevel(data: AnalysisData): {
  level: "safe" | "suspicious" | "malicious" | "unknown";
  label: string;
} {
  const vtStats = data.virustotal?.stats || data.virustotal?.urlReport?.lastAnalysisStats;
  const urlscanVerdicts = data.urlscan?.verdicts;

  let maliciousCount = 0;
  let suspiciousCount = 0;

  if (vtStats) {
    maliciousCount += vtStats.malicious || 0;
    suspiciousCount += vtStats.suspicious || 0;
  }

  if (urlscanVerdicts?.overall?.malicious) maliciousCount += 10;

  if (maliciousCount > 3) return { level: "malicious", label: "Malicious" };
  if (maliciousCount > 0 || suspiciousCount > 0)
    return { level: "suspicious", label: "Suspicious" };
  if (vtStats || urlscanVerdicts) return { level: "safe", label: "Clean" };
  return { level: "unknown", label: "Unknown" };
}

function ThreatBadge({ level, label }: { level: string; label: string }) {
  const config: Record<string, { variant: any; icon: any; className: string }> = {
    safe: { variant: "outline", icon: ShieldCheck, className: "border-green-500 text-green-600 bg-green-50 dark:bg-green-950" },
    suspicious: { variant: "outline", icon: ShieldAlert, className: "border-amber-500 text-amber-600 bg-amber-50 dark:bg-amber-950" },
    malicious: { variant: "outline", icon: ShieldX, className: "border-red-500 text-red-600 bg-red-50 dark:bg-red-950" },
    unknown: { variant: "outline", icon: Shield, className: "border-muted-foreground text-muted-foreground" },
  };
  const c = config[level] || config.unknown;
  const Icon = c.icon;
  return (
    <Badge variant={c.variant} className={`${c.className} text-sm px-3 py-1 gap-1.5`}>
      <Icon className="h-4 w-4" />
      {label}
    </Badge>
  );
}

function VtDetectionBar({ stats }: { stats: any }) {
  if (!stats) return null;
  const { malicious = 0, suspicious = 0, undetected = 0, harmless = 0, timeout = 0 } = stats;
  const total = malicious + suspicious + undetected + harmless + timeout;
  if (total === 0) return null;
  const flagged = malicious + suspicious;

  return (
    <div className="space-y-2">
      <div className="flex justify-between text-sm">
        <span className="text-muted-foreground">Detection ratio</span>
        <span className="font-semibold">
          <span className={flagged > 0 ? "text-red-600" : "text-green-600"}>
            {flagged}
          </span>
          <span className="text-muted-foreground"> / {total} engines</span>
        </span>
      </div>
      <div className="w-full h-2.5 rounded-full bg-muted overflow-hidden flex">
        {malicious > 0 && (
          <div
            className="h-full bg-red-500"
            style={{ width: `${(malicious / total) * 100}%` }}
          />
        )}
        {suspicious > 0 && (
          <div
            className="h-full bg-amber-500"
            style={{ width: `${(suspicious / total) * 100}%` }}
          />
        )}
        {harmless > 0 && (
          <div
            className="h-full bg-green-500"
            style={{ width: `${(harmless / total) * 100}%` }}
          />
        )}
        <div className="h-full bg-muted flex-1" />
      </div>
      <div className="flex gap-4 text-xs text-muted-foreground flex-wrap">
        {malicious > 0 && (
          <span className="flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-red-500" /> Malicious: {malicious}
          </span>
        )}
        {suspicious > 0 && (
          <span className="flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-amber-500" /> Suspicious: {suspicious}
          </span>
        )}
        <span className="flex items-center gap-1">
          <span className="w-2 h-2 rounded-full bg-green-500" /> Clean: {harmless}
        </span>
        <span className="flex items-center gap-1">
          <span className="w-2 h-2 rounded-full bg-muted-foreground/40" /> Undetected: {undetected}
        </span>
      </div>
    </div>
  );
}

function VtFlaggedEngines({ results }: { results: any }) {
  if (!results) return null;
  const flagged = Object.entries(results)
    .filter(([, v]: [string, any]) => v.category === "malicious" || v.category === "suspicious")
    .map(([engine, v]: [string, any]) => ({ engine, category: v.category, result: v.result }));

  if (flagged.length === 0) return null;

  return (
    <div className="space-y-2">
      <h4 className="text-sm font-medium text-foreground">Flagged by</h4>
      <ItemGroup>
        {flagged.map((f, i) => (
          <div key={f.engine}>
            {i > 0 && <ItemSeparator />}
            <Item size="sm">
              <ItemMedia>
                {f.category === "malicious" ? (
                  <XCircle className="h-4 w-4 text-red-500" />
                ) : (
                  <AlertTriangle className="h-4 w-4 text-amber-500" />
                )}
              </ItemMedia>
              <ItemContent>
                <ItemTitle>{f.engine}</ItemTitle>
                <ItemDescription>{f.result || f.category}</ItemDescription>
              </ItemContent>
            </Item>
          </div>
        ))}
      </ItemGroup>
    </div>
  );
}

export default function App() {
  const data = useMemo<AnalysisData | null>(() => {
    try {
      return JSON.parse(window.__STDIN__ || "null");
    } catch {
      return null;
    }
  }, []);

  const continuationPaths = window.__CONTINUATION_PATHS__ ?? [];

  if (!data) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-4">
        <Card className="max-w-md w-full">
          <CardHeader>
            <CardTitle>No Results</CardTitle>
            <CardDescription>No analysis data was received.</CardDescription>
          </CardHeader>
        </Card>
      </div>
    );
  }

  const threat = getThreatLevel(data);
  const vtStats = data.virustotal?.stats || data.virustotal?.urlReport?.lastAnalysisStats;

  return (
    <div className="min-h-screen bg-background p-4 md:p-8">
      <div className="max-w-3xl mx-auto space-y-6">
        {/* Header */}
        <div className="space-y-4">
          <div className="flex items-start justify-between flex-wrap gap-4">
            <div className="space-y-1 min-w-0 flex-1">
              <h1 className="text-2xl font-bold tracking-tight text-foreground">
                Analysis Results
              </h1>
              <p className="text-sm text-muted-foreground break-all font-mono">
                {data.analyzedUrl}
              </p>
              <p className="text-xs text-muted-foreground">
                Scanned {new Date(data.analyzedAt).toLocaleString()}
              </p>
            </div>
            <ThreatBadge level={threat.level} label={threat.label} />
          </div>
        </div>

        {/* VirusTotal Card */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <Shield className="h-5 w-5" />
                  VirusTotal
                </CardTitle>
                <CardDescription>
                  Multi-engine URL analysis
                </CardDescription>
              </div>
              {data.virustotal?.reportUrl && (
                <Button variant="outline" size="sm" asChild>
                  <a
                    href={data.virustotal.reportUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Full Report
                    <ExternalLink className="h-3.5 w-3.5 ml-1.5" />
                  </a>
                </Button>
              )}
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            {data.virustotal?.error ? (
              <div className="flex items-center gap-2 text-sm text-destructive">
                <XCircle className="h-4 w-4" />
                Error: {data.virustotal.error}
              </div>
            ) : data.virustotal?.pending ? (
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Clock className="h-4 w-4" />
                Analysis still in progress  check the full report for results.
              </div>
            ) : (
              <>
                <VtDetectionBar stats={vtStats} />
                <VtFlaggedEngines results={data.virustotal?.results} />
                {data.virustotal?.urlReport?.categories &&
                  Object.keys(data.virustotal.urlReport.categories).length > 0 && (
                    <div className="space-y-2">
                      <h4 className="text-sm font-medium text-foreground">
                        Categories
                      </h4>
                      <div className="flex flex-wrap gap-1.5">
                        {Object.entries(data.virustotal.urlReport.categories).map(
                          ([source, cat]: [string, any]) => (
                            <Badge key={source} variant="secondary" className="text-xs">
                              {cat}
                            </Badge>
                          )
                        )}
                      </div>
                    </div>
                  )}
              </>
            )}
          </CardContent>
        </Card>

        {/* URLScan Card */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <Eye className="h-5 w-5" />
                  URLScan.io
                </CardTitle>
                <CardDescription>
                  Website screenshot and behavior analysis
                </CardDescription>
              </div>
              {data.urlscan?.reportUrl && (
                <Button variant="outline" size="sm" asChild>
                  <a
                    href={data.urlscan.reportUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Full Report
                    <ExternalLink className="h-3.5 w-3.5 ml-1.5" />
                  </a>
                </Button>
              )}
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            {data.urlscan?.error ? (
              <div className="flex items-center gap-2 text-sm text-destructive">
                <XCircle className="h-4 w-4" />
                Error: {data.urlscan.error}
              </div>
            ) : data.urlscan?.pending ? (
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Clock className="h-4 w-4" />
                Scan still in progress  check the full report for results.
              </div>
            ) : (
              <>
                {/* Page info */}
                {data.urlscan?.page && (
                  <ItemGroup>
                    <Item size="sm">
                      <ItemMedia>
                        <Globe className="h-4 w-4 text-muted-foreground" />
                      </ItemMedia>
                      <ItemContent>
                        <ItemTitle>{data.urlscan.page.domain}</ItemTitle>
                        <ItemDescription>
                          {data.urlscan.page.server || "Unknown server"} �{" "}
                          {data.urlscan.page.ip || "Unknown IP"} �{" "}
                          {data.urlscan.page.country || "Unknown country"}
                        </ItemDescription>
                      </ItemContent>
                    </Item>
                    {data.urlscan.page.title && (
                      <>
                        <ItemSeparator />
                        <Item size="sm">
                          <ItemContent>
                            <ItemTitle>Page Title</ItemTitle>
                            <ItemDescription>
                              {data.urlscan.page.title}
                            </ItemDescription>
                          </ItemContent>
                        </Item>
                      </>
                    )}
                  </ItemGroup>
                )}

                {/* Verdicts */}
                {data.urlscan?.verdicts?.overall && (
                  <div className="space-y-2">
                    <h4 className="text-sm font-medium text-foreground">Verdict</h4>
                    <div className="flex items-center gap-2">
                      {data.urlscan.verdicts.overall.malicious ? (
                        <Badge
                          variant="outline"
                          className="border-red-500 text-red-600 bg-red-50 dark:bg-red-950 gap-1"
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          Malicious
                        </Badge>
                      ) : (
                        <Badge
                          variant="outline"
                          className="border-green-500 text-green-600 bg-green-50 dark:bg-green-950 gap-1"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          No threats detected
                        </Badge>
                      )}
                      {data.urlscan.verdicts.overall.score !== undefined && (
                        <span className="text-xs text-muted-foreground">
                          Score: {data.urlscan.verdicts.overall.score}
                        </span>
                      )}
                    </div>
                    {data.urlscan.verdicts.overall.tags?.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 mt-1">
                        {data.urlscan.verdicts.overall.tags.map((tag: string) => (
                          <Badge key={tag} variant="secondary" className="text-xs">
                            {tag}
                          </Badge>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* Screenshot */}
                {data.urlscan?.screenshotUrl && (
                  <div className="space-y-2">
                    <h4 className="text-sm font-medium text-foreground">
                      Screenshot
                    </h4>
                    <div className="rounded-lg border overflow-hidden">
                      <img
                        src={data.urlscan.screenshotUrl}
                        alt="Page screenshot"
                        className="w-full"
                        onError={(e) => {
                          (e.target as HTMLImageElement).style.display = "none";
                        }}
                      />
                    </div>
                  </div>
                )}

                {/* Stats */}
                {data.urlscan?.stats && (
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                    {[
                      { label: "Requests", value: data.urlscan.stats.resourceStats?.length },
                      { label: "IPs contacted", value: data.urlscan.stats.ipStats?.length },
                      { label: "Domains", value: data.urlscan.stats.domainStats?.length },
                      { label: "Protocols", value: data.urlscan.stats.protocolStats?.length },
                    ].map(
                      (stat) =>
                        stat.value !== undefined && (
                          <div
                            key={stat.label}
                            className="rounded-lg border p-3 text-center"
                          >
                            <div className="text-2xl font-bold text-foreground">
                              {stat.value}
                            </div>
                            <div className="text-xs text-muted-foreground">
                              {stat.label}
                            </div>
                          </div>
                        )
                    )}
                  </div>
                )}

                {/* Malicious requests */}
                {data.urlscan?.lists?.urls?.length > 0 && (
                  <div className="space-y-2">
                    <h4 className="text-sm font-medium text-foreground">
                      URLs contacted ({data.urlscan.lists.urls.length})
                    </h4>
                    <div className="max-h-40 overflow-y-auto rounded-lg border p-3 space-y-1">
                      {data.urlscan.lists.urls.slice(0, 20).map((url: string, i: number) => (
                        <p
                          key={i}
                          className="text-xs font-mono text-muted-foreground break-all"
                        >
                          {url}
                        </p>
                      ))}
                      {data.urlscan.lists.urls.length > 20 && (
                        <p className="text-xs text-muted-foreground">
                          ...and {data.urlscan.lists.urls.length - 20} more
                        </p>
                      )}
                    </div>
                  </div>
                )}
              </>
            )}
          </CardContent>
        </Card>

        {/* Scan Again */}
        <div className="flex justify-center">
          <Button variant="outline" asChild>
            <a href={continuationPaths[0] || "#"} className="gap-2">
              <ArrowLeft className="h-4 w-4" />
              Scan Another URL
            </a>
          </Button>
        </div>
      </div>
    </div>
  );
}
