// Read the full HTTP request from stdin
const input = await Bun.stdin.text();

// Parse the URL from the form POST body
const bodyStart = input.indexOf("\r\n\r\n");
const body = bodyStart >= 0 ? input.slice(bodyStart + 4) : input;
const params = new URLSearchParams(body.trim());
const targetUrl = params.get("url");

if (!targetUrl) {
  console.error("No URL provided in form submission");
  process.exit(1);
}

console.error(`Analyzing URL: ${targetUrl}`);

// --- URLScan.io Submission ---
async function submitToUrlScan(url: string) {
  try {
    console.error("Submitting to URLScan.io...");
    const resp = await fetch("https://urlscan.io/api/v1/scan/", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url, visibility: "public" }),
    });

    if (!resp.ok) {
      const errText = await resp.text();
      console.error(`URLScan submission failed (${resp.status}): ${errText}`);
      return { error: `Submission failed: ${resp.status}`, status: resp.status };
    }

    const submission = await resp.json() as any;
    console.error(`URLScan scan submitted: ${submission.uuid}`);

    // Poll for results - wait 15s initially, then poll every 5s
    await new Promise((r) => setTimeout(r, 15000));

    for (let i = 0; i < 12; i++) {
      console.error(`URLScan polling attempt ${i + 1}/12...`);
      const resultResp = await fetch(
        `https://urlscan.io/api/v1/result/${submission.uuid}/`
      );

      if (resultResp.status === 200) {
        const result = await resultResp.json() as any;
        console.error("URLScan results ready!");
        return {
          uuid: submission.uuid,
          reportUrl: submission.result,
          screenshotUrl: `https://urlscan.io/screenshots/${submission.uuid}.png`,
          verdicts: result.verdicts,
          page: result.page,
          lists: result.lists,
          stats: result.stats,
        };
      }

      if (resultResp.status !== 404) {
        console.error(`URLScan unexpected status: ${resultResp.status}`);
      }

      await new Promise((r) => setTimeout(r, 5000));
    }

    // Timed out - return what we have
    console.error("URLScan polling timed out, returning submission info");
    return {
      uuid: submission.uuid,
      reportUrl: submission.result,
      screenshotUrl: `https://urlscan.io/screenshots/${submission.uuid}.png`,
      pending: true,
    };
  } catch (err: any) {
    console.error(`URLScan error: ${err.message}`);
    return { error: err.message };
  }
}

// --- VirusTotal Submission ---
async function submitToVirusTotal(url: string) {
  try {
    console.error("Submitting to VirusTotal...");

    // Submit URL for scanning
    const scanResp = await fetch("https://www.virustotal.com/api/v3/urls", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ url }).toString(),
    });

    if (!scanResp.ok) {
      const errText = await scanResp.text();
      console.error(`VirusTotal submission failed (${scanResp.status}): ${errText}`);
      return { error: `Submission failed: ${scanResp.status}`, status: scanResp.status };
    }

    const scanResult = await scanResp.json() as any;
    const analysisId = scanResult.data?.id;
    console.error(`VirusTotal analysis submitted: ${analysisId}`);

    // Poll for analysis results
    await new Promise((r) => setTimeout(r, 10000));

    for (let i = 0; i < 12; i++) {
      console.error(`VirusTotal polling attempt ${i + 1}/12...`);
      const analysisResp = await fetch(
        `https://www.virustotal.com/api/v3/analyses/${analysisId}`
      );

      if (analysisResp.ok) {
        const analysis = await analysisResp.json() as any;
        const status = analysis.data?.attributes?.status;

        if (status === "completed") {
          console.error("VirusTotal analysis completed!");
          const attrs = analysis.data.attributes;

          // Also fetch the URL report for more details
          const urlId = btoa(url).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
          let urlReport: any = null;
          try {
            const urlResp = await fetch(
              `https://www.virustotal.com/api/v3/urls/${urlId}`
            );
            if (urlResp.ok) {
              urlReport = await urlResp.json() as any;
            }
          } catch (e) {
            console.error("Could not fetch URL report");
          }

          return {
            analysisId,
            stats: attrs.stats,
            results: attrs.results,
            reportUrl: `https://www.virustotal.com/gui/url/${urlId}`,
            urlReport: urlReport?.data?.attributes
              ? {
                  reputation: urlReport.data.attributes.reputation,
                  categories: urlReport.data.attributes.categories,
                  lastAnalysisStats: urlReport.data.attributes.last_analysis_stats,
                  totalVotes: urlReport.data.attributes.total_votes,
                }
              : null,
          };
        }
        console.error(`VirusTotal status: ${status}`);
      }

      await new Promise((r) => setTimeout(r, 5000));
    }

    // Timed out
    const urlId = btoa(url).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    console.error("VirusTotal polling timed out");
    return {
      analysisId,
      reportUrl: `https://www.virustotal.com/gui/url/${urlId}`,
      pending: true,
    };
  } catch (err: any) {
    console.error(`VirusTotal error: ${err.message}`);
    return { error: err.message };
  }
}

// Run both analyses in parallel
const [urlscanResult, vtResult] = await Promise.all([
  submitToUrlScan(targetUrl),
  submitToVirusTotal(targetUrl),
]);

const output = {
  analyzedUrl: targetUrl,
  analyzedAt: new Date().toISOString(),
  urlscan: urlscanResult,
  virustotal: vtResult,
};

console.log(JSON.stringify(output));
