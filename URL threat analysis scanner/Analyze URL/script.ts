const input = await Bun.stdin.text();

// Parse URL from POST body (form-encoded)
const bodyLine = input.split("\r\n\r\n")[1] || input.split("\n\n")[1] || "";
const params = new URLSearchParams(bodyLine.trim());
const targetUrl = params.get("url");

if (!targetUrl) {
  console.error("No URL provided in request body");
  process.exit(1);
}

console.error(`Analyzing URL: ${targetUrl}`);

// --- URLScan.io ---
async function scanWithUrlscan(url: string) {
  console.error("Submitting to URLScan.io...");
  try {
    const submitRes = await fetch("https://urlscan.io/api/v1/scan/", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url, visibility: "public" }),
    });

    if (!submitRes.ok) {
      const err = await submitRes.text();
      console.error(`URLScan submit error (${submitRes.status}): ${err}`);
      return { error: `Submission failed: ${submitRes.status}`, url };
    }

    const submitData = await submitRes.json();
    const uuid = submitData.uuid;
    const resultPageUrl = submitData.result;
    console.error(`URLScan scan submitted: ${uuid}`);

    // Poll for results - wait 15s initially, then 5s intervals, max 90s
    await new Promise((r) => setTimeout(r, 15000));

    for (let i = 0; i < 15; i++) {
      console.error(`URLScan polling attempt ${i + 1}...`);
      const resultRes = await fetch(`https://urlscan.io/api/v1/result/${uuid}/`);

      if (resultRes.status === 200) {
        const result = await resultRes.json();
        return {
          uuid,
          resultUrl: resultPageUrl,
          screenshotUrl: `https://urlscan.io/screenshots/${uuid}.png`,
          verdict: result.verdicts?.overall || {},
          page: result.page || {},
          stats: result.stats || {},
          lists: result.lists || {},
          meta: result.meta || {},
        };
      }

      if (resultRes.status !== 404) {
        console.error(`URLScan unexpected status: ${resultRes.status}`);
      }

      await new Promise((r) => setTimeout(r, 5000));
    }

    return {
      uuid,
      resultUrl: resultPageUrl,
      screenshotUrl: `https://urlscan.io/screenshots/${uuid}.png`,
      pending: true,
      message: "Scan still in progress - check result URL manually",
    };
  } catch (err: any) {
    console.error(`URLScan error: ${err.message}`);
    return { error: err.message };
  }
}

// --- VirusTotal ---
async function scanWithVirusTotal(url: string) {
  console.error("Submitting to VirusTotal...");
  try {
    // Submit URL for scanning
    const submitRes = await fetch("https://www.virustotal.com/api/v3/urls", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: `url=${encodeURIComponent(url)}`,
    });

    if (!submitRes.ok) {
      const err = await submitRes.text();
      console.error(`VirusTotal submit error (${submitRes.status}): ${err}`);
      return { error: `Submission failed: ${submitRes.status}` };
    }

    const submitData = await submitRes.json();
    const analysisId = submitData.data?.id;
    console.error(`VirusTotal analysis submitted: ${analysisId}`);

    // Poll for analysis results
    await new Promise((r) => setTimeout(r, 10000));

    for (let i = 0; i < 12; i++) {
      console.error(`VirusTotal polling attempt ${i + 1}...`);
      const analysisRes = await fetch(
        `https://www.virustotal.com/api/v3/analyses/${analysisId}`
      );

      if (analysisRes.ok) {
        const analysisData = await analysisRes.json();
        const status = analysisData.data?.attributes?.status;

        if (status === "completed") {
          const attrs = analysisData.data.attributes;
          const stats = attrs.stats || {};
          const results = attrs.results || {};

          // Also fetch the URL report for more context
          const urlId = Buffer.from(url).toString("base64url").replace(/=+$/, "");
          let urlReport: any = null;
          try {
            const urlRes = await fetch(
              `https://www.virustotal.com/api/v3/urls/${urlId}`
            );
            if (urlRes.ok) {
              urlReport = (await urlRes.json()).data?.attributes;
            }
          } catch (e) {
            console.error("Could not fetch URL report");
          }

          // Extract detections (engines that flagged something)
          const detections = Object.entries(results)
            .filter(([_, v]: [string, any]) => v.category === "malicious" || v.category === "suspicious")
            .map(([engine, v]: [string, any]) => ({
              engine,
              category: v.category,
              result: v.result,
            }));

          return {
            analysisId,
            vtUrl: `https://www.virustotal.com/gui/url/${urlId}`,
            stats,
            detections,
            categories: urlReport?.categories || {},
            reputation: urlReport?.reputation ?? null,
            lastAnalysisDate: urlReport?.last_analysis_date
              ? new Date(urlReport.last_analysis_date * 1000).toISOString()
              : null,
          };
        }

        console.error(`VirusTotal status: ${status}`);
      }

      await new Promise((r) => setTimeout(r, 5000));
    }

    // If we get here, return what we have
    const urlId = Buffer.from(url).toString("base64url").replace(/=+$/, "");
    return {
      analysisId,
      vtUrl: `https://www.virustotal.com/gui/url/${urlId}`,
      pending: true,
      message: "Analysis still in progress - check VT URL manually",
    };
  } catch (err: any) {
    console.error(`VirusTotal error: ${err.message}`);
    return { error: err.message };
  }
}

// Run both scans in parallel
const [urlscanResult, vtResult] = await Promise.all([
  scanWithUrlscan(targetUrl),
  scanWithVirusTotal(targetUrl),
]);

const output = JSON.stringify({
  scannedUrl: targetUrl,
  timestamp: new Date().toISOString(),
  urlscan: urlscanResult,
  virustotal: vtResult,
});

console.log(output);
