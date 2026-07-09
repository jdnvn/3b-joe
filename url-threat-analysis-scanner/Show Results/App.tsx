import { useMemo } from "react";
import { Badge } from "./shadcn";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "./shadcn";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "./shadcn";
import { Button } from "./shadcn";
import { Item, ItemContent, ItemDescription, ItemGroup, ItemMedia, ItemSeparator, ItemTitle } from "./shadcn";
import {
  Shield, ShieldAlert, ShieldCheck, ShieldQuestion,
  ExternalLink, Globe, Server, FileWarning,
  ArrowLeft, AlertTriangle, CheckCircle, XCircle,
  Clock, Eye,
} from "lucide-react";

interface ScanData {
  scannedUrl: string;
  timestamp: string;
  urlscan: any;
  virustotal: any;
}

function getThreatLevel(data: ScanData): { level: string; color: string; icon: any } {
  const vtStats = data.virustotal?.stats || {};
  const malicious = vtStats.malicious || 0;
  const suspicious = vtStats.suspicious || 0;
  const urlscanScore = data.urlscan?.verdict?.score ?? -1;
  const urlscanMalicious = data.urlscan?.verdict?.malicious ?? false;

  if (malicious > 5 || urlscanMalicious || urlscanScore >= 75) {
    return { level: "High Risk", color: "text-red-500", icon: ShieldAlert };
  }
  if (malicious > 0 || suspicious > 2 || urlscanScore >= 25) {
    return { level: "Suspicious", color: "text-amber-500", icon: AlertTriangle };
  }
  if (data.urlscan?.pending && data.virustotal?.pending) {
    return { level: "Pending", color: "text-muted-foreground", icon: Clock };
  }
  return { level: "Clean", color: "text-green-500", icon: ShieldCheck };
}

export default function App() {
  const data: ScanData | null = useMemo(() => {
    try {
      return JSON.parse(window.__STDIN__);
    } catch {
      return null;
    }
  }, []);

  if (!data) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-4">
        <Card className="max-w-md w-full">
          <CardContent className="pt-6 text-center">
            <ShieldQuestion className="h-12 w-12 mx-auto text-muted-foreground mb-3" />
            <p className="text-muted-foreground">No scan data available.</p>
          </CardContent>
        </Card>
      </div>
    );
  }

  const threat = getThreatLevel(data);
  const ThreatIcon = threat.icon;
  const vtStats = data.virustotal?.stats || {};
  const totalEngines = (vtStats.malicious || 0) + (vtStats.undetected || 0) +
    (vtStats.suspicious || 0) + (vtStats.harmless || 0) + (vtStats.timeout || 0);

  return (
    <div className="min-h-screen bg-background p-4 md:p-8">
      <div className="max-w-4xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-2">
              <Shield className="h-5 w-5 text-primary shrink-0" />
              <h1 className="text-xl font-bold tracking-tight text-foreground">Scan Results</h1>
            </div>
            <p className="text-sm text-muted-foreground truncate" title={data.scannedUrl}>
              {data.scannedUrl}
            </p>
            <p className="text-xs text-muted-foreground">
              Scanned {new Date(data.timestamp).toLocaleString()}
            </p>
          </div>
          <a href={window.location.pathname.replace(/\/[^/]*$/, "/submit-url")} className="shrink-0">
            <Button variant="outline" size="sm">
              <ArrowLeft className="mr-1 h-3 w-3" /> New scan
            </Button>
          </a>
        </div>

        {/* Threat Overview */}
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center gap-4">
              <div className={`rounded-full bg-muted p-3 ${threat.color}`}>
                <ThreatIcon className="h-8 w-8" />
              </div>
              <div>
                <h2 className={`text-2xl font-bold ${threat.color}`}>{threat.level}</h2>
                <p className="text-sm text-muted-foreground">
                  {threat.level === "High Risk" && "Multiple security engines flagged this URL as dangerous"}
                  {threat.level === "Suspicious" && "Some security engines flagged potential issues with this URL"}
                  {threat.level === "Clean" && "No significant threats detected by security engines"}
                  {threat.level === "Pending" && "Scans are still in progress, check back shortly"}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

        <div className="grid md:grid-cols-2 gap-6">
          {/* VirusTotal Card */}
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle className="text-base">VirusTotal</CardTitle>
                {data.virustotal?.vtUrl && (
                  <a href={data.virustotal.vtUrl} target="_blank" rel="noopener noreferrer">
                    <Button variant="ghost" size="sm">
                      <ExternalLink className="h-3 w-3" />
                    </Button>
                  </a>
                )}
              </div>
              <CardDescription>Multi-engine URL analysis</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {data.virustotal?.error ? (
                <div className="flex items-center gap-2 text-sm text-destructive">
                  <XCircle className="h-4 w-4" />
                  <span>{data.virustotal.error}</span>
                </div>
              ) : data.virustotal?.pending ? (
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Clock className="h-4 w-4" />
                  <span>Analysis still in progress</span>
                </div>
              ) : (
                <>
                  {/* Detection Stats */}
                  <div className="grid grid-cols-2 gap-3">
                    <div className="rounded-lg border border-border p-3 text-center">
                      <p className="text-2xl font-bold text-red-500">{vtStats.malicious || 0}</p>
                      <p className="text-xs text-muted-foreground">Malicious</p>
                    </div>
                    <div className="rounded-lg border border-border p-3 text-center">
                      <p className="text-2xl font-bold text-amber-500">{vtStats.suspicious || 0}</p>
                      <p className="text-xs text-muted-foreground">Suspicious</p>
                    </div>
                    <div className="rounded-lg border border-border p-3 text-center">
                      <p className="text-2xl font-bold text-green-500">{vtStats.harmless || 0}</p>
                      <p className="text-xs text-muted-foreground">Harmless</p>
                    </div>
                    <div className="rounded-lg border border-border p-3 text-center">
                      <p className="text-2xl font-bold text-muted-foreground">{vtStats.undetected || 0}</p>
                      <p className="text-xs text-muted-foreground">Undetected</p>
                    </div>
                  </div>

                  <div className="text-xs text-muted-foreground text-center">
                    {totalEngines} engines scanned
                  </div>

                  {/* Detections list */}
                  {data.virustotal?.detections?.length > 0 && (
                    <div className="space-y-2">
                      <h4 className="text-sm font-medium">Flagged by:</h4>
                      <div className="max-h-40 overflow-y-auto space-y-1">
                        {data.virustotal.detections.map((d: any, i: number) => (
                          <div key={i} className="flex items-center justify-between text-xs py-1 px-2 rounded bg-muted/50">
                            <span className="font-medium">{d.engine}</span>
                            <Badge variant={d.category === "malicious" ? "destructive" : "secondary"} className="text-[10px]">
                              {d.result || d.category}
                            </Badge>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Categories */}
                  {data.virustotal?.categories && Object.keys(data.virustotal.categories).length > 0 && (
                    <div className="space-y-1">
                      <h4 className="text-sm font-medium">Categories</h4>
                      <div className="flex flex-wrap gap-1">
                        {Object.entries(data.virustotal.categories).map(([source, cat]: [string, any]) => (
                          <Badge key={source} variant="outline" className="text-xs">
                            {cat}
                          </Badge>
                        ))}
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
                <CardTitle className="text-base">URLScan.io</CardTitle>
                {data.urlscan?.resultUrl && (
                  <a href={data.urlscan.resultUrl} target="_blank" rel="noopener noreferrer">
                    <Button variant="ghost" size="sm">
                      <ExternalLink className="h-3 w-3" />
                    </Button>
                  </a>
                )}
              </div>
              <CardDescription>Live website analysis</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {data.urlscan?.error ? (
                <div className="flex items-center gap-2 text-sm text-destructive">
                  <XCircle className="h-4 w-4" />
                  <span>{data.urlscan.error}</span>
                </div>
              ) : data.urlscan?.pending ? (
                <div className="space-y-3">
                  <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    <Clock className="h-4 w-4" />
                    <span>Scan still in progress</span>
                  </div>
                  {data.urlscan?.resultUrl && (
                    <a href={data.urlscan.resultUrl} target="_blank" rel="noopener noreferrer" className="text-xs text-primary hover:underline">
                      View on URLScan.io
                    </a>
                  )}
                </div>
              ) : (
                <>
                  {/* Screenshot */}
                  {data.urlscan?.screenshotUrl && (
                    <div className="rounded-lg border border-border overflow-hidden">
                      <img
                        src={data.urlscan.screenshotUrl}
                        alt="Website screenshot"
                        className="w-full h-auto"
                        onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }}
                      />
                    </div>
                  )}

                  {/* Verdict */}
                  {data.urlscan?.verdict && (
                    <div className="rounded-lg border border-border p-3">
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-medium">Verdict Score</span>
                        <span className={`text-lg font-bold ${
                          (data.urlscan.verdict.score || 0) >= 75 ? "text-red-500" :
                          (data.urlscan.verdict.score || 0) >= 25 ? "text-amber-500" :
                          "text-green-500"
                        }`}>
                          {data.urlscan.verdict.score ?? 0}/100
                        </span>
                      </div>
                      {data.urlscan.verdict.malicious && (
                        <Badge variant="destructive" className="mt-2 text-xs">Malicious</Badge>
                      )}
                      {data.urlscan.verdict.tags?.length > 0 && (
                        <div className="flex flex-wrap gap-1 mt-2">
                          {data.urlscan.verdict.tags.map((tag: string, i: number) => (
                            <Badge key={i} variant="secondary" className="text-xs">{tag}</Badge>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Page Info */}
                  {data.urlscan?.page && (
                    <ItemGroup>
                      {data.urlscan.page.title && (
                        <>
                          <Item size="sm">
                            <ItemMedia><Globe className="h-4 w-4 text-muted-foreground" /></ItemMedia>
                            <ItemContent>
                              <ItemTitle className="text-xs">Page Title</ItemTitle>
                              <ItemDescription className="text-xs">{data.urlscan.page.title}</ItemDescription>
                            </ItemContent>
                          </Item>
                          <ItemSeparator />
                        </>
                      )}
                      {data.urlscan.page.server && (
                        <>
                          <Item size="sm">
                            <ItemMedia><Server className="h-4 w-4 text-muted-foreground" /></ItemMedia>
                            <ItemContent>
                              <ItemTitle className="text-xs">Server</ItemTitle>
                              <ItemDescription className="text-xs">{data.urlscan.page.server}</ItemDescription>
                            </ItemContent>
                          </Item>
                          <ItemSeparator />
                        </>
                      )}
                      {data.urlscan.page.ip && (
                        <Item size="sm">
                          <ItemMedia><Eye className="h-4 w-4 text-muted-foreground" /></ItemMedia>
                          <ItemContent>
                            <ItemTitle className="text-xs">IP Address</ItemTitle>
                            <ItemDescription className="text-xs">
                              {data.urlscan.page.ip}
                              {data.urlscan.page.asnname ? ` (${data.urlscan.page.asnname})` : ""}
                            </ItemDescription>
                          </ItemContent>
                        </Item>
                      )}
                    </ItemGroup>
                  )}

                  {/* Stats */}
                  {data.urlscan?.stats && (
                    <div className="grid grid-cols-3 gap-2 text-center">
                      <div className="rounded border border-border p-2">
                        <p className="text-lg font-bold text-foreground">{data.urlscan.stats.uniqIPs || 0}</p>
                        <p className="text-[10px] text-muted-foreground">Unique IPs</p>
                      </div>
                      <div className="rounded border border-border p-2">
                        <p className="text-lg font-bold text-foreground">{data.urlscan.stats.requests || 0}</p>
                        <p className="text-[10px] text-muted-foreground">Requests</p>
                      </div>
                      <div className="rounded border border-border p-2">
                        <p className="text-lg font-bold text-foreground">{data.urlscan.stats.dataLength ? Math.round(data.urlscan.stats.dataLength / 1024) + " KB" : "0"}</p>
                        <p className="text-[10px] text-muted-foreground">Data Size</p>
                      </div>
                    </div>
                  )}
                </>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Malicious IPs / Domains from URLScan */}
        {data.urlscan?.lists && (
          (data.urlscan.lists.ips?.length > 0 || data.urlscan.lists.urls?.length > 0) && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Network Indicators</CardTitle>
                <CardDescription>IPs and domains contacted during page load</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="grid md:grid-cols-2 gap-4">
                  {data.urlscan.lists.ips?.length > 0 && (
                    <div>
                      <h4 className="text-sm font-medium mb-2">IP Addresses ({data.urlscan.lists.ips.length})</h4>
                      <div className="max-h-32 overflow-y-auto space-y-1">
                        {data.urlscan.lists.ips.slice(0, 20).map((ip: string, i: number) => (
                          <span key={i} className="inline-block text-xs font-mono bg-muted px-2 py-0.5 rounded mr-1 mb-1">
                            {ip}
                          </span>
                        ))}
                        {data.urlscan.lists.ips.length > 20 && (
                          <span className="text-xs text-muted-foreground">+{data.urlscan.lists.ips.length - 20} more</span>
                        )}
                      </div>
                    </div>
                  )}
                  {data.urlscan.lists.domains?.length > 0 && (
                    <div>
                      <h4 className="text-sm font-medium mb-2">Domains ({data.urlscan.lists.domains.length})</h4>
                      <div className="max-h-32 overflow-y-auto space-y-1">
                        {data.urlscan.lists.domains.slice(0, 20).map((domain: string, i: number) => (
                          <span key={i} className="inline-block text-xs font-mono bg-muted px-2 py-0.5 rounded mr-1 mb-1">
                            {domain}
                          </span>
                        ))}
                        {data.urlscan.lists.domains.length > 20 && (
                          <span className="text-xs text-muted-foreground">+{data.urlscan.lists.domains.length - 20} more</span>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          )
        )}
      </div>
    </div>
  );
}
