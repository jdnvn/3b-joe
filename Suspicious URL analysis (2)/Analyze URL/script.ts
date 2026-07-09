// Read the full HTTP request from stdin
const input = await Bun.stdin.text();

// Parse the URL from the form POST body
const bodyStart = input.indexOf("\r\n\r\n");
const body = bodyStart >= 0 ? input.slice(bodyStart + 4) : input;
const params = new URLSearchParams(body.trim());
const targetUrl = params.get("url");

if (!targetUrl) {
  console.error("[ERROR] No URL provided in form submission");
  console.error("[DEBUG] Raw body:", body.slice(0, 500));
  process.exit(1);
}

console.error(`[START] Analyzing URL: ${targetUrl}`);
console.error(`[TIME] ${new Date().toISOString()}`);

// --- URLScan.io Submission ---
async function submitToUrlScan(url: string) {
  try {
    console.error("[URLSCAN] Submitting scan request...");
    const resp = await fetch("https://urlscan.io/api/v1/scan/", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url, visibility: "public" }),
    });

    console.error(`[URLSCAN] Submission response: ${resp.status} ${resp.statusText}`);

    if (!resp.ok) {
      const errText = await resp.text();
      console.error(`[URLSCAN] Error body: ${errText}`);
      return { error: `Submission failed: ${resp.status}`, status: resp.status };
    }

    const submission = await resp.json() as any;
    console.error(`[URLSCAN] Scan UUID: ${submission.uuid}`);
    console.error(`[URLSCAN] Report URL: ${submission.result}`);
    console.error(`[URLSCAN] Waiting 15s before first poll...`);

    await new Promise((r) => setTimeout(r, 15000));

    for (let i = 0; i < 12; i++) {
      console.error(`[URLSCAN] Polling attempt ${i + 1}/12...`);
      const resultResp = await fetch(
        `https://urlscan.io/api/v1/result/${submission.uuid}/`
      );

      console.error(`[URLSCAN] Poll response: ${resultResp.status}`);

      if (resultResp.status === 200) {
        const result = await resultResp.json() as any;
        console.error(`[URLSCAN] ✓ Results ready!`);
        console.error(`[URLSCAN] Page domain: ${result.page?.domain}`);
        console.error(`[URLSCAN] Page IP: ${result.page?.ip}`);
        console.error(`[URLSCAN] Malicious verdict: ${result.verdicts?.overall?.malicious}`);
        console.error(`[URLSCAN] Verdict score: ${result.verdicts?.overall?.score}`);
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
        const errBody = await resultResp.text();
        console.error(`[URLSCAN] Unexpected response: ${errBody.slice(0, 200)}`);
      }

      console.error(`[URLSCAN] Not ready yet, waiting 5s...`);
      await new Promise((r) => setTimeout(r, 5000));
    }

    console.error("[URLSCAN] ⚠ Polling timed out after 75s — returning partial data");
    return {
      uuid: submission.uuid,
      reportUrl: submission.result,
      screenshotUrl: `https://urlscan.io/screenshots/${submission.uuid}.png`,
      pending: true,
    };
  } catch (err: any) {
    console.error(`[URLSCAN] ✗ Exception: ${err.message}`);
    console.error(`[URLSCAN] Stack: ${err.stack}`);
    return { error: err.message };
  }
}

// --- VirusTotal Submission ---
async function submitToVirusTotal(url: string) {
  try {
    console.error("[VT] Submitting URL for scanning...");

    const scanResp = await fetch("https://www.virustotal.com/api/v3/urls", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ url }).toString(),
    });

    console.error(`[VT] Submission response: ${scanResp.status} ${scanResp.statusText}`);

    if (!scanResp.ok) {
      const errText = await scanResp.text();
      console.error(`[VT] Error body: ${errText.slice(0, 500)}`);
      return { error: `Submission failed: ${scanResp.status}`, status: scanResp.status };
    }

    const scanResult = await scanResp.json() as any;
    const analysisId = scanResult.data?.id;
    console.error(`[VT] Analysis ID: ${analysisId}`);
    console.error(`[VT] Waiting 10s before first poll...`);

    await new Promise((r) => setTimeout(r, 10000));

    for (let i = 0; i < 12; i++) {
      console.error(`[VT] Polling attempt ${i + 1}/12...`);
      const analysisResp = await fetch(
        `https://www.virustotal.com/api/v3/analyses/${analysisId}`
      );

      console.error(`[VT] Poll response: ${analysisResp.status}`);

      if (analysisResp.ok) {
        const analysis = await analysisResp.json() as any;
        const status = analysis.data?.attributes?.status;
        console.error(`[VT] Analysis status: ${status}`);

        if (status === "completed") {
          const attrs = analysis.data.attributes;
          const stats = attrs.stats;
          console.error(`[VT] ✓ Analysis completed!`);
          console.error(`[VT] Stats — malicious: ${stats.malicious}, suspicious: ${stats.suspicious}, harmless: ${stats.harmless}, undetected: ${stats.undetected}`);

          // Also fetch the URL report for more details
          const urlId = btoa(url).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
          console.error(`[VT] Fetching URL report (id: ${urlId.slice(0, 30)}...)...`);
          let urlReport: any = null;
          try {
            const urlResp = await fetch(
              `https://www.virustotal.com/api/v3/urls/${urlId}`
            );
            console.error(`[VT] URL report response: ${urlResp.status}`);
            if (urlResp.ok) {
              urlReport = await urlResp.json() as any;
              console.error(`[VT] URL reputation: ${urlReport.data?.attributes?.reputation}`);
              const cats = urlReport.data?.attributes?.categories;
              if (cats) console.error(`[VT] Categories: ${JSON.stringify(cats)}`);
            }
          } catch (e: any) {
            console.error(`[VT] Could not fetch URL report: ${e.message}`);
          }

          return {
            analysisId,
            stats,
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
      } else {
        const errBody = await analysisResp.text();
        console.error(`[VT] Poll error: ${errBody.slice(0, 200)}`);
      }

      console.error(`[VT] Not ready yet, waiting 5s...`);
      await new Promise((r) => setTimeout(r, 5000));
    }

    const urlId = btoa(url).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    console.error("[VT] ⚠ Polling timed out after 70s — returning partial data");
    return {
      analysisId,
      reportUrl: `https://www.virustotal.com/gui/url/${urlId}`,
      pending: true,
    };
  } catch (err: any) {
    console.error(`[VT] ✗ Exception: ${err.message}`);
    console.error(`[VT] Stack: ${err.stack}`);
    return { error: err.message };
  }
}

// Run both analyses in parallel
console.error("[MAIN] Starting parallel analysis...");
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

console.error(`[MAIN] ✓ Analysis complete`);
console.error(`[MAIN] URLScan: ${urlscanResult.error ? "ERROR" : urlscanResult.pending ? "PENDING" : "OK"}`);
console.error(`[MAIN] VirusTotal: ${vtResult.error ? "ERROR" : vtResult.pending ? "PENDING" : "OK"}`);
console.error(`[TIME] ${new Date().toISOString()}`);

console.log(JSON.stringify(output));
